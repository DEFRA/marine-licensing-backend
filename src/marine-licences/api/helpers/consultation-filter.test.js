import {
  CONSULTATION_FILTER_SHOW,
  MAS_CONSULTATION_APPLICATION_TYPES,
  MAS_CONSULTATION_STATUS
} from '../../constants/marine-licence.js'
import {
  applyAssigneeList,
  buildConsultationFilter
} from './consultation-filter.js'

const { ALL, ASSIGNED_TO_ME, UNASSIGNED, ASSIGNED_TO_SOMEONE_ELSE } =
  CONSULTATION_FILTER_SHOW
const { REQUEST_FOR_ADVICE, APPLICATION_NOTIFICATION } =
  MAS_CONSULTATION_APPLICATION_TYPES

const contactId = 'me'
const openStatuses = {
  $in: [
    MAS_CONSULTATION_STATUS.RESPONSE_NEEDED,
    MAS_CONSULTATION_STATUS.NO_RESPONSE_NEEDED
  ]
}

const noFilters = {
  licenceFilter: {},
  consulteeFilter: { consultationStatus: openStatuses }
}

describe('buildConsultationFilter', () => {
  test('matches only open consultations when no filters are set', () => {
    expect(buildConsultationFilter({}, contactId)).toEqual(noFilters)
  })

  test('treats a missing payload as no filters', () => {
    expect(buildConsultationFilter(null, contactId)).toEqual(noFilters)
  })

  test('ignores show=all-consultations', () => {
    expect(buildConsultationFilter({ show: ALL }, contactId)).toEqual(noFilters)
  })

  test('assigned to me matches the current user', () => {
    expect(
      buildConsultationFilter({ show: ASSIGNED_TO_ME }, contactId)
        .consulteeFilter
    ).toMatchObject({ 'assignedTo.contactId': contactId })
  })

  test('unassigned matches a missing or null assignee', () => {
    expect(
      buildConsultationFilter({ show: UNASSIGNED }, contactId).consulteeFilter
    ).toMatchObject({ 'assignedTo.contactId': null })
  })

  test.each([
    ['no names', undefined],
    ['an empty name list', []]
  ])(
    'assigned to someone else with %s matches anyone but the current user',
    (_, assignee) => {
      expect(
        buildConsultationFilter(
          { show: ASSIGNED_TO_SOMEONE_ELSE, assignee },
          contactId
        ).consulteeFilter
      ).toMatchObject({ 'assignedTo.contactId': { $nin: [contactId, null] } })
    }
  )

  test('assigned to someone else with names matches those names and still excludes the current user', () => {
    expect(
      buildConsultationFilter(
        { show: ASSIGNED_TO_SOMEONE_ELSE, assignee: ['a', contactId] },
        contactId
      ).consulteeFilter
    ).toMatchObject({
      'assignedTo.contactId': { $in: ['a', contactId], $ne: contactId }
    })
  })

  test('type matches any selected type', () => {
    expect(
      buildConsultationFilter(
        { type: [REQUEST_FOR_ADVICE, APPLICATION_NOTIFICATION] },
        contactId
      ).consulteeFilter
    ).toEqual({
      consultationStatus: openStatuses,
      consultationType: {
        $in: [REQUEST_FOR_ADVICE, APPLICATION_NOTIFICATION]
      }
    })
  })

  test('an empty type list is ignored', () => {
    expect(buildConsultationFilter({ type: [] }, contactId)).toEqual(noFilters)
  })

  test('area matches any selected area as a whole name, ignoring case', () => {
    const [south, east] = buildConsultationFilter(
      { area: ['South Inshore', 'East Offshore'] },
      contactId
    ).licenceFilter.marinePlanAreas.$in

    expect(south.test('South inshore')).toBe(true)
    expect(south.test('South West inshore')).toBe(false)
    expect(south.test('South inshore extra')).toBe(false)
    expect(east.test('EAST OFFSHORE')).toBe(true)
  })

  test('an empty area list is ignored', () => {
    expect(buildConsultationFilter({ area: [] }, contactId)).toEqual(noFilters)
  })

  test('combines sections', () => {
    const { licenceFilter, consulteeFilter } = buildConsultationFilter(
      {
        show: ASSIGNED_TO_ME,
        type: [REQUEST_FOR_ADVICE],
        area: ['South Inshore']
      },
      contactId
    )

    expect(consulteeFilter).toEqual({
      consultationStatus: openStatuses,
      consultationType: { $in: [REQUEST_FOR_ADVICE] },
      'assignedTo.contactId': contactId
    })
    expect(licenceFilter.marinePlanAreas.$in).toHaveLength(1)
  })
})

describe('applyAssigneeList', () => {
  const assignees = [
    { contactId: 'alex', name: 'Alex Williams' },
    { contactId: 'sam', name: 'Sam Evans' }
  ]

  test('drops assignee ids when show is not assigned-to-someone-else', () => {
    expect(
      applyAssigneeList(
        {
          show: UNASSIGNED,
          assignee: ['alex'],
          type: [REQUEST_FOR_ADVICE]
        },
        assignees
      )
    ).toEqual({ show: UNASSIGNED, type: [REQUEST_FOR_ADVICE] })
  })

  test('keeps only assignee ids that are in the list', () => {
    expect(
      applyAssigneeList(
        { show: ASSIGNED_TO_SOMEONE_ELSE, assignee: ['alex', 'gone'] },
        assignees
      )
    ).toEqual({ show: ASSIGNED_TO_SOMEONE_ELSE, assignee: ['alex'] })
  })

  test('falls back to anyone else when every assignee id is stale', () => {
    expect(
      applyAssigneeList(
        { show: ASSIGNED_TO_SOMEONE_ELSE, assignee: ['gone'] },
        assignees
      )
    ).toEqual({ show: ASSIGNED_TO_SOMEONE_ELSE })
  })

  test('falls back to all consultations when nobody else has an open consultation', () => {
    expect(
      applyAssigneeList(
        {
          show: ASSIGNED_TO_SOMEONE_ELSE,
          assignee: ['alex'],
          area: ['South Inshore']
        },
        []
      )
    ).toEqual({ area: ['South Inshore'] })
  })

  test('treats a missing payload as no filters', () => {
    expect(applyAssigneeList(null, assignees)).toEqual({})
  })
})
