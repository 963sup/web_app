import type { Database, Transaction } from './admin.server'
import type {
  AuditEntry,
  AuditQuery,
  AuditReader,
  AuditScope,
  AuditSink,
  AuditSummaryValue,
} from '../../platform/audit/sink.port'

function safeDocId(id: string) {
  if (!id || id.includes('/') || id.includes('\0') || id.length > 160)
    throw new Error('Invalid audit doc ID')
  return id
}

function parseSummary(raw: unknown): Record<string, AuditSummaryValue> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const clean: Record<string, AuditSummaryValue> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null) {
      clean[k] = v
    }
  }
  return clean
}

function parseScope(raw: unknown): AuditScope | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  if (row.kind === 'system') return { kind: 'system' }
  if (
    (row.kind === 'account' ||
      row.kind === 'organization' ||
      row.kind === 'enterprise' ||
      row.kind === 'repository') &&
    typeof row.id === 'string' &&
    row.id.length > 0
  ) {
    return { kind: row.kind, id: row.id }
  }
  return null
}

function parseAuditEntry(id: string, raw: unknown): AuditEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  const scope = parseScope(row.scope)
  const target =
    row.target && typeof row.target === 'object' ? (row.target as Record<string, unknown>) : null
  if (
    !scope ||
    !target ||
    typeof target.kind !== 'string' ||
    typeof target.id !== 'string' ||
    typeof row.requestId !== 'string' ||
    (row.actorId !== null && typeof row.actorId !== 'string') ||
    (row.channel !== 'web' &&
      row.channel !== 'mini-app' &&
      row.channel !== 'bot' &&
      row.channel !== 'system') ||
    typeof row.action !== 'string' ||
    (row.outcome !== 'allowed' && row.outcome !== 'denied') ||
    typeof row.occurredAtMs !== 'number'
  ) {
    return null
  }
  return {
    id: typeof row.id === 'string' ? row.id : id,
    requestId: row.requestId,
    actorId: row.actorId,
    channel: row.channel,
    scope,
    action: row.action,
    outcome: row.outcome,
    target: {
      kind: target.kind,
      id: target.id,
      ...(typeof target.revision === 'number' ? { revision: target.revision } : {}),
    },
    occurredAtMs: row.occurredAtMs,
    summary: parseSummary(row.summary),
  }
}

export function auditSink(db: Database, tx: Transaction): AuditSink {
  const logs = db.collection('auditLogs')
  return {
    append(entry) {
      // Strictly create-only: audit entries are immutable once committed.
      tx.create(logs.doc(safeDocId(entry.id)), entry)
    },
  }
}

export function auditReader(db: Database, tx?: Transaction): AuditReader {
  const logs = db.collection('auditLogs')
  return {
    async list(query: AuditQuery) {
      const scopeId = safeDocId(query.scopeId.trim())
      const rawLimit = query.limit ?? 25
      const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.trunc(rawLimit))) : 25
      const q = logs
        .where('scope.kind', '==', query.scopeKind)
        .where('scope.id', '==', scopeId)
        .orderBy('occurredAtMs', 'desc')
        .limit(limit)
      const snapshot = tx ? await tx.get(q) : await q.get()
      const entries: Array<AuditEntry> = []
      for (const doc of snapshot.docs) {
        const entry = parseAuditEntry(doc.id, doc.data())
        if (entry) entries.push(entry)
      }
      return entries
    },
  }
}
