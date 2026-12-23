export function money(amount: number, currency: string) {
  if (!Number.isSafeInteger(amount) || amount <= 0 || (currency !== 'USD' && currency !== 'TWD'))
    throw Error('Invalid minor units')
  return { amount, currency } as const
}
