import { setupTestServer } from '../../../../../tests/test-server.js'
import { makePatchRequest } from '../../../../../tests/server-requests.js'
import {
  findMarineLicence,
  insertMarineLicence
} from '../../../../../tests/test-helpers.js'
import { ObjectId } from 'mongodb'
import { randomUUID } from 'node:crypto'
import { MAS_CONSULTATION_STATUS } from '../../../constants/marine-licence.js'

describe('PATCH /marine-licence/assign-consultation - integration tests', async () => {
  const getServer = await setupTestServer()
  const contactId = randomUUID()
  const relationshipId = randomUUID()
  const consulteeOrgId = randomUUID()
  const otherOrgId = randomUUID()
  const marineLicenceId = new ObjectId()

  const consultee = (organisationId) => ({
    organisationId,
    consultationType: 'REQUEST_FOR_ADVICE',
    consultationStatus: MAS_CONSULTATION_STATUS.RESPONSE_NEEDED
  })

  const assignConsultation = ({
    user = contactId,
    roles = [`${relationshipId}:Consultee:3`]
  } = {}) =>
    makePatchRequest({
      server: getServer(),
      url: '/marine-licence/assign-consultation',
      contactId,
      payload: { id: marineLicenceId.toString(), user },
      relationships: [
        `${relationshipId}:${consulteeOrgId}:Consultee Org:0:Employee:0`
      ],
      roles,
      currentRelationshipId: relationshipId
    })

  test('assigns the consultee for the users organisation only', async () => {
    await insertMarineLicence({
      _id: marineLicenceId,
      consultationRequests: [
        {
          consultationStartDate: '2026-06-01T00:00:00.000Z',
          consultees: [consultee(otherOrgId), consultee(consulteeOrgId)]
        }
      ]
    })

    const { statusCode, body } = await assignConsultation()

    expect(statusCode).toBe(200)
    expect(body).toEqual({ message: 'success' })

    const updated = await findMarineLicence(marineLicenceId)
    expect(updated.consultationRequests[0].consultees).toEqual([
      consultee(otherOrgId),
      { ...consultee(consulteeOrgId), assignedTo: contactId }
    ])
    expect(updated.updatedBy).toBe(contactId)
  })

  test('returns 403 when assigning to another user', async () => {
    const { statusCode, body } = await assignConsultation({
      user: randomUUID()
    })

    expect(statusCode).toBe(403)
    expect(body.message).toBe('Not authorised to assign consultation to user')
  })

  test('returns 403 when the user does not have the Consultee role', async () => {
    const { statusCode } = await assignConsultation({ roles: [] })

    expect(statusCode).toBe(403)
  })

  test('returns 404 when the organisation is not a consultee', async () => {
    await insertMarineLicence({
      _id: marineLicenceId,
      consultationRequests: [
        {
          consultationStartDate: '2026-06-01T00:00:00.000Z',
          consultees: [consultee(otherOrgId)]
        }
      ]
    })

    const { statusCode } = await assignConsultation()

    expect(statusCode).toBe(404)
  })
})
