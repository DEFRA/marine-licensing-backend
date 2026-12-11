import { marinePlanPoliciesSchema } from './marine-plan-policies.js'

describe('marine plan policies config', () => {
  it('should default the GOV.UK policies URL to the public production endpoint', () => {
    expect(marinePlanPoliciesSchema.govukPoliciesUrl.default).toBe(
      'https://environment.data.gov.uk/explore-marine-plans/api/policies'
    )
  })
})
