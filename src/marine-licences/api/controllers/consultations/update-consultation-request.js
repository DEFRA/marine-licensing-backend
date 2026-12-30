import Boom from '@hapi/boom'
import { StatusCodes } from 'http-status-codes'
import { ObjectId } from 'mongodb'
import { collectionMarineLicences } from '../../../../shared/common/constants/db-collections.js'
import { getConsulteeOrganisationIdFromAuthToken } from '../../../../shared/helpers/is-consultee-user.js'
import { getContactId } from '../../../../shared/helpers/get-contact-id.js'
import { getUserName } from '../../../../shared/helpers/get-user-name.js'
import { isClosedConsultation } from '../../helpers/consultation-filter.js'
import { updateConsultationRequestSchema } from '../../../models/consultation-request.js'
import {
  MAS_CONSULTATION_STATUS,
  MARINE_LICENCE_DYNAMICS_EVENT_ACTION,
  RESPONDABLE_CONSULTATION_STATUSES
} from '../../../constants/marine-licence.js'
import { config } from '../../../../config.js'
import { addToDynamicsQueue } from '../../../../shared/common/helpers/dynamics/index.js'
import { structureErrorForECS } from '../../../../shared/common/helpers/logging/logger.js'
import {
  markFailedToSendToDynamics,
  outboundKey
} from '../../helpers/dynamics/worker-processor.js'
import {
  DYNAMICS_QUEUE_TYPES,
  DYNAMICS_REQUEST_ACTIONS
} from '../../../../shared/common/constants/request-queue.js'

const alreadyRespondedError = (id) =>
  Boom.conflict(
    `Consultation in Marine Licence ${id} has already been responded to`
  )

const closedError = (id) =>
  Boom.conflict(`Consultation in Marine Licence ${id} is closed`)

const findOrganisationConsultation = (marineLicence, organisationId) => {
  const isOrganisation = (consultee) =>
    consultee.organisationId === organisationId
  const { consultationRequests } = marineLicence
  const consultationRequestIndex = consultationRequests.findIndex(
    ({ consultees }) => consultees.some(isOrganisation)
  )
  const consultationRequest = consultationRequests[consultationRequestIndex]

  return {
    consultationRequestIndex,
    consultation: {
      ...consultationRequest,
      ...consultationRequest.consultees.find(isOrganisation)
    }
  }
}

const assertCanRespond = (consultation, id) => {
  if (
    !RESPONDABLE_CONSULTATION_STATUSES.includes(consultation.consultationStatus)
  ) {
    throw alreadyRespondedError(id)
  }

  if (isClosedConsultation(consultation, new Date())) {
    throw closedError(id)
  }
}

const updateConsultee = async (
  request,
  { organisationId, consultationRequestIndex, marineLicenceId }
) => {
  const { payload, db, auth } = request
  const { id, response, updatedAt, updatedBy } = payload

  const marineLicences = db.collection(collectionMarineLicences)

  const consulteeToUpdate = `consultationRequests.${consultationRequestIndex}.consultees`

  const { matchedCount } = await marineLicences.updateOne(
    {
      _id: marineLicenceId,
      [consulteeToUpdate]: {
        $elemMatch: {
          organisationId,
          consultationStatus: { $in: RESPONDABLE_CONSULTATION_STATUSES }
        }
      }
    },
    {
      $set: {
        [`${consulteeToUpdate}.$[consultee].response`]: response,
        [`${consulteeToUpdate}.$[consultee].consultationStatus`]:
          MAS_CONSULTATION_STATUS.RESPONDED,
        [`${consulteeToUpdate}.$[consultee].respondedBy`]: {
          contactId: getContactId(auth),
          name: getUserName(auth)
        },
        [`${consulteeToUpdate}.$[consultee].respondedAt`]: new Date(),
        updatedAt,
        updatedBy
      },
      $unset: { [`${consulteeToUpdate}.$[consultee].assignedTo`]: '' }
    },
    {
      arrayFilters: [
        {
          'consultee.organisationId': organisationId,
          'consultee.consultationStatus': {
            $in: RESPONDABLE_CONSULTATION_STATUSES
          }
        }
      ]
    }
  )

  if (matchedCount === 0) {
    throw alreadyRespondedError(id)
  }
}

const queueResponseForDynamics = async (
  request,
  { applicationReference, response, organisationId }
) => {
  const action = DYNAMICS_REQUEST_ACTIONS.SEND_CONSULTATION_RESPONSE
  try {
    await addToDynamicsQueue({
      request,
      applicationReference,
      action,
      type: DYNAMICS_QUEUE_TYPES.MARINE_LICENCE,
      response,
      organisationId
    })
  } catch (error) {
    request.logger.error(
      {
        ...structureErrorForECS(error),
        event: {
          action: MARINE_LICENCE_DYNAMICS_EVENT_ACTION.MARKED_FAILED,
          outcome: 'failure',
          reference: applicationReference,
          reason: 'Enqueue failed; no automatic retry'
        }
      },
      `Failed to queue consultation response for ${applicationReference} to Dynamics; marked failed`
    )
    await markFailedToSendToDynamics(
      request.db,
      applicationReference,
      outboundKey({ action, organisationId })
    )
  }
}

export const updateConsultationRequestController = {
  options: {
    payload: {
      parse: true,
      output: 'data'
    },
    validate: {
      query: false,
      payload: updateConsultationRequestSchema
    }
  },
  handler: async (request, h) => {
    try {
      const { payload, db, auth } = request
      const { id, response } = payload
      const organisationId = getConsulteeOrganisationIdFromAuthToken(auth)

      const marineLicenceId = ObjectId.createFromHexString(id)
      const marineLicences = db.collection(collectionMarineLicences)

      const marineLicence = await marineLicences.findOne(
        {
          _id: marineLicenceId,
          'consultationRequests.consultees.organisationId': organisationId
        },
        { projection: { applicationReference: 1, consultationRequests: 1 } }
      )

      if (!marineLicence) {
        throw Boom.notFound(`Consultation not found in Marine Licence ${id}`)
      }

      const { consultationRequestIndex, consultation } =
        findOrganisationConsultation(marineLicence, organisationId)

      assertCanRespond(consultation, id)

      await updateConsultee(request, {
        organisationId,
        consultationRequestIndex,
        marineLicenceId
      })

      const { isDynamicsEnabled } = config.get('dynamics')
      if (isDynamicsEnabled) {
        await queueResponseForDynamics(request, {
          applicationReference: marineLicence.applicationReference,
          response,
          organisationId
        })
      }

      return h.response({ message: 'success' }).code(StatusCodes.OK)
    } catch (error) {
      if (error.isBoom) {
        throw error
      }

      throw Boom.internal(
        `Error updating consultation request: ${error.message}`
      )
    }
  }
}
