import joi from 'joi'
import {
  CONSULTATION_FILTER_SHOW,
  CONSULTATION_VIEW,
  MARINE_PLAN_AREAS,
  MAS_CONSULTATION_APPLICATION_TYPES
} from '../constants/marine-licence.js'

export const getConsultations = joi.object({
  view: joi
    .string()
    .valid(...Object.values(CONSULTATION_VIEW))
    .default(CONSULTATION_VIEW.OPEN),
  show: joi.string().valid(...Object.values(CONSULTATION_FILTER_SHOW)),
  assignee: joi.when('show', {
    is: CONSULTATION_FILTER_SHOW.ASSIGNED_TO_SOMEONE_ELSE,
    then: joi.array().items(joi.string().uuid()).single(),
    otherwise: joi.forbidden()
  }),
  type: joi
    .array()
    .items(
      joi.string().valid(...Object.values(MAS_CONSULTATION_APPLICATION_TYPES))
    )
    .single(),
  closingSoon: joi.boolean(),
  area: joi
    .array()
    .items(joi.string().valid(...MARINE_PLAN_AREAS))
    .single()
})
