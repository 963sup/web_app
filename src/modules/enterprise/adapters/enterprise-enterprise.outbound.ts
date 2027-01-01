import type {
  Enterprise,
  OrganizationAffiliation,
} from '../domain/enterprise-enterprise.aggregates'
import type { EnterpriseTeams } from '../../team/contracts'
import { requiredSnapshot, snapshotReader } from '../../../shared/primitives/snapshot'
import { affiliation, enterpriseRecord } from './enterprise-enterprise-mapper.outbound'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { GroupStore } from '../domain/enterprise-enterprise.repositories'

export function groups(db: Database, tx: Transaction, directory: EnterpriseTeams): GroupStore {
  const records = db.collection('enterprises')
  const links = db.collection('affiliations')
  const byOrg = snapshotReader<OrganizationAffiliation>((id) => tx.get(links.doc(id)), affiliation)
  const byGroup = snapshotReader<Enterprise>((id) => tx.get(records.doc(id)), enterpriseRecord)
  return {
    ...directory,
    get: byGroup.get,
    create(group) {
      byGroup.set(group.slug, group)
      tx.create(records.doc(group.slug), group)
    },
    updateOwners(slug, owners) {
      byGroup.forget(slug)
      tx.update(records.doc(slug), { owners: [...owners] })
    },
    updatePolicy(slug, policy) {
      byGroup.forget(slug)
      tx.update(records.doc(slug), { policy: { ...policy } })
    },
    async owned(user) {
      return (await tx.get(records.where('owners', 'array-contains', user))).docs.map(
        (d) => requiredSnapshot(d, enterpriseRecord).slug,
      )
    },
    link: byOrg.get,
    async links(slug) {
      return (await tx.get(links.where('enterprise', '==', slug))).docs.map((d) => {
        const value = requiredSnapshot(d, affiliation)
        byOrg.set(value.org, value)
        return value
      })
    },
    save(link) {
      byOrg.set(link.org, link)
      tx.set(links.doc(link.org), link)
    },
    detach(org) {
      byOrg.set(org, undefined)
      tx.delete(links.doc(org))
    },
  }
}
