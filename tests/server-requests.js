export const makeGetRequest = async ({
  url,
  server,
  contactId,
  isInternalUser,
  relationships,
  roles,
  currentRelationshipId,
  firstName,
  lastName
}) => {
  const response = await server.inject({
    auth: {
      strategy: 'jwt',
      credentials: { contactId },
      artifacts: {
        decoded: {
          tid: isInternalUser ? 'abc' : undefined,
          relationships,
          roles,
          currentRelationshipId,
          firstName,
          lastName
        }
      }
    },
    method: 'GET',
    url
  })
  const parsed = JSON.parse(response.payload)
  return {
    statusCode: response.statusCode,
    body: parsed.value,
    isEmployee: parsed.isEmployee,
    organisationId: parsed.organisationId
  }
}

export const makeDeleteRequest = async ({ url, server, contactId }) => {
  const response = await server.inject({
    auth: {
      strategy: 'jwt',
      credentials: { contactId },
      artifacts: { decoded: {} }
    },
    method: 'DELETE',
    url
  })
  const parsed = JSON.parse(response.payload)
  return {
    statusCode: response.statusCode,
    body: parsed.value || parsed
  }
}

export const makePostRequest = async ({
  url,
  server,
  contactId,
  payload,
  relationships,
  roles,
  isInternalUser,
  currentRelationshipId
}) => {
  const response = await server.inject({
    auth: {
      strategy: 'jwt',
      credentials: { contactId },
      artifacts: {
        decoded: {
          tid: isInternalUser ? 'abc' : undefined,
          oid: isInternalUser ? contactId : undefined,
          relationships,
          roles,
          currentRelationshipId
        }
      }
    },
    method: 'POST',
    url,
    payload
  })
  const parsed = JSON.parse(response.payload)
  return {
    statusCode: response.statusCode,
    body: parsed.value || parsed,
    isEmployee: parsed.isEmployee,
    organisationId: parsed.organisationId
  }
}

export const makePatchRequest = async ({
  url,
  server,
  contactId,
  payload,
  relationships,
  roles,
  currentRelationshipId,
  firstName,
  lastName
}) => {
  const response = await server.inject({
    auth: {
      strategy: 'jwt',
      credentials: { contactId },
      artifacts: {
        decoded: {
          relationships,
          roles,
          currentRelationshipId,
          firstName,
          lastName
        }
      }
    },
    method: 'PATCH',
    url,
    payload
  })
  const parsed = JSON.parse(response.payload)
  return {
    statusCode: response.statusCode,
    body: parsed.value || parsed
  }
}
