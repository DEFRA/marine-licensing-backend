import joi from 'joi'
import {
  activityDescriptionSchema,
  ACTIVITY_DESCRIPTION_MAX_LENGTH
} from './activity-description.js'

const schema = joi.object({ activityDescription: activityDescriptionSchema })

describe('activityDescription', () => {
  test('should fail when activityDescription is above max length', () => {
    const longString = 't'.repeat(ACTIVITY_DESCRIPTION_MAX_LENGTH + 1)
    const { error } = schema.validate({ activityDescription: longString })
    expect(error.message).toContain('ACTIVITY_DESCRIPTION_MAX_LENGTH')
  })

  test('should pass when activityDescription is 2,000 characters', () => {
    const { error } = schema.validate({
      activityDescription: 't'.repeat(2000)
    })
    expect(error).toBeUndefined()
  })

  test('should fail when activityDescription is 2,001 characters', () => {
    const { error } = schema.validate({
      activityDescription: 't'.repeat(2001)
    })
    expect(error.message).toContain('ACTIVITY_DESCRIPTION_MAX_LENGTH')
  })

  test('should fail when activityDescription is null', () => {
    const { error } = schema.validate({ activityDescription: null })
    expect(error.message).toContain('ACTIVITY_DESCRIPTION_REQUIRED')
  })
})
