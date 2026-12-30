import Boom from '@hapi/boom'
import { ObjectId } from 'mongodb'
import { collectionMarineLicences } from '../../../shared/common/constants/db-collections.js'
import { getWhoMarineLicenceIsFor } from '../helpers/get-who-marine-licence-is-for.js'
import { normaliseResponse } from '../helpers/marine-plan-policies/filter-current-policy-responses.js'
import { hydrateMarinePlanPolicies } from '../helpers/marine-plan-policies/hydrate-marine-plan-policies.js'

const isObject = (value) => typeof value === 'object' && value !== null

const isTextRedaction = (redaction) =>
  isObject(redaction) && 'redactedText' in redaction

const overlayRedactions = (value, redactions) => {
  if (!isObject(value)) {
    return value
  }

  const result = Array.isArray(value) ? [...value] : { ...value }

  for (const [key, redaction] of Object.entries(redactions)) {
    if (!(key in value)) {
      continue
    }

    result[key] = redactValue(value[key], redaction)

    // Coded fields are stored beside a display copy (activitySubType and
    // activitySubTypeLabel) that would otherwise reveal the redacted value.
    const labelKey = `${key}Label`
    if (isTextRedaction(redaction) && labelKey in value) {
      result[labelKey] = redaction.redactedText
    }
  }

  return result
}

const redactValue = (value, redaction) => {
  if (isTextRedaction(redaction)) {
    return redaction.redactedText
  }

  if (isObject(redaction) && !('withhold' in redaction)) {
    return overlayRedactions(value, redaction)
  }

  return value
}

// Policy responses are redacted at `<policyCode>.response`, a path that legacy
// responses stored as plain strings don't have.
const normalisePolicyResponses = ({
  marinePlanPolicyResponses,
  ...marineLicence
}) => ({
  ...marineLicence,
  ...(marinePlanPolicyResponses && {
    marinePlanPolicyResponses: Object.fromEntries(
      Object.entries(marinePlanPolicyResponses).map(([code, value]) => [
        code,
        normaliseResponse(value)
      ])
    )
  })
})

// Uploaded files keep the site name in their feature properties, under keys that
// vary by file type, so all properties are cleared when the name is redacted.
const clearRedactedSiteProperties = (siteDetails, redactions) =>
  siteDetails.map((site, index) =>
    isTextRedaction(redactions?.[index]?.siteName) && site.geoJSON?.features
      ? {
          ...site,
          geoJSON: {
            ...site.geoJSON,
            features: site.geoJSON.features.map((feature) => ({
              ...feature,
              properties: {}
            }))
          }
        }
      : site
  )

// Redactions mirror the licence's own shape (see buildFieldPath), so each
// redactedText replaces the value at the same path. Withheld locations and
// documents are not text and are left for the caller to handle.
const applyTextRedactions = ({ redactions, ...marineLicence }) => {
  const redacted = overlayRedactions(
    normalisePolicyResponses(marineLicence),
    redactions ?? {}
  )

  return {
    ...redacted,
    ...(redacted.siteDetails && {
      siteDetails: clearRedactedSiteProperties(
        redacted.siteDetails,
        redactions?.siteDetails
      )
    })
  }
}

export class RedactedMarineLicenceService {
  constructor({ db }) {
    this.db = db
  }

  async find(filter, projection) {
    const marineLicences = await this.db
      .collection(collectionMarineLicences)
      .find(
        filter,
        projection && { projection: { ...projection, redactions: 1 } }
      )
      .toArray()

    return marineLicences.map(applyTextRedactions)
  }

  findForConsultee(organisationId, { filter = {}, projection } = {}) {
    return this.find(
      {
        ...filter,
        'consultationRequests.consultees.organisationId': organisationId
      },
      projection
    )
  }

  async getForConsulteeById({ id, organisationId }) {
    const [marineLicence] = await this.findForConsultee(organisationId, {
      filter: { _id: ObjectId.createFromHexString(id) }
    })

    if (!marineLicence) {
      throw Boom.notFound('Marine Licence not found')
    }

    await hydrateMarinePlanPolicies(this.db, marineLicence)
    marineLicence.whoMarineLicenceIsFor =
      await getWhoMarineLicenceIsFor(marineLicence)
    return marineLicence
  }
}
