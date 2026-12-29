import { vi } from 'vitest'
import Wreck from '@hapi/wreck'
import { config } from '../../../../config.js'
import { sendEmail } from '../../../../shared/helpers/email.js'
import { getDynamicsAccessToken } from '../../../../shared/common/helpers/dynamics/get-access-token.js'
import { MAS_CONSULTATION_APPLICATION_TYPES } from '../../../constants/marine-licence.js'
import { sendConsultationRequestEmail } from './send-consultation-request-email.js'
import {
  mockMasApplicationReference,
  mockMasConsulteeOrganisationId,
  mockMasUserEmail,
  mockMasUserName
} from './test-fixtures.js'

vi.mock('../../../../config.js')
vi.mock('../../../../shared/helpers/email.js', () => ({
  sendEmail: vi.fn()
}))
vi.mock('../../../../shared/common/helpers/dynamics/get-access-token.js')

const projectName = 'Test project'
const marineLicenceId = '6af488a086d0d0ffbf19d2c4'
const accessToken = 'access-token'

const mockInsertOne = vi.fn()
const mockDb = {
  collection: vi.fn().mockReturnValue({ insertOne: mockInsertOne })
}
const mockLogger = { warn: vi.fn() }

const templateIds = {
  notifyApplicationNotification: 'application-notification-template-id',
  notifyRequestForAdvice: 'request-for-advice-template-id'
}

const setupMocks = ({ isDynamicsEnabled = true } = {}) => {
  config.get.mockImplementation((key) => {
    if (key === 'notify') {
      return { marineLicence: templateIds }
    }
    if (key === 'dynamics') {
      return {
        isDynamicsEnabled,
        contactDetails: { baseUrl: 'https://dynamics.test' }
      }
    }
    if (key === 'frontEndBaseUrl') {
      return 'http://localhost:3000'
    }
    return {}
  })
  vi.mocked(getDynamicsAccessToken).mockResolvedValue(accessToken)
  vi.mocked(sendEmail).mockResolvedValue({ status: 'success' })
  return vi.spyOn(Wreck, 'get').mockResolvedValue({
    payload: { name: mockMasUserName, emailaddress1: mockMasUserEmail }
  })
}

const send = (overrides = {}) =>
  sendConsultationRequestEmail({
    db: mockDb,
    logger: mockLogger,
    applicationReference: mockMasApplicationReference,
    projectName,
    consultationType: MAS_CONSULTATION_APPLICATION_TYPES.REQUEST_FOR_ADVICE,
    consulteeId: mockMasConsulteeOrganisationId,
    marineLicenceId,
    consultationStartDate: '2026-09-22T11:14:35.102Z',
    daysToRespondForConsultees: 21,
    marinePlanAreas: [
      'North East Inshore',
      'North East Offshore',
      'South Inshore'
    ],
    ...overrides
  })

describe('sendConsultationRequestEmail', () => {
  it('looks up the consultee account in Dynamics by organisation id', async () => {
    const wreckGetSpy = setupMocks()

    await send()

    expect(getDynamicsAccessToken).toHaveBeenCalledWith({
      type: 'contactDetails',
      timeoutMs: expect.any(Number)
    })
    expect(wreckGetSpy).toHaveBeenCalledWith(
      `https://dynamics.test/accounts(${mockMasConsulteeOrganisationId})?$select=name,emailaddress1`,
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: `Bearer ${accessToken}`
        }),
        timeout: expect.any(Number)
      })
    )
  })

  it('calculates the closing date from the London date during BST', async () => {
    setupMocks()

    await send({ consultationStartDate: '2026-06-22T23:30:00.000Z' })

    expect(sendEmail.mock.calls[0][0].personalisation.closingDate).toBe(
      '14 July 2026'
    )
  })

  test.each([
    [
      MAS_CONSULTATION_APPLICATION_TYPES.REQUEST_FOR_ADVICE,
      templateIds.notifyRequestForAdvice
    ],
    [
      MAS_CONSULTATION_APPLICATION_TYPES.APPLICATION_NOTIFICATION,
      templateIds.notifyApplicationNotification
    ]
  ])(
    'sends a %s email to the account email address',
    async (consultationType, templateId) => {
      setupMocks()

      await send({ consultationType })

      expect(sendEmail).toHaveBeenCalledWith({
        templateId,
        userEmail: mockMasUserEmail,
        personalisation: {
          name: mockMasUserName,
          applicationReference: mockMasApplicationReference,
          projectName,
          marinePlanAreas:
            'North East Inshore, North East Offshore and South Inshore',
          closingDate: '13 October 2026',
          signinLink: `http://localhost:3000/marine-licence/consultation-details/${marineLicenceId}`
        },
        applicationReference: mockMasApplicationReference,
        projectType: 'marine-licence'
      })
    }
  )

  it('records the send result in the email queue and returns true', async () => {
    setupMocks()

    await expect(send()).resolves.toBe(true)

    expect(mockDb.collection).toHaveBeenCalledWith('email-queue')
    expect(mockInsertOne).toHaveBeenCalledWith({
      applicationReferenceNumber: mockMasApplicationReference,
      status: 'success'
    })
  })

  it('warns and sends nothing when the account has no email address', async () => {
    setupMocks().mockResolvedValue({ payload: { name: mockMasUserName } })

    await send()

    expect(sendEmail).not.toHaveBeenCalled()
    expect(mockInsertOne).not.toHaveBeenCalled()
    expect(mockLogger.warn).toHaveBeenCalledWith(
      `Skipping consultation request email for ${mockMasApplicationReference}: no email address on Dynamics account ${mockMasConsulteeOrganisationId}`
    )
  })

  test.each([
    `${mockMasConsulteeOrganisationId})?$select=emailaddress1`,
    "$'",
    'not-a-guid',
    undefined
  ])(
    'warns and calls neither Dynamics nor Notify when the consultee ID is %s',
    async (consulteeId) => {
      const wreckGetSpy = setupMocks()

      await expect(send({ consulteeId })).resolves.toBe(false)

      expect(getDynamicsAccessToken).not.toHaveBeenCalled()
      expect(wreckGetSpy).not.toHaveBeenCalled()
      expect(sendEmail).not.toHaveBeenCalled()
      expect(mockLogger.warn).toHaveBeenCalledWith(
        `Skipping consultation request email for ${mockMasApplicationReference}: invalid consultee ID ${consulteeId}`
      )
    }
  )

  it('sends an empty marinePlanAreas when the licence has none', async () => {
    setupMocks()

    await send({ marinePlanAreas: undefined })

    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        personalisation: expect.objectContaining({ marinePlanAreas: '' })
      })
    )
  })

  it('sends nothing when Dynamics is disabled', async () => {
    const wreckGetSpy = setupMocks({ isDynamicsEnabled: false })

    await send()

    expect(wreckGetSpy).not.toHaveBeenCalled()
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('throws when the Dynamics account lookup fails', async () => {
    setupMocks().mockRejectedValue(new Error('Dynamics is down'))

    await expect(send()).rejects.toThrow('Dynamics is down')
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('records the failure in the email queue and throws when Notify fails', async () => {
    setupMocks()
    vi.mocked(sendEmail).mockResolvedValue({ status: 'error' })

    await expect(send()).rejects.toThrow(
      `Notify failed to send consultation request email to consultee ${mockMasConsulteeOrganisationId}`
    )
    expect(mockInsertOne).toHaveBeenCalledWith({
      applicationReferenceNumber: mockMasApplicationReference,
      status: 'error'
    })
  })
})
