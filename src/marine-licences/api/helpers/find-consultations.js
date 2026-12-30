import { getClosingDate } from './consultations.js'
import { RedactedMarineLicenceService } from '../services/redacted-marine-licence.service.js'

export const consultationProjection = {
  projectName: 1,
  applicationReference: 1,
  marinePlanAreas: 1,
  consultationRequests: 1
}

const toConsultation = (
  { _id, projectName, applicationReference, marinePlanAreas },
  { consultationStartDate, daysToRespondForConsultees },
  {
    consultationType,
    consultationStatus,
    response,
    respondedBy,
    respondedAt,
    notes,
    assignedTo
  }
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
  ...(respondedBy && { respondedBy }),
  ...(respondedAt && { respondedAt }),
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

export const findConsultations = async (db, organisationId, filter = {}) => {
  const licences = await new RedactedMarineLicenceService({
    db
  }).findForConsultee(organisationId, {
    filter,
    projection: consultationProjection
  })

  return licences.flatMap((licence) => toConsultations(licence, organisationId))
}
