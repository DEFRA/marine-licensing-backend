import { vi } from 'vitest'
import { RedactedMarineLicenceService } from './redacted-marine-licence.service.js'
import {
  collectionMarineLicences,
  collectionMarinePlanPolicyWordingSnapshots
} from '../../../shared/common/constants/db-collections.js'

const redaction = (redactedText) => ({
  redactedAt: '2026-11-01T00:00:00.000Z',
  redactedBy: 'case-worker-oid',
  redactedText
})

describe('RedactedMarineLicenceService', () => {
  const setupService = (marineLicences) => {
    const find = vi.fn().mockReturnValue({
      toArray: vi.fn().mockResolvedValue(marineLicences)
    })
    const collection = vi
      .spyOn(global.mockMongo, 'collection')
      .mockReturnValue({ find })
    return {
      service: new RedactedMarineLicenceService({ db: global.mockMongo }),
      collection,
      find
    }
  }

  const getRedacted = async (marineLicence) => {
    const [redacted] = await setupService([marineLicence]).service.find({})
    return redacted
  }

  test.each([
    ['empty redactions', { redactions: {} }],
    ['no redactions', {}]
  ])('returns the licence unchanged when it has %s', async (_, overrides) => {
    expect(
      await getRedacted({ projectName: 'Harbour works', ...overrides })
    ).toEqual({ projectName: 'Harbour works' })
  })

  test('replaces top-level fields with their redacted text', async () => {
    const marineLicence = {
      projectName: 'Works at 12 High Street',
      projectBackground: 'Replace buoys owned by Jo Bloggs',
      preferredDates: 'June',
      redactions: {
        projectName: redaction('Works at ***REDACTED***'),
        projectBackground: redaction('Replace buoys owned by ***REDACTED***')
      }
    }

    expect(await getRedacted(marineLicence)).toEqual({
      projectName: 'Works at ***REDACTED***',
      projectBackground: 'Replace buoys owned by ***REDACTED***',
      preferredDates: 'June'
    })
  })

  test('replaces nested site, activity and policy response fields', async () => {
    const marineLicence = {
      siteDetails: [
        { siteName: 'Site A' },
        {
          siteName: 'Site B at 12 High Street',
          activityDetails: [
            { activityDescription: 'Dredging' },
            { activityDescription: 'Dredging for Jo Bloggs' }
          ]
        }
      ],
      marinePlanPolicyResponses: {
        'SE-1': { response: 'Jo Bloggs agrees' },
        'SE-2': { response: 'Not applicable' }
      },
      redactions: {
        siteDetails: {
          1: {
            siteName: redaction('Site B at ***REDACTED***'),
            activityDetails: {
              1: {
                activityDescription: redaction('Dredging for ***REDACTED***')
              }
            }
          }
        },
        marinePlanPolicyResponses: {
          'SE-1': { response: redaction('***REDACTED*** agrees') }
        }
      }
    }

    expect(await getRedacted(marineLicence)).toEqual({
      siteDetails: [
        { siteName: 'Site A' },
        {
          siteName: 'Site B at ***REDACTED***',
          activityDetails: [
            { activityDescription: 'Dredging' },
            { activityDescription: 'Dredging for ***REDACTED***' }
          ]
        }
      ],
      marinePlanPolicyResponses: {
        'SE-1': { response: '***REDACTED*** agrees' },
        'SE-2': { response: 'Not applicable' }
      }
    })
  })

  test('replaces the stored labels of redacted activity fields', async () => {
    const activity = {
      activityType: 'removal',
      activityTypeLabel: 'Removal of any substance or object',
      activitySubType: 'removal-type-4',
      activitySubTypeLabel: 'Removal for relocation',
      activities: {
        selections: ['other'],
        selectionLabels: ['Moving a wreck']
      }
    }
    const marineLicence = {
      siteDetails: [{ activityDetails: [activity, activity] }],
      redactions: {
        siteDetails: {
          0: {
            activityDetails: {
              0: {
                activityType: redaction('Type ***'),
                activitySubType: redaction('Subtype ***'),
                activities: redaction('Activities ***')
              }
            }
          }
        }
      }
    }

    expect(await getRedacted(marineLicence)).toEqual({
      siteDetails: [
        {
          activityDetails: [
            {
              activityType: 'Type ***',
              activityTypeLabel: 'Type ***',
              activitySubType: 'Subtype ***',
              activitySubTypeLabel: 'Subtype ***',
              activities: 'Activities ***'
            },
            activity
          ]
        }
      ]
    })
  })

  test('clears the uploaded feature properties of sites with a redacted name', async () => {
    const buildSite = (siteName) => ({
      siteName,
      geoJSON: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [-3.5, 50.3] },
            properties: { name: siteName, SITE_NAME: siteName }
          }
        ]
      }
    })
    const otherSite = buildSite('Site B')
    const marineLicence = {
      siteDetails: [buildSite('Mooring for Jo Bloggs'), otherSite],
      redactions: {
        siteDetails: {
          0: { siteName: redaction('Mooring for ***REDACTED***') }
        }
      }
    }

    expect(await getRedacted(marineLicence)).toEqual({
      siteDetails: [
        {
          siteName: 'Mooring for ***REDACTED***',
          geoJSON: {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [-3.5, 50.3] },
                properties: {}
              }
            ]
          }
        },
        otherSite
      ]
    })
  })

  test('ignores redactions for fields the licence does not have', async () => {
    const marineLicence = {
      siteDetails: [{ siteName: 'Site A' }],
      redactions: {
        projectName: redaction('***REDACTED***'),
        siteDetails: { 1: { siteName: redaction('***REDACTED***') } }
      }
    }

    expect(await getRedacted(marineLicence)).toEqual({
      siteDetails: [{ siteName: 'Site A' }]
    })
  })

  test('redacts policy responses stored as plain strings', async () => {
    const marineLicence = {
      marinePlanPolicyResponses: { 'SE-1': 'Jo Bloggs agrees' },
      redactions: {
        marinePlanPolicyResponses: {
          'SE-1': { response: redaction('***REDACTED*** agrees') }
        }
      }
    }

    expect(await getRedacted(marineLicence)).toEqual({
      marinePlanPolicyResponses: {
        'SE-1': {
          response: '***REDACTED*** agrees',
          requiresDocumentation: false
        }
      }
    })
  })

  test('requests redactions when the projection omits them', async () => {
    const { service, collection, find } = setupService([])

    await service.find({ projectName: 'A' }, { projectName: 1 })

    expect(collection).toHaveBeenCalledWith(collectionMarineLicences)
    expect(find).toHaveBeenCalledWith(
      { projectName: 'A' },
      { projection: { projectName: 1, redactions: 1 } }
    )
  })

  test('limits consultee reads to the organisation', async () => {
    const { service, find } = setupService([])

    await service.findForConsultee('org-1', {
      filter: {
        projectName: 'A',
        'consultationRequests.consultees.organisationId': 'org-2'
      }
    })

    expect(find).toHaveBeenCalledWith(
      {
        projectName: 'A',
        'consultationRequests.consultees.organisationId': 'org-1'
      },
      undefined
    )
  })

  test('returns the redacted licence with its policy wording and who it is for', async () => {
    const wordingRef = 'E-AGG-1@a1b2c3d4e5f6'
    const wording = {
      policy: '<p>statement</p>',
      policyAim: '<p>aim</p>',
      whatIsIt: '<p>what</p>',
      whyIsItImportant: '<p>why</p>',
      howWillThisBeImplemented: '<p>how</p>',
      title: 'East Aggregates 1',
      category: 'Economic'
    }
    const { service, collection, find } = setupService([
      {
        projectName: 'Works for Jo Bloggs',
        organisation: { name: 'Dredging Co' },
        marinePlanPolicies: [
          { policyCode: 'E-AGG-1', sector: 'Aggregates', wordingRef }
        ],
        redactions: { projectName: redaction('Works for ***REDACTED***') }
      }
    ])
    collection.mockImplementation((name) =>
      name === collectionMarinePlanPolicyWordingSnapshots
        ? {
            find: () => ({
              project: () => ({
                toArray: async () => [{ _id: wordingRef, ...wording }]
              })
            })
          }
        : { find }
    )

    expect(
      await service.getForConsulteeById({
        id: '1'.repeat(24),
        organisationId: 'org-1'
      })
    ).toEqual({
      projectName: 'Works for ***REDACTED***',
      organisation: { name: 'Dredging Co' },
      marinePlanPolicies: [
        { policyCode: 'E-AGG-1', sector: 'Aggregates', ...wording }
      ],
      whoMarineLicenceIsFor: 'Dredging Co'
    })
  })

  test('throws a 404 when the consultee has no matching licence', async () => {
    const { service } = setupService([])

    await expect(
      service.getForConsulteeById({
        id: '1'.repeat(24),
        organisationId: 'org-1'
      })
    ).rejects.toThrow('Marine Licence not found')
  })
})
