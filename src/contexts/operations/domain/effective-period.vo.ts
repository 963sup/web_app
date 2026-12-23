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
  return { start, end }
}
export function overlaps(a: Period, b: Period) {
  return a.start < b.end && b.start < a.end
}
export function contains(a: Period, b: Period) {
  return a.start <= b.start && b.end <= a.end
}
