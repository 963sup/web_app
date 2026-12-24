import { timestamp } from '../../../shared/primitives/values'

export function instant(ms: number) {
  return timestamp(ms) as number & { readonly instant: unique symbol }
}
export function elapsed(start: ReturnType<typeof instant>, end: ReturnType<typeof instant>) {
  if (end < start) throw Error('Time regression')
  return (end - start) as number & { readonly duration: unique symbol }
}
export type Period = Readonly<{ start: number; end: number }>
export function period(start: number, end: number): Period {
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    end <= start ||
    end > 8640000000000000
  )
    throw Error('Invalid period')
  return { start: instant(start), end: instant(end) }
}
export function overlaps(a: Period, b: Period) {
  return a.start < b.end && b.start < a.end
}
export function contains(a: Period, b: Period) {
  return a.start <= b.start && b.end <= a.end
}
