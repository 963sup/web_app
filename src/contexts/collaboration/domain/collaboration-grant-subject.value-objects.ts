import { canonicalSlug, uuidV4 } from '../../../shared/primitives/values'

export type GrantSubject = Readonly<
  | { kind: 'user'; account: string }
  | { kind: 'team'; org: string; team: string }
  | { kind: 'enterprise'; affiliation: string; team: string }
>
export type SubjectKey = string & { readonly subject: unique symbol }
export function encodeSubject(s: GrantSubject): SubjectKey {
  if (s.kind === 'user') return ('user:' + uuidV4(s.account)) as SubjectKey
  const scope = s.kind === 'team' ? canonicalSlug(s.org) : uuidV4(s.affiliation)
  return (s.kind + ':' + scope + ':' + canonicalSlug(s.team)) as SubjectKey
}
export function decodeSubject(value: string): GrantSubject {
  const [kind, id, team] = value.split(':')
  let result: GrantSubject
  if (kind === 'user') result = { kind, account: id }
  else if (kind === 'team') result = { kind, org: id, team }
  else if (kind === 'enterprise') result = { kind, affiliation: id, team }
  else throw Error('Invalid grant')
  if (encodeSubject(result) !== value) throw Error('Noncanonical grant')
  return result
}
