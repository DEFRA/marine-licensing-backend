import { vi } from 'vitest'
import Wreck from '@hapi/wreck'
import { config } from '../../../../config.js'
import { sendEmail } from '../../../../shared/helpers/email.js'
import { getDynamicsAccessToken } from '../../../../shared/common/helpers/dynamics/get-access-token.js'
import { MAS_CONSULTATION_APPLICATION_TYPES } from '../../../constants/marine-licence.js'
import { sendConsultationRequestEmail } from './send-application-notice-email.js'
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
        accountDetails: {
          apiUrl: 'https://dynamics.test/accounts({{accountsId}})'
        }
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
      type: 'contactDetails'
    })
    expect(wreckGetSpy).toHaveBeenCalledWith(
      `https://dynamics.test/accounts(${mockMasConsulteeOrganisationId})`,
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: `Bearer ${accessToken}`
        })
      })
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

  it('sends an empty marinePlanAreas when the licence has none', async () => {
    setupMocks()

    await send({ marinePlanAreas: undefined })

    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        personalisation: expect.objectContaining({ marinePlanAreas: '' })
      })
    )
  })

  it('defaults the closingDate to 14 days after the start date', async () => {
    setupMocks()

    await send({ daysToRespondForConsultees: undefined })

    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        personalisation: expect.objectContaining({
          closingDate: '6 October 2026'
        })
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
})
