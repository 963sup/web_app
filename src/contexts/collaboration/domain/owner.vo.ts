import { canonicalSlug, uuidV4 } from '../../../shared/primitives/values'

export function repositoryOwner(kind: string | undefined, scope: string) {
  if (kind === 'personal') uuidV4(scope)
  else if (kind !== 'organization' || canonicalSlug(scope) !== scope) throw Error('Invalid owner')
  return Object.freeze({ kind, scope, key: kind + ':' + scope })
}
