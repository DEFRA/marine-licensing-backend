import {
  CONSULTATION_FILTER_SHOW,
  CONSULTATION_VIEW,
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_STATUS
} from '../constants/marine-licence.js'
import { getConsultations } from './get-consultations.js'

const ASSIGNEE_ID = '3f2a1b7c-5d4e-4f6a-8b9c-0d1e2f3a4b5c'

describe('getConsultations schema', () => {
  test('accepts an empty payload', () => {
    expect(getConsultations.validate({}).error).toBeUndefined()
  })

  test('rejects a null payload', () => {
    expect(getConsultations.validate(null).error).toBeDefined()
  })

  test('accepts every filter together and turns single values into arrays', () => {
    const { error, value } = getConsultations.validate({
      show: CONSULTATION_FILTER_SHOW.ASSIGNED_TO_SOMEONE_ELSE,
      assignee: ASSIGNEE_ID,
      type: MAS_CONSULTATION_APPLICATION_TYPES.REQUEST_FOR_ADVICE,
      closingSoon: true,
      area: 'South Inshore'
    })

    expect(error).toBeUndefined()
    expect(value).toEqual({
      view: CONSULTATION_VIEW.OPEN,
      show: CONSULTATION_FILTER_SHOW.ASSIGNED_TO_SOMEONE_ELSE,
      assignee: [ASSIGNEE_ID],
      type: [MAS_CONSULTATION_APPLICATION_TYPES.REQUEST_FOR_ADVICE],
      closingSoon: true,
      area: ['South Inshore']
    })
  })

  test.each(Object.values(CONSULTATION_VIEW))('accepts view %s', (view) => {
    expect(getConsultations.validate({ view }).value).toEqual({ view })
  })

  test.each([
    ['an unknown view', { view: 'missed' }],
    ['an unknown show value', { show: 'everyone' }],
    ['an unknown type', { type: ['OTHER'] }],
    ['an unknown area', { area: ['Atlantis'] }],
    [
      'a non-uuid assignee',
      {
        show: CONSULTATION_FILTER_SHOW.ASSIGNED_TO_SOMEONE_ELSE,
        assignee: ['x']
      }
    ],
    [
      'an assignee without show=assigned-to-someone-else',
      { show: CONSULTATION_FILTER_SHOW.UNASSIGNED, assignee: [ASSIGNEE_ID] }
    ],
    ['a non-boolean closingSoon', { closingSoon: 'soon' }],
    ['an unknown key', { status: MAS_CONSULTATION_STATUS.RESPONDED }]
  ])('rejects %s', (_, payload) => {
    expect(getConsultations.validate(payload).error).toBeDefined()
  })
})
