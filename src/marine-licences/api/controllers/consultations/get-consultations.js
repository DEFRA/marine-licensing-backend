import { StatusCodes } from 'http-status-codes'
import { getConsulteeOrganisationIdFromAuthToken } from '../../../../shared/helpers/is-consultee-user.js'
import { getContactId } from '../../../../shared/helpers/get-contact-id.js'
import { getConsultations } from '../../../models/get-consultations.js'
import { findConsultations } from '../../helpers/find-consultations.js'
import {
  applyAssigneeList,
  isClosedConsultation,
  isOpenConsultation,
  matchesConsultationFilters
} from '../../helpers/consultation-filter.js'
import { CONSULTATION_VIEW } from '../../../constants/marine-licence.js'

const getOpenView = (open, filters, contactId, now) => {
  const assignees = [
    ...new Set(open.map(({ assignedTo }) => assignedTo).filter(Boolean))
  ].filter((assigneeId) => assigneeId !== contactId)
  const appliedFilters = applyAssigneeList(filters, assignees)

  return {
    consultations: open.filter((consultation) =>
      matchesConsultationFilters(consultation, appliedFilters, contactId, now)
    ),
    assignees,
    appliedFilters
  }
}

export const getConsultationsController = {
  options: {
    validate: {
      payload: getConsultations
    }
  },
  handler: async (request, h) => {
    const { db, auth } = request
    const { view, show, assignee, type, closingSoon, area } = request.payload
    const organisationId = getConsulteeOrganisationIdFromAuthToken(auth)
    const contactId = getContactId(auth)
    const now = new Date()

    const all = await findConsultations(db, organisationId)
    const open = all.filter((consultation) =>
      isOpenConsultation(consultation, now)
    )
    const closed = all.filter((consultation) =>
      isClosedConsultation(consultation, now)
    )

    const viewValue =
      view === CONSULTATION_VIEW.CLOSED
        ? { consultations: closed, assignees: [], appliedFilters: {} }
        : getOpenView(
            open,
            { show, assignee, type, closingSoon, area },
            contactId,
            now
          )

    return h
      .response({
        message: 'success',
        value: {
          ...viewValue,
          openCount: open.length,
          closedCount: closed.length
        }
      })
      .code(StatusCodes.OK)
  }
}
