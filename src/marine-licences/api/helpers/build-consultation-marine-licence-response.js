import { buildMarineLicenceResponse } from './build-marine-licence-response.js'

// Both are worked out from field values, which are redacted by this point.
const FIELDS_TO_DROP_FROM_CONSULTEE_RESPONSE = [
  'taskList',
  'siteDetailsDataComplete'
]

export const buildConsultationMarineLicenceResponse = (
  marineLicence,
  request,
  organisationId
) => ({
  ...buildMarineLicenceResponse(marineLicence, request, {
    excludeFields: FIELDS_TO_DROP_FROM_CONSULTEE_RESPONSE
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
