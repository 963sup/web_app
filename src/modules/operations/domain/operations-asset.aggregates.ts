export type Asset = {
  id: string
  name: string
  status: 'active' | 'maintenance' | 'retired'
  revision: number
}
export function transition(
  status: Asset['status'],
  action: string,
  busy: boolean,
): Asset['status'] {
  if (!busy && status !== 'retired') {
    if (action === 'maintain' && status === 'active') return 'maintenance'
    if (action === 'restore' && status === 'maintenance') return 'active'
    if (action === 'retire') return 'retired'
  }
  throw Error('Invalid transition')
}
export function assetCode(value: string) {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,47}$/i.test(value))
    throw Error('Invalid code')
  return value.toUpperCase()
}
