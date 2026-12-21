import { createProjectNameController } from './controllers/create-project-name.js'
import { updateProjectNameController } from './controllers/update-project-name.js'
import { getMarineLicenceController } from './controllers/get-marine-licence.js'
import {
  getMarineLicenceByApplicationReferenceController,
  getPublicMarineLicenceByApplicationReferenceController
} from './controllers/get-marine-licence-by-application-reference.js'
import { getConsultationsController } from './controllers/consultations/get-consultations.js'
import { getConsultationController } from './controllers/consultations/get-consultation.js'
import { getConsultationMarineLicenceController } from './controllers/consultations/get-consultation-marine-licence.js'
import { updateConsultationRequestController } from './controllers/consultations/update-consultation-request.js'
import { getAssignableUsersController } from './controllers/consultations/get-assignable-users.js'
import { assignConsultationController } from './controllers/consultations/assign-consultation.js'
import { deleteMarineLicenceController } from './controllers/delete-marine-licence.js'
import { deleteSupportingDocumentController } from './controllers/marine-plan-policies/delete-supporting-document.js'
import { copyMarineLicenceController } from './controllers/copy-marine-licence.js'
import { submitMarineLicenceController } from './controllers/submit-marine-licence.js'
import { updateSpecialLegalPowersController } from './controllers/update-special-legal-powers.js'
import { updatePublicRegisterController } from './controllers/update-public-register.js'
import { updatePublicRegisterWithholdingController } from './controllers/update-public-register-withholding.js'
import { publicRegisterNationalSecurity } from '../models/public-register-national-security.js'
import { publicRegisterCommercialConfidentiality } from '../models/public-register-commercial-confidentiality.js'
import { updatePreferredDatesController } from './controllers/update-preferred-dates.js'
import { updatePublicConsultationController } from './controllers/update-public-consultation.js'
import { updateOtherAuthoritiesController } from './controllers/update-other-authorities.js'
import { updateProjectBackgroundController } from './controllers/update-project-background.js'
import { updateSiteDetailsController } from './controllers/update-site-details.js'
import { addActivityDetailsController } from './controllers/add-activity-details.js'
import { deleteActivityDetailsController } from './controllers/delete-activity-details.js'
import { updateSiteController } from './controllers/update-site.js'
import { generateCoordinatesCsvController } from './controllers/generate-coordinates-csv.js'
import { updateWaterFrameworkDirectiveController } from './controllers/update-water-framework-directive.js'
import { updateFeeEstimateController } from './controllers/update-fee-estimate.js'
import { updateHarbourAuthorityController } from './controllers/update-harbour-authority.js'
import { calculateMarinePlanPoliciesController } from './controllers/calculate-marine-plan-policies.js'
import { saveMarinePlanPolicyResponseController } from './controllers/marine-plan-policies/save-marine-plan-policy-response.js'
import { addMarinePlanPolicyDocumentController } from './controllers/marine-plan-policies/add-marine-plan-policy-document.js'
import { updateMarinePlanPolicyDocumentTypeController } from './controllers/marine-plan-policies/update-marine-plan-policy-document-type.js'
import { updateMarinePlanPolicyDocumentLinksController } from './controllers/marine-plan-policies/update-marine-plan-policy-document-links.js'
import { updateInvoicingController } from './controllers/update-invoicing.js'
import { confirmSiteDetailsController } from './controllers/confirm-site-details.js'
import { confirmPublicRegisterController } from './controllers/confirm-public-register.js'
import { withdrawMarineLicenceController } from './controllers/withdraw-marine-licence.js'
import { resolveApplicationTaskController } from './controllers/resolve-application-task.js'
import { addConstructionDrawingController } from './controllers/add-construction-drawing.js'
import { updateConstructionDrawingController } from './controllers/update-construction-drawing.js'
import { deleteConstructionDrawingController } from './controllers/delete-construction-drawing.js'
import { deleteConstructionDrawingsController } from './controllers/delete-construction-drawings.js'
import { redactTextController } from './controllers/redact-text.js'
import { updateSiteNoticeEvidenceController } from './controllers/site-notice/update-site-notice-evidence.js'
import { addSiteNoticeEvidenceController } from './controllers/site-notice/add-site-notice-evidence.js'
import { deleteSiteNoticeEvidenceController } from './controllers/site-notice/delete-site-notice-evidence.js'
import { updateSiteNoticeResubmissionController } from './controllers/site-notice/update-site-notice-resubmission.js'
/**
 * Frontend / applicant & caseworker UI routes (JWT auth required by default).
 */
export const marineLicenceFrontendRoutes = [
  {
    method: 'GET',
    path: '/marine-licence/{id}',
    ...getMarineLicenceController({ requiresAuth: true })
  },
  {
    method: 'GET',
    path: '/marine-licence/applicationReference/{applicationReference}',
    ...getMarineLicenceByApplicationReferenceController
  },
  {
    method: 'GET',
    path: '/public/marine-licence/{applicationReference}',
    ...getPublicMarineLicenceByApplicationReferenceController
  },
  {
    method: 'POST',
    path: '/marine-licence/consultations',
    ...getConsultationsController
  },
  {
    method: 'GET',
    path: '/marine-licence/consultation/{id}',
    ...getConsultationController
  },
  {
    method: 'GET',
    path: '/marine-licence/consultation/{id}/details',
    ...getConsultationMarineLicenceController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/update-consultation-request',
    ...updateConsultationRequestController
  },
  {
    method: 'GET',
    path: '/marine-licence/consultations/assignable-users',
    ...getAssignableUsersController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/assign-consultation',
    ...assignConsultationController
  },
  {
    method: 'POST',
    path: '/marine-licence/project-name',
    ...createProjectNameController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/project-name',
    ...updateProjectNameController
  },
  {
    method: 'DELETE',
    path: '/marine-licence/{id}',
    ...deleteMarineLicenceController
  },
  {
    method: 'POST',
    path: '/marine-licence/copy-marine-licence',
    ...copyMarineLicenceController
  },
  {
    method: 'POST',
    path: '/marine-licence/submit',
    ...submitMarineLicenceController
  },
  {
    method: 'POST',
    path: '/marine-licence/{id}/withdraw',
    ...withdrawMarineLicenceController
  },
  {
    method: 'POST',
    path: '/marine-licence/{id}/application-tasks/{taskId}/resolve',
    ...resolveApplicationTaskController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/site-details',
    ...updateSiteDetailsController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/site',
    ...updateSiteController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/special-legal-powers',
    ...updateSpecialLegalPowersController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/other-authorities',
    ...updateOtherAuthoritiesController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/add-activity-details',
    ...addActivityDetailsController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/delete-activity-details',
    ...deleteActivityDetailsController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/project-background',
    ...updateProjectBackgroundController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/public-register',
    ...updatePublicRegisterController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/public-register-national-security',
    ...updatePublicRegisterWithholdingController({
      schema: publicRegisterNationalSecurity,
      errorContext: 'public register national security'
    })
  },
  {
    method: 'PATCH',
    path: '/marine-licence/public-register-commercial-confidentiality',
    ...updatePublicRegisterWithholdingController({
      schema: publicRegisterCommercialConfidentiality,
      errorContext: 'public register commercial confidentiality'
    })
  },
  {
    method: 'PATCH',
    path: '/marine-licence/confirm-public-register',
    ...confirmPublicRegisterController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/preferred-dates',
    ...updatePreferredDatesController
  },
  {
    method: 'POST',
    path: '/marine-licence/redact-text',
    ...redactTextController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/public-consultation',
    ...updatePublicConsultationController
  },
  {
    method: 'GET',
    path: '/marine-licence/{id}/generate-coordinates-csv',
    ...generateCoordinatesCsvController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/water-framework-directive',
    ...updateWaterFrameworkDirectiveController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/fee-estimate',
    ...updateFeeEstimateController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/harbour-authority',
    ...updateHarbourAuthorityController
  },
  {
    method: 'POST',
    path: '/marine-licence/calculate-marine-plan-policies',
    ...calculateMarinePlanPoliciesController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/marine-plan-policy-response',
    ...saveMarinePlanPolicyResponseController
  },
  {
    method: 'POST',
    path: '/marine-licence/marine-plan-policy-document',
    ...addMarinePlanPolicyDocumentController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/marine-plan-policy-document-type',
    ...updateMarinePlanPolicyDocumentTypeController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/marine-plan-policy-document-links',
    ...updateMarinePlanPolicyDocumentLinksController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/delete-marine-plan-policy-document',
    ...deleteSupportingDocumentController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/invoicing',
    ...updateInvoicingController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/confirm-site-details',
    ...confirmSiteDetailsController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/add-construction-drawing',
    ...addConstructionDrawingController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/update-construction-drawing',
    ...updateConstructionDrawingController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/delete-construction-drawing',
    ...deleteConstructionDrawingController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/delete-construction-drawings',
    ...deleteConstructionDrawingsController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/update-site-notice-evidence',
    ...updateSiteNoticeEvidenceController
  },
  {
    method: 'POST',
    path: '/marine-licence/add-site-notice-evidence',
    ...addSiteNoticeEvidenceController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/delete-site-notice-evidence',
    ...deleteSiteNoticeEvidenceController
  },
  {
    method: 'PATCH',
    path: '/marine-licence/update-site-notice-resubmission',
    ...updateSiteNoticeResubmissionController
  }
]
