export type Enterprise = { slug: string; name: string; owner: string }
export type Link = {
  org: string
  enterprise: string
  id: string
  requester: string
  active: boolean
}
export type Seat = { org: string; team: string; user: string; link: string; membership: string }
export function slug(value: string) {
  if (typeof value !== 'string' || value.length > 39 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value))
    throw Error('Invalid slug')
  return value.toLowerCase()
}
export function approve(link: Link, id: string, admin: boolean, requesterOwns: boolean): Link {
  if (!admin || !requesterOwns || link.active || link.id !== id) throw Error('Denied')
  return { ...link, active: true }
}
export function validSeat(
  seat: Pick<Seat, 'link' | 'membership'>,
  link: string,
  membership: string | null,
) {
  return seat.link === link && seat.membership === membership
}
