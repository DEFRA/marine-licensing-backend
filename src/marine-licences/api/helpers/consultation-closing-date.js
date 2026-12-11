const MS_PER_DAY = 86_400_000

const londonDateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
})

const toLondonDayNumber = (date) =>
  Date.parse(`${londonDateFormat.format(date)}T00:00:00.000Z`) / MS_PER_DAY

export const getDaysUntilClosing = (
  { consultationStartDate, daysToRespondForConsultees },
  now
) => {
  if (
    !consultationStartDate ||
    !Number.isInteger(daysToRespondForConsultees) ||
    daysToRespondForConsultees < 0
  ) {
    return null
  }

  const startDate = new Date(consultationStartDate)

  if (Number.isNaN(startDate.getTime())) {
    return null
  }

  return (
    toLondonDayNumber(startDate) +
    daysToRespondForConsultees -
    toLondonDayNumber(now)
  )
}

export const isOpenByClosingDate = (consultation, now) => {
  const days = getDaysUntilClosing(consultation, now)
  return days === null || days >= 0
}

export const closesWithinDays = (consultation, maxDays, now) => {
  const days = getDaysUntilClosing(consultation, now)
  return days !== null && days >= 0 && days <= maxDays
}
