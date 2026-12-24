import {
  decideSettlement,
  paySettlement,
  proposeSettlement,
} from '../domain/operations-settlement.aggregates'
import type { CompensationStore } from '../ports/operations-compensation.ports'
import type { SettlementAuthorization, SettlementStore } from '../ports/operations-settlement.ports'
import type { WalletAuthorization, WalletStore } from '../ports/operations-wallet.ports'
import { walletOperations } from './operations-wallet.services'

// All stores and authorization must share one transaction; no public entry.
export function settlementOperations(
  store: SettlementStore,
  walletStore: WalletStore,
  authorize: SettlementAuthorization,
  walletAuthorize: WalletAuthorization,
  actorAccountId: string,
  source?: CompensationStore,
) {
  async function requireSettlement(attendanceId: string, action: 'decide' | 'pay') {
    const value = await store.load(attendanceId)
    if (
      !value ||
      value.attendanceId !== attendanceId ||
      !actorAccountId.trim() ||
      !(await authorize({
        actorAccountId,
        organizationId: value.organizationId,
        accountId: value.accountId,
        action,
      }))
    )
      throw Error('Denied')
    return value
  }
  return {
    async propose(attendanceId: string, at: number) {
      if (!source || !actorAccountId.trim()) throw Error('Denied')
      const attendance = await source.attendance(attendanceId)
      if (
        !attendance ||
        attendance.id !== attendanceId ||
        attendance.clockOutAt === undefined ||
        !(await authorize({
          actorAccountId,
          organizationId: attendance.organizationId,
          accountId: attendance.accountId,
          action: 'propose',
        }))
      )
        throw Error('Denied')
      if (await store.load(attendanceId)) throw Error('Settlement exists')
      const versions = (await source.versions(attendance.organizationId, attendance.accountId))
        .filter(
          (v) =>
            v.approval.status === 'approved' &&
            v.membershipRevision === attendance.membershipRevision,
        )
        .sort((a, b) => b.effectiveFrom - a.effectiveFrom)
      const effective = versions.find((v) => v.effectiveFrom <= attendance.clockInAt)
      if (
        !effective ||
        versions.some(
          (v) => v.effectiveFrom > attendance.clockInAt && v.effectiveFrom < attendance.clockOutAt!,
        )
      )
        throw Error('Missing or changing compensation')
      const value = proposeSettlement(attendanceId, attendance, effective, actorAccountId, at)
      store.create(value)
      return value
    },
    async decide(
      attendanceId: string,
      status: 'approved' | 'rejected',
      at: number,
      reason: string,
    ) {
      const value = await requireSettlement(attendanceId, 'decide')
      const next = decideSettlement(value, status, actorAccountId, at, reason)
      store.save(next)
      return next
    },
    async pay(attendanceId: string, at: number) {
      const value = await requireSettlement(attendanceId, 'pay')
      if (value.payment) return value
      if (!/^[A-Za-z0-9_-]{1,100}$/.test(attendanceId)) throw Error('Invalid attendance id')
      const transactionId = 'settlement-' + attendanceId
      const next = paySettlement(value, transactionId, at)
      if (await walletStore.loadTransaction(transactionId))
        throw Error('Settlement transaction conflict')
      await walletOperations(walletStore, walletAuthorize).transfer(
        transactionId,
        { kind: 'organization', organizationId: value.organizationId },
        { kind: 'account', accountId: value.accountId },
        value.amount,
        actorAccountId,
      )
      store.save(next)
      return next
    },
  }
}
