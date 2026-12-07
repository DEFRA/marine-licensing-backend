import { getConsultations } from './get-consultations.js'

const ASSIGNEE_ID = '3f2a1b7c-5d4e-4f6a-8b9c-0d1e2f3a4b5c'

describe('getConsultations schema', () => {
  test('accepts an empty payload', () => {
    expect(getConsultations.validate({}).error).toBeUndefined()
  })

  test('accepts a null payload', () => {
    expect(getConsultations.validate(null).error).toBeUndefined()
  })

  test('accepts every filter together and turns single values into arrays', () => {
    const { error, value } = getConsultations.validate({
      show: 'assigned-to-someone-else',
      assignee: ASSIGNEE_ID,
      type: 'REQUEST_FOR_ADVICE',
      closingSoon: true,
      area: 'South Inshore'
    })

    expect(error).toBeUndefined()
    expect(value).toEqual({
      show: 'assigned-to-someone-else',
      assignee: [ASSIGNEE_ID],
      type: ['REQUEST_FOR_ADVICE'],
      closingSoon: true,
      area: ['South Inshore']
    })
  })

  test.each([
    ['an unknown show value', { show: 'everyone' }],
    ['an unknown type', { type: ['OTHER'] }],
    ['an unknown area', { area: ['Atlantis'] }],
    [
      'a non-uuid assignee',
      { show: 'assigned-to-someone-else', assignee: ['x'] }
    ],
    [
      'an assignee without show=assigned-to-someone-else',
      { show: 'unassigned', assignee: [ASSIGNEE_ID] }
    ],
    ['a non-boolean closingSoon', { closingSoon: 'soon' }],
    ['an unknown key', { status: 'RESPONDED' }]
  ])('rejects %s', (_, payload) => {
    expect(getConsultations.validate(payload).error).toBeDefined()
  })
})
