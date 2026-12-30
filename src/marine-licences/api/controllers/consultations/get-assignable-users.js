import { StatusCodes } from 'http-status-codes'
import { getContactId } from '../../../../shared/helpers/get-contact-id.js'
import { getConsulteeOrganisationIdFromAuthToken } from '../../../../shared/helpers/is-consultee-user.js'
import { getUserName } from '../../../../shared/helpers/get-user-name.js'

// temporary: current user only; swap for the org user API when it exists
export const getAssignableContactIds = (auth) => [getContactId(auth)]

export const getAssignableUsersController = {
  handler: async (request, h) => {
    const { auth } = request
    getConsulteeOrganisationIdFromAuthToken(auth)

    const name = getUserName(auth)
    const users = Object.fromEntries(
      getAssignableContactIds(auth).map((id) => [id, name])
    )

    return h.response({ message: 'success', value: users }).code(StatusCodes.OK)
  }
}
