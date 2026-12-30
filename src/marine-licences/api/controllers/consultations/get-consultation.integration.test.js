import { setupTestServer } from '../../../../../tests/test-server.js'
import { makeGetRequest } from '../../../../../tests/server-requests.js'
import { mockCredentials } from '../../../../../tests/test.fixture.js'
import { insertMarineLicence } from '../../../../../tests/test-helpers.js'
import { vi } from 'vitest'
import { getContactNameById } from '../../../../shared/common/helpers/dynamics/get-contact-details.js'
import {
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_STATUS
} from '../../../constants/marine-licence.js'
import { randomUUID } from 'node:crypto'

vi.mock(
  '../../../../shared/common/helpers/dynamics/get-contact-details.js',
  () => ({
    getContactNameById: vi.fn().mockResolvedValue('Jordan Lee')
  })
)

const { REQUEST_FOR_ADVICE } = MAS_CONSULTATION_APPLICATION_TYPES
const { RESPONSE_NEEDED, RESPONDED } = MAS_CONSULTATION_STATUS

describe('GET /marine-licence/consultation/{id} - integration tests', async () => {
  const getServer = await setupTestServer()
  const relationshipId = randomUUID()
  const consulteeOrgId = randomUUID()
  const otherOrgId = randomUUID()

  const consultee = (organisationId) => ({
    organisationId,
    consultationType: REQUEST_FOR_ADVICE,
    consultationStatus: RESPONSE_NEEDED
  })

  const getConsultation = (id) =>
    makeGetRequest({
      server: getServer(),
      url: `/marine-licence/consultation/${id}`,
      contactId: randomUUID(),
      relationships: [
        `${relationshipId}:${consulteeOrgId}:Consultee Org:0:Employee:0`
      ],
      roles: [`${relationshipId}:Consultee:3`],
      currentRelationshipId: relationshipId
    })

  test('returns the consultation for a licence the organisation is consulted on', async () => {
    const { _id } = await insertMarineLicence({
      applicationReference: 'MLA/2026/00001',
      consultationRequests: [
        {
          consultationStartDate: '2026-06-01T00:00:00.000Z',
          consultees: [consultee(otherOrgId)]
        },
        {
          consultationStartDate: '2026-03-01T00:00:00.000Z',
          consultees: [consultee(otherOrgId), consultee(consulteeOrgId)]
        }
      ]
    })

    const { statusCode, body } = await getConsultation(_id.toString())

    expect(statusCode).toBe(200)
    expect(body.consultation).toEqual({
      id: _id.toString(),
      projectName: 'Test Marine Licence Project',
      applicationReference: 'MLA/2026/00001',
      marinePlanAreas: [],
      consultationType: REQUEST_FOR_ADVICE,
      consultationStatus: RESPONSE_NEEDED,
      consultationStartDate: '2026-03-01T00:00:00.000Z',
      projectBackground: 'Test project background',
      whoMarineLicenceIsFor: 'Jordan Lee',
      closingDate: null,
      isClosed: false
    })
    expect(getContactNameById).toHaveBeenCalledWith({
      contactId: mockCredentials.contactId
    })
  })

  test('returns the organisation name and the redacted application name and summary of works', async () => {
    const { _id } = await insertMarineLicence({
      organisation: { id: randomUUID(), name: 'Dart Estuary Moorings Ltd' },
      projectName: 'Moorings for Jo Bloggs',
      projectBackground: 'Replace buoys at 12 High Street',
      redactions: {
        projectName: { redactedText: 'Moorings for ***REDACTED***' },
        projectBackground: {
          redactedText: 'Replace buoys at ***REDACTED***'
        }
      },
      consultationRequests: [
        {
          consultationStartDate: '2026-03-01T00:00:00.000Z',
          consultees: [consultee(consulteeOrgId)]
        }
      ]
    })

    const { statusCode, body } = await getConsultation(_id.toString())

    expect(statusCode).toBe(200)
    expect(body.consultation).toMatchObject({
      whoMarineLicenceIsFor: 'Dart Estuary Moorings Ltd',
      projectName: 'Moorings for ***REDACTED***',
      projectBackground: 'Replace buoys at ***REDACTED***'
    })
    expect(body.consultation).not.toHaveProperty('redactions')
    expect(body.consultation).not.toHaveProperty('organisation')
    expect(body.consultation).not.toHaveProperty('contactId')
  })

  test('returns a responded consultation as closed, with who responded and when', async () => {
    const respondedBy = { contactId: randomUUID(), name: 'Jordan Lee' }
    const { _id } = await insertMarineLicence({
      consultationRequests: [
        {
          consultationStartDate: '2026-03-01T00:00:00.000Z',
          daysToRespondForConsultees: 14,
          consultees: [
            {
              ...consultee(consulteeOrgId),
              consultationStatus: RESPONDED,
              response: 'No objection',
              respondedBy,
              respondedAt: new Date('2026-03-10T12:00:00.000Z')
            }
          ]
        }
      ]
    })

    const { statusCode, body } = await getConsultation(_id.toString())

    expect(statusCode).toBe(200)
    expect(body.consultation).toMatchObject({
      consultationStatus: RESPONDED,
      response: 'No objection',
      respondedBy,
      respondedAt: '2026-03-10T12:00:00.000Z',
      isClosed: true
    })
  })

  test('returns 404 when the organisation is not consulted on the licence', async () => {
    const { _id } = await insertMarineLicence({
      consultationRequests: [
        {
          consultationStartDate: '2026-03-01T00:00:00.000Z',
          consultees: [consultee(otherOrgId)]
        }
      ]
    })

    const { statusCode } = await getConsultation(_id.toString())

    expect(statusCode).toBe(404)
    expect(getContactNameById).not.toHaveBeenCalled()
  })
})
