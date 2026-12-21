import { vi } from 'vitest'
import { ObjectId } from 'mongodb'
import {
  buildMarineLicencePublicRegisterPayload,
  getPublicRegisterClosingDate,
  publishMarineLicenceToPublicRegister
} from './publish-public-register-event.js'
import { publishMessage } from '../../../shared/common/helpers/sns/sns-client.js'
import { config } from '../../../config.js'

vi.mock('../../../shared/common/helpers/sns/sns-client.js', () => ({
  publishMessage: vi.fn()
}))

vi.mock('../../../config.js', () => ({
  config: {
    get: vi.fn()
  }
}))

const topicArn =
  'arn:aws:sns:eu-west-2:000000000000:marine_licensing_public_register'

describe('buildMarineLicencePublicRegisterPayload', () => {
  const marineLicenceId = new ObjectId()
  const marineLicence = {
    _id: marineLicenceId,
    applicationReference: 'MLA/2026/10002',
    projectName: 'Marine Draft',
    marinePlanAreas: ['South Inshore'],
    updatedAt: new Date('2026-12-07T15:30:00.000Z'),
    consultationRequests: [
      { consultationStartDate: '2026-12-08T09:00:00.000Z' }
    ],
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
  const publishedAt = new Date('2026-12-08T09:05:00.000Z')

  it('builds the public register payload, closing 21 days after the consultation started', () => {
    expect(
      buildMarineLicencePublicRegisterPayload(marineLicence, publishedAt)
    ).toEqual({
      recordType: 'marine-licence',
      eventType: 'submitted',
      recordId: marineLicenceId.toString(),
      recordReference: 'MLA/2026/10002',
      projectName: 'Marine Draft',
      marinePlanAreas: ['South Inshore'],
      activities: [
        'Construction of new marine works',
        'One off first time removal'
      ],
      closingDate: '2026-12-29T00:00:00.000Z',
      publishedDate: '2026-12-08T09:05:00.000Z',
      sourceUpdatedAt: '2026-12-07T15:30:00.000Z'
    })
  })

  it('sends the caseworker redacted project name in place of the original', () => {
    const redacted = {
      ...marineLicence,
      redactions: {
        projectName: {
          redactedAt: new Date('2026-12-01T12:00:00.000Z'),
          redactedBy: 'caseworker-oid',
          redactedText: 'Marine ***REDACTED***'
        }
      }
    }

    expect(
      buildMarineLicencePublicRegisterPayload(redacted, publishedAt).projectName
    ).toBe('Marine ***REDACTED***')
  })

  it('counts from the London day the consultation started', () => {
    expect(
      buildMarineLicencePublicRegisterPayload(
        {
          ...marineLicence,
          consultationRequests: [
            { consultationStartDate: '2026-06-22T23:30:00.000Z' }
          ]
        },
        publishedAt
      ).closingDate
    ).toBe('2026-07-14T00:00:00.000Z')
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
      buildMarineLicencePublicRegisterPayload(redacted, publishedAt).activities
    ).toEqual([
      'Construction of new marine works',
      'One off first time removal',
      'Construction of ***REDACTED***'
    ])
  })

  it('sends no closing date, plan areas or activities when there are none', () => {
    expect(
      buildMarineLicencePublicRegisterPayload(
        { _id: marineLicenceId, updatedAt: publishedAt },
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
})

describe('publishMarineLicenceToPublicRegister', () => {
  const logger = { info: vi.fn(), error: vi.fn() }
  const marineLicenceId = new ObjectId()
  const publish = () =>
    publishMarineLicenceToPublicRegister({
      logger,
      marineLicence: {
        _id: marineLicenceId,
        applicationReference: 'MLA/2026/10002',
        projectName: 'Marine Draft',
        updatedAt: new Date('2026-12-08T09:05:00.000Z'),
        consultationRequests: [
          { consultationStartDate: '2026-12-08T09:00:00.000Z' }
        ]
      },
      publishedAt: new Date('2026-12-08T09:05:00.000Z')
    })

  const setupMocks = (isSnsEnabled) =>
    config.get.mockImplementation(
      (key) =>
        ({
          'publicRegister.isSnsEnabled': isSnsEnabled,
          'publicRegister.snsTopicArn': topicArn
        })[key]
    )

  it('publishes a record* message with recordType and eventType attributes', async () => {
    setupMocks(true)

    await publish()

    expect(publishMessage).toHaveBeenCalledWith(
      topicArn,
      JSON.stringify({
        recordType: 'marine-licence',
        eventType: 'submitted',
        recordId: marineLicenceId.toString(),
        recordReference: 'MLA/2026/10002',
        projectName: 'Marine Draft',
        marinePlanAreas: [],
        activities: [],
        closingDate: '2026-12-29T00:00:00.000Z',
        publishedDate: '2026-12-08T09:05:00.000Z',
        sourceUpdatedAt: '2026-12-08T09:05:00.000Z'
      }),
      {
        recordType: { DataType: 'String', StringValue: 'marine-licence' },
        eventType: {
          DataType: 'String',
          StringValue: 'submitted'
        }
      }
    )
    expect(logger.info).toHaveBeenCalledWith(
      {
        event: {
          action: 'public-register-publish',
          outcome: 'success',
          reference: marineLicenceId.toString()
        }
      },
      'Published public register submitted event for MLA/2026/10002'
    )
  })

  it('does not publish when SNS is disabled', async () => {
    setupMocks(false)

    await publish()

    expect(publishMessage).not.toHaveBeenCalled()
  })

  it('logs and throws when SNS publish fails, so the queue retries', async () => {
    setupMocks(true)
    publishMessage.mockRejectedValueOnce(new Error('SNS unavailable'))

    await expect(publish()).rejects.toThrow('SNS unavailable')

    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({ message: 'SNS unavailable' })
      }),
      'Failed to publish public register event for MLA/2026/10002'
    )
    expect(logger.info).not.toHaveBeenCalled()
  })
})

describe('getPublicRegisterClosingDate', () => {
  it('returns 21 days after the earliest consultation start date', () => {
    expect(
      getPublicRegisterClosingDate([
        { consultationStartDate: '2026-12-10T09:00:00.000Z' },
        { consultationStartDate: '2026-12-01T09:00:00.000Z' }
      ])
    ).toBe('2026-12-22T00:00:00.000Z')
  })

  it.each([
    ['no consultation requests', undefined],
    ['an empty list', []],
    ['no start dates', [{ consultationStartDate: null }]]
  ])('returns null for %s', (_, consultationRequests) => {
    expect(getPublicRegisterClosingDate(consultationRequests)).toBeNull()
  })
})
