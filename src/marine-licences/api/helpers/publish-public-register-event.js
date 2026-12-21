import { config } from '../../../config.js'
import { publishMessage } from '../../../shared/common/helpers/sns/sns-client.js'
import { structureErrorForECS } from '../../../shared/common/helpers/logging/logger.js'
import { getClosingDate } from './consultations.js'

export const PUBLIC_REGISTER_APPLICATION_TYPE_MARINE_LICENCE = 'marine-licence'
const PUBLIC_REGISTER_EVENT_TYPE_SUBMITTED = 'submitted'

export const PUBLIC_REGISTER_CONSULTATION_DAYS = 21

export const getPublicRegisterClosingDate = (consultationRequests = []) => {
  const startDates = consultationRequests
    .map(({ consultationStartDate }) => consultationStartDate)
    .filter(Boolean)
    .sort((a, b) => new Date(a) - new Date(b))

  return getClosingDate(startDates[0], PUBLIC_REGISTER_CONSULTATION_DAYS)
}

// Unique activity labels across all sites, using any redaction in place of the original.
const getActivities = ({ siteDetails = [], redactions }) => {
  const labels = siteDetails.flatMap(({ activityDetails = [] }, siteIndex) => {
    const redacted = redactions?.siteDetails?.[siteIndex]?.activityDetails
    return activityDetails.map(
      ({ activitySubTypeLabel }, activityIndex) =>
        redacted?.[activityIndex]?.activitySubType?.redactedText ??
        activitySubTypeLabel
    )
  })
  return [...new Set(labels.filter(Boolean))]
}

export const buildMarineLicencePublicRegisterPayload = (
  marineLicence,
  publishedAt
) => ({
  recordType: PUBLIC_REGISTER_APPLICATION_TYPE_MARINE_LICENCE,
  eventType: PUBLIC_REGISTER_EVENT_TYPE_SUBMITTED,
  recordId: marineLicence._id.toString(),
  recordReference: marineLicence.applicationReference,
  projectName:
    marineLicence.redactions?.projectName?.redactedText ??
    marineLicence.projectName,
  marinePlanAreas: marineLicence.marinePlanAreas ?? [],
  activities: getActivities(marineLicence),
  closingDate: getPublicRegisterClosingDate(marineLicence.consultationRequests),
  publishedDate: publishedAt.toISOString(),
  sourceUpdatedAt: marineLicence.updatedAt.toISOString()
})

export const publishMarineLicenceToPublicRegister = async ({
  logger,
  marineLicence,
  publishedAt
}) => {
  if (!config.get('publicRegister.isSnsEnabled')) {
    return
  }

  const message = buildMarineLicencePublicRegisterPayload(
    marineLicence,
    publishedAt
  )

  try {
    await publishMessage(
      config.get('publicRegister.snsTopicArn'),
      JSON.stringify(message),
      {
        recordType: { DataType: 'String', StringValue: message.recordType },
        eventType: { DataType: 'String', StringValue: message.eventType }
      }
    )
  } catch (error) {
    logger.error(
      structureErrorForECS(error),
      `Failed to publish public register event for ${message.recordReference}`
    )
    throw error
  }

  logger.info(
    {
      event: {
        action: 'public-register-publish',
        outcome: 'success',
        reference: message.recordId
      }
    },
    `Published public register ${message.eventType} event for ${message.recordReference}`
  )
}
