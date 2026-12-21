import { vi } from 'vitest'
import { MarineLicenceService } from './marine-licence.service.js'
import {
  batchGetContactNames,
  getContactNameById
} from '../../../shared/common/helpers/dynamics/get-contact-details.js'
import { MARINE_LICENCE_STATUS } from '../../constants/marine-licence.js'
import { collectionMarinePlanPolicyWordingSnapshots } from '../../../shared/common/constants/db-collections.js'

vi.mock(
  '../../../shared/common/helpers/dynamics/get-contact-details.js',
  () => ({
    getContactNameById: vi.fn().mockResolvedValue('Dave Barnett'),
    batchGetContactNames: vi.fn()
  })
)

describe('MarineLicenceService', () => {
  const marineLicence = {
    _id: '6925a4dfc30cd032d1607963',
    contactId: '9687cdd5-49e7-4508-b56c-08a4d02c43c2',
    projectName: 'Test project',
    status: MARINE_LICENCE_STATUS.SUBMITTED
  }

  const logger = {
    info: vi.fn(),
    error: vi.fn()
  }

  const marineLicenceIdNotInDb = '1'.repeat(24)

  const createService = (mockMongo, marineLicence) => {
    vi.spyOn(mockMongo, 'collection').mockImplementation(() => {
      return {
        findOne: vi.fn().mockImplementation(({ _id }) => {
          if (_id.toHexString() !== marineLicence._id) {
            return null
          }
          return { ...marineLicence }
        })
      }
    })
    return new MarineLicenceService({ db: global.mockMongo, logger })
  }

  test('should initialize with provided db and logger', () => {
    const service = new MarineLicenceService({
      db: global.mockMongo,
      logger
    })
    expect(service.db).toBe(global.mockMongo)
    expect(service.logger).toBe(logger)
  })

  describe('getMarineLicenceById', () => {
    it('should return marine licence with individual contact name, if requested without a contact ID', async () => {
      const MarineLicenceService = createService(
        global.mockMongo,
        marineLicence
      )
      const result = await MarineLicenceService.getMarineLicenceById({
        id: marineLicence._id,
        includeWhoMarineLicenceIsFor: true
      })
      expect(result).toEqual({
        ...marineLicence,
        whoMarineLicenceIsFor: 'Dave Barnett'
      })
    })

    it('should return marine licence with organisation name, if requested without a contact ID', async () => {
      const marineLicenceWithOrg = {
        ...marineLicence,
        organisation: { name: 'Dredging Co' }
      }
      const marineLicenceService = createService(
        global.mockMongo,
        marineLicenceWithOrg
      )
      const result = await marineLicenceService.getMarineLicenceById({
        id: marineLicence._id,
        includeWhoMarineLicenceIsFor: true
      })
      expect(result).toEqual({
        ...marineLicenceWithOrg,
        whoMarineLicenceIsFor: 'Dredging Co'
      })
    })

    it('should return marine licence with whoMarineLicenceIsFor if the owner requests a submitted licence', async () => {
      const marineLicenceService = createService(
        global.mockMongo,
        marineLicence
      )
      const result = await marineLicenceService.getMarineLicenceById({
        id: marineLicence._id,
        currentUserId: marineLicence.contactId,
        includeWhoMarineLicenceIsFor: true
      })
      expect(result).toEqual({
        ...marineLicence,
        whoMarineLicenceIsFor: 'Dave Barnett'
      })
    })

    it('should return marine licence without whoMarineLicenceIsFor if the owner requests a draft', async () => {
      const draftLicence = {
        ...marineLicence,
        status: MARINE_LICENCE_STATUS.DRAFT
      }
      const marineLicenceService = createService(global.mockMongo, draftLicence)
      const result = await marineLicenceService.getMarineLicenceById({
        id: marineLicence._id,
        currentUserId: marineLicence.contactId,
        includeWhoMarineLicenceIsFor: true
      })
      expect(result).toEqual(draftLicence)
      expect(getContactNameById).not.toHaveBeenCalled()
    })

    it('should not look up who the marine licence is for unless asked', async () => {
      const marineLicenceService = createService(
        global.mockMongo,
        marineLicence
      )
      const result = await marineLicenceService.getMarineLicenceById({
        id: marineLicence._id,
        currentUserId: marineLicence.contactId
      })
      expect(result).toEqual(marineLicence)
      expect(batchGetContactNames).not.toHaveBeenCalled()
      expect(getContactNameById).not.toHaveBeenCalled()
    })

    it('should add resolvedByName to resolved application tasks', async () => {
      const resolverId = 'bdd2cd26-15a6-4e0c-9f2e-9f06f8b7c2f1'
      const unknownResolverId = '2f6d1c4a-8b3e-4f7a-9c2d-1e5b7a9f3c80'
      batchGetContactNames.mockResolvedValueOnce({ [resolverId]: 'Jo Bloggs' })
      const marineLicenceService = createService(global.mockMongo, {
        ...marineLicence,
        applicationTasks: [
          { taskId: 'resolved', resolvedBy: resolverId },
          { taskId: 'unknown', resolvedBy: unknownResolverId },
          { taskId: 'outstanding', resolvedBy: null }
        ]
      })

      const result = await marineLicenceService.getMarineLicenceById({
        id: marineLicence._id,
        currentUserId: marineLicence.contactId
      })

      expect(batchGetContactNames).toHaveBeenCalledWith([
        resolverId,
        unknownResolverId
      ])
      expect(result.applicationTasks).toEqual([
        {
          taskId: 'resolved',
          resolvedBy: resolverId,
          resolvedByName: 'Jo Bloggs'
        },
        {
          taskId: 'unknown',
          resolvedBy: unknownResolverId,
          resolvedByName: null
        },
        { taskId: 'outstanding', resolvedBy: null }
      ])
    })

    it('should not look up names when no application task is resolved', async () => {
      const marineLicenceService = createService(global.mockMongo, {
        ...marineLicence,
        applicationTasks: [{ taskId: 'outstanding', resolvedAt: null }]
      })

      await marineLicenceService.getMarineLicenceById({
        id: marineLicence._id,
        currentUserId: marineLicence.contactId
      })

      expect(batchGetContactNames).not.toHaveBeenCalled()
    })

    it('should throw a not found error if marine licence not found', async () => {
      const marineLicenceService = createService(
        global.mockMongo,
        marineLicence
      )
      await expect(() =>
        marineLicenceService.getMarineLicenceById({
          id: marineLicenceIdNotInDb
        })
      ).rejects.toThrow('Marine Licence not found')

      expect(getContactNameById).not.toHaveBeenCalled()
      expect(global.mockMongo.collection).toHaveBeenCalled()
    })

    it("should throw a not authorized error if the current user is an applicant and didn't create the marine licence", async () => {
      const marineLicenceService = createService(
        global.mockMongo,
        marineLicence
      )
      const currentUserId = '1'
      await expect(() =>
        marineLicenceService.getMarineLicenceById({
          id: marineLicence._id,
          currentUserId
        })
      ).rejects.toThrow('Not authorised to request this resource')

      expect(getContactNameById).not.toHaveBeenCalled()
      expect(global.mockMongo.collection).toHaveBeenCalled()
    })
  })

  describe('getPublicMarineLicenceById', () => {
    it('should return marine licence with whoMarineLicenceIsFor when status is SUBMITTED', async () => {
      const marineLicenceService = createService(
        global.mockMongo,
        marineLicence
      )
      const result = await marineLicenceService.getPublicMarineLicenceById(
        marineLicence._id
      )
      expect(result).toEqual({
        ...marineLicence,
        whoMarineLicenceIsFor: 'Dave Barnett'
      })
    })

    it('should throw a not found error if marine licence not found', async () => {
      const marineLicenceService = createService(
        global.mockMongo,
        marineLicence
      )
      await expect(() =>
        marineLicenceService.getPublicMarineLicenceById(marineLicenceIdNotInDb)
      ).rejects.toThrow('Marine Licence not found')
    })

    it('should throw a forbidden error if status is not SUBMITTED', async () => {
      const draftLicence = {
        ...marineLicence,
        status: MARINE_LICENCE_STATUS.DRAFT
      }
      const marineLicenceService = createService(global.mockMongo, draftLicence)
      await expect(() =>
        marineLicenceService.getPublicMarineLicenceById(marineLicence._id)
      ).rejects.toThrow('Not authorised to request this resource')

      expect(getContactNameById).not.toHaveBeenCalled()
    })
  })

  const applicationReference = 'MLA/2026/10001'

  const createServiceByReference = (licence) => {
    vi.spyOn(global.mockMongo, 'collection').mockImplementation(() => ({
      findOne: vi
        .fn()
        .mockImplementation((query) =>
          query.applicationReference === applicationReference
            ? { ...licence }
            : null
        )
    }))
    return new MarineLicenceService({ db: global.mockMongo, logger })
  }

  describe('getMarineLicenceByApplicationReference', () => {
    it('should return marine licence found by applicationReference with individual contact name', async () => {
      const licence = { ...marineLicence, applicationReference }
      const marineLicenceService = createServiceByReference(licence)

      const result =
        await marineLicenceService.getMarineLicenceByApplicationReference(
          applicationReference
        )
      expect(result).toEqual({
        ...licence,
        whoMarineLicenceIsFor: 'Dave Barnett'
      })
      expect(getContactNameById).toHaveBeenCalledWith({
        contactId: marineLicence.contactId
      })
    })

    it('should return marine licence found by applicationReference with organisation name', async () => {
      const licence = {
        ...marineLicence,
        applicationReference,
        organisation: { name: 'Dredging Co' }
      }
      const marineLicenceService = createServiceByReference(licence)

      const result =
        await marineLicenceService.getMarineLicenceByApplicationReference(
          applicationReference
        )
      expect(result).toEqual({
        ...licence,
        whoMarineLicenceIsFor: 'Dredging Co'
      })
      expect(getContactNameById).not.toHaveBeenCalled()
    })

    it('should throw a not found error if marine licence not found', async () => {
      vi.spyOn(global.mockMongo, 'collection').mockImplementation(() => ({
        findOne: vi.fn().mockResolvedValue(null)
      }))
      const marineLicenceService = new MarineLicenceService({
        db: global.mockMongo,
        logger
      })

      await expect(() =>
        marineLicenceService.getMarineLicenceByApplicationReference(
          applicationReference
        )
      ).rejects.toThrow('Marine Licence not found')
    })
  })

  describe('getPublicMarineLicenceByReference', () => {
    const publishedLicence = {
      ...marineLicence,
      applicationReference,
      publicRegisterSubmitted: true,
      publicRegister: { withholdConsent: 'no' }
    }

    it('should return a published licence with status SUBMITTED and whoMarineLicenceIsFor', async () => {
      const marineLicenceService = createServiceByReference({
        ...publishedLicence,
        status: MARINE_LICENCE_STATUS.ACTION_REQUIRED
      })

      const result =
        await marineLicenceService.getPublicMarineLicenceByReference(
          applicationReference
        )

      expect(result).toEqual({
        ...publishedLicence,
        status: MARINE_LICENCE_STATUS.SUBMITTED,
        closingDate: null,
        whoMarineLicenceIsFor: 'Dave Barnett'
      })
    })

    it('should return the public register closing date from the consultation requests', async () => {
      const marineLicenceService = createServiceByReference({
        ...publishedLicence,
        consultationRequests: [
          { consultationStartDate: '2026-12-01T09:00:00.000Z' }
        ]
      })

      const result =
        await marineLicenceService.getPublicMarineLicenceByReference(
          applicationReference
        )

      expect(result.closingDate).toBe('2026-12-22T00:00:00.000Z')
    })

    it.each([
      ['SUBMITTED without the flag', { publicRegisterSubmitted: null }],
      ['the flag false', { publicRegisterSubmitted: false }],
      [
        'withholding requested',
        {
          publicRegister: {
            withholdConsent: 'yes',
            withholdReason: 'nationalSecurity'
          }
        }
      ],
      ['no public register answer', { publicRegister: undefined }]
    ])('should throw a forbidden error for %s', async (_, overrides) => {
      const marineLicenceService = createServiceByReference({
        ...publishedLicence,
        ...overrides
      })

      await expect(() =>
        marineLicenceService.getPublicMarineLicenceByReference(
          applicationReference
        )
      ).rejects.toThrow('Not authorised to request this resource')

      expect(getContactNameById).not.toHaveBeenCalled()
    })

    it('should throw a forbidden error, not a not found error, for an unknown reference', async () => {
      const marineLicenceService = createServiceByReference(publishedLicence)

      await expect(() =>
        marineLicenceService.getPublicMarineLicenceByReference('MLA/2026/99999')
      ).rejects.toMatchObject({ output: { statusCode: 403 } })
    })

    it('should rethrow a database error', async () => {
      vi.spyOn(global.mockMongo, 'collection').mockImplementation(() => ({
        findOne: vi.fn().mockRejectedValue(new Error('connection lost'))
      }))
      const marineLicenceService = new MarineLicenceService({
        db: global.mockMongo,
        logger
      })

      await expect(() =>
        marineLicenceService.getPublicMarineLicenceByReference(
          applicationReference
        )
      ).rejects.toThrow('connection lost')
    })
  })

  describe('marine plan policy hydration', () => {
    const wording = {
      policy: '<p>statement</p>',
      policyAim: '<p>aim</p>',
      whatIsIt: '<p>what</p>',
      whyIsItImportant: null,
      howWillThisBeImplemented: '<p>how</p>',
      title: 'East Aggregates 1',
      category: 'Economic'
    }
    const wordingRef = 'E-AGG-1@a1b2c3d4e5f6'

    const createServiceWithSnapshots = (licence, snapshotRows) => {
      const mockSnapshotFind = vi.fn().mockReturnValue({
        project: vi.fn().mockReturnValue({
          toArray: vi.fn().mockResolvedValue(snapshotRows)
        })
      })
      vi.spyOn(global.mockMongo, 'collection').mockImplementation((name) => {
        if (name === collectionMarinePlanPolicyWordingSnapshots) {
          return { find: mockSnapshotFind }
        }
        return { findOne: vi.fn().mockResolvedValue(licence) }
      })
      const service = new MarineLicenceService({
        db: global.mockMongo,
        logger
      })
      return { service, mockSnapshotFind }
    }

    it('should rehydrate pointer policies to the full legacy shape, wording fields verbatim', async () => {
      const licence = {
        ...marineLicence,
        marinePlanPolicies: [
          { policyCode: 'E-AGG-1', sector: 'Aggregates', wordingRef }
        ]
      }
      const { service, mockSnapshotFind } = createServiceWithSnapshots(
        licence,
        [{ _id: wordingRef, policyCode: 'E-AGG-1', ...wording }]
      )

      const result = await service.getMarineLicenceById({
        id: marineLicence._id,
        currentUserId: marineLicence.contactId
      })

      expect(mockSnapshotFind).toHaveBeenCalledWith({
        _id: { $in: [wordingRef] }
      })
      expect(result.marinePlanPolicies).toEqual([
        { policyCode: 'E-AGG-1', sector: 'Aggregates', ...wording }
      ])
    })

    it('should return null title and category for snapshots pinned before labels were captured', async () => {
      const { title, category, ...wordingWithoutLabels } = wording
      const licence = {
        ...marineLicence,
        marinePlanPolicies: [
          { policyCode: 'E-AGG-1', sector: 'Aggregates', wordingRef }
        ]
      }
      const { service } = createServiceWithSnapshots(licence, [
        { _id: wordingRef, policyCode: 'E-AGG-1', ...wordingWithoutLabels }
      ])

      const result = await service.getMarineLicenceById({
        id: marineLicence._id,
        currentUserId: marineLicence.contactId
      })

      expect(result.marinePlanPolicies).toStrictEqual([
        {
          policyCode: 'E-AGG-1',
          sector: 'Aggregates',
          ...wordingWithoutLabels,
          title: null,
          category: null
        }
      ])
    })

    it('should pass legacy embedded policies through unchanged without querying snapshots', async () => {
      const embedded = {
        policyCode: 'E-AGG-1',
        sector: 'Aggregates',
        ...wording
      }
      const licence = { ...marineLicence, marinePlanPolicies: [embedded] }
      const { service, mockSnapshotFind } = createServiceWithSnapshots(
        licence,
        []
      )

      const result = await service.getMarineLicenceById({
        id: marineLicence._id,
        currentUserId: marineLicence.contactId
      })

      expect(mockSnapshotFind).not.toHaveBeenCalled()
      expect(result.marinePlanPolicies).toEqual([embedded])
    })

    it('should hydrate pointer policies while passing mixed-in legacy embedded policies through unchanged', async () => {
      const embedded = {
        policyCode: 'E-FISH-1',
        sector: 'Fishing',
        ...wording
      }
      const licence = {
        ...marineLicence,
        marinePlanPolicies: [
          embedded,
          { policyCode: 'E-AGG-1', sector: 'Aggregates', wordingRef }
        ]
      }
      const { service, mockSnapshotFind } = createServiceWithSnapshots(
        licence,
        [{ _id: wordingRef, policyCode: 'E-AGG-1', ...wording }]
      )

      const result = await service.getMarineLicenceById({
        id: marineLicence._id,
        currentUserId: marineLicence.contactId
      })

      expect(mockSnapshotFind).toHaveBeenCalledWith({
        _id: { $in: [wordingRef] }
      })
      expect(result.marinePlanPolicies).toEqual([
        embedded,
        { policyCode: 'E-AGG-1', sector: 'Aggregates', ...wording }
      ])
    })

    it('should degrade a dangling wordingRef to empty wording instead of failing', async () => {
      const licence = {
        ...marineLicence,
        marinePlanPolicies: [
          { policyCode: 'E-AGG-1', sector: 'Aggregates', wordingRef }
        ]
      }
      const { service } = createServiceWithSnapshots(licence, [])

      const result = await service.getMarineLicenceById({
        id: marineLicence._id,
        currentUserId: marineLicence.contactId
      })

      expect(result.marinePlanPolicies).toEqual([
        {
          policyCode: 'E-AGG-1',
          sector: 'Aggregates',
          policy: '',
          policyAim: '',
          whatIsIt: '',
          whyIsItImportant: '',
          howWillThisBeImplemented: '',
          title: '',
          category: ''
        }
      ])
    })

    it('should hydrate on the public read path too', async () => {
      const licence = {
        ...marineLicence,
        publicRegisterSubmitted: true,
        publicRegister: { withholdConsent: 'no' },
        marinePlanPolicies: [
          { policyCode: 'E-AGG-1', sector: 'Aggregates', wordingRef }
        ]
      }
      const { service } = createServiceWithSnapshots(licence, [
        { _id: wordingRef, policyCode: 'E-AGG-1', ...wording }
      ])

      const result =
        await service.getPublicMarineLicenceByReference(applicationReference)

      expect(result.marinePlanPolicies).toEqual([
        { policyCode: 'E-AGG-1', sector: 'Aggregates', ...wording }
      ])
    })
  })
})
