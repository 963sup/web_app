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

export type OutboxStore = OutboxWriter & {
  claimDue: (nowMs: number, limit: number) => Promise<Array<OutboxEvent>>
  markDelivered: (id: string, deliveredAtMs: number) => Promise<void>
  markRetry: (
    id: string,
    attempts: number,
    nextAvailableAtMs: number,
    errorCode: string,
  ) => Promise<void>
  markDeadLetter: (id: string, attempts: number, errorCode: string) => Promise<void>
}
