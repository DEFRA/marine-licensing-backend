import { getContactNameById } from '../../../shared/common/helpers/dynamics/get-contact-details.js'

export const getWhoMarineLicenceIsFor = async ({ organisation, contactId }) =>
  organisation?.name || getContactNameById({ contactId })
