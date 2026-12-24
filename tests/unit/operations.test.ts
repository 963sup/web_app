import { describe, expect, it } from 'vitest'
import { contribution } from '../../src/modules/operations/domain/operations-contribution.value-objects'
import { createWallet } from '../../src/modules/operations/domain/operations-wallet.aggregates'
import {
  issue,
  transfer,
} from '../../src/modules/operations/domain/operations-transaction.aggregates'
import { salaryBand } from '../../src/modules/operations/domain/operations-salary-band.aggregates'
import {
  clockIn,
  clockOut,
  transferAttendance,
} from '../../src/modules/operations/domain/operations-attendance.aggregates'
import {
  createDocument,
  reviseDocument,
} from '../../src/modules/operations/domain/operations-document.aggregates'

describe('operations domain baseline', () => {
  it('validates contribution and salary ranges', () => {
    expect(contribution(0)).toBe(0)
    for (const n of [-1, 0.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => contribution(n)).toThrow()
    }
    const band = {
      organizationId: 'org',
      jobGradeId: 'L1',
      versionId: 'v1',
      minimum: 10,
      midpoint: 20,
      maximum: 30,
    }
    expect(salaryBand(band)).toEqual(band)
    expect(() => salaryBand({ ...band, midpoint: 31 })).toThrow()
  })
  it('issues only to the designated platform wallet and conserves transfer amounts', () => {
    const platform = createWallet('platform', { kind: 'platform' })
    const enterprise = createWallet('enterprise:e', { kind: 'enterprise', enterpriseId: 'e' })
    expect(platform.balance).toBe(0)
    expect(() => issue('i', enterprise, 10, platform.id, 'issuer')).toThrow()
    expect(() => issue('i', platform, 10, 'other', 'issuer')).toThrow()
    const issued = issue('i', platform, 100, platform.id, 'issuer')
    const moved = transfer('t', issued.target, enterprise, 30, 'actor')
    expect(moved.source.balance).toBe(70)
    expect(moved.target.balance).toBe(30)
    expect(() => transfer('x', moved.source, moved.target, 71, 'actor')).toThrow()
    expect(() => transfer('x', moved.source, moved.target, 0, 'actor')).toThrow()
  })
  it('transfers attendance without a gap and rejects invalid transitions', () => {
    const a = clockIn('a', 'o', 'u', 's1', 'r1', 10, 'm1')
    const b = transferAttendance(a, 's2', 'r2', 20)
    const c = clockOut(b, 30)
    expect(c.segments).toEqual([
      { id: 's1', repositoryId: 'r1', startedAt: 10, endedAt: 20 },
      { id: 's2', repositoryId: 'r2', startedAt: 20, endedAt: 30 },
    ])
    expect(() => clockOut(a, 9)).toThrow()
    expect(() => clockOut(c, 40)).toThrow()
    expect(() => transferAttendance(a, 's1', 'r2', 20)).toThrow()
  })
  it('creates immutable document revisions and rejects stale versions', () => {
    const d = createDocument('d', 'title', { kind: 'repository', id: 'r' }, 'first', 'u', 10)
    const next = reviseDocument(d, 1, 'second', 'u', 20)
    expect(d.currentRevision.content).toBe('first')
    expect(next.currentRevision.version).toBe(2)
    expect(() => reviseDocument(next, 1, 'stale', 'u', 30)).toThrow()
    expect(() => reviseDocument({ ...next, archived: true }, 2, 'blocked', 'u', 30)).toThrow()
  })
})
