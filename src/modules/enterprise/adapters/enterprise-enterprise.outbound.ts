import type { EnterpriseTeams } from '../../team/contracts'
import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import { affiliation, enterpriseRecord } from './enterprise-enterprise-mapper.outbound'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { GroupStore } from '../domain/enterprise-enterprise.repositories'

export function groups(db: Database, tx: Transaction, directory: EnterpriseTeams): GroupStore {
  const records = db.collection('enterprises')
  const links = db.collection('affiliations')
  return {
    ...directory,
    async get(slug) {
      return readSnapshot(await tx.get(records.doc(slug)), enterpriseRecord)
    },
    create(group) {
      tx.create(records.doc(group.slug), group)
    },
    updateOwners(slug, owners) {
      tx.update(records.doc(slug), { owners: [...owners] })
    },
    updatePolicy(slug, policy) {
      tx.update(records.doc(slug), { policy: { ...policy } })
    },
    async owned(user) {
      return (await tx.get(records.where('owners', 'array-contains', user))).docs.map(
        (d) => requiredSnapshot(d, enterpriseRecord).slug,
      )
    },
    async link(org) {
      return readSnapshot(await tx.get(links.doc(org)), affiliation)
    },
    async links(slug) {
      return (await tx.get(links.where('enterprise', '==', slug))).docs.map((d) =>
        requiredSnapshot(d, affiliation),
      )
    },
    save(link) {
      tx.set(links.doc(link.org), link)
    },
    detach(org) {
      tx.delete(links.doc(org))
    },
  }
}
