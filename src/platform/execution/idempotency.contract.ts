export type IdempotencyReceipt = Readonly<{
  intentHash: string
  resultId: string
  createdAtMs: number
  expiresAtMs: number
}>

export type IdempotencyOutcome = Readonly<{
  status: 'executed' | 'replayed'
  resultId: string
}>

export type IdempotencyStore = {
  read: (key: string) => Promise<IdempotencyReceipt | null>
  save: (key: string, receipt: IdempotencyReceipt) => void
}
