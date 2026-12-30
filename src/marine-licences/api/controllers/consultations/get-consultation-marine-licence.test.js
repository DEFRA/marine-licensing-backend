import { ObjectId } from 'mongodb'
import { randomUUID } from 'node:crypto'
import { getConsultationMarineLicenceController } from './get-consultation-marine-licence.js'

describe('getConsultationMarineLicenceController', () => {
  test('rejects a user without an approved Consultee role', async () => {
    const relationshipId = randomUUID()
    const auth = {
      credentials: { contactId: randomUUID() },
      artifacts: {
        decoded: {
          relationships: [
            `${relationshipId}:${randomUUID()}:Consultee Org:0:Employee:0`
          ],
          roles: [`${relationshipId}:Reader:3`],
          currentRelationshipId: relationshipId
        }
      }
    }

    await expect(
      getConsultationMarineLicenceController.handler(
        {
          db: global.mockMongo,
          auth,
          params: { id: new ObjectId().toHexString() }
        },
        global.mockHandler
      )
    ).rejects.toMatchObject({ output: { statusCode: 403 } })
  })
})
