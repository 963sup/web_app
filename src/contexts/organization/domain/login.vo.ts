import { canonicalSlug } from '../../../shared/primitives/values'

export type OrganizationId = string & { readonly organization: unique symbol }
export function login(value: string): OrganizationId {
  return canonicalSlug(value) as OrganizationId
}
export type TeamSlug = string & { readonly team: unique symbol }
export function teamSlug(value: string): TeamSlug {
  return canonicalSlug(value) as TeamSlug
}
