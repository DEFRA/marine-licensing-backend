import Boom from '@hapi/boom'
import { StatusCodes } from 'http-status-codes'
import { ObjectId } from 'mongodb'
import { getConsulteeOrganisationIdFromAuthToken } from '../../../../shared/helpers/is-consultee-user.js'
import { collectionMarineLicences } from '../../../../shared/common/constants/db-collections.js'
import { getMarineLicence } from '../../../models/get-marine-licence.js'
import { findConsultations } from '../../helpers/find-consultations.js'
import { getWhoMarineLicenceIsFor } from '../../helpers/get-who-marine-licence-is-for.js'
import { isClosedConsultation } from '../../helpers/consultation-filter.js'
import { applyTextRedactions } from '../../helpers/apply-text-redactions.js'

const getApplicationDetails = async (db, _id) => {
  const marineLicence = await db.collection(collectionMarineLicences).findOne(
    { _id },
    {
      projection: {
        organisation: 1,
        contactId: 1,
        projectBackground: 1,
        'redactions.projectBackground': 1
      }
    }
  )

  return {
    whoMarineLicenceIsFor: await getWhoMarineLicenceIsFor(marineLicence),
    projectBackground: applyTextRedactions(marineLicence).projectBackground
  }
}

export const getConsultationController = {
  options: {
    validate: {
      params: getMarineLicence
    }
  },
  handler: async (request, h) => {
    const { db, auth, params } = request
    const organisationId = getConsulteeOrganisationIdFromAuthToken(auth)
    const _id = ObjectId.createFromHexString(params.id)

    const [consultation] = await findConsultations(db, organisationId, { _id })

    if (!consultation) {
      throw Boom.notFound('Consultation not found')
    }

    const applicationDetails = await getApplicationDetails(db, _id)

    return h
      .response({
        message: 'success',
        value: {
          consultation: {
            ...consultation,
            ...applicationDetails,
            isClosed: isClosedConsultation(consultation, new Date())
          }
        }
      })
      .code(StatusCodes.OK)
  }
}
