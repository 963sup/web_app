import type { RequestContext } from '../request/context.contract'
import type {
  AuditEntry,
  AuditInput,
  AuditScope,
  AuditSink,
  AuditSummary,
  AuditSummaryValue,
  AuditTarget,
} from './sink.contract'

const actionPattern = /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*){1,3}$/
const kindPattern = /^[a-z][a-z0-9-]{0,63}$/
const summaryKeyPattern = /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/
const forbiddenSummaryFragments = [
  'password',
  'passwd',
  'secret',
  'token',
  'cookie',
  'credential',
  'authorization',
  'apikey',
  'email',
  'phone',
  'latitude',
  'longitude',
  'coord',
  'gps',
  'rawerror',
  'stack',
  'payload',
]
const channels = new Set(['web', 'mini-app', 'bot', 'system'])
const outcomes = new Set(['allowed', 'denied'])
const maxSummaryKeys = 16
const maxSummaryStringLength = 256

export function auditSegment(raw: unknown) {
  const id = typeof raw === 'string' ? raw.trim() : ''
  if (!id || id.length > 160 || id.includes('/') || id.includes('\0')) return undefined
  return id
}
export function safeAuditId(raw: unknown, fallback = 'unknown') {
  return auditSegment(raw) ?? fallback
}
export function scopeFromOrg(org: unknown): AuditScope {
  const id = auditSegment(org)
  return id ? { kind: 'organization', id } : { kind: 'system' }
}
function safeId(value: string, label: string) {
  const id = auditSegment(value)
  if (!id || id !== value) throw new Error('Invalid ' + label)
  return id
}

function normalizeScope(scope: AuditScope): AuditScope {
  if (scope.kind === 'system') return Object.freeze({ kind: 'system' as const })
  return Object.freeze({ kind: scope.kind, id: safeId(scope.id, 'audit scope ID') })
}

function normalizeTarget(target: AuditTarget): AuditTarget {
  if (!kindPattern.test(target.kind)) throw new Error('Invalid audit target kind')
  const id = safeId(target.id, 'audit target ID')
  if (target.revision !== undefined) {
    if (!Number.isSafeInteger(target.revision) || target.revision < 0)
      throw new Error('Invalid audit target revision')
    return Object.freeze({ kind: target.kind, id, revision: target.revision })
  }
  return Object.freeze({ kind: target.kind, id })
}

function isForbiddenSummaryKey(key: string) {
  const normalized = key.toLowerCase().replaceAll(/[_-]/g, '')
  if (normalized === 'lat' || normalized === 'lng' || normalized === 'lon') return true
  return forbiddenSummaryFragments.some((fragment) => normalized.includes(fragment))
}

function normalizeSummary(raw?: Readonly<Record<string, AuditSummaryValue>>): AuditSummary {
  if (!raw) return Object.freeze({})
  const entries = Object.entries(raw)
  if (entries.length > maxSummaryKeys) throw new Error('Too many audit summary fields')
  const clean: Record<string, AuditSummaryValue> = {}
  for (const [key, value] of entries) {
    if (!summaryKeyPattern.test(key) || isForbiddenSummaryKey(key))
      throw new Error('Forbidden audit summary key: ' + key)
    const rawValue: unknown = value
    if (typeof rawValue === 'string') {
      if (rawValue.length > maxSummaryStringLength || rawValue.includes('\0'))
        throw new Error('Invalid audit summary value')
      clean[key] = rawValue
    } else if (typeof rawValue === 'number') {
      if (!Number.isFinite(rawValue)) throw new Error('Invalid audit summary value')
      clean[key] = rawValue
    } else if (typeof rawValue === 'boolean' || rawValue === null) {
      clean[key] = rawValue
    } else {
      throw new Error('Invalid audit summary value')
    }
  }
  return Object.freeze(clean)
}

export function recordAudit(
  sink: AuditSink,
  request: RequestContext,
  input: AuditInput,
  nowMs: number,
): AuditEntry {
  const requestId = safeId(request.requestId, 'request ID')
  const id = safeId(input.id, 'audit entry ID')
  if (!channels.has(input.channel)) throw new Error('Invalid audit channel')
  if (!outcomes.has(input.outcome)) throw new Error('Invalid audit outcome')
  if (!actionPattern.test(input.action)) throw new Error('Invalid audit action')
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) throw new Error('Invalid audit timestamp')
  const actorId = request.principal ? safeId(request.principal.userId, 'actor ID') : null

  const entry: AuditEntry = Object.freeze({
    id,
    requestId,
    actorId,
    channel: input.channel,
    scope: normalizeScope(input.scope),
    action: input.action,
    outcome: input.outcome,
    target: normalizeTarget(input.target),
    occurredAtMs: nowMs,
    summary: normalizeSummary(input.summary),
  })
  sink.append(entry)
  return entry
}
