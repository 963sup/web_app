import type { Enterprise, Link, Seat } from './enterprise.aggregate'

export type GroupStore = {
  get: (slug: string) => Promise<Enterprise | undefined>
  create: (group: Enterprise) => void
  owned: (user: string) => Promise<Array<string>>
  link: (org: string) => Promise<Link | undefined>
  links: (slug: string) => Promise<Array<Link>>
  save: (link: Link) => void
  detach: (org: string) => void
  teams: (slug: string) => Promise<Array<string>>
  team: (slug: string, team: string) => Promise<boolean>
  createTeam: (slug: string, team: string) => void
  seats: (slug: string, field: 'team' | 'user', key: string) => Promise<Array<Seat>>
  assign: (slug: string, seat: Seat) => void
  drop: (slug: string, team: string, user: string) => void
}
