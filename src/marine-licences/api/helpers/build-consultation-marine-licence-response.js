import { applyTextRedactions } from './apply-text-redactions.js'
import { buildMarineLicenceResponse } from './build-marine-licence-response.js'

export const buildConsultationMarineLicenceResponse = (
  marineLicence,
  request,
  organisationId
) => ({
  ...applyTextRedactions({
    ...buildMarineLicenceResponse(marineLicence, request),
    redactions: marineLicence.redactions
  }),
  consultationRequests: (marineLicence.consultationRequests ?? [])
    .map((consultationRequest) => ({
      ...consultationRequest,
      consultees: consultationRequest.consultees.filter(
        (consultee) => consultee.organisationId === organisationId
      )
    }))
    .filter(({ consultees }) => consultees.length)
})
