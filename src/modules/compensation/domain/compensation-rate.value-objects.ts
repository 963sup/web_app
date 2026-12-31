export function nonNegativeRate(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid contribution')
  return value
}
