import Boom from '@hapi/boom'
import { StatusCodes } from 'http-status-codes'
import { ObjectId } from 'mongodb'
import { collectionMarineLicences } from '../../../../shared/common/constants/db-collections.js'
import { getConsulteeOrganisationIdFromAuthToken } from '../../../../shared/helpers/is-consultee-user.js'
import { assignConsultationSchema } from '../../../models/consultation-request.js'
import { ASSIGNABLE_CONSULTATION_STATUSES } from '../../../constants/marine-licence.js'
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
      const { ids, user, updatedAt, updatedBy } = payload
      const organisationId = getConsulteeOrganisationIdFromAuthToken(auth)

      if (user !== null && !getAssignableContactIds(auth).includes(user)) {
        throw Boom.forbidden('Not authorised to assign consultation to user')
      }

      const marineLicences = db.collection(collectionMarineLicences)
      const assignableForOrg = {
        organisationId,
        consultationStatus: { $in: ASSIGNABLE_CONSULTATION_STATUSES }
      }
      const filter = {
        _id: { $in: ids.map((id) => ObjectId.createFromHexString(id)) },
        'consultationRequests.consultees': { $elemMatch: assignableForOrg }
      }

      const consultationCount = await marineLicences.countDocuments(filter)
      if (consultationCount !== ids.length) {
        throw Boom.notFound(
          'Consultation not found in one or more Marine Licences'
        )
      }

      await marineLicences.updateMany(
        filter,
        {
          $set: {
            'consultationRequests.$[req].consultees.$[thisOrg].assignedTo':
              user,
            updatedAt,
            updatedBy
          }
        },
        {
          arrayFilters: [
            // not `$[]`: it would fail on requests with null/missing consultees
            { 'req.consultees': { $elemMatch: assignableForOrg } },
            {
              'thisOrg.organisationId': organisationId,
              'thisOrg.consultationStatus': {
                $in: ASSIGNABLE_CONSULTATION_STATUSES
              }
            }
          ]
        }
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
