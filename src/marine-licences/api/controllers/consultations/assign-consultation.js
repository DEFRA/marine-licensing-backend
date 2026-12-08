import Boom from '@hapi/boom'
import { StatusCodes } from 'http-status-codes'
import { ObjectId } from 'mongodb'
import { collectionMarineLicences } from '../../../../shared/common/constants/db-collections.js'
import { getConsulteeOrganisationIdFromAuthToken } from '../../../../shared/helpers/is-consultee-user.js'
import { assignConsultationSchema } from '../../../models/consultation-request.js'
import { getAssignableContactIds } from './get-assignable-users.js'

export const assignConsultationController = {
  options: {
    payload: {
      parse: true,
      output: 'data'
    },
    validate: {
      query: false,
      payload: assignConsultationSchema
    }
  },
  handler: async (request, h) => {
    try {
      const { payload, db, auth } = request
      const { id, user, updatedAt, updatedBy } = payload
      const organisationId = getConsulteeOrganisationIdFromAuthToken(auth)

      if (!getAssignableContactIds(auth).includes(user)) {
        throw Boom.forbidden('Not authorised to assign consultation to user')
      }

      const marineLicenceId = ObjectId.createFromHexString(id)
      const marineLicences = db.collection(collectionMarineLicences)

      const marineLicence = await marineLicences.findOne(
        {
          _id: marineLicenceId,
          'consultationRequests.consultees.organisationId': organisationId
        },
        { projection: { consultationRequests: 1 } }
      )

      if (!marineLicence) {
        throw Boom.notFound(`Consultation not found in Marine Licence ${id}`)
      }

      const consultationRequestIndex =
        marineLicence.consultationRequests.findIndex(({ consultees }) =>
          consultees.some(
            (consultee) => consultee.organisationId === organisationId
          )
        )

      await marineLicences.updateOne(
        { _id: marineLicenceId },
        {
          $set: {
            [`consultationRequests.${consultationRequestIndex}.consultees.$[consultee].assignedTo`]:
              user,
            updatedAt,
            updatedBy
          }
        },
        { arrayFilters: [{ 'consultee.organisationId': organisationId }] }
      )

      return h.response({ message: 'success' }).code(StatusCodes.OK)
    } catch (error) {
      if (error.isBoom) {
        throw error
      }

      throw Boom.internal(`Error assigning consultation: ${error.message}`)
    }
  }
}
