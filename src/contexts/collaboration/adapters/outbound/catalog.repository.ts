import type { Database, Transaction } from '../../../../infrastructure/firebase/admin.server'
import type { Catalog } from '../../domain/repository.repository'
import type { Grant, Repository } from '../../domain/repository.aggregate'

export function catalog(db: Database, tx: Transaction): Catalog {
  const records = db.collection('repositories')
  const grants = db.collection('repositoryGrants')
  const id = (owner: string, name: string) => owner + ':' + name
  const grant = (owner: string, name: string, subject: string) =>
    grants.doc(id(owner, name) + ':' + subject)
  async function query(field: string, value: string) {
    return (await tx.get(grants.where(field, '==', value))).docs.map((doc) => doc.data() as Grant)
  }
  return {
    async load(owner, name) {
      const value = (await tx.get(records.doc(id(owner, name)))).data() as
        | (Omit<Repository, 'repositoryId'> & { repositoryId?: string })
        | undefined
      return value
        ? { ...value, repositoryId: value.repositoryId ?? 'legacy:' + id(owner, name) }
        : undefined
    },
    async internal(link) {
      return (await tx.get(records.where('internal', '==', link))).docs.map(
        (d) => d.data() as Repository,
      )
    },
    async owned(owner) {
      return (await tx.get(records.where('owner', '==', owner))).docs.map(
        (doc) => doc.data() as Repository,
      )
    },
    save(record) {
      tx.set(records.doc(id(record.owner, record.name)), record)
    },
    async matching(owner, name, subjects) {
      const snapshots = await tx.getAll(...subjects.map((subject) => grant(owner, name, subject)))
      return snapshots.filter((d) => d.exists).map((d) => d.data() as Grant)
    },
    grants: (owner, name) => query('repository', id(owner, name)),
    assigned: (subject, owner) =>
      owner ? query('scopedSubject', owner + ':' + subject) : query('subject', subject),
    grant(value) {
      tx.set(grant(value.owner, value.name, value.subject), {
        ...value,
        repository: id(value.owner, value.name),
        scopedSubject: value.owner + ':' + value.subject,
      })
    },
    revoke(owner, name, subject) {
      tx.delete(grant(owner, name, subject))
    },
  }
}
