import { StatusCodes } from 'http-status-codes'
import { getConsulteeOrganisationIdFromAuthToken } from '../../../../shared/helpers/is-consultee-user.js'
import { getContactId } from '../../../../shared/helpers/get-contact-id.js'
import { getConsultations } from '../../../models/get-consultations.js'
import { findConsultations } from '../../helpers/find-consultations.js'
import {
  applyAssigneeList,
  isOpenConsultation,
  matchesConsultationFilters,
  openConsultationsQuery
} from '../../helpers/consultation-filter.js'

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

    const assignees = [
      ...new Set(open.map(({ assignedTo }) => assignedTo).filter(Boolean))
    ].filter((assigneeId) => assigneeId !== contactId)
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
