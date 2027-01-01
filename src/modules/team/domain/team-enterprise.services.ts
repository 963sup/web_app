import { canonicalSlug } from '../../../shared/primitives/values'
import type { EnterpriseTeamMembership, EnterpriseTeamStore } from './team-enterprise.repositories'

export async function manageEnterpriseTeam(
  this: EnterpriseTeamStore,
  key: string,
  raw: string,
  action: string | undefined,
  target: string,
  org: string,
  live: (seat: EnterpriseTeamMembership) => Promise<boolean>,
  authorize: () => Promise<{ link: string; membership: string }>,
) {
  const team = canonicalSlug(raw)
  const exists = await this.team(key, team)
  if (action === 'createTeam' && !exists) {
    this.createTeam(key, team)
    return { team }
  }
  if (!exists) throw Error('Unknown team')
  if (action === 'roster') {
    const roster = []
    for (const seat of await this.seats(key, 'team', team))
      if (await live(seat)) roster.push({ user: seat.user, org: seat.org })
    return roster
  }
  if (typeof target !== 'string' || !/^[-a-f0-9]{36}$/.test(target)) throw Error('Invalid target')
  if (action === 'drop') this.drop(key, team, target)
  else if (action === 'add' && org) {
    this.assign(key, { org, team, user: target, ...(await authorize()) })
  } else throw Error('Unknown operation')
  return { team }
}
