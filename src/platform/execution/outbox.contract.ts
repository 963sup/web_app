export type OutboxStatus = 'pending' | 'delivered' | 'dead_letter'

export type OutboxEvent = Readonly<{
  id: string
  type: string
  aggregateId: string
  payload: string
  status: OutboxStatus
  attempts: number
  createdAtMs: number
  availableAtMs: number
  deliveredAtMs: number | null
  lastError: string | null
}>

export type OutboxInput = Readonly<{
  id: string
  type: string
  aggregateId: string
  payload: Record<string, unknown>
  availableAtMs?: number
}>

export type OutboxWriter = {
  enqueue: (event: OutboxEvent) => void
}

export type OutboxClaim = Readonly<{ event: OutboxEvent; lease: string }>
type Settlement =
  | { status: 'delivered'; deliveredAtMs: number; lastError: null }
  | { status: 'pending'; attempts: number; availableAtMs: number; lastError: string }
  | { status: 'dead_letter'; attempts: number; lastError: string }

export type OutboxStore = {
  claimDue: (nowMs: number, limit: number) => Promise<Array<OutboxClaim>>
  settle: (claim: OutboxClaim, outcome: Settlement) => Promise<boolean>
}
