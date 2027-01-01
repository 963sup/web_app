import { canonicalSlug } from '../../../shared/primitives/values'

export { login, type OrganizationId } from '../../../shared/kernel/organization-id'

export type TeamSlug = string & { readonly team: unique symbol }
export function teamSlug(value: string): TeamSlug {
  return canonicalSlug(value) as TeamSlug
}
