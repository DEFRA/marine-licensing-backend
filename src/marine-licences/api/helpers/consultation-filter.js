import {
  CONSULTATION_CLOSING_SOON_DAYS,
  CONSULTATION_FILTER_SHOW,
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_STATUS,
  RESPONDABLE_CONSULTATION_STATUSES
} from '../../constants/marine-licence.js'
import {
  closesWithinDays,
  getDaysUntilClosing
} from './consultation-closing-date.js'

export const isOpenConsultation = (consultation, now) => {
  const { consultationStatus } = consultation

  if (!RESPONDABLE_CONSULTATION_STATUSES.includes(consultationStatus)) {
    return false
  }

  const daysUntilClosing = getDaysUntilClosing(consultation, now)

  return daysUntilClosing === null
    ? consultationStatus === MAS_CONSULTATION_STATUS.RESPONSE_NEEDED
    : daysUntilClosing >= 0
}

export const isClosedConsultation = (consultation, now) => {
  const { consultationStatus } = consultation

  if (consultationStatus === MAS_CONSULTATION_STATUS.RESPONDED) {
    return true
  }

  if (consultationStatus !== MAS_CONSULTATION_STATUS.NO_RESPONSE_NEEDED) {
    return false
  }

  const daysUntilClosing = getDaysUntilClosing(consultation, now)

  return daysUntilClosing !== null && daysUntilClosing < 0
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
  matchesShow(filters, consultation.assignedTo, contactId) &&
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

  const knownAssignees = (assignee ?? []).filter((id) => assignees.includes(id))

  return {
    ...rest,
    show,
    ...(knownAssignees.length && { assignee: knownAssignees })
  }
}
