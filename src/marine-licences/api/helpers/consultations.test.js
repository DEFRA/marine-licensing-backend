import { formatClosingDate, getClosingDate } from './consultations.js'

describe('getClosingDate', () => {
  test('adds the response period to the start date', () => {
    expect(getClosingDate('2026-10-20T09:00:00.000Z', 27)).toBe(
      '2026-11-16T00:00:00.000Z'
    )
  })

  test('starts from the London date during BST', () => {
    expect(getClosingDate('2026-06-22T23:30:00.000Z', 21)).toBe(
      '2026-07-14T00:00:00.000Z'
    )
  })

  test('counts across the end of BST', () => {
    expect(getClosingDate('2026-10-20T00:00:00.000Z', 14)).toBe(
      '2026-11-03T00:00:00.000Z'
    )
  })

  test.each([
    [undefined, 21],
    ['2026-10-20T09:00:00.000Z', undefined]
  ])(
    'returns null when the start date is %s or the duration is %s',
    (consultationStartDate, duration) => {
      expect(getClosingDate(consultationStartDate, duration)).toBeNull()
    }
  )
})

describe('formatClosingDate', () => {
  test('formats the closing date for display', () => {
    expect(formatClosingDate('2026-10-20T09:00:00.000Z', 27)).toBe(
      '16 November 2026'
    )
  })

  test('returns an empty string when there is no closing date', () => {
    expect(formatClosingDate(undefined, 27)).toBe('')
  })
})
