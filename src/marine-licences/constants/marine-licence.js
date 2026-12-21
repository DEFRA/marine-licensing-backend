export const MARINE_LICENCE_STATUS = {
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  REJECTED: 'REJECTED',
  SUBMITTED: 'SUBMITTED',
  TRANSFERRED: 'TRANSFERRED',
  WITHDRAWN: 'WITHDRAWN',
  ACTION_REQUIRED: 'ACTION_REQUIRED'
}

export const MARINE_LICENCE_STATUS_LABEL = {
  DRAFT: 'Draft',
  ACTIVE: 'Active',
  REJECTED: 'Rejected',
  SUBMITTED: 'Submitted',
  TRANSFERRED: 'Transferred',
  WITHDRAWN: 'Withdrawn',
  ACTION_REQUIRED: 'Action required'
}

// ACTION_REQUIRED sits on top of SUBMITTED while an application task is outstanding,
// so anything that means "submitted" must test against this rather than SUBMITTED.
export const MARINE_LICENCE_SUBMITTED_STATUSES = [
  MARINE_LICENCE_STATUS.SUBMITTED,
  MARINE_LICENCE_STATUS.ACTION_REQUIRED
]

export const APPLICATION_TASK_TYPE = {
  PUBLIC_SITE_NOTICE: 'PUBLIC_SITE_NOTICE',
  WITHHOLDING_NOTIFICATION: 'WITHHOLDING_NOTIFICATION',
  RESUBMIT_SITE_NOTICE_EVIDENCE: 'RESUBMIT_SITE_NOTICE_EVIDENCE'
}

// A caseworker can reject the evidence again after it is resubmitted, so these types
// may recur once the previous task of the type is resolved.
export const REPEATABLE_APPLICATION_TASK_TYPES = [
  APPLICATION_TASK_TYPE.RESUBMIT_SITE_NOTICE_EVIDENCE
]

export const MAS_TASK_TYPE = {
  ADD_CONSULTATION_REQUEST: 'ADD_CONSULTATION_REQUEST',
  PUBLIC_REGISTER: 'PUBLIC_REGISTER',
  PUBLIC_NOTICE: 'PUBLIC_NOTICE',
  PUBLIC_NOTICE_EVIDENCE: 'PUBLIC_NOTICE_EVIDENCE'
}

export const WITHHOLDING_REQUEST_RELATES_TO = {
  BOTH: 'BOTH',
  COMMERCIAL: 'COMMERCIAL',
  NATIONAL_SECURITY: 'NATIONAL_SECURITY'
}

export const PUBLIC_NOTICE_REQUEST_RELATES_TO = {
  BOTH: 'BOTH',
  COMMUNITY_USERS: 'COMMUNITY_USERS',
  MARINE_USERS: 'MARINE_USERS'
}

export const WITHHOLDING_DECISION = {
  AGREE: 'AGREE',
  AGREE_IN_PART: 'AGREE_IN_PART',
  DISAGREE: 'DISAGREE'
}

export const MARINE_PLAN_POLICY_JOB_STATUS = {
  PENDING: 'pending',
  COMPUTING: 'computing',
  READY: 'ready',
  FAILED: 'failed'
}

// The five wording fields of a marine plan policy (sanitised HTML), in canonical order.
export const MARINE_PLAN_POLICY_WORDING_FIELDS = [
  'policy',
  'policyAim',
  'whatIsIt',
  'whyIsItImportant',
  'howWillThisBeImplemented'
]

export const MARINE_PLAN_POLICY_LABEL_FIELDS = ['title', 'category']

// Order and membership are part of the snapshot hash: any change mints new
// wordingRefs for identical wording (already-pinned refs stay valid).
export const MARINE_PLAN_POLICY_CONTENT_FIELDS = [
  ...MARINE_PLAN_POLICY_WORDING_FIELDS,
  ...MARINE_PLAN_POLICY_LABEL_FIELDS
]

export const MARINE_PLAN_POLICY_EVENT_ACTION = {
  JOB_STALE: 'mp-policies:job-stale',
  JOB_FAILED: 'mp-policies:job-failed',
  JOB_COMPLETE: 'mp-policies:job-complete',
  DOCUMENTS_UNLINKED: 'mp-policies:documents-unlinked',
  ARCGIS_QUERY: 'mp-policies:arcgis-query',
  ARCGIS_NONSPATIAL_QUERY: 'mp-policies:arcgis-nonspatial-query',
  NEAREST_AREA_FALLBACK: 'mp-policies:nearest-area-fallback',
  NEAREST_AREA_QUERY: 'mp-policies:nearest-area-query',
  NEAREST_AREA_CANNOT_RUN: 'mp-policies:nearest-area-cannot-run',
  NEAREST_AREA_UNAVAILABLE: 'mp-policies:nearest-area-unavailable',
  SITE_GEOMETRY_INVALID: 'mp-policies:site-geometry-invalid',
  REGION_PREFIX_NO_MATCH: 'mp-policies:region-prefix-no-match',
  WORDING_FETCH: 'mp-policies:wording-fetch',
  WORDING_ENTRY_SKIPPED: 'mp-policies:wording-entry-skipped',
  WORDING_FIELD_INVALID: 'mp-policies:wording-field-invalid',
  WORDING_FIELD_TOO_LARGE: 'mp-policies:wording-field-too-large'
}

// PolicyCode the ArcGIS layer returns for onshore locations.
export const LAND_POLICY_CODE = 'Land'

export const MAS_EVENT_ACTION = {
  MESSAGE_RECEIVED: 'mas:message-received',
  MESSAGE_DEAD_LETTERED: 'mas:message-dead-lettered',
  JOB_STALE: 'mas:job-stale',
  JOB_FAILED: 'mas:job-failed',
  JOB_COMPLETE: 'mas:job-complete',
  APPLICATION_TASK_ADDED: 'mas:application-task-added',
  APPLICATION_TASK_DUPLICATE: 'mas:application-task-duplicate',
  APPLICATION_TASK_REDELIVERED: 'mas:application-task-redelivered',
  APPLICATION_TASK_SKIPPED: 'mas:application-task-skipped',
  LICENCE_NOT_FOUND: 'mas:licence-not-found',
  CONSULTATION_DURATION_UNEXPECTED: 'mas:consultation-duration-unexpected'
}

export const MARINE_LICENCE_DYNAMICS_EVENT_ACTION = {
  LICENCE_NOT_FOUND: 'ml-dynamics:licence-not-found',
  ALREADY_SENT: 'ml-dynamics:already-sent',
  AWAITING_SUBMIT: 'ml-dynamics:withdraw-awaiting-submit',
  SENT: 'ml-dynamics:sent',
  SEND_FAILED: 'ml-dynamics:send-failed',
  MARKED_FAILED: 'ml-dynamics:marked-failed',
  DEAD_LETTER_IGNORED: 'ml-dynamics:dead-letter-ignored'
}

export const DYNAMICS_OUTBOUND_STATUS = {
  SENT: 'sent',
  FAILED: 'failed'
}

export const MAS_CONSULTATION_APPLICATION_TYPES = {
  APPLICATION_NOTIFICATION: 'APPLICATION_NOTIFICATION',
  REQUEST_FOR_ADVICE: 'REQUEST_FOR_ADVICE'
}

export const MAS_CONSULTATION_DURATION_DAYS = {
  TWO_WEEKS: 14,
  THREE_WEEKS: 21,
  FOUR_WEEKS: 28
}

export const MAS_CONSULTATION_STATUS = {
  NO_RESPONSE_NEEDED: 'NO_RESPONSE_NEEDED',
  RESPONSE_NEEDED: 'RESPONSE_NEEDED',
  RESPONDED: 'RESPONDED'
}

export const RESPONDABLE_CONSULTATION_STATUSES = [
  MAS_CONSULTATION_STATUS.RESPONSE_NEEDED,
  MAS_CONSULTATION_STATUS.NO_RESPONSE_NEEDED
]

export const ASSIGNABLE_CONSULTATION_STATUSES = [
  ...RESPONDABLE_CONSULTATION_STATUSES,
  MAS_CONSULTATION_STATUS.RESPONDED
]

export const PUBLIC_REGISTER_WITHHOLD_REASON = {
  NATIONAL_SECURITY: 'nationalSecurity',
  COMMERCIAL_CONFIDENTIALITY: 'commercialConfidentiality'
}

export const CONSULTATION_FILTER_SHOW = {
  ALL: 'all-consultations',
  ASSIGNED_TO_ME: 'assigned-to-me',
  UNASSIGNED: 'unassigned',
  ASSIGNED_TO_SOMEONE_ELSE: 'assigned-to-someone-else'
}

export const CONSULTATION_VIEW = {
  OPEN: 'open',
  CLOSED: 'closed'
}

export const CONSULTATION_CLOSING_SOON_DAYS = 7

export const MARINE_PLAN_AREAS = [
  'East Inshore',
  'East Offshore',
  'North East Inshore',
  'North East Offshore',
  'North West Inshore',
  'North West Offshore',
  'South East Inshore',
  'South East Offshore',
  'South Inshore',
  'South Offshore',
  'South West Inshore',
  'South West Offshore'
]
