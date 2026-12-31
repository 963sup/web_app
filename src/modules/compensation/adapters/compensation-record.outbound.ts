import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { CompensationStore, Rate } from '../ports/compensation-record.ports'
import { validateRules } from '../domain/compensation-policy.aggregates'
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
          return v
        })
        .sort((a, b) => b.effectiveFrom - a.effectiveFrom)
    },
    append(value) {
      tx.create(records.doc(value.id), value)
    },
  }
}
