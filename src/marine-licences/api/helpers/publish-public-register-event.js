import { config } from '../../../config.js'
import { publishMessage } from '../../../shared/common/helpers/sns/sns-client.js'
import { structureErrorForECS } from '../../../shared/common/helpers/logging/logger.js'

export const PUBLIC_REGISTER_APPLICATION_TYPE_MARINE_LICENCE = 'marine-licence'
const PUBLIC_REGISTER_EVENT_TYPE_SUBMITTED = 'submitted'

export const PUBLIC_REGISTER_CONSULTATION_DAYS = 21

// The public register closes 21 days after the consultation does. The
// consultation closing date is UTC midnight of the London day, so adding UTC
// days keeps it on midnight whatever the process timezone.
const getPublicRegisterClosingDate = (consultationClosingDate) => {
  if (!consultationClosingDate) {
    return null
  }
  const closingDate = new Date(consultationClosingDate)
  closingDate.setUTCDate(
    closingDate.getUTCDate() + PUBLIC_REGISTER_CONSULTATION_DAYS
  )
  return closingDate.toISOString()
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
  consultationClosingDate,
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
  closingDate: getPublicRegisterClosingDate(consultationClosingDate),
  publishedDate: publishedAt.toISOString(),
  sourceUpdatedAt: marineLicence.updatedAt.toISOString()
})

export const publishMarineLicenceToPublicRegister = async ({
  logger,
  marineLicence,
  consultationClosingDate,
  publishedAt
}) => {
  if (!config.get('publicRegister.isSnsEnabled')) {
    return
  }

  const message = buildMarineLicencePublicRegisterPayload(
    marineLicence,
    consultationClosingDate,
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
  } catch (error) {
    logger.error(
      structureErrorForECS(error),
      `Failed to publish public register event for ${message.recordReference}`
    )
  }
}
