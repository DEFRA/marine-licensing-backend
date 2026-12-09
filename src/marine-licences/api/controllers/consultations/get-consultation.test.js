import { vi } from 'vitest'
import { ObjectId } from 'mongodb'
import { randomUUID } from 'node:crypto'
import { getConsultationController } from './get-consultation.js'
import {
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_STATUS
} from '../../../constants/marine-licence.js'

describe('getConsultationController', () => {
  const relationshipId = randomUUID()
  const consulteeOrgId = randomUUID()

  const auth = {
    credentials: { contactId: randomUUID() },
    artifacts: {
      decoded: {
        relationships: [
          `${relationshipId}:${consulteeOrgId}:Consultee Org:0:Employee:0`
        ],
        roles: [`${relationshipId}:Consultee:3`],
        currentRelationshipId: relationshipId
      }
    }
  }

  const consultee = {
    organisationId: consulteeOrgId,
    consultationType: MAS_CONSULTATION_APPLICATION_TYPES.REQUEST_FOR_ADVICE,
    consultationStatus: MAS_CONSULTATION_STATUS.RESPONSE_NEEDED
  }

  test('returns the latest round when the organisation is consulted in two rounds', async () => {
    const { mockMongo, mockHandler } = global
    const _id = new ObjectId()
    vi.spyOn(mockMongo, 'collection').mockImplementation(function () {
      return {
        find: vi.fn().mockReturnValue({
          toArray: vi.fn().mockResolvedValue([
            {
              _id,
              applicationReference: 'MLA/2026/00001',
              consultationRequests: [
                {
                  consultationStartDate: '2026-03-01T00:00:00.000Z',
                  consultees: [consultee]
                },
                {
                  consultationStartDate: '2026-06-01T00:00:00.000Z',
                  consultees: [consultee]
                }
              ]
            }
          ])
        })
      }
    })

    await getConsultationController.handler(
      { db: mockMongo, auth, params: { id: _id.toHexString() } },
      mockHandler
    )

    expect(mockHandler.code).toHaveBeenCalledWith(200)
    expect(
      mockHandler.response.mock.calls[0][0].value.consultation
        .consultationStartDate
    ).toBe('2026-06-01T00:00:00.000Z')
  })
})
