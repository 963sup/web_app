export function nonNegativeAmount(amount: number) {
  if (!Number.isSafeInteger(amount) || amount < 0) throw Error('Invalid settlement amount')
  return amount
}
