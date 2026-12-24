import { applyTextRedactions } from './apply-text-redactions.js'

const redaction = (redactedText) => ({
  redactedAt: '2026-11-01T00:00:00.000Z',
  redactedBy: 'case-worker-oid',
  redactedText
})

describe('applyTextRedactions', () => {
  test('returns the licence unchanged, without redactions, when nothing is redacted', () => {
    const marineLicence = { projectName: 'Harbour works', redactions: {} }

    expect(applyTextRedactions(marineLicence)).toEqual({
      projectName: 'Harbour works'
    })
  })

  test('returns the licence unchanged when it has no redactions', () => {
    expect(applyTextRedactions({ projectName: 'Harbour works' })).toEqual({
      projectName: 'Harbour works'
    })
  })

  test('replaces top-level fields with their redacted text', () => {
    const marineLicence = {
      projectName: 'Works at 12 High Street',
      projectBackground: 'Replace buoys owned by Jo Bloggs',
      preferredDates: 'June',
      redactions: {
        projectName: redaction('Works at ***REDACTED***'),
        projectBackground: redaction('Replace buoys owned by ***REDACTED***')
      }
    }

    expect(applyTextRedactions(marineLicence)).toEqual({
      projectName: 'Works at ***REDACTED***',
      projectBackground: 'Replace buoys owned by ***REDACTED***',
      preferredDates: 'June'
    })
  })

  test('replaces nested site, activity and policy response fields', () => {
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

    expect(applyTextRedactions(marineLicence)).toEqual({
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

  test('replaces the stored labels of redacted activity fields', () => {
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

    expect(applyTextRedactions(marineLicence)).toEqual({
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

  test('ignores redactions for fields the licence does not have', () => {
    const marineLicence = {
      siteDetails: [{ siteName: 'Site A' }],
      redactions: {
        projectName: redaction('***REDACTED***'),
        siteDetails: { 1: { siteName: redaction('***REDACTED***') } }
      }
    }

    expect(applyTextRedactions(marineLicence)).toEqual({
      siteDetails: [{ siteName: 'Site A' }]
    })
  })

  test('leaves withheld fields to the caller', () => {
    const marineLicence = {
      siteDetails: [{ siteName: 'Site A', withholdLocation: undefined }],
      redactions: {
        siteDetails: {
          0: {
            withholdLocation: {
              redactedAt: '2026-11-01T00:00:00.000Z',
              redactedBy: 'case-worker-oid',
              withhold: true
            }
          }
        }
      }
    }

    expect(applyTextRedactions(marineLicence)).toEqual({
      siteDetails: [{ siteName: 'Site A', withholdLocation: undefined }]
    })
  })

  test('does not mutate the stored licence', () => {
    const marineLicence = {
      siteDetails: [{ siteName: 'Site A' }],
      redactions: { siteDetails: { 0: { siteName: redaction('Site ***') } } }
    }

    applyTextRedactions(marineLicence)

    expect(marineLicence.siteDetails[0].siteName).toBe('Site A')
    expect(marineLicence.redactions).toBeDefined()
  })
})
