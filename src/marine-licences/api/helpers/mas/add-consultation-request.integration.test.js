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

  const add = () =>
    addConsultationRequest(global.mockMongo, logger, {
      body,
      id: mockMasConsultationRequestSqsMessage.MessageId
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
})
