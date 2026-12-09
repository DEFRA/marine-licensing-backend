import {
  CONSULTATION_CLOSING_SOON_DAYS,
  CONSULTATION_FILTER_SHOW,
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_STATUS
} from '../../constants/marine-licence.js'
import {
  closesWithinDays,
  isOpenByClosingDate
} from './consultation-closing-date.js'

const OPEN_STATUSES = [
  MAS_CONSULTATION_STATUS.RESPONSE_NEEDED,
  MAS_CONSULTATION_STATUS.NO_RESPONSE_NEEDED
]

export const openConsultationsQuery = (organisationId) => ({
  'consultationRequests.consultees': {
    $elemMatch: { organisationId, consultationStatus: { $in: OPEN_STATUSES } }
  }
})

export const isOpenConsultation = (consultation, now) =>
  OPEN_STATUSES.includes(consultation.consultationStatus) &&
  isOpenByClosingDate(consultation, now)

export const latestRoundPerLicence = (consultations) => {
  const byLicence = new Map()

  for (const consultation of consultations) {
    const current = byLicence.get(consultation.id)
    if (
      !current ||
      (consultation.consultationStartDate ?? '') >
        (current.consultationStartDate ?? '')
    ) {
      byLicence.set(consultation.id, consultation)
    }
  }

  return [...byLicence.values()]
}

const matchesShow = ({ show, assignee }, assignedToId, contactId) => {
  switch (show) {
    case CONSULTATION_FILTER_SHOW.ASSIGNED_TO_ME:
      return assignedToId === contactId
    case CONSULTATION_FILTER_SHOW.UNASSIGNED:
      return !assignedToId
    case CONSULTATION_FILTER_SHOW.ASSIGNED_TO_SOMEONE_ELSE:
      return (
        Boolean(assignedToId) &&
        assignedToId !== contactId &&
        (!assignee?.length || assignee.includes(assignedToId))
      )
    default:
      return true
  }
}

const matchesType = (type, consultationType) =>
  !type?.length || type.includes(consultationType)

const matchesArea = (area, marinePlanAreas) => {
  if (!area?.length) {
    return true
  }
  const selected = new Set(area.map((name) => name.toLowerCase()))
  return marinePlanAreas.some((name) => selected.has(name.toLowerCase()))
}

const matchesClosingSoon = (closingSoon, consultation, now) =>
  !closingSoon ||
  (consultation.consultationType ===
    MAS_CONSULTATION_APPLICATION_TYPES.REQUEST_FOR_ADVICE &&
    closesWithinDays(consultation, CONSULTATION_CLOSING_SOON_DAYS, now))

export const matchesConsultationFilters = (
  consultation,
  filters,
  contactId,
  now
) =>
  matchesShow(filters, consultation.assignedTo?.contactId, contactId) &&
  matchesType(filters.type, consultation.consultationType) &&
  matchesArea(filters.area, consultation.marinePlanAreas) &&
  matchesClosingSoon(filters.closingSoon, consultation, now)

export const applyAssigneeList = (filters, assignees) => {
  const { show, assignee, ...rest } = filters

  if (show !== CONSULTATION_FILTER_SHOW.ASSIGNED_TO_SOMEONE_ELSE) {
    return { ...rest, ...(show && { show }) }
  }

  if (!assignees.length) {
    return rest
  }

  const knownIds = new Set(assignees.map(({ contactId }) => contactId))
  const knownAssignees = (assignee ?? []).filter((id) => knownIds.has(id))

  return {
    ...rest,
    show,
    ...(knownAssignees.length && { assignee: knownAssignees })
  }
}
