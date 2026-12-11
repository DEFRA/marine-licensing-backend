import { vi } from 'vitest'
import { ObjectId } from 'mongodb'
import { randomUUID } from 'node:crypto'
import { getConsultationsController } from './get-consultations.js'
import { batchGetContactNames } from '../../../../shared/common/helpers/dynamics/get-contact-details.js'
import {
  CONSULTATION_FILTER_SHOW,
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_STATUS
} from '../../../constants/marine-licence.js'

const { REQUEST_FOR_ADVICE, APPLICATION_NOTIFICATION } =
  MAS_CONSULTATION_APPLICATION_TYPES
const { RESPONSE_NEEDED, NO_RESPONSE_NEEDED } = MAS_CONSULTATION_STATUS
const { ASSIGNED_TO_SOMEONE_ELSE } = CONSULTATION_FILTER_SHOW

vi.mock(
  '../../../../shared/common/helpers/dynamics/get-contact-details.js',
  () => ({
    batchGetContactNames: vi.fn()
  })
)

const NOW = new Date('2026-11-20T10:00:00.000Z')

describe('getConsultationsController', () => {
  const contactId = randomUUID()
  const relationshipId = randomUUID()
  const consulteeOrgId = randomUUID()
  const otherOrgId = randomUUID()
  const samId = randomUUID()
  const alexId = randomUUID()
  const unknownId = randomUUID()

  const contactNames = {
    [contactId]: 'Me Myself',
    [samId]: 'Sam Evans',
    [alexId]: 'alex Williams'
  }

  const auth = {
    credentials: { contactId },
    artifacts: {
      decoded: {
        relationships: [
          `${relationshipId}:${consulteeOrgId}:Consultee Org:0:Employee:0`
        ],
        roles: [`${relationshipId}:Consultee:3`],
        currentRelationshipId: relationshipId
      }
    }
  }

  const consultee = (organisationId, overrides = {}) => ({
    organisationId,
    consultationType: APPLICATION_NOTIFICATION,
    consultationStatus: NO_RESPONSE_NEEDED,
    ...overrides
  })

  const consultationRequest = (consultees, overrides = {}) => ({
    consultationStartDate: '2026-11-10T09:00:00.000Z',
    daysToRespondForConsultees: 14,
    consultees,
    ...overrides
  })

  const licence = (reference, consultationRequests, overrides = {}) => ({
    _id: new ObjectId(),
    projectName: 'Test Marine Licence Project',
    applicationReference: reference,
    marinePlanAreas: ['South inshore'],
    consultationRequests,
    ...overrides
  })

  const mixedLicences = () => [
    licence('MLA/2026/10001', [
      consultationRequest(
        [
          consultee(consulteeOrgId, {
            consultationType: REQUEST_FOR_ADVICE,
            consultationStatus: RESPONSE_NEEDED,
            assignedTo: contactId
          }),
          consultee(otherOrgId, {
            assignedTo: randomUUID()
          })
        ],
        { consultationStartDate: '2026-11-06T09:00:00.000Z' }
      )
    ]),
    licence('MLA/2026/10002', [
      consultationRequest(
        [
          consultee(consulteeOrgId, {
            assignedTo: samId
          })
        ],
        { consultationStartDate: '2026-11-14T09:00:00.000Z' }
      )
    ]),
    licence('MLA/2026/10003', [
      consultationRequest([
        consultee(consulteeOrgId, {
          consultationType: REQUEST_FOR_ADVICE,
          assignedTo: alexId
        })
      ])
    ]),
    licence('MLA/2026/10004', [
      consultationRequest([consultee(consulteeOrgId)], {
        daysToRespondForConsultees: null
      })
    ]),
    licence('MLA/2026/10005', [
      consultationRequest([
        consultee(consulteeOrgId, {
          assignedTo: alexId
        })
      ])
    ]),
    licence('MLA/2026/10006', [
      consultationRequest(
        [
          consultee(consulteeOrgId, {
            assignedTo: randomUUID()
          })
        ],
        { consultationStartDate: '2026-11-01T09:00:00.000Z' }
      )
    ])
  ]

  const getConsultations = async (licences, payload = {}) => {
    const { mockMongo, mockHandler } = global
    vi.mocked(batchGetContactNames).mockImplementation(async (contactIds) =>
      Object.fromEntries(
        contactIds
          .filter((id) => contactNames[id])
          .map((id) => [id, contactNames[id]])
      )
    )
    vi.spyOn(mockMongo, 'collection').mockImplementation(function () {
      return {
        find: vi.fn().mockReturnValue({
          toArray: vi.fn().mockResolvedValue(licences)
        })
      }
    })

    await getConsultationsController.handler(
      { db: mockMongo, auth, payload },
      mockHandler
    )

    expect(mockHandler.code).toHaveBeenCalledWith(200)
    return mockHandler.response.mock.calls[0][0].value
  }

  const row = (value, reference) =>
    value.consultations.find((r) => r.applicationReference === reference)

  const references = (value) =>
    value.consultations.map((row) => row.applicationReference).sort()

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('returns only open consultations, the open count and the other assignees once each, sorted by name', async () => {
    const value = await getConsultations([
      ...mixedLicences(),
      licence('MLA/2026/10007', [
        consultationRequest([
          consultee(consulteeOrgId, { assignedTo: unknownId })
        ])
      ])
    ])

    expect(references(value)).toEqual([
      'MLA/2026/10001',
      'MLA/2026/10002',
      'MLA/2026/10003',
      'MLA/2026/10004',
      'MLA/2026/10005',
      'MLA/2026/10007'
    ])
    expect(value.openCount).toBe(6)
    expect(value.assignees).toEqual([
      { contactId: unknownId, name: '' },
      { contactId: alexId, name: 'alex Williams' },
      { contactId: samId, name: 'Sam Evans' }
    ])
    expect(row(value, 'MLA/2026/10001').assignedTo).toEqual({
      contactId,
      name: 'Me Myself'
    })
    expect(row(value, 'MLA/2026/10004')).not.toHaveProperty('assignedTo')
  })

  test('applies show, type and closing soon together', async () => {
    const value = await getConsultations(mixedLicences(), {
      show: ASSIGNED_TO_SOMEONE_ELSE,
      type: [REQUEST_FOR_ADVICE],
      closingSoon: true
    })

    expect(references(value)).toEqual(['MLA/2026/10003'])
    expect(value.openCount).toBe(5)
  })

  test('does not match a type held by another organisation on the same licence', async () => {
    const value = await getConsultations(mixedLicences(), {
      type: [APPLICATION_NOTIFICATION]
    })

    expect(references(value)).toEqual([
      'MLA/2026/10002',
      'MLA/2026/10004',
      'MLA/2026/10005'
    ])
  })

  test('ignores a stale assignee and returns the filters it applied', async () => {
    const value = await getConsultations(mixedLicences(), {
      show: ASSIGNED_TO_SOMEONE_ELSE,
      assignee: [randomUUID()],
      type: [REQUEST_FOR_ADVICE]
    })

    expect(references(value)).toEqual(['MLA/2026/10003'])
    expect(value.appliedFilters).toEqual({
      show: ASSIGNED_TO_SOMEONE_ELSE,
      type: [REQUEST_FOR_ADVICE]
    })
  })

  test('skips a consultation request with no consultees', async () => {
    const value = await getConsultations([
      licence('MLA/2026/30001', [
        consultationRequest(undefined),
        consultationRequest([consultee(consulteeOrgId)])
      ])
    ])

    expect(references(value)).toEqual(['MLA/2026/30001'])
  })

  test('rejects a user without an approved Consultee role', async () => {
    const readerAuth = {
      ...auth,
      artifacts: {
        decoded: {
          ...auth.artifacts.decoded,
          roles: [`${relationshipId}:Reader:3`]
        }
      }
    }

    await expect(
      getConsultationsController.handler(
        { db: global.mockMongo, auth: readerAuth, payload: {} },
        global.mockHandler
      )
    ).rejects.toMatchObject({ output: { statusCode: 403 } })
  })
})
