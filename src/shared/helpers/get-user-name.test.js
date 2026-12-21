import { getUserName } from './get-user-name.js'

const authWith = (decoded) => ({ artifacts: { decoded } })

describe('getUserName', () => {
  test('joins first and last name', () => {
    expect(
      getUserName(authWith({ firstName: 'Jordan', lastName: 'Lee' }))
    ).toBe('Jordan Lee')
  })

  test('uses whichever name is present', () => {
    expect(getUserName(authWith({ lastName: 'Lee' }))).toBe('Lee')
  })

  test('is empty without a decoded token', () => {
    expect(getUserName({})).toBe('')
  })
})
