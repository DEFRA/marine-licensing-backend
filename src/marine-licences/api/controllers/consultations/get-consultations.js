import { StatusCodes } from 'http-status-codes'
import { getConsulteeOrganisationIdFromAuthToken } from '../../../../shared/helpers/is-consultee-user.js'
import { getContactId } from '../../../../shared/helpers/get-contact-id.js'
import { CONSULTATION_CLOSING_SOON_DAYS } from '../../../constants/marine-licence.js'
import { getConsultations } from '../../../models/get-consultations.js'
import { findConsultations } from '../../helpers/find-consultations.js'
import {
  applyAssigneeList,
  buildConsultationFilter
} from '../../helpers/consultation-filter.js'
import {
  closesWithinDays,
  isOpenByClosingDate
} from '../../helpers/consultation-closing-date.js'

const collator = new Intl.Collator('en', { sensitivity: 'base' })

const getAssignees = (consultations, contactId) => {
  const names = new Map()

  for (const { assignedTo } of consultations) {
    if (assignedTo?.contactId && assignedTo.contactId !== contactId) {
      names.set(assignedTo.contactId, assignedTo.name ?? '')
    }
  }

  return [...names]
    .map(([assigneeContactId, name]) => ({
      contactId: assigneeContactId,
      name
    }))
    .sort((a, b) => collator.compare(a.name, b.name))
}

export const getConsultationsController = {
  options: {
    validate: {
      payload: getConsultations
    }
  },
  handler: async (request, h) => {
    const { db, auth } = request
    // Pick explicitly: addAuditFields adds createdAt/createdBy to POST payloads after validation
    const { show, assignee, type, closingSoon, area } = request.payload ?? {}
    const filters = { show, assignee, type, closingSoon, area }
    const organisationId = getConsulteeOrganisationIdFromAuthToken(auth)
    const contactId = getContactId(auth)
    const now = new Date()

    const open = (
      await findConsultations(
        db,
        organisationId,
        buildConsultationFilter({}, contactId)
      )
    ).filter((row) => isOpenByClosingDate(row, now))

    const assignees = getAssignees(open, contactId)
    const appliedFilters = applyAssigneeList(filters, assignees)

    const consultations = (
      await findConsultations(
        db,
        organisationId,
        buildConsultationFilter(appliedFilters, contactId)
      )
    ).filter((row) =>
      appliedFilters.closingSoon
        ? closesWithinDays(row, CONSULTATION_CLOSING_SOON_DAYS, now)
        : isOpenByClosingDate(row, now)
    )

    return h
      .response({
        message: 'success',
        value: {
          consultations,
          openCount: open.length,
          assignees,
          appliedFilters
        }
      })
      .code(StatusCodes.OK)
  }
}
