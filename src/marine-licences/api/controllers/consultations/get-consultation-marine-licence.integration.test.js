import { setupTestServer } from '../../../../../tests/test-server.js'
import { makeGetRequest } from '../../../../../tests/server-requests.js'
import { mockCompleteSite } from '../../../../../tests/test.fixture.js'
import { insertMarineLicence } from '../../../../../tests/test-helpers.js'
import { randomUUID } from 'node:crypto'

describe('GET /marine-licence/consultation/{id}/details - integration tests', async () => {
  const getServer = await setupTestServer()
  const relationshipId = randomUUID()
  const consulteeOrgId = randomUUID()
  const otherOrgId = randomUUID()

  const consultingOverrides = (organisationId, overrides = {}) => ({
    organisation: { id: otherOrgId, name: 'Dredging Co' },
    applicationTasks: [{ comment: 'Withholding comment' }],
    consultationRequests: [
      {
        consultationStartDate: '2026-03-01T00:00:00.000Z',
        consultees: [{ organisationId }]
      }
    ],
    ...overrides
  })

  const getDetails = (id, roles = [`${relationshipId}:Consultee:3`]) =>
    makeGetRequest({
      server: getServer(),
      url: `/marine-licence/consultation/${id}/details`,
      contactId: randomUUID(),
      relationships: [
        `${relationshipId}:${consulteeOrgId}:Consultee Org:0:Employee:0`
      ],
      roles,
      currentRelationshipId: relationshipId
    })

  test('returns the licence to an organisation consulted on it, without application tasks', async () => {
    const { _id } = await insertMarineLicence(
      consultingOverrides(consulteeOrgId)
    )

    const { statusCode, body } = await getDetails(_id.toString())

    expect(statusCode).toBe(200)
    expect(body.id).toBe(_id.toString())
    expect(body.projectName).toBe('Test Marine Licence Project')
    expect(body.whoMarineLicenceIsFor).toBe('Dredging Co')
    expect(body.applicationTasks).toBeUndefined()
  })

  test('returns the redacted text in place of the original values', async () => {
    const { _id } = await insertMarineLicence(
      consultingOverrides(consulteeOrgId, {
        projectName: 'Moorings for Jo Bloggs',
        redactions: {
          projectName: { redactedText: 'Moorings for ***REDACTED***' }
        }
      })
    )

    const { statusCode, body } = await getDetails(_id.toString())

    expect(statusCode).toBe(200)
    expect(body.projectName).toBe('Moorings for ***REDACTED***')
    expect(body).not.toHaveProperty('redactions')
  })

  test('returns the redacted text in place of the activity subtype code and label', async () => {
    const activitySubType = 'removal-type-4'
    const activitySubTypeLabel = 'Removal for relocation'
    const { _id } = await insertMarineLicence(
      consultingOverrides(consulteeOrgId, {
        siteDetails: [
          {
            ...mockCompleteSite,
            activityDetails: [
              {
                ...mockCompleteSite.activityDetails[0],
                activitySubType,
                activitySubTypeLabel
              }
            ]
          }
        ],
        redactions: {
          siteDetails: {
            0: {
              activityDetails: {
                0: { activitySubType: { redactedText: '***REDACTED***' } }
              }
            }
          }
        }
      })
    )

    const { statusCode, body } = await getDetails(_id.toString())

    expect(statusCode).toBe(200)
    expect(body.siteDetails[0].activityDetails[0]).toMatchObject({
      activitySubType: '***REDACTED***',
      activitySubTypeLabel: '***REDACTED***'
    })
    expect(JSON.stringify(body)).not.toContain(activitySubType)
    expect(JSON.stringify(body)).not.toContain(activitySubTypeLabel)
  })

  test('returns 404 when the organisation is not consulted on the licence', async () => {
    const { _id } = await insertMarineLicence(consultingOverrides(otherOrgId))

    const { statusCode } = await getDetails(_id.toString())

    expect(statusCode).toBe(404)
  })

  test('returns 403 when the user does not have an approved Consultee role', async () => {
    const { _id } = await insertMarineLicence(
      consultingOverrides(consulteeOrgId)
    )

    const { statusCode } = await getDetails(_id.toString(), [])

    expect(statusCode).toBe(403)
  })
})
