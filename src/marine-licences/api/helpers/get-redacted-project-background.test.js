import { getRedactedProjectBackground } from './get-redacted-project-background.js'

describe('getRedactedProjectBackground', () => {
  test('returns the redacted text when the summary has been redacted', () => {
    expect(
      getRedactedProjectBackground({
        projectBackground: 'Works at 12 High Street',
        redactions: {
          projectBackground: { redactedText: 'Works at ***REDACTED***' }
        }
      })
    ).toBe('Works at ***REDACTED***')
  })

  test('returns the original summary when there is no redaction', () => {
    expect(
      getRedactedProjectBackground({
        projectBackground: 'Works at the harbour',
        redactions: { projectName: { redactedText: '***REDACTED***' } }
      })
    ).toBe('Works at the harbour')
  })

  test('returns the original summary when there are no redactions', () => {
    expect(getRedactedProjectBackground({ projectBackground: 'Works' })).toBe(
      'Works'
    )
  })
})
