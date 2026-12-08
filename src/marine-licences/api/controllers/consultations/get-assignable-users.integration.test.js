import { setupTestServer } from '../../../../../tests/test-server.js'
import { makeGetRequest } from '../../../../../tests/server-requests.js'
import { randomUUID } from 'node:crypto'

describe('GET /marine-licence/consultations/assignable-users - integration tests', async () => {
  const getServer = await setupTestServer()
  const contactId = randomUUID()
  const relationshipId = randomUUID()
  const consulteeOrgId = randomUUID()

  const getAssignableUsers = ({
    roles = [`${relationshipId}:Consultee:3`],
    ...names
  } = {}) =>
    makeGetRequest({
      server: getServer(),
      url: '/marine-licence/consultations/assignable-users',
      contactId,
      relationships: [
        `${relationshipId}:${consulteeOrgId}:Consultee Org:0:Employee:0`
      ],
      roles,
      currentRelationshipId: relationshipId,
      ...names
    })

  test('returns the current user with their name from the token', async () => {
    const { statusCode, body } = await getAssignableUsers({
      firstName: 'Jane',
      lastName: 'Doe'
    })

    expect(statusCode).toBe(200)
    expect(body).toEqual({ [contactId]: 'Jane Doe' })
  })

  test('returns 403 when the user does not have the Consultee role', async () => {
    const { statusCode } = await getAssignableUsers({ roles: [] })

    expect(statusCode).toBe(403)
  })
})
