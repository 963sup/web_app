import { restoreIdentity } from './identity-external-identity.value-objects'
import { handle } from '../../../shared/primitives/handle'
import { invariant, timestamp } from '../../../shared/primitives/values'
import { binding } from './identity-binding.entities'
import { accountId } from './identity-account-id.value-objects'
import type { Handle } from '../../../shared/primitives/handle'
import type { Identity } from './identity-external-identity.value-objects'

type Id = ReturnType<typeof accountId>
export type Account = Readonly<{
  id: Id
  status: 'active' | 'suspended'
  registeredAt: number
  bindings: ReadonlyArray<ReturnType<typeof binding>>
  profile?: ReturnType<typeof publicProfile>
  pins?: ReadonlyArray<string>
  handle?: Handle
}>
export function register(id: Id, identity: Identity, now: number): Account {
  return { id, status: 'active', registeredAt: now, bindings: [binding(identity, now)] }
}
export function access(account: Account, actor: string) {
  return account.id === actor && account.status === 'active'
}
export function claimHandle(account: Account, actor: Id, raw: string): Account {
  if (!access(account, actor)) throw Error('Denied')
  return { ...account, handle: handle(raw) }
}
export function bind(account: Account, actor: Id, identity: Identity, now: number): Account {
  if (!access(account, actor) || now < account.registeredAt) throw Error('Denied')
  if (account.bindings.some((b) => b.identity.key === identity.key)) return account
  return { ...account, bindings: [...account.bindings, binding(identity, now)] }
}
export function unbind(account: Account, actor: Id, identity: Identity): Account {
  const bindings = account.bindings.filter((b) => b.identity.key !== identity.key)
  if (!access(account, actor) || !bindings.length) throw Error('Denied')
  return { ...account, bindings }
}

const pinLimit = 20
function validatedPins(value: unknown): Array<string> {
  if (!Array.isArray(value) || value.length > pinLimit) throw Error('Invalid shortcuts')
  return [
    ...new Set(
      value.map((v: unknown) => {
        if (
          typeof v !== 'string' ||
          v.length > 1024 ||
          !/^\/[A-Za-z0-9._/-]*(?:\?[a-zA-Z0-9_&=+.%~-]+)?$/.test(v) ||
          v.includes('//') ||
          v.includes('..') ||
          v.startsWith('/api/') ||
          v === '/ai' ||
          v.startsWith('/ai?') ||
          v === '/' ||
          (v.includes('?') &&
            v
              .split('?')[1]
              .split('&')
              .some(
                (pair) =>
                  !/^(q|term|filter|section|search|scope|state|repository|label|sort|category|author|assignee|answered|locked)=/.test(
                    pair,
                  ),
              ))
        )
          throw Error('Invalid shortcut')
        return v
      }),
    ),
  ]
}
export function restoreAccount(id: string, row: Record<string, unknown>): Account {
  const { status, registeredAt, bindings, handle: rawHandle } = row
  invariant(
    row.id === id &&
      (status === 'active' || status === 'suspended') &&
      typeof registeredAt === 'number' &&
      Array.isArray(bindings) &&
      bindings.length > 0 &&
      (rawHandle === undefined || typeof rawHandle === 'string'),
  )
  const seen = new Set<string>()
  const restored: Account = {
    id: accountId(id),
    ...(row.profile === undefined ? {} : { profile: publicProfile(row.profile) }),
    ...(row.pins === undefined ? {} : { pins: validatedPins(row.pins) }),
    registeredAt: timestamp(registeredAt),
    status,
    bindings: bindings.map((item: unknown) => {
      invariant(
        item &&
          typeof item === 'object' &&
          'identity' in item &&
          'boundAt' in item &&
          typeof item.boundAt === 'number' &&
          item.boundAt >= registeredAt,
      )
      const identity = restoreIdentity(item.identity)
      invariant(!seen.has(identity.key))
      seen.add(identity.key)
      return binding(identity, timestamp(item.boundAt))
    }),
    ...(typeof rawHandle === 'string' ? { handle: handle(rawHandle) } : {}),
  }
  return restored
}

export function publicProfile(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Invalid profile')
  const row = input as Record<string, unknown>
  function field(key: string, max: number) {
    const v = row[key]
    if (
      typeof v !== 'string' ||
      v.length > max ||
      /\p{Cc}/u.test(key === 'bio' ? v.replaceAll('\n', '') : v)
    )
      throw Error('Invalid profile')
    return v.trim()
  }
  const statusEmoji = row.statusEmoji === undefined ? '' : field('statusEmoji', 8)
  const statusMessage = row.statusMessage === undefined ? '' : field('statusMessage', 80)
  if (!['', '🎯', '🌴', '🏠', '🤒'].includes(statusEmoji)) throw Error('Invalid status')
  const avatar = field('avatar', 8)
  if (!['', '🌿', '🌊', '🌙', '🦊', '🚀', '⛰️'].includes(avatar)) throw Error('Invalid avatar')
  const website = field('website', 200)
  if (website) {
    const u = new URL(website)
    if (u.protocol !== 'https:' || u.username || u.password || !website.startsWith('https://'))
      throw Error('Invalid website')
  }
  return {
    ...(statusEmoji || statusMessage ? { statusEmoji, statusMessage } : {}),
    avatar,
    displayName: field('displayName', 60),
    bio: field('bio', 160),
    company: field('company', 80),
    location: field('location', 80),
    website,
  }
}

export function changePins(
  account: Account,
  actor: string,
  action: unknown,
  target: unknown,
  adjacent?: string,
) {
  if (!access(account, actor)) throw Error('Denied')
  const [href] = validatedPins([target])
  const pins = [...(account.pins ?? [])]
  const index = pins.indexOf(href)
  if (action === 'add') {
    if (index >= 0) return account
    if (pins.length >= pinLimit) throw Error('Too many shortcuts')
    pins.unshift(href)
  } else if (action === 'remove') {
    if (index < 0) return account
    pins.splice(index, 1)
  } else if (action === 'up' || action === 'down') {
    const step = action === 'up' ? -1 : 1
    const search = /[?&](?!section=)[a-z]+=/i
    let next = index + step
    while (
      next >= 0 &&
      next < pins.length &&
      (adjacent === undefined
        ? search.test(pins[next]) !== search.test(href)
        : pins[next] !== adjacent)
    )
      next += step
    if (
      index < 0 ||
      next < 0 ||
      next >= pins.length ||
      search.test(pins[next]) !== search.test(href)
    )
      throw Error('Invalid position')
    pins[index] = pins[next]
    pins[next] = href
  } else throw Error('Invalid operation')
  return { ...account, pins }
}
