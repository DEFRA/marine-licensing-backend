import { collectionMarineLicences } from '../../../../shared/common/constants/db-collections.js'
import { structureErrorForECS } from '../../../../shared/common/helpers/logging/logger.js'
import {
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_DURATION_DAYS,
  MAS_CONSULTATION_STATUS,
  MAS_EVENT_ACTION
} from '../../../constants/marine-licence.js'
import { sendConsultationRequestEmail } from './send-consultation-request-email.js'

const getConsultationStatus = (consultationType) =>
  consultationType ===
  MAS_CONSULTATION_APPLICATION_TYPES.APPLICATION_NOTIFICATION
    ? MAS_CONSULTATION_STATUS.NO_RESPONSE_NEEDED
    : MAS_CONSULTATION_STATUS.RESPONSE_NEEDED

const emailConsultees = async (db, logger, licence, body) => {
  const { _id: marineLicenceId, projectName, marinePlanAreas } = licence
  const {
    applicationReference,
    consultationStartDate,
    daysToRespondForConsultees,
    consultees = []
  } = body

  const results = await Promise.allSettled(
    consultees.map((consultee) =>
      sendConsultationRequestEmail({
        db,
        logger,
        consultationType: consultee.consultationType,
        consulteeId: consultee.organisationId,
        marineLicenceId,
        applicationReference,
        projectName,
        marinePlanAreas,
        consultationStartDate,
        daysToRespondForConsultees
      })
    )
  )

  results.forEach(({ status, reason }, i) => {
    if (status === 'rejected') {
      logger.error(
        structureErrorForECS(reason),
        `Failed to send consultation request email to consultee ${consultees[i].organisationId} for applicationReference ${applicationReference}`
      )
    }
  })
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

    result = await db.collection(collectionMarineLicences).findOneAndUpdate(
      {
        applicationReference,
        consultationRequests: { $ne: consultationRequest }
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
      `No marine licence found for applicationReference ${applicationReference}, or this consultation request was already added`
    )
    return result
  }

  await emailConsultees(db, logger, result, body)

  return result
}
