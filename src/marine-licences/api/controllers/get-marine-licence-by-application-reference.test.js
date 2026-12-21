import {
  getMarineLicenceByApplicationReferenceController,
  getPublicMarineLicenceByApplicationReferenceController,
  FIELDS_TO_DROP_FROM_PUBLIC_RESPONSE
} from './get-marine-licence-by-application-reference.js'
import { vi } from 'vitest'
import {
  requestFromApplicantUser,
  requestFromInternalUser,
  requestFromPublicUser
} from '../../../../.vite/mocks.js'
import { MARINE_LICENCE_STATUS } from '../../constants/marine-licence.js'
import {
  mockInvoicing,
  mockRedactions
} from '../../../../tests/test.fixture.js'

vi.mock(
  '../../../shared/common/helpers/dynamics/get-contact-details.js',
  () => ({
    getContactNameById: vi.fn().mockResolvedValue('Dave Barnett')
  })
)

describe('GET /marine-licence/reference/{applicationReference}', () => {
  const paramsValidator =
    getMarineLicenceByApplicationReferenceController.options.validate.params

  const applicationReference = 'MLA-2026-10001'

  let mockedFindOne

  beforeEach(() => {
    vi.clearAllMocks()
    mockedFindOne = vi.fn().mockResolvedValue(null)
    vi.spyOn(global.mockMongo, 'collection').mockImplementation(function () {
      return { findOne: mockedFindOne }
    })
  })

  describe('Validation', () => {
    it('should fail if applicationReference is missing', () => {
      const result = paramsValidator.validate({})

      expect(result.error.message).toContain('APPLICATION_REFERENCE_REQUIRED')
    })

    it('should fail if applicationReference has the wrong format', () => {
      const result = paramsValidator.validate({
        applicationReference: 'not-a-reference'
      })

      expect(result.error.message).toContain('APPLICATION_REFERENCE_INVALID')
    })

    it('should pass for a valid applicationReference', () => {
      const result = paramsValidator.validate({ applicationReference })

      expect(result.error).toBeUndefined()
    })
  })

  it('should reject a defraId applicant', async () => {
    const { mockHandler } = global

    await expect(
      getMarineLicenceByApplicationReferenceController.handler(
        requestFromApplicantUser({ params: { applicationReference } }),
        mockHandler
      )
    ).rejects.toThrow('Not authorised to view this marine licence')

    expect(mockedFindOne).not.toHaveBeenCalled()
  })

  it('should return 404 if applicationReference does not exist', async () => {
    const { mockHandler } = global

    mockedFindOne.mockResolvedValue(null)

    await expect(
      getMarineLicenceByApplicationReferenceController.handler(
        requestFromInternalUser({ params: { applicationReference } }),
        mockHandler
      )
    ).rejects.toThrow('Marine Licence not found')
  })

  it('should query the database with slashes in place of the path-safe hyphens, and return the marine licence for an internal (Entra ID) user', async () => {
    const { mockHandler } = global

    mockedFindOne.mockResolvedValue({
      _id: '123456789123456789123456',
      projectName: 'Test project',
      contactId: 'someone-elses-id',
      applicationReference: 'MLA/2026/10001'
    })

    await getMarineLicenceByApplicationReferenceController.handler(
      requestFromInternalUser({ params: { applicationReference } }),
      mockHandler
    )

    expect(mockedFindOne).toHaveBeenCalledWith({
      applicationReference: 'MLA/2026/10001'
    })
    expect(mockHandler.response).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'success' })
    )
  })
})

describe('GET /public/marine-licence/{applicationReference}', () => {
  const controller = getPublicMarineLicenceByApplicationReferenceController
  const applicationReference = 'MLA-2026-10001'

  const setupMocks = (licence) => {
    const mockedFindOne = vi.fn().mockResolvedValue(licence)
    vi.spyOn(global.mockMongo, 'collection').mockImplementation(function () {
      return { findOne: mockedFindOne }
    })
    return mockedFindOne
  }

  const licence = {
    _id: '123456789123456789123456',
    projectName: 'Test project',
    contactId: 'applicant-id',
    applicationReference: 'MLA/2026/10001',
    status: MARINE_LICENCE_STATUS.SUBMITTED,
    publicRegisterSubmitted: true,
    publicRegister: { withholdConsent: 'no' },
    invoicing: mockInvoicing,
    redactions: mockRedactions
  }

  it('should not require authentication', () => {
    expect(controller.options.auth).toBe(false)
  })

  it('should reject an invalid applicationReference', () => {
    const result = controller.options.validate.params.validate({
      applicationReference: 'MLA/2026/10001'
    })

    expect(result.error.message).toContain('APPLICATION_REFERENCE_INVALID')
  })

  it('should return a published marine licence to a user who is not logged in', async () => {
    const { mockHandler } = global
    const mockedFindOne = setupMocks(licence)

    await controller.handler(
      requestFromPublicUser({ params: { applicationReference } }),
      mockHandler
    )

    expect(mockedFindOne).toHaveBeenCalledWith({
      applicationReference: 'MLA/2026/10001'
    })
    expect(mockHandler.response).toHaveBeenCalledWith({
      message: 'success',
      value: expect.objectContaining({
        applicationReference: 'MLA/2026/10001',
        whoMarineLicenceIsFor: 'Dave Barnett'
      })
    })
    const [{ value }] = mockHandler.response.mock.calls[0]
    expect(value).not.toHaveProperty('applicationTasks')
    expect(value).not.toHaveProperty('redactions')
    FIELDS_TO_DROP_FROM_PUBLIC_RESPONSE.forEach((field) => {
      expect(licence).toHaveProperty(field)
      expect(value).not.toHaveProperty(field)
    })
    expect(mockHandler.code).toHaveBeenCalledWith(200)
  })

  it('should return 403 for a licence not yet published', async () => {
    const { mockHandler } = global
    setupMocks({ ...licence, publicRegisterSubmitted: undefined })

    await expect(
      controller.handler(
        requestFromPublicUser({ params: { applicationReference } }),
        mockHandler
      )
    ).rejects.toMatchObject({ output: { statusCode: 403 } })
  })

  it('should return 500 for an unexpected error', async () => {
    const { mockHandler } = global
    vi.spyOn(global.mockMongo, 'collection').mockImplementation(() => {
      throw new Error('connection lost')
    })

    await expect(
      controller.handler(
        requestFromPublicUser({ params: { applicationReference } }),
        mockHandler
      )
    ).rejects.toMatchObject({ output: { statusCode: 500 } })
  })
})
