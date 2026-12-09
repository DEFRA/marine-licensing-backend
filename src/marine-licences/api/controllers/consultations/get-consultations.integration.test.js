import { vi } from 'vitest'
import { setupTestServer } from '../../../../../tests/test-server.js'
import { makePostRequest } from '../../../../../tests/server-requests.js'
import { insertMarineLicence } from '../../../../../tests/test-helpers.js'
import { ObjectId } from 'mongodb'
import { randomUUID } from 'node:crypto'
import {
  CONSULTATION_FILTER_SHOW,
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_STATUS
} from '../../../constants/marine-licence.js'

const { REQUEST_FOR_ADVICE, APPLICATION_NOTIFICATION } =
  MAS_CONSULTATION_APPLICATION_TYPES
const { RESPONSE_NEEDED, NO_RESPONSE_NEEDED, RESPONDED } =
  MAS_CONSULTATION_STATUS
const { ASSIGNED_TO_SOMEONE_ELSE } = CONSULTATION_FILTER_SHOW

const NOW = new Date('2026-11-20T10:00:00.000Z')

describe('POST /marine-licence/consultations - integration tests', async () => {
  const getServer = await setupTestServer()
  const contactId = randomUUID()
  const relationshipId = randomUUID()
  const consulteeOrgId = randomUUID()
  const otherOrgId = randomUUID()
  const samId = randomUUID()
  const alexId = randomUUID()

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const consultee = (organisationId, overrides = {}) => ({
    organisationId,
    consultationType: APPLICATION_NOTIFICATION,
    consultationStatus: NO_RESPONSE_NEEDED,
    notes: `Notes for ${organisationId}`,
    ...overrides
  })

  const getConsultations = (
    payload,
    roles = [`${relationshipId}:Consultee:3`]
  ) =>
    makePostRequest({
      server: getServer(),
      url: '/marine-licence/consultations',
      contactId,
      payload,
      relationships: [
        `${relationshipId}:${consulteeOrgId}:Consultee Org:0:Employee:0`
      ],
      roles,
      currentRelationshipId: relationshipId
    })

  const licence = ({
    reference,
    startDate = '2026-11-10T09:00:00.000Z',
    daysToRespondForConsultees = 14,
    areas = ['South inshore'],
    consultees
  }) => ({
    _id: new ObjectId(),
    applicationReference: reference,
    marinePlanAreas: areas,
    consultationRequests: [
      {
        consultationStartDate: startDate,
        daysToRespondForConsultees,
        consultees
      }
    ]
  })

  const references = (body) =>
    body.consultations.map((row) => row.applicationReference).sort()

  test('returns one row per licence with its matching consultation, days to respond and marine plan areas', async () => {
    const forOrg = new ObjectId()

    await Promise.all([
      insertMarineLicence({
        _id: forOrg,
        applicationReference: 'MLA/2026/00002',
        marinePlanAreas: ['South inshore', 'South West inshore'],
        consultationRequests: [
          {
            consultationStartDate: '2026-11-10T00:00:00.000Z',
            daysToRespondForConsultees: 14,
            consultees: [consultee(consulteeOrgId), consultee(otherOrgId)]
          },
          {
            consultationStartDate: '2026-11-11T00:00:00.000Z',
            consultees: [consultee(otherOrgId)]
          }
        ]
      }),
      insertMarineLicence({
        _id: new ObjectId(),
        consultationRequests: [
          {
            consultationStartDate: '2026-11-01T00:00:00.000Z',
            consultees: [consultee(otherOrgId)]
          }
        ]
      }),
      insertMarineLicence({ _id: new ObjectId() })
    ])

    const { statusCode, body } = await getConsultations()

    expect(statusCode).toBe(200)
    expect(body).toEqual({
      consultations: [
        {
          id: forOrg.toString(),
          projectName: 'Test Marine Licence Project',
          applicationReference: 'MLA/2026/00002',
          marinePlanAreas: ['South inshore', 'South West inshore'],
          consultationType: APPLICATION_NOTIFICATION,
          consultationStatus: NO_RESPONSE_NEEDED,
          consultationStartDate: '2026-11-10T00:00:00.000Z',
          daysToRespondForConsultees: 14,
          notes: `Notes for ${consulteeOrgId}`
        }
      ],
      openCount: 1,
      assignees: [],
      appliedFilters: {}
    })
  })

  describe('with a mix of consultations', () => {
    beforeEach(async () => {
      await Promise.all(
        [
          licence({
            reference: 'MLA/2026/10001',
            startDate: '2026-11-06T09:00:00.000Z',
            consultees: [
              consultee(consulteeOrgId, {
                consultationType: REQUEST_FOR_ADVICE,
                consultationStatus: RESPONSE_NEEDED,
                assignedTo: { contactId, name: 'Me Myself' }
              }),
              consultee(otherOrgId, {
                assignedTo: { contactId: randomUUID(), name: 'Other Org Olly' }
              })
            ]
          }),
          licence({
            reference: 'MLA/2026/10002',
            startDate: '2026-11-14T09:00:00.000Z',
            areas: ['South West inshore', 'East offshore'],
            consultees: [
              consultee(consulteeOrgId, {
                assignedTo: { contactId: samId, name: 'Sam Evans' }
              })
            ]
          }),
          licence({
            reference: 'MLA/2026/10003',
            areas: ['North East inshore'],
            consultees: [
              consultee(consulteeOrgId, {
                consultationType: REQUEST_FOR_ADVICE,
                assignedTo: { contactId: alexId, name: 'Alex Williams' }
              })
            ]
          }),
          licence({
            reference: 'MLA/2026/10004',
            daysToRespondForConsultees: null,
            consultees: [
              consultee(consulteeOrgId, { assignedTo: { name: 'No Id' } })
            ]
          }),
          licence({
            reference: 'MLA/2026/10005',
            consultees: [
              consultee(consulteeOrgId, {
                consultationStatus: RESPONDED,
                assignedTo: { contactId: randomUUID(), name: 'Responded Rita' }
              })
            ]
          }),
          licence({
            reference: 'MLA/2026/10006',
            startDate: '2026-11-01T09:00:00.000Z',
            consultees: [
              consultee(consulteeOrgId, {
                assignedTo: { contactId: randomUUID(), name: 'Closed Colin' }
              })
            ]
          })
        ].map(insertMarineLicence)
      )
    })

    test('returns only open consultations, the open count and the other assignees sorted by name', async () => {
      const { statusCode, body } = await getConsultations()

      expect(statusCode).toBe(200)
      expect(references(body)).toEqual([
        'MLA/2026/10001',
        'MLA/2026/10002',
        'MLA/2026/10003',
        'MLA/2026/10004'
      ])
      expect(body.openCount).toBe(4)
      expect(body.assignees).toEqual([
        { contactId: alexId, name: 'Alex Williams' },
        { contactId: samId, name: 'Sam Evans' }
      ])
      expect(
        body.consultations.find(
          (row) => row.applicationReference === 'MLA/2026/10004'
        )
      ).not.toHaveProperty('assignedTo')
    })

    test.each([
      [
        { show: ASSIGNED_TO_SOMEONE_ELSE, assignee: [contactId] },
        ['MLA/2026/10002', 'MLA/2026/10003']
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
      const { statusCode, body } = await getConsultations(payload)

      expect(statusCode).toBe(200)
      expect(references(body)).toEqual(expected)
    })

    test('does not match a type held by another organisation on the same licence', async () => {
      const { body } = await getConsultations({
        type: [APPLICATION_NOTIFICATION]
      })

      expect(references(body)).toEqual(['MLA/2026/10002', 'MLA/2026/10004'])
    })

    test('ignores a stale assignee and returns the filters it applied', async () => {
      const { body } = await getConsultations({
        show: ASSIGNED_TO_SOMEONE_ELSE,
        assignee: [randomUUID()],
        type: [REQUEST_FOR_ADVICE]
      })

      expect(references(body)).toEqual(['MLA/2026/10003'])
      expect(body.appliedFilters).toEqual({
        show: ASSIGNED_TO_SOMEONE_ELSE,
        type: [REQUEST_FOR_ADVICE]
      })
    })
  })

  test('shows only the latest round when the organisation has two open rounds on one licence', async () => {
    await insertMarineLicence({
      _id: new ObjectId(),
      applicationReference: 'MLA/2026/20001',
      consultationRequests: [
        {
          consultationStartDate: '2026-10-01T09:00:00.000Z',
          daysToRespondForConsultees: 60,
          consultees: [
            consultee(consulteeOrgId, {
              consultationStatus: RESPONSE_NEEDED,
              notes: 'Round 1'
            })
          ]
        },
        {
          consultationStartDate: '2026-11-15T09:00:00.000Z',
          daysToRespondForConsultees: 14,
          consultees: [
            consultee(consulteeOrgId, {
              consultationStatus: RESPONSE_NEEDED,
              notes: 'Round 2'
            })
          ]
        }
      ]
    })

    const { body } = await getConsultations()

    expect(body.openCount).toBe(1)
    expect(body.consultations).toEqual([
      expect.objectContaining({
        applicationReference: 'MLA/2026/20001',
        consultationStartDate: '2026-11-15T09:00:00.000Z',
        notes: 'Round 2'
      })
    ])
  })

  test('returns 400 for an invalid filter', async () => {
    const { statusCode } = await getConsultations({ show: 'everyone' })

    expect(statusCode).toBe(400)
  })

  test('returns 403 when the user does not have the Consultee role', async () => {
    const { statusCode } = await getConsultations({}, [
      `${relationshipId}:Reader:3`
    ])

    expect(statusCode).toBe(403)
  })
})
