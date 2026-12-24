import { collectionMarineLicences } from '../../../shared/common/constants/db-collections.js'
import { getClosingDate } from './consultations.js'
import { applyTextRedactions } from './apply-text-redactions.js'

const toConsultation = (
  { _id, projectName, applicationReference, marinePlanAreas },
  { consultationStartDate, daysToRespondForConsultees },
  { consultationType, consultationStatus, response, notes, assignedTo }
) => ({
  id: _id.toString(),
  projectName,
  applicationReference,
  marinePlanAreas: marinePlanAreas ?? [],
  consultationType,
  consultationStatus,
  consultationStartDate,
  daysToRespondForConsultees,
  closingDate: getClosingDate(
    consultationStartDate,
    daysToRespondForConsultees
  ),
  response,
  notes,
  ...(assignedTo && { assignedTo })
})

export const toConsultations = (licence, organisationId) =>
  licence.consultationRequests.flatMap((consultationRequest) => {
    const consultee = consultationRequest.consultees?.find(
      (consulteeInRequest) =>
        consulteeInRequest.organisationId === organisationId
    )
    return consultee
      ? [toConsultation(licence, consultationRequest, consultee)]
      : []
  })

export const findConsultingLicences = async (
  db,
  organisationId,
  filter = {},
  extraProjection = {}
) => {
  const marineLicences = await db
    .collection(collectionMarineLicences)
    .find(
      {
        ...filter,
        'consultationRequests.consultees.organisationId': organisationId
      },
      {
        projection: {
          projectName: 1,
          applicationReference: 1,
          marinePlanAreas: 1,
          consultationRequests: 1,
          'redactions.projectName': 1,
          ...extraProjection
        }
      }
    )
    .toArray()

  return marineLicences.map(applyTextRedactions)
}

export const findConsultations = async (db, organisationId, filter = {}) => {
  const licences = await findConsultingLicences(db, organisationId, filter)

  return licences.flatMap((licence) => toConsultations(licence, organisationId))
}
