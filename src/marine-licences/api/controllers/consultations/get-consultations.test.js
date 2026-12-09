import { vi } from 'vitest'
import { ObjectId } from 'mongodb'
import { randomUUID } from 'node:crypto'
import { getConsultationsController } from './get-consultations.js'
import {
  CONSULTATION_FILTER_SHOW,
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_STATUS
} from '../../../constants/marine-licence.js'

const { REQUEST_FOR_ADVICE, APPLICATION_NOTIFICATION } =
  MAS_CONSULTATION_APPLICATION_TYPES
const { RESPONSE_NEEDED, NO_RESPONSE_NEEDED } = MAS_CONSULTATION_STATUS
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

  const round = (consultees, overrides = {}) => ({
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
      round(
        [
          consultee(consulteeOrgId, {
            consultationType: REQUEST_FOR_ADVICE,
            consultationStatus: RESPONSE_NEEDED,
            assignedTo: { contactId, name: 'Me Myself' }
          }),
          consultee(otherOrgId, {
            assignedTo: { contactId: randomUUID(), name: 'Other Org Olly' }
          })
        ],
        { consultationStartDate: '2026-11-06T09:00:00.000Z' }
      )
    ]),
    licence('MLA/2026/10002', [
      round(
        [
          consultee(consulteeOrgId, {
            assignedTo: { contactId: samId, name: 'Sam Evans' }
          })
        ],
        { consultationStartDate: '2026-11-14T09:00:00.000Z' }
      )
    ]),
    licence('MLA/2026/10003', [
      round([
        consultee(consulteeOrgId, {
          consultationType: REQUEST_FOR_ADVICE,
          assignedTo: { contactId: alexId, name: 'alex Williams' }
        })
      ])
    ]),
    licence('MLA/2026/10004', [
      round([consultee(consulteeOrgId, { assignedTo: { name: 'No Id' } })], {
        daysToRespondForConsultees: null
      })
    ]),
    licence('MLA/2026/10005', [
      round([
        consultee(consulteeOrgId, {
          assignedTo: { contactId: alexId, name: 'alex Williams' }
        })
      ])
    ]),
    licence('MLA/2026/10006', [
      round(
        [
          consultee(consulteeOrgId, {
            assignedTo: { contactId: randomUUID(), name: 'Closed Colin' }
          })
        ],
        { consultationStartDate: '2026-11-01T09:00:00.000Z' }
      )
    ])
  ]

  const getConsultations = async (licences, payload) => {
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
        round([consultee(consulteeOrgId, { assignedTo: { contactId: 'x' } })])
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
      { contactId: 'x', name: '' },
      { contactId: alexId, name: 'alex Williams' },
      { contactId: samId, name: 'Sam Evans' }
    ])
    expect(
      value.consultations.find(
        (row) => row.applicationReference === 'MLA/2026/10004'
      )
    ).not.toHaveProperty('assignedTo')
  })

  test.each([
    [
      { show: ASSIGNED_TO_SOMEONE_ELSE, assignee: [contactId] },
      ['MLA/2026/10002', 'MLA/2026/10003', 'MLA/2026/10005']
    ],
    [
      {
        show: ASSIGNED_TO_SOMEONE_ELSE,
        type: [REQUEST_FOR_ADVICE],
        closingSoon: true
      },
      ['MLA/2026/10003']
    ]
  ])('filters %j', async (payload, expected) => {
    const value = await getConsultations(mixedLicences(), payload)

    expect(references(value)).toEqual(expected)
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

  test('shows only the latest round when the organisation has two open rounds on one licence', async () => {
    const value = await getConsultations([
      licence('MLA/2026/20001', [
        round([consultee(consulteeOrgId, { notes: 'Round 1' })], {
          consultationStartDate: '2026-10-01T09:00:00.000Z',
          daysToRespondForConsultees: 60
        }),
        round([consultee(consulteeOrgId, { notes: 'Round 2' })], {
          consultationStartDate: '2026-11-15T09:00:00.000Z'
        })
      ])
    ])

    expect(value.openCount).toBe(1)
    expect(value.consultations).toEqual([
      expect.objectContaining({
        consultationStartDate: '2026-11-15T09:00:00.000Z',
        notes: 'Round 2'
      })
    ])
  })

  test('skips a round with no consultees', async () => {
    const value = await getConsultations([
      licence('MLA/2026/30001', [
        round(undefined),
        round([consultee(consulteeOrgId)])
      ])
    ])

    expect(references(value)).toEqual(['MLA/2026/30001'])
  })
})
