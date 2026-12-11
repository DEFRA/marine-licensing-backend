import Wreck from '@hapi/wreck'
import { addDays, format } from 'date-fns'
import { config } from '../../../../config.js'
import { sendEmail } from '../../../../shared/helpers/email.js'
import { getDynamicsAccessToken } from '../../../../shared/common/helpers/dynamics/get-access-token.js'
import {
  dynamicsHeaders,
  isValidGuid
} from '../../../../shared/common/helpers/dynamics/get-contact-details.js'
import { londonToday } from '../../../../shared/common/helpers/london-today.js'
import { MAS_CONSULTATION_APPLICATION_TYPES } from '../../../constants/marine-licence.js'

const DYNAMICS_TIMEOUT_MS = 8_000

const listFormat = new Intl.ListFormat('en-GB', { type: 'conjunction' })

const formatClosingDate = (consultationStartDate, duration) =>
  consultationStartDate && Number.isInteger(duration)
    ? format(
        addDays(londonToday(new Date(consultationStartDate)), duration),
        'd MMMM yyyy'
      )
    : ''

const getConsulteeAccount = async (consulteeId) => {
  const {
    contactDetails: { baseUrl },
    isDynamicsEnabled
  } = config.get('dynamics')

  if (!isDynamicsEnabled) {
    return null
  }

  const accessToken = await getDynamicsAccessToken({
    type: 'contactDetails',
    timeoutMs: DYNAMICS_TIMEOUT_MS
  })

  const dynamicsAccountsUrl = `${baseUrl}/accounts(${consulteeId})?$select=name,emailaddress1`

  const { payload } = await Wreck.get(dynamicsAccountsUrl, {
    headers: dynamicsHeaders(accessToken),
    json: 'force',
    timeout: DYNAMICS_TIMEOUT_MS
  })

  return payload
}

export const sendConsultationRequestEmail = async ({
  db,
  logger,
  applicationReference,
  projectName,
  consultationType,
  consulteeId,
  marineLicenceId,
  consultationStartDate,
  daysToRespondForConsultees,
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

  if (!isValidGuid(consulteeId)) {
    logger.warn(
      `Skipping consultation request email for ${applicationReference}: invalid consultee ID ${consulteeId}`
    )
    return false
  }

  const account = await getConsulteeAccount(consulteeId)

  if (!account) {
    return false
  }

  const { name, emailaddress1: userEmail } = account

  if (!userEmail) {
    logger.warn(
      `Skipping consultation request email for ${applicationReference}: no email address on Dynamics account ${consulteeId}`
    )
    return false
  }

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

  await db.collection('email-queue').insertOne({
    applicationReferenceNumber: applicationReference,
    ...result
  })

  if (result.status !== 'success') {
    throw new Error(
      `Notify failed to send consultation request email to consultee ${consulteeId}`
    )
  }

  return true
}
