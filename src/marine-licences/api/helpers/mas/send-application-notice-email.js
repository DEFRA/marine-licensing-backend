import Wreck from '@hapi/wreck'
import { addDays, format } from 'date-fns'
import { config } from '../../../../config.js'
import { sendEmail } from '../../../../shared/helpers/email.js'
import { createLogger } from '../../../../shared/common/helpers/logging/logger.js'
import { getDynamicsAccessToken } from '../../../../shared/common/helpers/dynamics/get-access-token.js'
import { dynamicsHeaders } from '../../../../shared/common/helpers/dynamics/get-contact-details.js'
import { MAS_CONSULTATION_APPLICATION_TYPES } from '../../../constants/marine-licence.js'

const listFormat = new Intl.ListFormat('en-GB', { type: 'conjunction' })

const DEFAULT_CONSULTATION_DURATION_DAYS = 14

const formatClosingDate = (consultationStartDate, duration) =>
  consultationStartDate && Number.isInteger(duration)
    ? format(addDays(new Date(consultationStartDate), duration), 'd MMMM yyyy')
    : ''

const getConsulteeAccount = async (consulteeId) => {
  const {
    accountDetails: { apiUrl },
    isDynamicsEnabled
  } = config.get('dynamics')

  if (!isDynamicsEnabled) {
    return null
  }

  const accessToken = await getDynamicsAccessToken({ type: 'contactDetails' })
  const { payload } = await Wreck.get(
    apiUrl.replace('{{accountsId}}', consulteeId),
    { headers: dynamicsHeaders(accessToken), json: 'force' }
  )

  return payload
}

export const sendConsultationRequestEmail = async ({
  applicationReference,
  projectName,
  consultationType,
  consulteeId,
  marineLicenceId,
  consultationStartDate,
  daysToRespondForConsultees = DEFAULT_CONSULTATION_DURATION_DAYS,
  marinePlanAreas = []
}) => {
  const { marineLicence } = config.get('notify')
  const frontEndBaseUrl = config.get('frontEndBaseUrl')

  const signinLink = `${frontEndBaseUrl}/marine-licence/consultation-details/${marineLicenceId}`

  const templateId =
    consultationType ===
    MAS_CONSULTATION_APPLICATION_TYPES.APPLICATION_NOTIFICATION
      ? marineLicence.notifyApplicationNotification
      : marineLicence.notifyRequestForAdvice

  const account = await getConsulteeAccount(consulteeId)

  if (!account) {
    return
  }

  const { name, emailaddress1: userEmail } = account

  const result = await sendEmail({
    templateId,
    userEmail,
    personalisation: {
      name,
      applicationReference,
      projectName,
      marinePlanAreas: listFormat.format(marinePlanAreas),
      closingDate: formatClosingDate(
        consultationStartDate,
        daysToRespondForConsultees
      ),
      signinLink
    },
    applicationReference,
    projectType: 'marine-licence'
  })

  if (result?.status === 'error') {
    createLogger().warn(
      `Consultation request email for ${applicationReference} not sent to ${userEmail}: ${result.errors}`
    )
  }
}
