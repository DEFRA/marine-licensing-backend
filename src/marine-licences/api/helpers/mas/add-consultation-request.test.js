import { vi } from 'vitest'
import {
  mockMasConsultationRequestMessageBody,
  mockMasConsultationRequestSqsMessage
} from './test-fixtures.js'
import { MAS_CONSULTATION_STATUS } from '../../../constants/marine-licence.js'
import { addConsultationRequest } from './add-consultation-request.js'
import { sendConsultationRequestEmail } from './send-consultation-request-email.js'

vi.mock('./send-consultation-request-email.js', () => ({
  sendConsultationRequestEmail: vi.fn()
}))
import { MAS_EVENT_ACTION } from '../../../constants/marine-licence.js'

describe('addConsultationRequest', async () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.clearAllMocks()
  })

  const body = JSON.parse(mockMasConsultationRequestSqsMessage.Body)
  const mockLicenceId = '507f1f77bcf86cd799439011'
  const buildMockLicence = (overrides = {}) => ({
    _id: mockLicenceId,
    consultationRequests: [
      {
        sourceMessageId: mockMasConsultationRequestSqsMessage.MessageId,
        consultationStartDate: body.consultationStartDate,
        consultees: body.consultees
      }
    ],
    ...overrides
  })
  const mockFindOneAndUpdate = vi.fn().mockResolvedValue(buildMockLicence())
  const mockCollection = {
    findOneAndUpdate: mockFindOneAndUpdate,
    findOne: vi.fn().mockResolvedValue(null)
  }

  const mockDb = {
    collection: vi.fn().mockReturnValue(mockCollection)
  }

  const buildServer = () => ({
    db: mockDb,
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
  })

  const storedRequest = () =>
    mockFindOneAndUpdate.mock.calls[0][1].$push.consultationRequests

  it('should update marine licence with new consultee request', async () => {
    const { mockMongo } = global

    vi.spyOn(mockMongo, 'collection').mockImplementation(mockDb.collection)
    const server = buildServer()
    const expectedConsultationRequest = {
      sourceMessageId: mockMasConsultationRequestSqsMessage.MessageId,
      consultationStartDate:
        mockMasConsultationRequestMessageBody.consultationStartDate,
      daysToRespondForConsultees: 21,
      consultees: [
        {
          ...mockMasConsultationRequestMessageBody.consultees[0],
          consultationStatus: MAS_CONSULTATION_STATUS.NO_RESPONSE_NEEDED
        }
      ]
    }

    await addConsultationRequest(server.db, server.logger, {
      body,
      id: mockMasConsultationRequestSqsMessage.MessageId
    })

    expect(mockDb.collection).toHaveBeenCalledWith('marine-licences')
    expect(mockFindOneAndUpdate).toHaveBeenCalledWith(
      {
        applicationReference: body.applicationReference,
        'consultationRequests.sourceMessageId': {
          $ne: mockMasConsultationRequestSqsMessage.MessageId
        }
      },
      {
        $push: { consultationRequests: expectedConsultationRequest },
        $set: {
          publicRegisterSubmitted: true,
          updatedAt: new Date(),
          updatedBy: mockMasConsultationRequestSqsMessage.MessageId
        }
      },
      { returnDocument: 'after' }
    )
    expect(server.logger.warn).not.toHaveBeenCalled()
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

    expect(storedRequest().consultees).toEqual([
      { ...consultee, consultationStatus: 'RESPONSE_NEEDED' }
    ])
  })

  it('should send a consultation request email to each consultee', async () => {
    const server = buildServer()
    const marinePlanAreas = ['North East Inshore']
    mockFindOneAndUpdate.mockResolvedValueOnce(
      buildMockLicence({ projectName: 'Test project', marinePlanAreas })
    )
    const [consultee] = mockMasConsultationRequestMessageBody.consultees

    await addConsultationRequest(server.db, server.logger, {
      body,
      id: mockMasConsultationRequestSqsMessage.MessageId
    })

    expect(sendConsultationRequestEmail).toHaveBeenCalledTimes(1)
    expect(sendConsultationRequestEmail).toHaveBeenCalledWith({
      db: server.db,
      logger: server.logger,
      consultationType: consultee.consultationType,
      consulteeId: consultee.organisationId,
      marineLicenceId: mockLicenceId,
      applicationReference: body.applicationReference,
      projectName: 'Test project',
      marinePlanAreas,
      consultationStartDate: body.consultationStartDate,
      daysToRespondForConsultees: body.daysToRespondForConsultees
    })
  })

  it('should store an unexpected whole number of days and log a warning', async () => {
    const server = buildServer()

    await addConsultationRequest(server.db, server.logger, {
      body: { ...body, daysToRespondForConsultees: 30 },
      id: mockMasConsultationRequestSqsMessage.MessageId
    })

    expect(storedRequest().daysToRespondForConsultees).toBe(30)
    expect(server.logger.warn).toHaveBeenCalledWith(
      {
        event: {
          action: MAS_EVENT_ACTION.CONSULTATION_DURATION_UNEXPECTED,
          outcome: 'success',
          reference: body.applicationReference,
          reason: 'unexpected duration'
        }
      },
      `Consultation request for applicationReference ${body.applicationReference} has an unexpected duration of 30 days`
    )
  })

  it.each([undefined, null, 0, 14.5, '14'])(
    'should not store daysToRespondForConsultees of %s and should log a warning',
    async (daysToRespondForConsultees) => {
      const server = buildServer()

      await addConsultationRequest(server.db, server.logger, {
        body: { ...body, daysToRespondForConsultees },
        id: mockMasConsultationRequestSqsMessage.MessageId
      })

      expect(storedRequest()).not.toHaveProperty('daysToRespondForConsultees')
      expect(server.logger.warn).toHaveBeenCalledWith(
        {
          event: {
            action: MAS_EVENT_ACTION.CONSULTATION_DURATION_UNEXPECTED,
            outcome: 'failure',
            reference: body.applicationReference,
            reason: 'missing or invalid duration'
          }
        },
        `Consultation request for applicationReference ${body.applicationReference} has a missing or invalid duration: ${JSON.stringify(daysToRespondForConsultees)}`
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
    expect(sendConsultationRequestEmail).not.toHaveBeenCalled()
  })

  it('should log and rethrow so the queue retries when a consultee email fails', async () => {
    const server = buildServer()
    vi.mocked(sendConsultationRequestEmail).mockRejectedValueOnce(
      new Error('Dynamics is down')
    )
    const [consultee] = mockMasConsultationRequestMessageBody.consultees

    await expect(
      addConsultationRequest(server.db, server.logger, {
        body,
        id: mockMasConsultationRequestSqsMessage.MessageId
      })
    ).rejects.toThrow(
      `Failed to send 1 of 1 consultation request emails for applicationReference ${body.applicationReference}; the queue will retry`
    )

    expect(server.logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.anything() }),
      `Failed to send consultation request email to consultee ${consultee.organisationId} for applicationReference ${body.applicationReference}`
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
