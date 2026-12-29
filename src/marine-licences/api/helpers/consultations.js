import { addDays, format } from 'date-fns'
import { londonToday } from '../../../shared/common/helpers/london-today.js'

export const getClosingDate = (consultationStartDate, duration) => {
  if (!consultationStartDate || !Number.isInteger(duration)) {
    return null
  }

  return addDays(
    londonToday(new Date(consultationStartDate)),
    duration
  ).toISOString()
}

export const formatClosingDate = (consultationStartDate, duration) => {
  const closingDate = getClosingDate(consultationStartDate, duration)
  return closingDate ? format(new Date(closingDate), 'd MMMM yyyy') : ''
}
