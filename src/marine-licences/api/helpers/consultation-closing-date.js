import { londonToday } from '../../../shared/common/helpers/london-today.js'

const MS_PER_DAY = 86_400_000

const toLondonDayNumber = (date) => londonToday(date).getTime() / MS_PER_DAY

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

export const closesWithinDays = (consultation, maxDays, now) => {
  const days = getDaysUntilClosing(consultation, now)
  return days !== null && days >= 0 && days <= maxDays
}
