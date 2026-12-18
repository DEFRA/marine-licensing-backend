import { addDays } from 'date-fns'
import { config } from '../../../../config.js'
import {
  PUBLIC_REGISTER_EVENT_TYPE_SUBMITTED,
  publishPublicRegisterEvent
} from '../../../../exemptions/api/helpers/publish-public-register-event.js'

export const PUBLIC_REGISTER_APPLICATION_TYPE_MARINE_LICENCE = 'marine-licence'

export const PUBLIC_REGISTER_CONSULTATION_DAYS = 21

// The public register closes 21 days after the consultation does.
const getPublicRegisterClosingDate = (consultationClosingDate) =>
  consultationClosingDate
    ? addDays(
        new Date(consultationClosingDate),
        PUBLIC_REGISTER_CONSULTATION_DAYS
      ).toISOString()
    : null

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
  applicationType: PUBLIC_REGISTER_APPLICATION_TYPE_MARINE_LICENCE,
  eventType: PUBLIC_REGISTER_EVENT_TYPE_SUBMITTED,
  applicationId: marineLicence._id.toString(),
  applicationReference: marineLicence.applicationReference,
  projectName: marineLicence.projectName,
  marinePlanAreas: marineLicence.marinePlanAreas ?? [],
  activities: getActivities(marineLicence),
  closingDate: getPublicRegisterClosingDate(consultationClosingDate),
  publishedDate: publishedAt.toISOString()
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

  await publishPublicRegisterEvent({
    ...buildMarineLicencePublicRegisterPayload(
      marineLicence,
      consultationClosingDate,
      publishedAt
    ),
    logger
  })
}
