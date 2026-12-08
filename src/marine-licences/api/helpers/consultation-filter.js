import {
  CONSULTATION_FILTER_SHOW,
  MAS_CONSULTATION_STATUS
} from '../../constants/marine-licence.js'

const OPEN_STATUSES = [
  MAS_CONSULTATION_STATUS.RESPONSE_NEEDED,
  MAS_CONSULTATION_STATUS.NO_RESPONSE_NEEDED
]

const ASSIGNEE_FIELD = 'assignedTo.contactId'

const escapeRegExp = (value) =>
  value.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)

const getAssigneeCondition = ({ show, assignee }, contactId) => {
  if (show === CONSULTATION_FILTER_SHOW.ASSIGNED_TO_ME) {
    return { [ASSIGNEE_FIELD]: contactId }
  }

  if (show === CONSULTATION_FILTER_SHOW.UNASSIGNED) {
    return { [ASSIGNEE_FIELD]: null }
  }

  if (show === CONSULTATION_FILTER_SHOW.ASSIGNED_TO_SOMEONE_ELSE) {
    return {
      [ASSIGNEE_FIELD]: assignee?.length
        ? { $in: assignee, $ne: contactId }
        : { $nin: [contactId, null] }
    }
  }

  return {}
}

const getAreaCondition = (area) =>
  area?.length
    ? {
        marinePlanAreas: {
          $in: area.map((name) => new RegExp(`^${escapeRegExp(name)}$`, 'i'))
        }
      }
    : {}

export const buildConsultationFilter = (filters, contactId) => {
  const safeFilters = filters ?? {}
  const { type, area } = safeFilters

  return {
    licenceFilter: getAreaCondition(area),
    consulteeFilter: {
      consultationStatus: { $in: OPEN_STATUSES },
      ...(type?.length && { consultationType: { $in: type } }),
      ...getAssigneeCondition(safeFilters, contactId)
    }
  }
}

export const applyAssigneeList = (filters, assignees) => {
  const { show, assignee, ...rest } = filters ?? {}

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
