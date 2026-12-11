import { StatusCodes } from 'http-status-codes'
import { getConsulteeOrganisationIdFromAuthToken } from '../../../../shared/helpers/is-consultee-user.js'
import { getContactId } from '../../../../shared/helpers/get-contact-id.js'
import { batchGetContactNames } from '../../../../shared/common/helpers/dynamics/get-contact-details.js'
import { getConsultations } from '../../../models/get-consultations.js'
import { findConsultations } from '../../helpers/find-consultations.js'
import {
  applyAssigneeList,
  isOpenConsultation,
  matchesConsultationFilters,
  openConsultationsQuery
} from '../../helpers/consultation-filter.js'

const collator = new Intl.Collator('en', { sensitivity: 'base' })

const getAssignees = (assigneeIds, names, contactId) =>
  assigneeIds
    .filter((assigneeId) => assigneeId !== contactId)
    .map((assigneeId) => ({ contactId: assigneeId, name: names[assigneeId] }))
    .sort((a, b) => collator.compare(a.name, b.name))

const withAssigneeName = (consultation, names) =>
  consultation.assignedTo
    ? {
        ...consultation,
        assignedTo: {
          contactId: consultation.assignedTo,
          name: names[consultation.assignedTo]
        }
      }
    : consultation

export const getConsultationsController = {
  options: {
    validate: {
      payload: getConsultations
    }
  },
  handler: async (request, h) => {
    const { db, auth } = request
    // Pick explicitly: addAuditFields adds createdAt/createdBy to POST payloads after validation
    const { show, assignee, type, closingSoon, area } = request.payload
    const filters = { show, assignee, type, closingSoon, area }
    const organisationId = getConsulteeOrganisationIdFromAuthToken(auth)
    const contactId = getContactId(auth)
    const now = new Date()

    const open = (
      await findConsultations(
        db,
        organisationId,
        openConsultationsQuery(organisationId)
      )
    ).filter((consultation) => isOpenConsultation(consultation, now))

    const assigneeIds = [
      ...new Set(open.map(({ assignedTo }) => assignedTo).filter(Boolean))
    ]
    const found = await batchGetContactNames(assigneeIds)
    const names = Object.fromEntries(
      assigneeIds.map((assigneeId) => [assigneeId, found[assigneeId] ?? ''])
    )

    const assignees = getAssignees(assigneeIds, names, contactId)
    const appliedFilters = applyAssigneeList(filters, assignees)

    const consultations = open
      .filter((consultation) =>
        matchesConsultationFilters(consultation, appliedFilters, contactId, now)
      )
      .map((consultation) => withAssigneeName(consultation, names))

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
