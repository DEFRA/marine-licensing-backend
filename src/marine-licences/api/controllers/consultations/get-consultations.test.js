import { vi } from 'vitest'
import { ObjectId } from 'mongodb'
import { randomUUID } from 'node:crypto'
import { getConsultationsController } from './get-consultations.js'
import {
  CONSULTATION_FILTER_SHOW,
  CONSULTATION_VIEW,
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_STATUS
} from '../../../constants/marine-licence.js'

const { REQUEST_FOR_ADVICE, APPLICATION_NOTIFICATION } =
  MAS_CONSULTATION_APPLICATION_TYPES
const { RESPONSE_NEEDED, NO_RESPONSE_NEEDED, RESPONDED } =
  MAS_CONSULTATION_STATUS
const { ASSIGNED_TO_SOMEONE_ELSE } = CONSULTATION_FILTER_SHOW

const NOW = new Date('2026-11-20T10:00:00.000Z')

describe('getConsultationsController', () => {
  const contactId = randomUUID()
  const relationshipId = randomUUID()
  const consulteeOrgId = randomUUID()
  const otherOrgId = randomUUID()
  const samId = randomUUID()
  const alexId = randomUUID()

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
      consultationRequest(
        [
          consultee(consulteeOrgId, {
            consultationType: REQUEST_FOR_ADVICE,
            consultationStatus: RESPONSE_NEEDED
          })
        ],
        { daysToRespondForConsultees: null }
      )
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
    ]),
    licence('MLA/2026/10007', [
      consultationRequest([consultee(consulteeOrgId)], {
        daysToRespondForConsultees: null
      })
    ])
  ]

  const getConsultations = async (licences, payload = {}) => {
    const { mockMongo, mockHandler } = global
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

  test('returns only open consultations, the open count and the other assignees once each', async () => {
    const value = await getConsultations(mixedLicences())

    expect(references(value)).toEqual([
      'MLA/2026/10001',
      'MLA/2026/10002',
      'MLA/2026/10003',
      'MLA/2026/10004',
      'MLA/2026/10005'
    ])
    expect(value.openCount).toBe(5)
    expect(value.closedCount).toBe(1)
    expect(value.assignees).toEqual([samId, alexId])
    expect(row(value, 'MLA/2026/10001').assignedTo).toBe(contactId)
    expect(row(value, 'MLA/2026/10004')).not.toHaveProperty('assignedTo')
  })

  test('returns only closed consultations for the closed view, ignoring filters', async () => {
    const value = await getConsultations(
      [
        ...mixedLicences(),
        licence('MLA/2026/10008', [
          consultationRequest([
            consultee(consulteeOrgId, {
              consultationType: REQUEST_FOR_ADVICE,
              consultationStatus: RESPONDED
            })
          ])
        ]),
        licence('MLA/2026/10009', [
          consultationRequest(
            [
              consultee(consulteeOrgId, {
                consultationType: REQUEST_FOR_ADVICE,
                consultationStatus: RESPONSE_NEEDED
              })
            ],
            { consultationStartDate: '2026-10-01T09:00:00.000Z' }
          )
        ])
      ],
      { view: CONSULTATION_VIEW.CLOSED, type: [APPLICATION_NOTIFICATION] }
    )

    expect(references(value)).toEqual(['MLA/2026/10006', 'MLA/2026/10008'])
    expect(value).toMatchObject({
      openCount: 5,
      closedCount: 2,
      assignees: [],
      appliedFilters: {}
    })
  })

  test('does not match a type held by another organisation on the same licence', async () => {
    const value = await getConsultations(mixedLicences(), {
      type: [APPLICATION_NOTIFICATION]
    })

    expect(references(value)).toEqual(['MLA/2026/10002', 'MLA/2026/10005'])
  })

  test('ignores a stale assignee and returns the filters it applied', async () => {
    const value = await getConsultations(mixedLicences(), {
      show: ASSIGNED_TO_SOMEONE_ELSE,
      assignee: [randomUUID()],
      type: [REQUEST_FOR_ADVICE],
      closingSoon: true
    })

    expect(references(value)).toEqual(['MLA/2026/10003'])
    expect(value.appliedFilters).toEqual({
      show: ASSIGNED_TO_SOMEONE_ELSE,
      type: [REQUEST_FOR_ADVICE],
      closingSoon: true
    })
  })

  test('returns a row for each consultation request that includes the organisation', async () => {
    const value = await getConsultations([
      licence('MLA/2026/30001', [
        consultationRequest(undefined),
        consultationRequest([consultee(otherOrgId)]),
        consultationRequest([consultee(consulteeOrgId)]),
        consultationRequest([consultee(consulteeOrgId)], {
          consultationStartDate: '2026-11-12T09:00:00.000Z'
        })
      ])
    ])

    expect(value.consultations.map((row) => row.consultationStartDate)).toEqual(
      ['2026-11-10T09:00:00.000Z', '2026-11-12T09:00:00.000Z']
    )
    expect(new Set(value.consultations.map((row) => row.id)).size).toBe(1)
  })

  test('returns the redacted application name', async () => {
    const value = await getConsultations([
      licence(
        'MLA/2026/40001',
        [consultationRequest([consultee(consulteeOrgId)])],
        {
          projectName: 'Moorings for Jo Bloggs',
          redactions: {
            projectName: { redactedText: 'Moorings for ***REDACTED***' }
          }
        }
      )
    ])

    expect(row(value, 'MLA/2026/40001').projectName).toBe(
      'Moorings for ***REDACTED***'
    )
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
