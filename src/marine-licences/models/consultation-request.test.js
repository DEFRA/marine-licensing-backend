import { randomUUID } from 'node:crypto'
import { ObjectId } from 'mongodb'
import {
  assignConsultationSchema,
  updateConsultationRequestSchema
} from './consultation-request.js'
import { mockMarineLicence } from './test-fixtures.js'

describe('assignConsultationSchema', () => {
  const validPayload = {
    ids: [mockMarineLicence._id.toHexString()],
    user: randomUUID()
  }

  test('should pass with valid data', () => {
    const { error } = assignConsultationSchema.validate(validPayload)
    expect(error).toBeUndefined()
  })

  test('should pass with a null user to unassign', () => {
    const { error } = assignConsultationSchema.validate({
      ...validPayload,
      user: null
    })
    expect(error).toBeUndefined()
  })

  test.each([
    ['missing', undefined, 'CONSULTATION_USER_REQUIRED'],
    ['not a string', 123, 'CONSULTATION_USER_REQUIRED'],
    ['not a uuid', 'not-a-uuid', 'CONSULTATION_USER_INVALID']
  ])('should error when user is %s', (_, user, code) => {
    const { error } = assignConsultationSchema.validate({
      ...validPayload,
      user
    })
    expect(error.message).toContain(code)
  })

  test.each([
    ['missing', undefined, 'MARINE_LICENCE_IDS_REQUIRED'],
    ['not an array', 'abc', 'MARINE_LICENCE_IDS_REQUIRED'],
    ['empty', [], 'MARINE_LICENCE_IDS_REQUIRED'],
    ['contains an invalid id', ['z'.repeat(24)], 'MARINE_LICENCE_ID_INVALID'],
    [
      'contains duplicates',
      [
        mockMarineLicence._id.toHexString(),
        mockMarineLicence._id.toHexString()
      ],
      'MARINE_LICENCE_IDS_DUPLICATE'
    ],
    [
      'over 100 ids',
      Array.from({ length: 101 }, () => new ObjectId().toHexString()),
      'MARINE_LICENCE_IDS_MAX'
    ]
  ])('should error when ids is %s', (_, ids, code) => {
    const { error } = assignConsultationSchema.validate({
      ...validPayload,
      ids
    })
    expect(error.message).toContain(code)
  })
})

describe('updateConsultationRequestSchema', () => {
  const validPayload = {
    id: mockMarineLicence._id.toHexString(),
    response: 'We have no objections'
  }

  test('should pass with valid data', () => {
    const { error } = updateConsultationRequestSchema.validate(validPayload)
    expect(error).toBeUndefined()
  })

  test('should allow a response of exactly 1000 characters', () => {
    const { error } = updateConsultationRequestSchema.validate({
      ...validPayload,
      response: 'a'.repeat(1000)
    })
    expect(error).toBeUndefined()
  })

  test.each([
    ['missing', undefined],
    ['blank', ''],
    ['only whitespace', '   '],
    ['not a string', 123]
  ])('should error when response is %s', (_, response) => {
    const { error } = updateConsultationRequestSchema.validate({
      ...validPayload,
      response
    })
    expect(error.message).toContain('CONSULTATION_RESPONSE_REQUIRED')
  })

  test('should error when response is over 1000 characters', () => {
    const { error } = updateConsultationRequestSchema.validate({
      ...validPayload,
      response: 'a'.repeat(1001)
    })
    expect(error.message).toContain('CONSULTATION_RESPONSE_MAX_LENGTH')
  })

  test('should error when id is missing', () => {
    const { error } = updateConsultationRequestSchema.validate({
      ...validPayload,
      id: undefined
    })
    expect(error.message).toContain('MARINE_LICENCE_ID_REQUIRED')
  })
})
