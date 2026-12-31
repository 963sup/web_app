export function contribution(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid contribution')
  return value
}
export function positiveContribution(value: number) {
  if (contribution(value) === 0) throw Error('Positive contribution required')
  return value
}
