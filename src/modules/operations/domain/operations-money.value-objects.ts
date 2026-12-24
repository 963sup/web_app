export function balance(amount: number, currency: string) {
  if (!Number.isSafeInteger(amount) || amount < 0 || (currency !== 'USD' && currency !== 'TWD'))
    throw Error('Invalid minor units')
  return { amount, currency } as const
}
export function money(amount: number, currency: string) {
  if (amount === 0) throw Error('Positive amount required')
  return balance(amount, currency)
}
export type Money = ReturnType<typeof money>
