import type { Database, Transaction } from './admin.server'
import type { AuditSink } from '../../platform/audit/sink.port'

function safeDocId(id: string) {
  if (!id || id.includes('/') || id.length > 160) throw new Error('Invalid audit doc ID')
  return id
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
