import { setupTestServer } from '../../../../../tests/test-server.js'
import { makeGetRequest } from '../../../../../tests/server-requests.js'
import { insertMarineLicence } from '../../../../../tests/test-helpers.js'
import { randomUUID } from 'node:crypto'

describe('GET /marine-licence/consultation/{id}/details - integration tests', async () => {
  const getServer = await setupTestServer()

  test('returns the redacted licence to an organisation consulted on it, without application tasks', async () => {
    const relationshipId = randomUUID()
    const consulteeOrgId = randomUUID()
    const { _id } = await insertMarineLicence({
      organisation: { id: randomUUID(), name: 'Dredging Co' },
      projectName: 'Moorings for Jo Bloggs',
      redactions: {
        projectName: { redactedText: 'Moorings for ***REDACTED***' }
      },
      applicationTasks: [{ comment: 'Withholding comment' }],
      consultationRequests: [
        {
          consultationStartDate: '2026-03-01T00:00:00.000Z',
          consultees: [{ organisationId: consulteeOrgId }]
        }
      ]
    })

    const { statusCode, body } = await makeGetRequest({
      server: getServer(),
      url: `/marine-licence/consultation/${_id}/details`,
      contactId: randomUUID(),
      relationships: [
        `${relationshipId}:${consulteeOrgId}:Consultee Org:0:Employee:0`
      ],
      roles: [`${relationshipId}:Consultee:3`],
      currentRelationshipId: relationshipId
    })

    expect(statusCode).toBe(200)
    expect(body.id).toBe(_id.toString())
    expect(body.projectName).toBe('Moorings for ***REDACTED***')
    expect(body.whoMarineLicenceIsFor).toBe('Dredging Co')
    expect(body).not.toHaveProperty('redactions')
    expect(body).not.toHaveProperty('applicationTasks')
  })
})
