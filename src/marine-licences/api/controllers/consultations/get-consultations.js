import { StatusCodes } from 'http-status-codes'
import { getConsulteeOrganisationIdFromAuthToken } from '../../../../shared/helpers/is-consultee-user.js'
import { getContactId } from '../../../../shared/helpers/get-contact-id.js'
import { getConsultations } from '../../../models/get-consultations.js'
import { findConsultations } from '../../helpers/find-consultations.js'
import {
  applyAssigneeList,
  isOpenConsultation,
  latestRoundPerLicence,
  matchesConsultationFilters,
  openConsultationsQuery
} from '../../helpers/consultation-filter.js'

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

    const open = latestRoundPerLicence(
      (
        await findConsultations(
          db,
          organisationId,
          openConsultationsQuery(organisationId)
        )
      ).filter((consultation) => isOpenConsultation(consultation, now))
    )

    const assignees = getAssignees(open, contactId)
    const appliedFilters = applyAssigneeList(filters, assignees)

    const consultations = open.filter((consultation) =>
      matchesConsultationFilters(consultation, appliedFilters, contactId, now)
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
