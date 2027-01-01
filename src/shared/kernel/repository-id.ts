import { invariant, uuidV4 } from '../primitives/values'

// Collaboration issues these references. Operations keeps them across repository changes.
export type RepositoryId = string & { readonly repositoryId: unique symbol }
export function repositoryId(value: unknown): RepositoryId {
  invariant(typeof value === 'string')
  return uuidV4(value) as RepositoryId
}
