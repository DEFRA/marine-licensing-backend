import { MARINE_LICENCE_STATUS_LABEL } from '../../constants/marine-licence.js'
import { filterCurrentPolicyResponses } from './marine-plan-policies/filter-current-policy-responses.js'
import { buildMarinePlanPolicySupportingDocuments } from './marine-plan-policies/marine-plan-policy-documents-required.js'
import { createTaskList, getSiteDetailsDataStatus } from './createTaskList.js'
import { COMPLETED } from '../../../shared/helpers/task-list-utils.js'
import { getOrganisationDetailsFromAuthToken } from '../../../shared/helpers/get-organisation-from-token.js'
import { isEntraIdUser } from '../../../shared/helpers/is-entra-id-user.js'

export const buildMarineLicenceResponse = (
  marineLicence,
  request,
  { includeApplicationTasks = false, excludeFields = [] } = {}
) => {
  const { userRelationshipType } = getOrganisationDetailsFromAuthToken(
    request.auth
  )
  const isCitizen = userRelationshipType === 'Citizen'

  // Application tasks carry the caseworker's withholding comments, so they must never
  // reach the unauthenticated public register response, and nor must the fact that a
  // withholding decision is pending.
  const {
    _id,
    status,
    redactions,
    applicationTasks,
    previousStatus,
    consultationRequests,
    marinePlanPolicies,
    marinePlanPolicyDocuments,
    ...rest
  } = marineLicence

  const {
    responses: marinePlanPolicyResponses,
    count: marinePlanPolicyResponseCount
  } = filterCurrentPolicyResponses(
    marinePlanPolicies,
    rest.marinePlanPolicyResponses
  )

  const marinePlanPolicySupportingDocuments =
    buildMarinePlanPolicySupportingDocuments(
      marinePlanPolicies,
      marinePlanPolicyResponses,
      marinePlanPolicyDocuments
    )

  const taskList = createTaskList(marineLicence, isCitizen, {
    marinePlanPolicyResponseCount,
    marinePlanPolicyDocumentStatus: marinePlanPolicySupportingDocuments.status
  })

  const toLabel = (value) => MARINE_LICENCE_STATUS_LABEL[value] || value

  const response = {
    id: _id.toString(),
    ...rest,
    ...(isEntraIdUser(request) && { redactions }),
    ...(includeApplicationTasks && {
      applicationTasks: applicationTasks ?? []
    }),
    status: toLabel(status),
    marinePlanPolicyJob: rest.marinePlanPolicyJob ?? null,
    marinePlanPolicies: marinePlanPolicies ?? [],
    marinePlanPolicyResponses,
    marinePlanPolicyResponseCount,
    marinePlanPolicySupportingDocuments,
    taskList,
    siteDetailsDataComplete:
      getSiteDetailsDataStatus(marineLicence.siteDetails) === COMPLETED
  }

  for (const field of excludeFields) {
    delete response[field]
  }

  return response
}
