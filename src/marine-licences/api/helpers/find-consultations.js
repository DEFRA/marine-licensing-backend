import { collectionMarineLicences } from '../../../shared/common/constants/db-collections.js'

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
  response,
  notes,
  ...(assignedTo?.contactId && { assignedTo })
})

export const findConsultations = async (db, organisationId, filter = {}) => {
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
          consultationRequests: 1
        }
      }
    )
    .toArray()

  return marineLicences.flatMap((licence) =>
    licence.consultationRequests.flatMap((consultationRequest) => {
      const consultee = consultationRequest.consultees?.find(
        (consulteeInRequest) =>
          consulteeInRequest.organisationId === organisationId
      )
      return consultee
        ? [toConsultation(licence, consultationRequest, consultee)]
        : []
    })
  )
}
