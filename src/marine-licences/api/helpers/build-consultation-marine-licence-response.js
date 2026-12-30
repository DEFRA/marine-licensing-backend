import { buildMarineLicenceResponse } from './build-marine-licence-response.js'

// The task list fields are worked out from values that are redacted by this point.
// mcmsContext repeats the applicant's activity answers, which may be redacted.
const FIELDS_TO_DROP_FROM_CONSULTEE_RESPONSE = [
  'taskList',
  'siteDetailsDataComplete',
  'mcmsContext'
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
