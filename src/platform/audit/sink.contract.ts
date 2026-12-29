type AuditEntryChannel = 'web' | 'mini-app' | 'bot' | 'system'

type AuditOutcome = 'allowed' | 'denied'

export type AuditScope =
  | Readonly<{ kind: 'system' }>
  | Readonly<{ kind: 'account'; id: string }>
  | Readonly<{ kind: 'organization'; id: string }>
  | Readonly<{ kind: 'enterprise'; id: string }>
  | Readonly<{ kind: 'repository'; id: string }>

export type AuditTarget = Readonly<{
  kind: string
  id: string
  revision?: number
}>

export type AuditSummaryValue = string | number | boolean | null

export type AuditSummary = Readonly<Record<string, AuditSummaryValue>>

export type AuditEntry = Readonly<{
  id: string
  requestId: string
  actorId: string | null
  channel: AuditEntryChannel
  scope: AuditScope
  action: string
  outcome: AuditOutcome
  target: AuditTarget
  occurredAtMs: number
  summary: AuditSummary
}>

export type AuditInput = Readonly<{
  id: string
  channel: AuditEntryChannel
  scope: AuditScope
  action: string
  outcome: AuditOutcome
  target: AuditTarget
  summary?: Readonly<Record<string, AuditSummaryValue>>
}>

export type AuditSink = {
  append: (entry: AuditEntry) => void
}

export type AuditQuery = Readonly<{
  scopeKind: 'enterprise' | 'organization'
  scopeId: string
  limit?: number
}>

export type AuditReader = {
  list: (query: AuditQuery) => Promise<Array<AuditEntry>>
}
