import {
  closesWithinDays,
  getDaysUntilClosing,
  isOpenByClosingDate
} from './consultation-closing-date.js'

const NOW = new Date('2026-11-20T10:00:00.000Z')

const consultation = (consultationStartDate, daysToRespondForConsultees) => ({
  consultationStartDate,
  daysToRespondForConsultees
})

describe('getDaysUntilClosing', () => {
  test.each([
    ['closes today', '2026-11-06T09:00:00.000Z', 14, 0],
    ['closes tomorrow', '2026-11-07T09:00:00.000Z', 14, 1],
    ['closes in 7 days', '2026-11-13T09:00:00.000Z', 14, 7],
    ['closed yesterday', '2026-11-05T09:00:00.000Z', 14, -1]
  ])('%s', (_, start, daysToRespondForConsultees, expected) => {
    expect(
      getDaysUntilClosing(consultation(start, daysToRespondForConsultees), NOW)
    ).toBe(expected)
  })

  test('uses the London calendar date of the start, not the UTC date', () => {
    expect(
      getDaysUntilClosing(
        consultation('2026-07-01T23:30:00.000Z', 14),
        new Date('2026-07-16T10:00:00.000Z')
      )
    ).toBe(0)
  })

  test('counts calendar days across the end of BST', () => {
    expect(
      getDaysUntilClosing(
        consultation('2026-10-20T09:00:00.000Z', 14),
        new Date('2026-10-27T00:30:00.000Z')
      )
    ).toBe(7)
  })

  test('uses the London date of now just after midnight in BST', () => {
    expect(
      getDaysUntilClosing(
        consultation('2026-06-01T09:00:00.000Z', 14),
        new Date('2026-06-14T23:30:00.000Z')
      )
    ).toBe(0)
  })

  test.each([
    ['no start date', consultation(undefined, 14)],
    ['an invalid start date', consultation('not-a-date', 14)],
    ['no days to respond', consultation('2026-11-06T09:00:00.000Z', undefined)],
    [
      'a negative days to respond',
      consultation('2026-11-06T09:00:00.000Z', -1)
    ],
    [
      'a fractional days to respond',
      consultation('2026-11-06T09:00:00.000Z', 1.5)
    ]
  ])('returns null for %s', (_, row) => {
    expect(getDaysUntilClosing(row, NOW)).toBeNull()
  })
})

describe('isOpenByClosingDate', () => {
  test('is open when closing today', () => {
    expect(
      isOpenByClosingDate(consultation('2026-11-06T09:00:00.000Z', 14), NOW)
    ).toBe(true)
  })

  test('is not open once the closing date has passed', () => {
    expect(
      isOpenByClosingDate(consultation('2026-11-05T09:00:00.000Z', 14), NOW)
    ).toBe(false)
  })

  test('is open when the closing date is unknown', () => {
    expect(
      isOpenByClosingDate(consultation('2026-11-05T09:00:00.000Z'), NOW)
    ).toBe(true)
  })
})

describe('closesWithinDays', () => {
  test.each([
    ['day 0', '2026-11-06T09:00:00.000Z', true],
    ['day 7', '2026-11-13T09:00:00.000Z', true],
    ['day 8', '2026-11-14T09:00:00.000Z', false],
    ['already closed', '2026-11-05T09:00:00.000Z', false]
  ])('%s', (_, start, expected) => {
    expect(closesWithinDays(consultation(start, 14), 7, NOW)).toBe(expected)
  })

  test('excludes a consultation with no closing date', () => {
    expect(
      closesWithinDays(consultation('2026-11-06T09:00:00.000Z'), 7, NOW)
    ).toBe(false)
  })
})
