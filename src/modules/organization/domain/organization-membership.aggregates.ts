export type Role = 'owner' | 'member'
export type Membership = { org: string; userId: string; revision?: string; role: Role }
export function transition(actor: Role, previous: Role, next: Role | 'remove', owners: number) {
  const count = owners + Number(next === 'owner') - Number(previous === 'owner')
  if (actor !== 'owner' || !Number.isSafeInteger(count) || count < 1) throw Error('Denied')
  return count
}
