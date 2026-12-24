import { capacity, seatCount } from '../domain/operations-license.aggregates'
import { period } from '../domain/operations-effective-period.value-objects'
import { label, licenseId, uuid } from '../domain/operations-resource.value-objects'
import type { Resources } from '../ports/operations-resources.ports'
import type { ResourceCommand } from '../ports/operations-resources-input.ports'

export async function license(
  store: Pick<Resources, 'license' | 'saveLicense'>,
  input: ResourceCommand,
  actor: string,
  now: number,
  membership: (id: string) => Promise<string | null>,
  eligible: (id: string) => Promise<boolean>,
) {
  const { action } = input
  if (action === 'license') {
    const id = licenseId(crypto.randomUUID())
    const term = period(input.start, input.end)
    if (term.end <= now) throw Error('Expired')
    store.saveLicense({
      id,
      name: label(input.name),
      ...term,
      seats: seatCount(input.seats),
      terminated: false,
      holders: {},
    })
    return { id }
  }
  const l = await store.license(licenseId(input.id!))
  if (!l) throw Error('Missing license')
  const active = !l.terminated && l.start <= now && now < l.end
  if (action === 'entitlement')
    return {
      id: l.id,
      active: active && !!l.holders[actor] && l.holders[actor] === (await membership(actor)),
    }
  const holders: Record<string, string> = {}
  await Promise.all(
    Object.entries(l.holders).map(async ([user, revision]) => {
      if ((await membership(user)) === revision) holders[user] = revision
    }),
  )
  const used = Object.keys(holders).length
  if (action === 'availability')
    return {
      id: l.id,
      name: l.name,
      seats: l.seats,
      available: active ? l.seats - used : 0,
      terminated: l.terminated,
    }
  if (action === 'terminateLicense') store.saveLicense({ ...l, terminated: true, holders: {} })
  else {
    const target = uuid(input.target!)
    if (action === 'seat') {
      const revision = await membership(target)
      if (!revision || holders[target] || !(await eligible(target))) throw Error('Invalid assignee')
      capacity(l, used, now)
      holders[target] = revision
    } else if (action === 'unseat' && holders[target]) delete holders[target]
    else throw Error('Missing seat')
    store.saveLicense({ ...l, holders })
  }
  return { id: l.id }
}
