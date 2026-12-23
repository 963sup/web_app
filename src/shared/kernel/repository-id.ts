import { canonicalSlug, invariant, uuidV4 } from '../primitives/values'

// Collaboration issues these references. Operations keeps them across repository changes.
export type RepositoryId = string & { readonly repositoryId: unique symbol }
export function repositoryId(value: unknown): RepositoryId {
  invariant(typeof value === 'string')
  if (value.startsWith('legacy:')) {
    const parts = value.split(':')
    const [, kind, owner, name] = parts
    invariant(
      parts.length === 4 && /^[-a-z0-9_.]{1,100}$/.test(name) && name !== '.' && name !== '..',
    )
    if (kind === 'personal') uuidV4(owner)
    else invariant(kind === 'organization' && canonicalSlug(owner) === owner)
  } else uuidV4(value)
  return value as RepositoryId
}
