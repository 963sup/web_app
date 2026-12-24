import type { licenseId } from './operations-resource.value-objects'
import type { Period } from './operations-effective-period.value-objects'

export type License = Period & {
  id: ReturnType<typeof licenseId>
  name: string
  seats: number
  terminated: boolean
  holders: Record<string, string>
}
export function seatCount(n: number) {
  if (!Number.isSafeInteger(n) || n < 1 || n > 100) throw Error('Seat limit')
  return n
}
export function capacity(l: Omit<License, 'id' | 'name' | 'holders'>, used: number, now: number) {
  if (l.terminated || l.start > now || l.end <= now || used >= seatCount(l.seats))
    throw Error('Unavailable')
  return l.seats - used
}
