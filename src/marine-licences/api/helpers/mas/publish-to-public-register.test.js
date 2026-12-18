import { vi } from 'vitest'
import { ObjectId } from 'mongodb'
import { config } from '../../../../config.js'
import { publishPublicRegisterEvent } from '../../../../exemptions/api/helpers/publish-public-register-event.js'
import {
  buildMarineLicencePublicRegisterPayload,
  publishMarineLicenceToPublicRegister
} from './publish-to-public-register.js'

vi.mock(
  '../../../../exemptions/api/helpers/publish-public-register-event.js',
  async (importOriginal) => ({
    ...(await importOriginal()),
    publishPublicRegisterEvent: vi.fn()
  })
)

describe('publish marine licence to public register', () => {
  const marineLicenceId = new ObjectId()
  const marineLicence = {
    _id: marineLicenceId,
    applicationReference: 'MLA/2026/10002',
    projectName: 'Marine Draft',
    marinePlanAreas: ['South Inshore'],
    siteDetails: [
      {
        activityDetails: [
          { activitySubTypeLabel: 'Construction of new marine works' },
          { activitySubTypeLabel: 'One off first time removal' }
        ]
      },
      {
        activityDetails: [
          { activitySubTypeLabel: 'Construction of new marine works' },
          { activitySubTypeLabel: '' }
        ]
      }
    ]
  }
  const consultationClosingDate = '2026-12-29T00:00:00.000Z'
  const publishedAt = new Date('2026-12-08T09:05:00.000Z')
  const logger = { info: vi.fn(), error: vi.fn() }

  it('builds the public register payload, closing 21 days after the consultation', () => {
    expect(
      buildMarineLicencePublicRegisterPayload(
        marineLicence,
        consultationClosingDate,
        publishedAt
      )
    ).toEqual({
      applicationType: 'marine-licence',
      eventType: 'submitted',
      applicationId: marineLicenceId.toString(),
      applicationReference: 'MLA/2026/10002',
      projectName: 'Marine Draft',
      marinePlanAreas: ['South Inshore'],
      activities: [
        'Construction of new marine works',
        'One off first time removal'
      ],
      closingDate: '2027-01-19T00:00:00.000Z',
      publishedDate: '2026-12-08T09:05:00.000Z'
    })
  })

  it('sends the caseworker redacted activity in place of the original', () => {
    const redacted = {
      ...marineLicence,
      redactions: {
        siteDetails: {
          1: {
            activityDetails: {
              0: {
                activitySubType: {
                  redactedAt: new Date('2026-12-01T12:00:00.000Z'),
                  redactedBy: 'caseworker-oid',
                  redactedText: 'Construction of ***REDACTED***'
                }
              }
            }
          }
        }
      }
    }

    expect(
      buildMarineLicencePublicRegisterPayload(
        redacted,
        consultationClosingDate,
        publishedAt
      ).activities
    ).toEqual([
      'Construction of new marine works',
      'One off first time removal',
      'Construction of ***REDACTED***'
    ])
  })

  it('sends no closing date, plan areas or activities when there are none', () => {
    expect(
      buildMarineLicencePublicRegisterPayload(
        { _id: marineLicenceId },
        null,
        publishedAt
      )
    ).toEqual(
      expect.objectContaining({
        marinePlanAreas: [],
        activities: [],
        closingDate: null
      })
    )
  })

  it('publishes the payload when SNS is enabled', async () => {
    vi.spyOn(config, 'get').mockReturnValue(true)

    await publishMarineLicenceToPublicRegister({
      logger,
      marineLicence,
      consultationClosingDate,
      publishedAt
    })

    expect(config.get).toHaveBeenCalledWith('publicRegister.isSnsEnabled')
    expect(publishPublicRegisterEvent).toHaveBeenCalledWith({
      ...buildMarineLicencePublicRegisterPayload(
        marineLicence,
        consultationClosingDate,
        publishedAt
      ),
      logger
    })
  })

  it('does not publish when SNS is disabled', async () => {
    vi.spyOn(config, 'get').mockReturnValue(false)

    await publishMarineLicenceToPublicRegister({
      logger,
      marineLicence,
      consultationClosingDate,
      publishedAt
    })

    expect(publishPublicRegisterEvent).not.toHaveBeenCalled()
  })
})
