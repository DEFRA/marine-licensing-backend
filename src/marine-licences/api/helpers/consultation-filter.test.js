import {
  CONSULTATION_FILTER_SHOW,
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_STATUS
} from '../../constants/marine-licence.js'
import {
  applyAssigneeList,
  isClosedConsultation,
  isOpenConsultation,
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

const assignedTo = (id) => ({ assignedTo: id })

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

  test.each([
    [MAS_CONSULTATION_STATUS.RESPONSE_NEEDED, true],
    [MAS_CONSULTATION_STATUS.NO_RESPONSE_NEEDED, false]
  ])(
    'with no closing date and status %s, open is %s',
    (consultationStatus, expected) => {
      expect(
        isOpenConsultation(
          consultation({
            consultationStatus,
            daysToRespondForConsultees: undefined
          }),
          NOW
        )
      ).toBe(expected)
    }
  )
})

describe('isClosedConsultation', () => {
  const { RESPONDED, RESPONSE_NEEDED, NO_RESPONSE_NEEDED } =
    MAS_CONSULTATION_STATUS
  const PAST_START = '2026-11-01T09:00:00.000Z'
  const TODAY_CLOSING_START = '2026-11-06T09:00:00.000Z'

  test.each([
    [REQUEST_FOR_ADVICE, RESPONDED, undefined, true],
    [REQUEST_FOR_ADVICE, RESPONDED, PAST_START, true],
    [APPLICATION_NOTIFICATION, RESPONDED, undefined, true],
    [APPLICATION_NOTIFICATION, NO_RESPONSE_NEEDED, PAST_START, true],
    [APPLICATION_NOTIFICATION, NO_RESPONSE_NEEDED, TODAY_CLOSING_START, false],
    [APPLICATION_NOTIFICATION, NO_RESPONSE_NEEDED, undefined, false],
    [REQUEST_FOR_ADVICE, RESPONSE_NEEDED, PAST_START, false],
    [REQUEST_FOR_ADVICE, RESPONSE_NEEDED, undefined, false]
  ])(
    '%s with status %s starting %s: closed is %s',
    (consultationType, consultationStatus, consultationStartDate, expected) => {
      const row = consultation({
        consultationType,
        consultationStatus,
        ...(consultationStartDate && { consultationStartDate })
      })

      expect(isClosedConsultation(row, NOW)).toBe(expected)
    }
  )

  test('is not closed without a closing date', () => {
    expect(
      isClosedConsultation(
        consultation({
          consultationType: APPLICATION_NOTIFICATION,
          consultationStatus: NO_RESPONSE_NEEDED,
          daysToRespondForConsultees: undefined
        }),
        NOW
      )
    ).toBe(false)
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
      'a notification closing in 7 days',
      { consultationType: APPLICATION_NOTIFICATION },
      false
    ]
  ])('closing soon with %s is %s', (_, overrides, expected) => {
    const row = consultation({
      consultationStartDate: '2026-11-13T09:00:00.000Z',
      ...overrides
    })

    expect(matches(row, { closingSoon: true })).toBe(expected)
  })
})

describe('applyAssigneeList', () => {
  const assignees = ['alex', 'sam']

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
