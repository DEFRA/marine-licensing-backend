import {
  CONSULTATION_FILTER_SHOW,
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_STATUS
} from '../../constants/marine-licence.js'
import {
  applyAssigneeList,
  isOpenConsultation,
  latestRoundPerLicence,
  matchesConsultationFilters
} from './consultation-filter.js'

const { ALL, ASSIGNED_TO_ME, UNASSIGNED, ASSIGNED_TO_SOMEONE_ELSE } =
  CONSULTATION_FILTER_SHOW
const { REQUEST_FOR_ADVICE, APPLICATION_NOTIFICATION } =
  MAS_CONSULTATION_APPLICATION_TYPES

const NOW = new Date('2026-11-20T10:00:00.000Z')
const contactId = 'me'

const consultation = (overrides = {}) => ({
  id: 'licence-1',
  consultationType: REQUEST_FOR_ADVICE,
  consultationStatus: MAS_CONSULTATION_STATUS.RESPONSE_NEEDED,
  consultationStartDate: '2026-11-10T09:00:00.000Z',
  daysToRespondForConsultees: 14,
  marinePlanAreas: ['South inshore'],
  ...overrides
})

const assignedTo = (id) => ({ assignedTo: { contactId: id, name: id } })

const matches = (row, filters) =>
  matchesConsultationFilters(row, filters, contactId, NOW)

describe('isOpenConsultation', () => {
  test.each([
    MAS_CONSULTATION_STATUS.RESPONSE_NEEDED,
    MAS_CONSULTATION_STATUS.NO_RESPONSE_NEEDED
  ])('is open with status %s before the closing date', (consultationStatus) => {
    expect(isOpenConsultation(consultation({ consultationStatus }), NOW)).toBe(
      true
    )
  })

  test('is not open once responded', () => {
    expect(
      isOpenConsultation(
        consultation({ consultationStatus: MAS_CONSULTATION_STATUS.RESPONDED }),
        NOW
      )
    ).toBe(false)
  })

  test('is not open after the closing date', () => {
    expect(
      isOpenConsultation(
        consultation({ consultationStartDate: '2026-11-01T09:00:00.000Z' }),
        NOW
      )
    ).toBe(false)
  })
})

describe('latestRoundPerLicence', () => {
  test('keeps the round with the latest start date for each licence', () => {
    const older = consultation({ consultationStartDate: '2026-11-01' })
    const newer = consultation({ consultationStartDate: '2026-11-10' })
    const otherLicence = consultation({ id: 'licence-2' })

    expect(latestRoundPerLicence([newer, older, otherLicence])).toEqual([
      newer,
      otherLicence
    ])
    expect(latestRoundPerLicence([older, newer])).toEqual([newer])
  })
})

describe('matchesConsultationFilters', () => {
  test.each([{}, { show: ALL }])('matches everything with %j', (filters) => {
    expect(matches(consultation(), filters)).toBe(true)
  })

  test.each([
    [ASSIGNED_TO_ME, assignedTo(contactId), true],
    [ASSIGNED_TO_ME, assignedTo('alex'), false],
    [ASSIGNED_TO_ME, {}, false],
    [UNASSIGNED, {}, true],
    [UNASSIGNED, assignedTo('alex'), false],
    [ASSIGNED_TO_SOMEONE_ELSE, assignedTo('alex'), true],
    [ASSIGNED_TO_SOMEONE_ELSE, assignedTo(contactId), false],
    [ASSIGNED_TO_SOMEONE_ELSE, {}, false]
  ])('show=%s with %j is %s', (show, overrides, expected) => {
    expect(matches(consultation(overrides), { show })).toBe(expected)
  })

  test('assigned to someone else with names matches only those names', () => {
    const filters = { show: ASSIGNED_TO_SOMEONE_ELSE, assignee: ['alex'] }

    expect(matches(consultation(assignedTo('alex')), filters)).toBe(true)
    expect(matches(consultation(assignedTo('sam')), filters)).toBe(false)
  })

  test('type matches any selected type', () => {
    expect(
      matches(consultation(), {
        type: [APPLICATION_NOTIFICATION, REQUEST_FOR_ADVICE]
      })
    ).toBe(true)
    expect(matches(consultation(), { type: [APPLICATION_NOTIFICATION] })).toBe(
      false
    )
  })

  test('area matches any selected area as a whole name, ignoring case', () => {
    const row = consultation({ marinePlanAreas: ['South inshore'] })

    expect(matches(row, { area: ['East Offshore', 'South Inshore'] })).toBe(
      true
    )
    expect(matches(row, { area: ['South West Inshore'] })).toBe(false)
  })

  test.each([
    ['a request for advice closing in 7 days', {}, true],
    [
      'a request for advice closing in 8 days',
      { consultationStartDate: '2026-11-14T09:00:00.000Z' },
      false
    ],
    [
      'a notification closing in 7 days',
      { consultationType: APPLICATION_NOTIFICATION },
      false
    ],
    [
      'a request for advice with no closing date',
      { daysToRespondForConsultees: undefined },
      false
    ]
  ])('closing soon with %s is %s', (_, overrides, expected) => {
    const row = consultation({
      consultationStartDate: '2026-11-13T09:00:00.000Z',
      ...overrides
    })

    expect(matches(row, { closingSoon: true })).toBe(expected)
  })

  test('requires every filter to match', () => {
    const row = consultation(assignedTo(contactId))

    expect(
      matches(row, {
        show: ASSIGNED_TO_ME,
        type: [REQUEST_FOR_ADVICE],
        area: ['South Inshore']
      })
    ).toBe(true)
    expect(
      matches(row, {
        show: ASSIGNED_TO_ME,
        type: [REQUEST_FOR_ADVICE],
        area: ['East Offshore']
      })
    ).toBe(false)
  })
})

describe('applyAssigneeList', () => {
  const assignees = [
    { contactId: 'alex', name: 'Alex Williams' },
    { contactId: 'sam', name: 'Sam Evans' }
  ]

  test('drops assignee ids when show is not assigned-to-someone-else', () => {
    expect(
      applyAssigneeList(
        {
          show: UNASSIGNED,
          assignee: ['alex'],
          type: [REQUEST_FOR_ADVICE]
        },
        assignees
      )
    ).toEqual({ show: UNASSIGNED, type: [REQUEST_FOR_ADVICE] })
  })

  test('keeps only assignee ids that are in the list', () => {
    expect(
      applyAssigneeList(
        { show: ASSIGNED_TO_SOMEONE_ELSE, assignee: ['alex', 'gone'] },
        assignees
      )
    ).toEqual({ show: ASSIGNED_TO_SOMEONE_ELSE, assignee: ['alex'] })
  })

  test('falls back to anyone else when every assignee id is stale', () => {
    expect(
      applyAssigneeList(
        { show: ASSIGNED_TO_SOMEONE_ELSE, assignee: ['gone'] },
        assignees
      )
    ).toEqual({ show: ASSIGNED_TO_SOMEONE_ELSE })
  })

  test('falls back to all consultations when nobody else has an open consultation', () => {
    expect(
      applyAssigneeList(
        {
          show: ASSIGNED_TO_SOMEONE_ELSE,
          assignee: ['alex'],
          area: ['South Inshore']
        },
        []
      )
    ).toEqual({ area: ['South Inshore'] })
  })
})
