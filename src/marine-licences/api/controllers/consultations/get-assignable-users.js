import { StatusCodes } from 'http-status-codes'
import { getContactId } from '../../../../shared/helpers/get-contact-id.js'
import { getConsulteeOrganisationIdFromAuthToken } from '../../../../shared/helpers/is-consultee-user.js'

// temporary: current user only; swap for the org user API when it exists
export const getAssignableContactIds = (auth) => [getContactId(auth)]

export const getAssignableUsersController = {
  handler: async (request, h) => {
    const { auth } = request
    getConsulteeOrganisationIdFromAuthToken(auth)

    const { firstName, lastName } = auth.artifacts.decoded
    const name = [firstName, lastName].filter(Boolean).join(' ')
    const users = Object.fromEntries(
      getAssignableContactIds(auth).map((id) => [id, name])
    )

    return h.response({ message: 'success', value: users }).code(StatusCodes.OK)
  }
}
