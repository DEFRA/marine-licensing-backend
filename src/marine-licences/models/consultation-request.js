import joi from 'joi'
import { marineLicenceId } from './shared-models.js'

const CONSULTATION_RESPONSE_MAX_LENGTH = 1000
const ASSIGN_CONSULTATIONS_MAX = 100

export const updateConsultationRequestSchema = joi
  .object({
    response: joi
      .string()
      .trim()
      .required()
      .max(CONSULTATION_RESPONSE_MAX_LENGTH)
      .messages({
        'string.empty': 'CONSULTATION_RESPONSE_REQUIRED',
        'string.base': 'CONSULTATION_RESPONSE_REQUIRED',
        'string.max': 'CONSULTATION_RESPONSE_MAX_LENGTH',
        'any.required': 'CONSULTATION_RESPONSE_REQUIRED'
      })
  })
  .append(marineLicenceId)

export const assignConsultationSchema = joi.object({
  user: joi.string().uuid().allow(null).required().messages({
    'string.empty': 'CONSULTATION_USER_REQUIRED',
    'string.base': 'CONSULTATION_USER_REQUIRED',
    'string.guid': 'CONSULTATION_USER_INVALID',
    'any.required': 'CONSULTATION_USER_REQUIRED'
  }),
  ids: joi
    .array()
    .items(marineLicenceId.id)
    .max(ASSIGN_CONSULTATIONS_MAX)
    .unique()
    .required()
    .messages({
      'array.base': 'MARINE_LICENCE_IDS_REQUIRED',
      'array.includesRequiredUnknowns': 'MARINE_LICENCE_IDS_REQUIRED',
      'array.max': 'MARINE_LICENCE_IDS_MAX',
      'array.unique': 'MARINE_LICENCE_IDS_DUPLICATE',
      'any.required': 'MARINE_LICENCE_IDS_REQUIRED'
    })
})
