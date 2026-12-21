import { vi } from 'vitest'
import {
  findMarineLicence,
  insertMarineLicence
} from '../../../../../tests/test-helpers.js'
import { addConsultationRequest } from './add-consultation-request.js'
import { sendConsultationRequestEmail } from './send-consultation-request-email.js'
import { publishMarineLicenceToPublicRegister } from '../publish-public-register-event.js'
import { getClosingDate } from '../consultations.js'
import {
  mockMasApplicationReference,
  mockMasConsultationRequestSqsMessage
} from './test-fixtures.js'

vi.mock('./send-consultation-request-email.js', () => ({
  sendConsultationRequestEmail: vi.fn()
}))

vi.mock('../publish-public-register-event.js', () => ({
  publishMarineLicenceToPublicRegister: vi.fn()
}))

describe('addConsultationRequest - integration tests', () => {
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
  const body = JSON.parse(mockMasConsultationRequestSqsMessage.Body)

  const message = { body, id: mockMasConsultationRequestSqsMessage.MessageId }

  beforeEach(() => {
    vi.mocked(sendConsultationRequestEmail).mockResolvedValue(true)
  })

  it('a redelivered message adds the request and emails consultees only once', async () => {
    const { _id } = await insertMarineLicence({
      applicationReference: mockMasApplicationReference
    })

    await addConsultationRequest(global.mockMongo, logger, message)
    await addConsultationRequest(global.mockMongo, logger, message)

    const { consultationRequests } = await findMarineLicence(_id)
    expect(consultationRequests).toHaveLength(1)
    expect(sendConsultationRequestEmail).toHaveBeenCalledTimes(
      body.consultees.length
    )
  })

  it('sets publicRegisterSubmitted and publishes when nothing is withheld', async () => {
    const { _id } = await insertMarineLicence({
      applicationReference: mockMasApplicationReference,
      publicRegister: { withholdConsent: 'no', withholdReason: null },
      publicRegisterSubmitted: false
    })

    await addConsultationRequest(global.mockMongo, logger, message)

    const { publicRegisterSubmitted } = await findMarineLicence(_id)
    expect(publicRegisterSubmitted).toBe(true)
    expect(publishMarineLicenceToPublicRegister).toHaveBeenCalledTimes(1)
  })

  it('does not set publicRegisterSubmitted or publish when the applicant asked to withhold information', async () => {
    const { _id } = await insertMarineLicence({
      applicationReference: mockMasApplicationReference,
      publicRegister: { withholdConsent: 'yes', withholdReason: null },
      publicRegisterSubmitted: false
    })

    await addConsultationRequest(global.mockMongo, logger, message)

    const { publicRegisterSubmitted } = await findMarineLicence(_id)
    expect(publicRegisterSubmitted).toBe(false)
    expect(publishMarineLicenceToPublicRegister).not.toHaveBeenCalled()
  })

  it('publishes to the public register once, with the consultation that started it', async () => {
    const { _id } = await insertMarineLicence({
      applicationReference: mockMasApplicationReference,
      publicRegister: { withholdConsent: 'no', withholdReason: null }
    })

    await addConsultationRequest(global.mockMongo, logger, message)
    await addConsultationRequest(global.mockMongo, logger, message)
    await addConsultationRequest(global.mockMongo, logger, {
      body,
      id: 'a-later-consultation-request'
    })

    expect(publishMarineLicenceToPublicRegister).toHaveBeenCalledTimes(1)
    expect(publishMarineLicenceToPublicRegister).toHaveBeenCalledWith({
      logger,
      marineLicence: expect.objectContaining({ _id }),
      consultationClosingDate: getClosingDate(
        body.consultationStartDate,
        body.daysToRespondForConsultees
      ),
      publishedAt: expect.any(Date)
    })
  })

  it('a redelivery after a failed email retries', async () => {
    const { _id } = await insertMarineLicence({
      applicationReference: mockMasApplicationReference
    })
    vi.mocked(sendConsultationRequestEmail).mockRejectedValueOnce(
      new Error('Dynamics is down')
    )

    await expect(
      addConsultationRequest(global.mockMongo, logger, message)
    ).rejects.toThrow()
    const afterFailure = await findMarineLicence(_id)
    expect(
      afterFailure.consultationRequests[0].consultees[0]
    ).not.toHaveProperty('emailSent')

    await addConsultationRequest(global.mockMongo, logger, message)

    const { consultationRequests } = await findMarineLicence(_id)
    expect(consultationRequests).toHaveLength(1)
    expect(consultationRequests[0].consultees[0].emailSent).toBe(true)
    expect(sendConsultationRequestEmail).toHaveBeenCalledTimes(2)
  })

  it('a redelivery after a partial failure emails only the consultee that failed', async () => {
    const failingOrganisationId = 'd2c3d4e5-f6a7-8901-bcde-f12345678901'
    const twoConsulteeBody = {
      ...body,
      consultees: [
        ...body.consultees,
        { ...body.consultees[0], organisationId: failingOrganisationId }
      ]
    }
    const { _id } = await insertMarineLicence({
      applicationReference: mockMasApplicationReference
    })
    vi.mocked(sendConsultationRequestEmail)
      .mockResolvedValueOnce(true)
      .mockRejectedValueOnce(new Error('Notify is down'))
    const emailSentFlags = async () =>
      (await findMarineLicence(_id)).consultationRequests[0].consultees.map(
        ({ emailSent }) => emailSent
      )

    await expect(
      addConsultationRequest(global.mockMongo, logger, {
        ...message,
        body: twoConsulteeBody
      })
    ).rejects.toThrow()
    expect(await emailSentFlags()).toEqual([true, undefined])

    await addConsultationRequest(global.mockMongo, logger, {
      ...message,
      body: twoConsulteeBody
    })
    expect(await emailSentFlags()).toEqual([true, true])
    expect(sendConsultationRequestEmail).toHaveBeenCalledTimes(3)
    expect(sendConsultationRequestEmail).toHaveBeenLastCalledWith(
      expect.objectContaining({ consulteeId: failingOrganisationId })
    )
  })
})
