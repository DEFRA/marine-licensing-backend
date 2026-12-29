import { StatusCodes } from 'http-status-codes'
import { getContactId } from '../../../helpers/get-contact-id.js'
import { getOrganisationDetailsFromAuthToken } from '../../../helpers/get-organisation-from-token.js'
import { batchGetContactNames } from '../../../common/helpers/dynamics/get-contact-details.js'
import { getUsers as getUsersSchema } from '../models/get-users.js'
import { isConsulteeUser } from '../../../helpers/is-consultee-user.js'
import {
  getConsultationAssigneeContactIds,
  getOrganisationContactIds
} from './utils.js'
import Boom from '@hapi/boom'

const keepAllowed = (contactIds, allowedContactIds) => {
  const allowed = new Set(allowedContactIds)
  return contactIds.filter((id) => allowed.has(id))
}

// Employees: anyone who has created a project in their organisation
const getUsers = async (db, organisationId, contactIds) =>
  keepAllowed(contactIds, await getOrganisationContactIds(db, organisationId))

// Consultees (any relationship type): their organisation's consultation assignees
const getConsultees = async (db, organisationId, contactIds) =>
  keepAllowed(
    contactIds,
    await getConsultationAssigneeContactIds(db, organisationId)
  )

export const getUsersController = {
  options: {
    validate: {
      payload: getUsersSchema
    }
  },
  handler: async (request, h) => {
    const { db, auth, payload } = request
    getContactId(auth)
    const { organisationId, userRelationshipType } =
      getOrganisationDetailsFromAuthToken(auth)

    const isEmployee = userRelationshipType === 'Employee'
    const isConsultee = isConsulteeUser(auth)

    if (!organisationId || (!isEmployee && !isConsultee)) {
      throw Boom.forbidden(
        `Not authorised to get user names for this organisation`
      )
    }

    const { contactIds } = payload
    const [users, consultees] = await Promise.all([
      isEmployee ? getUsers(db, organisationId, contactIds) : [],
      isConsultee ? getConsultees(db, organisationId, contactIds) : []
    ])

    const names = await batchGetContactNames([...users, ...consultees])

    return h.response({ message: 'success', value: names }).code(StatusCodes.OK)
  }
}
