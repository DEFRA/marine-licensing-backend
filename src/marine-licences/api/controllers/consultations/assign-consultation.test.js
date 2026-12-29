import { vi } from 'vitest'
import { ObjectId } from 'mongodb'
import { randomUUID } from 'node:crypto'
import { assignConsultationController } from './assign-consultation.js'

describe('PATCH /marine-licence/assign-consultation', () => {
  test('should return an error message if the database operation fails', async () => {
    const { mockMongo, mockHandler } = global
    const relationshipId = randomUUID()
    const contactId = randomUUID()
    const auth = {
      credentials: { contactId },
      artifacts: {
        decoded: {
          relationships: [
            `${relationshipId}:${randomUUID()}:Consultee Org:0:Employee:0`
          ],
          roles: [`${relationshipId}:Consultee:3`],
          currentRelationshipId: relationshipId
        }
      }
    }
    vi.spyOn(mockMongo, 'collection').mockImplementation(function () {
      return {
        countDocuments: vi.fn().mockRejectedValue(new Error('Database failed'))
      }
    })

    await expect(
      assignConsultationController.handler(
        {
          db: mockMongo,
          payload: { ids: [new ObjectId().toHexString()], user: contactId },
          auth
        },
        mockHandler
      )
    ).rejects.toThrow('Error assigning consultation: Database failed')
  })
})
