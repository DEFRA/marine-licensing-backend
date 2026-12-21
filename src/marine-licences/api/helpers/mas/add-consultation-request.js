import { collectionMarineLicences } from '../../../../shared/common/constants/db-collections.js'
import { structureErrorForECS } from '../../../../shared/common/helpers/logging/logger.js'
import {
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_DURATION_DAYS,
  MAS_CONSULTATION_STATUS,
  MAS_EVENT_ACTION
} from '../../../constants/marine-licence.js'
import { sendConsultationRequestEmail } from './send-consultation-request-email.js'
import { publishMarineLicenceToPublicRegister } from '../publish-public-register-event.js'
import { getClosingDate } from '../consultations.js'

const getConsultationStatus = (consultationType) =>
  consultationType ===
  MAS_CONSULTATION_APPLICATION_TYPES.APPLICATION_NOTIFICATION
    ? MAS_CONSULTATION_STATUS.NO_RESPONSE_NEEDED
    : MAS_CONSULTATION_STATUS.RESPONSE_NEEDED

const markEmailSent = (db, marineLicenceId, sourceMessageId, organisationId) =>
  db.collection(collectionMarineLicences).updateOne(
    { _id: marineLicenceId },
    {
      $set: {
        'consultationRequests.$[request].consultees.$[consultee].emailSent': true
      }
    },
    {
      arrayFilters: [
        { 'request.sourceMessageId': sourceMessageId },
        { 'consultee.organisationId': organisationId }
      ]
    }
  )

const emailConsultees = async (db, logger, licence, body, sourceMessageId) => {
  const { _id: marineLicenceId, projectName, marinePlanAreas } = licence
  const {
    applicationReference,
    consultationStartDate,
    daysToRespondForConsultees
  } = body

  const { consultees = [] } = licence.consultationRequests.find(
    (request) => request.sourceMessageId === sourceMessageId
  )
  const consulteesToEmail = consultees.filter(({ emailSent }) => !emailSent)

  const sent = await Promise.all(
    consulteesToEmail.map(async ({ organisationId, consultationType }) => {
      try {
        const emailSent = await sendConsultationRequestEmail({
          db,
          logger,
          consultationType,
          consulteeId: organisationId,
          marineLicenceId,
          applicationReference,
          projectName,
          marinePlanAreas,
          consultationStartDate,
          daysToRespondForConsultees
        })
        if (emailSent) {
          await markEmailSent(
            db,
            marineLicenceId,
            sourceMessageId,
            organisationId
          )
        }
        return true
      } catch (error) {
        logger.error(
          structureErrorForECS(error),
          `Failed to send consultation request email to consultee ${organisationId} for applicationReference ${applicationReference}`
        )
        return false
      }
    })
  )

  const failures = sent.filter((ok) => !ok).length

  if (failures) {
    throw new Error(
      `Failed to send ${failures} of ${sent.length} consultation request emails for applicationReference ${applicationReference}; the queue will retry`
    )
  }
}

const publishToPublicRegister = async (
  db,
  logger,
  licence,
  { consultationClosingDate, publishedAt }
) => {
  if (licence?.publicRegister?.withholdConsent !== 'no') {
    return
  }

  const marineLicences = db.collection(collectionMarineLicences)

  const { modifiedCount } = await marineLicences.updateOne(
    { _id: licence._id, publicRegisterSubmitted: { $ne: true } },
    { $set: { publicRegisterSubmitted: true } }
  )

  if (!modifiedCount) {
    return
  }

  try {
    await publishMarineLicenceToPublicRegister({
      logger,
      marineLicence: licence,
      consultationClosingDate,
      publishedAt
    })
  } catch (error) {
    // Remove for a scenario when queue's redelivery publishes again
    await marineLicences.updateOne(
      { _id: licence._id },
      { $set: { publicRegisterSubmitted: false } }
    )
    throw error
  }
}

const logDurationWarning = (
  logger,
  { applicationReference, outcome, reason },
  message
) =>
  logger.warn(
    {
      event: {
        action: MAS_EVENT_ACTION.CONSULTATION_DURATION_UNEXPECTED,
        outcome,
        reference: applicationReference,
        reason
      }
    },
    message
  )

const getDaysToRespondForConsultees = (
  logger,
  { applicationReference, daysToRespondForConsultees }
) => {
  if (
    !Number.isInteger(daysToRespondForConsultees) ||
    daysToRespondForConsultees <= 0
  ) {
    logDurationWarning(
      logger,
      {
        applicationReference,
        outcome: 'failure',
        reason: 'missing or invalid duration'
      },
      `Consultation request for applicationReference ${applicationReference} has a missing or invalid duration: ${JSON.stringify(daysToRespondForConsultees)}`
    )
    return null
  }

  if (
    !Object.values(MAS_CONSULTATION_DURATION_DAYS).includes(
      daysToRespondForConsultees
    )
  ) {
    logDurationWarning(
      logger,
      {
        applicationReference,
        outcome: 'success',
        reason: 'unexpected duration'
      },
      `Consultation request for applicationReference ${applicationReference} has an unexpected duration of ${daysToRespondForConsultees} days`
    )
  }

  return daysToRespondForConsultees
}

export const addConsultationRequest = async (db, logger, { body, id }) => {
  const { applicationReference, consultationStartDate, consultees } = body
  const daysToRespondForConsultees = getDaysToRespondForConsultees(logger, body)

  const consultationRequest = {
    sourceMessageId: id,
    consultationStartDate,
    ...(daysToRespondForConsultees && { daysToRespondForConsultees }),
    consultees: consultees?.map((consultee) => ({
      ...consultee,
      consultationStatus: getConsultationStatus(consultee.consultationType)
    }))
  }

  let result

  try {
    const updatedAt = new Date()

    const marineLicences = db.collection(collectionMarineLicences)

    result = await marineLicences.findOneAndUpdate(
      {
        applicationReference,
        'consultationRequests.sourceMessageId': { $ne: id }
      },
      {
        $push: { consultationRequests: consultationRequest },
        $set: {
          updatedAt,
          updatedBy: id
        }
      },
      { returnDocument: 'after' }
    )

    // the request was added on an earlier delivery attempt, so fetch without update
    if (!result) {
      result = await marineLicences.findOne({
        applicationReference,
        'consultationRequests.sourceMessageId': id
      })
    }

    await publishToPublicRegister(db, logger, result, {
      consultationClosingDate: getClosingDate(
        consultationStartDate,
        daysToRespondForConsultees
      ),
      publishedAt: updatedAt
    })
  } catch (error) {
    logger.error(
      structureErrorForECS(error),
      `Failed to add consultation request for applicationReference ${applicationReference}; the queue will retry`
    )
    throw error
  }

  if (!result) {
    logger.warn(
      {
        event: {
          action: MAS_EVENT_ACTION.JOB_STALE,
          outcome: 'success',
          reference: applicationReference
        }
      },
      `No marine licence found for applicationReference ${applicationReference}`
    )
    return result
  }

  await emailConsultees(db, logger, result, body, id)

  return result
}
