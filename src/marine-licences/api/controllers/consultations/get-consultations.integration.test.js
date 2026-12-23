import { vi } from 'vitest'
import { setupTestServer } from '../../../../../tests/test-server.js'
import { makePostRequest } from '../../../../../tests/server-requests.js'
import { insertMarineLicence } from '../../../../../tests/test-helpers.js'
import { ObjectId } from 'mongodb'
import { randomUUID } from 'node:crypto'
import {
  CONSULTATION_VIEW,
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_STATUS
} from '../../../constants/marine-licence.js'

const { APPLICATION_NOTIFICATION } = MAS_CONSULTATION_APPLICATION_TYPES
const { NO_RESPONSE_NEEDED, RESPONDED } = MAS_CONSULTATION_STATUS

const NOW = new Date('2026-11-20T10:00:00.000Z')

describe('POST /marine-licence/consultations - integration tests', async () => {
  const getServer = await setupTestServer()
  const contactId = randomUUID()
  const relationshipId = randomUUID()
  const consulteeOrgId = randomUUID()

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const consultee = (organisationId, overrides = {}) => ({
    organisationId,
    consultationType: APPLICATION_NOTIFICATION,
    consultationStatus: NO_RESPONSE_NEEDED,
    notes: `Notes for ${organisationId}`,
    ...overrides
  })

  const getConsultations = (payload) =>
    makePostRequest({
      server: getServer(),
      url: '/marine-licence/consultations',
      contactId,
      payload,
      relationships: [
        `${relationshipId}:${consulteeOrgId}:Consultee Org:0:Employee:0`
      ],
      roles: [`${relationshipId}:Consultee:3`],
      currentRelationshipId: relationshipId
    })

  test('returns the open consultation with every projected field and no audit fields in the applied filters', async () => {
    const forOrg = new ObjectId()

    await insertMarineLicence({
      _id: forOrg,
      applicationReference: 'MLA/2026/00002',
      marinePlanAreas: ['South inshore', 'South West inshore'],
      consultationRequests: [
        {
          consultationStartDate: '2026-11-10T00:00:00.000Z',
          daysToRespondForConsultees: 14,
          closingDate: '2026-11-24T00:00:00.000Z',
          consultees: [consultee(consulteeOrgId, { response: 'No objection' })]
        }
      ]
    })

    const { statusCode, body } = await getConsultations({})

    expect(statusCode).toBe(200)
    expect(body).toEqual({
      consultations: [
        {
          id: forOrg.toString(),
          projectName: 'Test Marine Licence Project',
          applicationReference: 'MLA/2026/00002',
          marinePlanAreas: ['South inshore', 'South West inshore'],
          consultationType: APPLICATION_NOTIFICATION,
          consultationStatus: NO_RESPONSE_NEEDED,
          consultationStartDate: '2026-11-10T00:00:00.000Z',
          daysToRespondForConsultees: 14,
          closingDate: '2026-11-24T00:00:00.000Z',
          response: 'No objection',
          notes: `Notes for ${consulteeOrgId}`
        }
      ],
      openCount: 1,
      closedCount: 0,
      assignees: [],
      appliedFilters: {}
    })
  })

  test('returns the closed consultations and both counts for the closed view', async () => {
    const consultationRequest = (consultationStartDate, overrides) => ({
      consultationStartDate,
      daysToRespondForConsultees: 14,
      consultees: [consultee(consulteeOrgId, overrides)]
    })

    await insertMarineLicence({
      applicationReference: 'MLA/2026/00010',
      consultationRequests: [consultationRequest('2026-11-10T00:00:00.000Z')]
    })
    await insertMarineLicence({
      applicationReference: 'MLA/2026/00011',
      consultationRequests: [
        consultationRequest('2026-11-10T00:00:00.000Z', {
          consultationStatus: RESPONDED
        })
      ]
    })
    await insertMarineLicence({
      applicationReference: 'MLA/2026/00012',
      consultationRequests: [consultationRequest('2026-10-01T00:00:00.000Z')]
    })

    const { statusCode, body } = await getConsultations({
      view: CONSULTATION_VIEW.CLOSED
    })

    expect(statusCode).toBe(200)
    expect(
      body.consultations.map(({ applicationReference }) => applicationReference)
    ).toEqual(['MLA/2026/00011', 'MLA/2026/00012'])
    expect(body).toMatchObject({
      openCount: 1,
      closedCount: 2,
      assignees: [],
      appliedFilters: {}
    })
  })

  test('returns the redacted application name', async () => {
    await insertMarineLicence({
      projectName: 'Moorings for Jo Bloggs',
      redactions: {
        projectName: { redactedText: 'Moorings for ***REDACTED***' }
      },
      consultationRequests: [
        {
          consultationStartDate: '2026-11-10T00:00:00.000Z',
          daysToRespondForConsultees: 14,
          consultees: [consultee(consulteeOrgId)]
        }
      ]
    })

    const { statusCode, body } = await getConsultations({})

    expect(statusCode).toBe(200)
    expect(body.consultations).toEqual([
      expect.objectContaining({ projectName: 'Moorings for ***REDACTED***' })
    ])
  })

  test('returns 400 for an invalid filter', async () => {
    const { statusCode } = await getConsultations({ show: 'everyone' })

    expect(statusCode).toBe(400)
  })
})
