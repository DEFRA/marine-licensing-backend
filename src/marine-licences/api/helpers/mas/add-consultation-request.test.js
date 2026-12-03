import { vi } from 'vitest'
import {
  mockMasConsultationRequestMessageBody,
  mockMasConsultationRequestSqsMessage
} from './test-fixtures.js'
import { addConsultationRequest } from './add-consultation-request.js'
import { MAS_EVENT_ACTION } from '../../../constants/marine-licence.js'

describe('addConsultationRequest', async () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.clearAllMocks()
  })

  const mockLicenceId = '507f1f77bcf86cd799439011'
  const mockFindOneAndUpdate = vi.fn().mockResolvedValue({ _id: mockLicenceId })
  const mockCollection = {
    findOneAndUpdate: mockFindOneAndUpdate
  }

  const mockDb = {
    collection: vi.fn().mockReturnValue(mockCollection)
  }

  const buildServer = () => ({
    db: mockDb,
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
  })

  const body = JSON.parse(mockMasConsultationRequestSqsMessage.Body)

  const storedRequest = () =>
    mockFindOneAndUpdate.mock.calls[0][1].$addToSet.consultationRequests

  it('should update marine licence with new consultee request', async () => {
    const { mockMongo } = global

    vi.spyOn(mockMongo, 'collection').mockImplementation(mockDb.collection)
    const server = buildServer()

    await addConsultationRequest(server.db, server.logger, {
      body,
      id: mockMasConsultationRequestSqsMessage.MessageId
    })

    expect(mockDb.collection).toHaveBeenCalledWith('marine-licences')
    expect(mockFindOneAndUpdate).toHaveBeenCalledWith(
      {
        applicationReference: body.applicationReference
      },
      {
        $addToSet: {
          consultationRequests: {
            consultationStartDate:
              mockMasConsultationRequestMessageBody.consultationStartDate,
            duration: 14,
            consultees: [
              {
                ...mockMasConsultationRequestMessageBody.consultees[0],
                consultationStatus: 'NO_RESPONSE_NEEDED'
              }
            ]
          }
        },
        $set: {
          updatedAt: new Date(),
          updatedBy: mockMasConsultationRequestSqsMessage.MessageId
        }
      },
      { returnDocument: 'after' }
    )
  })

  it('should set RESPONSE_NEEDED for any consultation type other than APPLICATION_NOTIFICATION', async () => {
    const server = buildServer()
    const consultee = {
      organisationId: 'org-1',
      consultationType: 'REQUEST_FOR_ADVICE'
    }

    await addConsultationRequest(server.db, server.logger, {
      body: { ...body, consultees: [consultee] },
      id: mockMasConsultationRequestSqsMessage.MessageId
    })

    expect(
      mockFindOneAndUpdate.mock.calls[0][1].$addToSet.consultationRequests
        .consultees
    ).toEqual([{ ...consultee, consultationStatus: 'RESPONSE_NEEDED' }])
  })

  it.each([14, 21, 28])(
    'should store a duration of %s days without a warning',
    async (duration) => {
      const server = buildServer()

      await addConsultationRequest(server.db, server.logger, {
        body: { ...body, duration },
        id: mockMasConsultationRequestSqsMessage.MessageId
      })

      expect(storedRequest().duration).toBe(duration)
      expect(server.logger.warn).not.toHaveBeenCalled()
    }
  )

  it('should store an unexpected whole number of days and log a warning', async () => {
    const server = buildServer()

    await addConsultationRequest(server.db, server.logger, {
      body: { ...body, duration: 30 },
      id: mockMasConsultationRequestSqsMessage.MessageId
    })

    expect(storedRequest().duration).toBe(30)
    expect(server.logger.warn).toHaveBeenCalledWith(
      {
        event: {
          action: MAS_EVENT_ACTION.CONSULTATION_DURATION_INVALID,
          outcome: 'success',
          reference: body.applicationReference,
          reason: 'unexpected duration'
        }
      },
      `Consultation request for applicationReference ${body.applicationReference} has an unexpected duration of 30 days`
    )
  })

  it.each([undefined, null, 0, -14, 14.5, '14', '14 days'])(
    'should not store a duration of %s and should log a warning',
    async (duration) => {
      const server = buildServer()

      await addConsultationRequest(server.db, server.logger, {
        body: { ...body, duration },
        id: mockMasConsultationRequestSqsMessage.MessageId
      })

      expect(storedRequest()).not.toHaveProperty('duration')
      expect(server.logger.warn).toHaveBeenCalledWith(
        {
          event: {
            action: MAS_EVENT_ACTION.CONSULTATION_DURATION_INVALID,
            outcome: 'failure',
            reference: body.applicationReference,
            reason: 'missing or invalid duration'
          }
        },
        `Consultation request for applicationReference ${body.applicationReference} has a missing or invalid duration: ${JSON.stringify(duration)}`
      )
    }
  )

  it('should correctly log when no results are found', async () => {
    const { mockMongo } = global

    vi.spyOn(mockMongo, 'collection').mockImplementation(mockDb.collection)
    const server = buildServer()

    mockFindOneAndUpdate.mockResolvedValueOnce(null)

    await addConsultationRequest(server.db, server.logger, {
      body,
      id: mockMasConsultationRequestSqsMessage.MessageId
    })

    expect(server.logger.warn).toHaveBeenCalledWith(
      {
        event: {
          action: 'mas:job-stale',
          outcome: 'success',
          reference: mockMasConsultationRequestMessageBody.applicationReference
        }
      },
      `No marine licence found for applicationReference ${body.applicationReference}`
    )
  })

  it('should log and rethrow when the database operation fails', async () => {
    const { mockMongo } = global

    vi.spyOn(mockMongo, 'collection').mockImplementation(mockDb.collection)
    const server = buildServer()

    const dbError = new Error('connection lost')
    mockFindOneAndUpdate.mockRejectedValueOnce(dbError)

    await expect(
      addConsultationRequest(server.db, server.logger, {
        body,
        id: mockMasConsultationRequestSqsMessage.MessageId
      })
    ).rejects.toThrow(dbError)

    expect(server.logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.anything() }),
      `Failed to add consultation request for applicationReference ${body.applicationReference}; the queue will retry`
    )
    expect(server.logger.warn).not.toHaveBeenCalled()
  })
})
