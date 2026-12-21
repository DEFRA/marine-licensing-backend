import { ObjectId } from 'mongodb'
import Boom from '@hapi/boom'
import { StatusCodes } from 'http-status-codes'
import {
  batchGetContactNames,
  getContactNameById
} from '../../../shared/common/helpers/dynamics/get-contact-details.js'
import {
  MARINE_LICENCE_STATUS,
  MARINE_LICENCE_SUBMITTED_STATUSES
} from '../../constants/marine-licence.js'
import { notAuthorisedMessage } from '../../../shared/constants/errors.js'
import { hydrateMarinePlanPolicies } from '../helpers/marine-plan-policies/hydrate-marine-plan-policies.js'
import { getPublicRegisterClosingDate } from '../helpers/publish-public-register-event.js'

export class MarineLicenceService {
  constructor({ db, logger }) {
    this.db = db
    this.logger = logger
  }

  async #findMarineLicenceByQuery(query) {
    const result = await this.db.collection('marine-licences').findOne(query)

    if (!result) {
      throw Boom.notFound('Marine Licence not found')
    }
    return hydrateMarinePlanPolicies(this.db, result)
  }

  async #findMarineLicenceById(id) {
    return this.#findMarineLicenceByQuery({
      _id: ObjectId.createFromHexString(id)
    })
  }

  async #getWhoMarineLicenceIsFor(marineLicence) {
    return (
      marineLicence.organisation?.name ||
      getContactNameById({ contactId: marineLicence.contactId })
    )
  }

  async #addResolvedByNames(marineLicence) {
    const resolvedTasks = (marineLicence.applicationTasks ?? []).filter(
      (task) => task.resolvedBy
    )
    if (!resolvedTasks.length) {
      return
    }

    const names = await batchGetContactNames(
      resolvedTasks.map((task) => task.resolvedBy)
    )
    for (const task of resolvedTasks) {
      task.resolvedByName = names[task.resolvedBy] ?? null
    }
  }

  async getMarineLicenceById({
    id,
    currentUserId,
    includeWhoMarineLicenceIsFor = false
  }) {
    const marineLicence = await this.#findMarineLicenceById(id)
    if (currentUserId && currentUserId !== marineLicence.contactId) {
      this.logger.info(
        { event: { action: 'authorization_check', outcome: 'failure' } },
        `Authorization error in getMarineLicenceById: licence ${id}, user ${currentUserId}, owner ${marineLicence.contactId}`
      )
      throw Boom.forbidden(notAuthorisedMessage)
    }

    const isOwnerViewingDraft =
      currentUserId && marineLicence.status === MARINE_LICENCE_STATUS.DRAFT
    if (includeWhoMarineLicenceIsFor && !isOwnerViewingDraft) {
      marineLicence.whoMarineLicenceIsFor =
        await this.#getWhoMarineLicenceIsFor(marineLicence)
    }
    await this.#addResolvedByNames(marineLicence)
    return marineLicence
  }

  async getConsultationMarineLicenceById({ id, organisationId }) {
    const marineLicence = await this.#findMarineLicenceByQuery({
      _id: ObjectId.createFromHexString(id),
      'consultationRequests.consultees.organisationId': organisationId
    })
    marineLicence.whoMarineLicenceIsFor =
      await this.#getWhoMarineLicenceIsFor(marineLicence)
    return marineLicence
  }

  async getMarineLicenceByApplicationReference(applicationReference) {
    const marineLicence = await this.#findMarineLicenceByQuery({
      applicationReference
    })
    marineLicence.whoMarineLicenceIsFor =
      await this.#getWhoMarineLicenceIsFor(marineLicence)
    return marineLicence
  }

  async getPublicMarineLicenceById(id) {
    const marineLicence = await this.#findMarineLicenceById(id)

    if (!MARINE_LICENCE_SUBMITTED_STATUSES.includes(marineLicence?.status)) {
      this.logger.info(
        { event: { action: 'authorization_check', outcome: 'failure' } },
        `Authorization error in getPublicMarineLicenceById: licence ${id}`
      )
      throw Boom.forbidden(notAuthorisedMessage)
    }

    // The public must not learn that a withholding decision is pending.
    marineLicence.status = MARINE_LICENCE_STATUS.SUBMITTED
    marineLicence.whoMarineLicenceIsFor =
      await this.#getWhoMarineLicenceIsFor(marineLicence)
    return marineLicence
  }

  async getPublicMarineLicenceByReference(applicationReference) {
    try {
      const marineLicence = await this.#findMarineLicenceByQuery({
        applicationReference
      })

      const isConsultationStarted =
        marineLicence.publicRegisterSubmitted === true

      const isNothingWithheld =
        marineLicence.publicRegister?.withholdConsent === 'no'

      if (!isConsultationStarted || !isNothingWithheld) {
        throw Boom.forbidden(notAuthorisedMessage)
      }

      // The public sees Submitted while the applicant has an open task.
      marineLicence.status = MARINE_LICENCE_STATUS.SUBMITTED

      marineLicence.closingDate = getPublicRegisterClosingDate(
        marineLicence.consultationRequests
      )

      marineLicence.whoMarineLicenceIsFor =
        await this.#getWhoMarineLicenceIsFor(marineLicence)

      return marineLicence
    } catch (error) {
      if (
        Boom.isBoom(error, StatusCodes.NOT_FOUND) ||
        Boom.isBoom(error, StatusCodes.FORBIDDEN)
      ) {
        this.logger.info(
          { event: { action: 'authorization_check', outcome: 'failure' } },
          `Authorization error in getPublicMarineLicenceByReference: licence ${applicationReference}`
        )
        throw Boom.forbidden(notAuthorisedMessage)
      }
      throw error
    }
  }
}
