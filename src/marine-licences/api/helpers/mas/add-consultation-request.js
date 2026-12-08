import { collectionMarineLicences } from '../../../../shared/common/constants/db-collections.js'
import { structureErrorForECS } from '../../../../shared/common/helpers/logging/logger.js'
import {
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_DURATION_DAYS,
  MAS_CONSULTATION_STATUS,
  MAS_EVENT_ACTION
} from '../../../constants/marine-licence.js'

const withConsultationStatus = (consultee) => ({
  ...consultee,
  consultationStatus:
    consultee.consultationType ===
    MAS_CONSULTATION_APPLICATION_TYPES.APPLICATION_NOTIFICATION
      ? MAS_CONSULTATION_STATUS.NO_RESPONSE_NEEDED
      : MAS_CONSULTATION_STATUS.RESPONSE_NEEDED
})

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

const getDuration = (logger, { applicationReference, duration }) => {
  if (!Number.isInteger(duration) || duration <= 0) {
    logDurationWarning(
      logger,
      {
        applicationReference,
        outcome: 'failure',
        reason: 'missing or invalid duration'
      },
      `Consultation request for applicationReference ${applicationReference} has a missing or invalid duration: ${JSON.stringify(duration)}`
    )
    return null
  }

  if (!Object.values(MAS_CONSULTATION_DURATION_DAYS).includes(duration)) {
    logDurationWarning(
      logger,
      {
        applicationReference,
        outcome: 'success',
        reason: 'unexpected duration'
      },
      `Consultation request for applicationReference ${applicationReference} has an unexpected duration of ${duration} days`
    )
  }

  return duration
}

export const addConsultationRequest = async (db, logger, { body, id }) => {
  const { applicationReference, consultationStartDate, consultees } = body
  const duration = getDuration(logger, body)
  const {
    applicationReference,
    consultationStartDate,
    daysToRespondForConsultees,
    consultees
  } = body

  const updatedAt = new Date()

  let result

  try {
    result = await db.collection(collectionMarineLicences).findOneAndUpdate(
      {
        applicationReference
      },
      {
        $addToSet: {
          consultationRequests: {
            consultationStartDate,
            ...(duration !== null && { duration }),
            daysToRespondForConsultees,
            consultees: consultees?.map(withConsultationStatus)
          }
        },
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
      `No marine licence found for applicationReference ${applicationReference}`
    )
  }

  return result
}
