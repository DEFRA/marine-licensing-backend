import Wreck from '@hapi/wreck'
import { config } from '../../../../config.js'
import { sendEmail } from '../../../../shared/helpers/email.js'
import { getDynamicsAccessToken } from '../../../../shared/common/helpers/dynamics/get-access-token.js'
import { dynamicsHeaders } from '../../../../shared/common/helpers/dynamics/get-contact-details.js'
import { MAS_CONSULTATION_APPLICATION_TYPES } from '../../../constants/marine-licence.js'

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
    apiUrl.replace('accountsId', consulteeId),
    { headers: dynamicsHeaders(accessToken), json: 'force' }
  )

  return payload
}

export const sendConsultationRequestEmail = async ({
  applicationReference,
  projectName,
  consultationType,
  consulteeId
}) => {
  const { marineLicence } = config.get('notify')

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

  await sendEmail({
    templateId,
    userEmail,
    personalisation: { name, applicationReference, projectName },
    applicationReference,
    projectType: 'marine-licence'
  })
}
