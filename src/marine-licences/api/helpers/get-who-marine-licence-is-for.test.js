import { vi } from 'vitest'
import { getWhoMarineLicenceIsFor } from './get-who-marine-licence-is-for.js'
import { getContactNameById } from '../../../shared/common/helpers/dynamics/get-contact-details.js'

vi.mock('../../../shared/common/helpers/dynamics/get-contact-details.js')

describe('getWhoMarineLicenceIsFor', () => {
  test('returns the organisation name when the licence is for an organisation', async () => {
    const result = await getWhoMarineLicenceIsFor({
      organisation: { name: 'Dart Estuary Moorings Ltd' },
      contactId: 'contact-1'
    })

    expect(result).toBe('Dart Estuary Moorings Ltd')
    expect(getContactNameById).not.toHaveBeenCalled()
  })

  test('returns the contact name when there is no organisation', async () => {
    vi.mocked(getContactNameById).mockResolvedValue('Jordan Lee')

    const result = await getWhoMarineLicenceIsFor({ contactId: 'contact-1' })

    expect(result).toBe('Jordan Lee')
    expect(getContactNameById).toHaveBeenCalledWith({ contactId: 'contact-1' })
  })
})
