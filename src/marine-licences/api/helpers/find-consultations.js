import Boom from '@hapi/boom'
import { collectionMarineLicences } from '../../../shared/common/constants/db-collections.js'

export const findConsultations = async (
  db,
  organisationId,
  { licenceFilter = {}, consulteeFilter = {} } = {}
) => {
  const consulteeMatch = { ...consulteeFilter, organisationId }

  const marineLicences = await db
    .collection(collectionMarineLicences)
    .find(
      {
        ...licenceFilter,
        'consultationRequests.consultees': { $elemMatch: consulteeMatch }
      },
      {
        projection: {
          projectName: 1,
          applicationReference: 1,
          marinePlanAreas: 1,
          consultationRequests: {
            $elemMatch: { consultees: { $elemMatch: consulteeMatch } }
          }
        }
      }
    )
    .toArray()

  return marineLicences.map(
    ({
      _id,
      projectName,
      applicationReference,
      marinePlanAreas,
      consultationRequests
    }) => {
      const [
        { consultationStartDate, daysToRespondForConsultees, consultees }
      ] = consultationRequests
      const consultee = consultees.find(
        (consulteeInOrganisation) =>
          consulteeInOrganisation.organisationId === organisationId
      )
      if (!consultee) {
        throw Boom.badRequest('Consultee not found for this organisation')
      }
      const {
        consultationType,
        consultationStatus,
        response,
        notes,
        assignedTo
      } = consultee

      return {
        id: _id.toString(),
        projectName,
        applicationReference,
        marinePlanAreas: marinePlanAreas ?? [],
        consultationType,
        consultationStatus,
        consultationStartDate,
        daysToRespondForConsultees,
        response,
        notes,
        ...(assignedTo?.contactId && { assignedTo })
      }
    }
  )
}
