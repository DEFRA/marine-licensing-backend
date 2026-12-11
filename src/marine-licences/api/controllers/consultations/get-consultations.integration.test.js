import { vi } from 'vitest'
import { setupTestServer } from '../../../../../tests/test-server.js'
import { makePostRequest } from '../../../../../tests/server-requests.js'
import { insertMarineLicence } from '../../../../../tests/test-helpers.js'
import { ObjectId } from 'mongodb'
import { randomUUID } from 'node:crypto'
import {
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_STATUS
} from '../../../constants/marine-licence.js'

const { APPLICATION_NOTIFICATION } = MAS_CONSULTATION_APPLICATION_TYPES
const { NO_RESPONSE_NEEDED } = MAS_CONSULTATION_STATUS

const NOW = new Date('2026-11-20T10:00:00.000Z')

describe('POST /marine-licence/consultations - integration tests', async () => {
  const getServer = await setupTestServer()
  const contactId = randomUUID()
  const relationshipId = randomUUID()
  const consulteeOrgId = randomUUID()
  const otherOrgId = randomUUID()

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

  const getConsultations = (
    payload,
    roles = [`${relationshipId}:Consultee:3`]
  ) =>
    makePostRequest({
      server: getServer(),
      url: '/marine-licence/consultations',
      contactId,
      payload,
      relationships: [
        `${relationshipId}:${consulteeOrgId}:Consultee Org:0:Employee:0`
      ],
      roles,
      currentRelationshipId: relationshipId
    })

  test('returns one row per licence with its matching consultation, days to respond and marine plan areas', async () => {
    const forOrg = new ObjectId()

    await Promise.all([
      insertMarineLicence({
        _id: forOrg,
        applicationReference: 'MLA/2026/00002',
        marinePlanAreas: ['South inshore', 'South West inshore'],
        consultationRequests: [
          {
            consultationStartDate: '2026-11-10T00:00:00.000Z',
            daysToRespondForConsultees: 14,
            consultees: [consultee(consulteeOrgId), consultee(otherOrgId)]
          },
          {
            consultationStartDate: '2026-11-11T00:00:00.000Z',
            consultees: [consultee(otherOrgId)]
          }
        ]
      }),
      insertMarineLicence({
        _id: new ObjectId(),
        consultationRequests: [
          {
            consultationStartDate: '2026-11-01T00:00:00.000Z',
            consultees: [consultee(otherOrgId)]
          }
        ]
      }),
      insertMarineLicence({ _id: new ObjectId() })
    ])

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
          notes: `Notes for ${consulteeOrgId}`
        }
      ],
      openCount: 1,
      assignees: [],
      appliedFilters: {}
    })
  })

  test('returns 400 for an invalid filter', async () => {
    const { statusCode } = await getConsultations({ show: 'everyone' })

    expect(statusCode).toBe(400)
  })

  test('returns 403 when the user does not have the Consultee role', async () => {
    const { statusCode } = await getConsultations({}, [
      `${relationshipId}:Reader:3`
    ])

    expect(statusCode).toBe(403)
  })
})
