import { vi } from 'vitest'
import {
  findMarineLicence,
  insertMarineLicence
} from '../../../../../tests/test-helpers.js'
import { addConsultationRequest } from './add-consultation-request.js'
import { sendConsultationRequestEmail } from './send-consultation-request-email.js'
import {
  mockMasApplicationReference,
  mockMasConsultationRequestSqsMessage
} from './test-fixtures.js'

vi.mock('./send-consultation-request-email.js', () => ({
  sendConsultationRequestEmail: vi.fn()
}))

describe('addConsultationRequest - integration tests', () => {
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
  const body = JSON.parse(mockMasConsultationRequestSqsMessage.Body)

  const add = (
    messageBody = body,
    id = mockMasConsultationRequestSqsMessage.MessageId
  ) =>
    addConsultationRequest(global.mockMongo, logger, { body: messageBody, id })

  beforeEach(() => {
    vi.mocked(sendConsultationRequestEmail).mockResolvedValue(true)
  })

  it('a redelivered message adds the request and emails consultees only once', async () => {
    const { _id } = await insertMarineLicence({
      applicationReference: mockMasApplicationReference
    })

    await add()
    await add()

    const { consultationRequests } = await findMarineLicence(_id)
    expect(consultationRequests).toHaveLength(1)
    expect(sendConsultationRequestEmail).toHaveBeenCalledTimes(
      body.consultees.length
    )
  })

  it.each([
    ['nothing is withheld', 'no', true],
    ['the applicant asked to withhold information', 'yes', false]
  ])(
    'publicRegisterSubmitted when %s',
    async (_, withholdConsent, expected) => {
      const { _id } = await insertMarineLicence({
        applicationReference: mockMasApplicationReference,
        publicRegister: { withholdConsent, withholdReason: null },
        publicRegisterSubmitted: false
      })

      await add()

      const { publicRegisterSubmitted } = await findMarineLicence(_id)
      expect(publicRegisterSubmitted).toBe(expected)
    }
  )

  it('a redelivery after a failed email retries', async () => {
    const { _id } = await insertMarineLicence({
      applicationReference: mockMasApplicationReference
    })
    vi.mocked(sendConsultationRequestEmail).mockRejectedValueOnce(
      new Error('Dynamics is down')
    )

    await expect(add()).rejects.toThrow()
    const afterFailure = await findMarineLicence(_id)
    expect(
      afterFailure.consultationRequests[0].consultees[0]
    ).not.toHaveProperty('emailSent')

    await add()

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

    await expect(add(twoConsulteeBody)).rejects.toThrow()
    expect(await emailSentFlags()).toEqual([true, undefined])

    await add(twoConsulteeBody)
    expect(await emailSentFlags()).toEqual([true, true])
    expect(sendConsultationRequestEmail).toHaveBeenCalledTimes(3)
    expect(sendConsultationRequestEmail).toHaveBeenLastCalledWith(
      expect.objectContaining({ consulteeId: failingOrganisationId })
    )
  })
})
