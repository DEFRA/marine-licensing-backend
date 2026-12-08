import { vi } from 'vitest'
import { setupTestServer } from '../../../../../tests/test-server.js'
import { makePostRequest } from '../../../../../tests/server-requests.js'
import { createCompleteMarineLicence } from '../../../../../tests/test.fixture.js'
import { ObjectId } from 'mongodb'
import { collectionMarineLicences } from '../../../../shared/common/constants/db-collections.js'
import { randomUUID } from 'node:crypto'

const NOW = new Date('2026-11-20T10:00:00.000Z')

describe('POST /marine-licence/consultations - integration tests', async () => {
  const getServer = await setupTestServer()
  const contactId = randomUUID()
  const relationshipId = randomUUID()
  const consulteeOrgId = randomUUID()
  const otherOrgId = randomUUID()
  const samId = randomUUID()
  const alexId = randomUUID()

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const consultee = (organisationId, overrides = {}) => ({
    organisationId,
    consultationType: 'APPLICATION_NOTIFICATION',
    consultationStatus: 'NO_RESPONSE_NEEDED',
    notes: `Notes for ${organisationId}`,
    ...overrides
  })

  const getConsultations = (
    payload = {},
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

  test('returns one row per licence with its matching consultation, days to respond and marine plan areas, latest start date first', async () => {
    const olderForOrg = new ObjectId()
    const newerForOrg = new ObjectId()

    await globalThis.mockMongo.collection(collectionMarineLicences).insertMany([
      createCompleteMarineLicence({
        _id: forOrg,
        applicationReference: 'MLA/2026/00002',
        marinePlanAreas: ['South inshore', 'South West inshore'],
        consultationRequests: [
          {
            consultationStartDate: '2026-11-10T00:00:00.000Z',
            duration: 14,
            consultees: [consultee(consulteeOrgId), consultee(otherOrgId)]
          },
          {
            consultationStartDate: '2026-11-11T00:00:00.000Z',
            consultees: [consultee(otherOrgId)]
          }
        ]
      }),
      createCompleteMarineLicence({
        _id: newerForOrg,
        applicationReference: 'MLA/2026/00002',
        marinePlanAreas: ['South inshore', 'South West inshore'],
        consultationRequests: [
          {
            consultationStartDate: '2026-03-01T00:00:00.000Z',
            daysToRespondForConsultees: 14,
            consultees: [consultee(consulteeOrgId)]
          }
        ]
      }),
      createCompleteMarineLicence({
        consultationRequests: [
          {
            consultationStartDate: '2026-11-01T00:00:00.000Z',
            consultees: [consultee(otherOrgId)]
          }
        ]
      }),
      createCompleteMarineLicence()
    ])

    const { statusCode, body } = await getConsultations()

    expect(statusCode).toBe(200)
    expect(body.consultations).toEqual([
      {
        id: newerForOrg.toString(),
        projectName: 'Test Marine Licence Project',
        applicationReference: 'MLA/2026/00002',
        marinePlanAreas: ['South inshore', 'South West inshore'],
        consultationType: 'APPLICATION_NOTIFICATION',
        consultationStatus: 'NO_RESPONSE_NEEDED',
        consultationStartDate: '2026-03-01T00:00:00.000Z',
        daysToRespondForConsultees: 14,
        notes: `Notes for ${consulteeOrgId}`
      },
      {
        id: olderForOrg.toString(),
        projectName: 'Test Marine Licence Project',
        applicationReference: 'MLA/2026/00001',
        marinePlanAreas: [],
        consultationType: 'APPLICATION_NOTIFICATION',
        consultationStatus: 'NO_RESPONSE_NEEDED',
        consultationStartDate: '2026-01-01T00:00:00.000Z',
        notes: `Notes for ${consulteeOrgId}`
      }
    ])
  })

  test('returns 403 when the user does not have the Consultee role', async () => {
    const { statusCode } = await getConsultations({}, [
      `${relationshipId}:Reader:3`
    ])

    expect(statusCode).toBe(403)
  })
})
