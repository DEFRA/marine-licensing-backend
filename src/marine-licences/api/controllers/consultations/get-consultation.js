import Boom from '@hapi/boom'
import { StatusCodes } from 'http-status-codes'
import { ObjectId } from 'mongodb'
import { getConsulteeOrganisationIdFromAuthToken } from '../../../../shared/helpers/is-consultee-user.js'
import { getMarineLicence } from '../../../models/get-marine-licence.js'
import {
  consultationProjection,
  toConsultations
} from '../../helpers/find-consultations.js'
import { getWhoMarineLicenceIsFor } from '../../helpers/get-who-marine-licence-is-for.js'
import { isClosedConsultation } from '../../helpers/consultation-filter.js'
import { applyTextRedactions } from '../../helpers/apply-text-redactions.js'
import { RedactedMarineLicenceService } from '../../services/redacted-marine-licence.service.js'

const projection = {
  ...consultationProjection,
  organisation: 1,
  contactId: 1,
  projectBackground: 1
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

    const [licence] = await new RedactedMarineLicenceService({
      db
    }).findForConsultee(organisationId, { filter: { _id }, projection })
    const [consultation] = licence
      ? toConsultations(licence, organisationId)
      : []

    if (!consultation) {
      throw Boom.notFound('Consultation not found')
    }

    return h
      .response({
        message: 'success',
        value: {
          consultation: {
            ...consultation,
            ...applicationDetails,
            isClosed: isClosedConsultation(consultation, new Date()),
            whoMarineLicenceIsFor: await getWhoMarineLicenceIsFor(licence),
            projectBackground: licence.projectBackground
          }
        }
      })
      .code(StatusCodes.OK)
  }
}
