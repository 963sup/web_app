import { checkDuties } from '../../../shared/kernel/job-code'
import { allowance, validateRules } from '../domain/compensation-policy.aggregates'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { CompensationStore, Rate } from '../ports/compensation-record.ports'
import type { Policy } from '../domain/compensation-policy.aggregates'

export function compensations(db: Database, tx: Transaction): CompensationStore {
  const policies = db.collection('operationsPayPolicies'),
    records = db.collection('operationsCompensations')
  return {
    async policies(org) {
      const docs = await tx.get(policies.where('organizationId', '==', org))
      return docs.docs.map((d) => {
        const v = d.data() as Policy
        if (
          v.id !== d.id ||
          v.organizationId !== org ||
          !['approved', 'pending', 'rejected'].includes(v.approval.status)
        )
          throw Error('Invalid policy snapshot')
        validateRules(v)
        return v
      })
    },
    save(value) {
      tx.set(policies.doc(value.id), value)
    },
    async rates(org, account) {
      const query = records.where('organizationId', '==', org)
      const docs = await tx.get(account ? query.where('accountId', '==', account) : query)
      return docs.docs
        .map((d) => {
          const v = d.data() as Rate
          if (
            v.id !== d.id ||
            v.organizationId !== org ||
            !v.membershipRevision ||
            !v.assignmentId ||
            !v.accountId ||
            !v.policyId ||
            !v.jobCode ||
            typeof v.ended !== 'boolean' ||
            !Number.isSafeInteger(v.effectiveFrom) ||
            !Number.isSafeInteger(v.rate) ||
            v.rate <= 0
          )
            throw Error('Invalid rate snapshot')
          if (v.components !== undefined || v.primaryRate !== undefined) {
            if (
              !Array.isArray(v.components) ||
              !v.primaryRate ||
              !Number.isSafeInteger(v.primaryRate) ||
              v.primaryRate < 1
            )
              throw Error('Invalid breakdown')
            checkDuties(
              v.jobCode,
              v.components.map((item) => item.jobCode),
            )
            let total = v.primaryRate
            for (const item of v.components) {
              if (
                !Number.isSafeInteger(item.base) ||
                item.base <= 0 ||
                !Number.isSafeInteger(item.bps) ||
                item.bps < 0 ||
                item.bps > 10000 ||
                item.bps % 500 !== 0 ||
                item.amount !== allowance(item.base, item.bps)
              )
                throw Error('Invalid allowance')
              total += item.amount
            }
            if (total !== v.rate) throw Error('Invalid total')
          }
          return v
        })
        .sort((a, b) => b.effectiveFrom - a.effectiveFrom)
    },
    append(value) {
      tx.create(records.doc(value.id), value)
    },
  }
}
