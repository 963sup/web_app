import { uuidV4 } from '../../../shared/primitives/values'

export type AccountId = string & { readonly accountId: unique symbol }
export function accountId(value: string): AccountId {
  return uuidV4(value) as AccountId
}
