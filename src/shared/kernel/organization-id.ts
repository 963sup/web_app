import { handle } from '../primitives/handle'

export type OrganizationId = string & { readonly organization: unique symbol }
export function login(value: string): OrganizationId {
  return handle(value) as unknown as OrganizationId
}
