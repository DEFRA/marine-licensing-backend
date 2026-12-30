export const getUserName = (auth) => {
  const { firstName, lastName } = auth?.artifacts?.decoded ?? {}
  return [firstName, lastName].filter(Boolean).join(' ')
}
