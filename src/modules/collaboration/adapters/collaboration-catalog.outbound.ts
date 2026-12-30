import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { Catalog } from '../domain/collaboration-repository.repositories'
import { restoreGrant, restoreRepository } from './collaboration-catalog-mapper.outbound'
import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'

export function catalog(
  db: Database,
  tx: Transaction,
): Catalog & {
  sourceName: (org: string, repositoryId: string) => Promise<string | undefined>
  starSummary: (
    actor: string,
    repositoryId: string,
  ) => Promise<{ starred: boolean; starCount: number }>
  setStar: (actor: string, repositoryId: string, active: boolean, now: number) => Promise<void>
  weeklyStars: (
    ids: ReadonlyArray<string>,
    now: number,
  ) => Promise<Map<string, { count: number; latest: number }>>
  starsBy: (actor: string) => Promise<Map<string, number>>
} {
  const stars = db.collection('repositoryStars')
  const star = (actor: string, id: string) => stars.doc(actor + ':' + id)
  const records = db.collection('repositories')
  const grants = db.collection('repositoryGrants')
  const id = (owner: string, name: string) => owner + ':' + name
  const grant = (owner: string, name: string, subject: string) =>
    grants.doc(id(owner, name) + ':' + subject)
  async function query(field: string, value: string) {
    return (await tx.get(grants.where(field, '==', value))).docs.map((doc) =>
      requiredSnapshot(doc, restoreGrant),
    )
  }
  return {
    async sourceName(org, repositoryId) {
      const matches = await tx.get(records.where('repositoryId', '==', repositoryId).limit(2))
      if (matches.size !== 1) return undefined
      const source = requiredSnapshot(matches.docs[0], restoreRepository)
      return source.owner === 'organization:' + org ? source.name : undefined
    },
    async starSummary(actor, repositoryId) {
      const [mine, total] = await Promise.all([
        tx.get(star(actor, repositoryId)),
        tx.get(stars.where('repositoryId', '==', repositoryId).count()),
      ])
      return { starred: mine.exists, starCount: total.data().count }
    },
    async setStar(actor, repositoryId, active, now) {
      const ref = star(actor, repositoryId)
      if (!active) tx.delete(ref)
      else if (!(await tx.get(ref)).exists) tx.create(ref, { actor, repositoryId, starredAt: now })
    },
    async weeklyStars(ids, now) {
      const totals = new Map<string, { count: number; latest: number }>()
      const since = now - 7 * 86400000
      for (let offset = 0; offset < ids.length; offset += 30) {
        const queryRef = stars
          .where('repositoryId', 'in', ids.slice(offset, offset + 30))
          .where('starredAt', '>=', since)
          .where('starredAt', '<=', now)
          .select('actor', 'repositoryId', 'starredAt')
        for (const doc of (await tx.get(queryRef)).docs) {
          const { actor, repositoryId, starredAt }: Record<string, unknown> = doc.data()
          if (
            typeof actor !== 'string' ||
            !actor ||
            typeof repositoryId !== 'string' ||
            doc.id !== star(actor, repositoryId).id ||
            typeof starredAt !== 'number' ||
            !Number.isSafeInteger(starredAt)
          )
            throw Error('Invalid repository star')
          const prev = totals.get(repositoryId)
          totals.set(repositoryId, {
            count: (prev?.count ?? 0) + 1,
            latest: Math.max(prev?.latest ?? 0, starredAt),
          })
        }
      }
      return totals
    },
    async starsBy(actor) {
      const times = new Map<string, number>()
      for (const doc of (await tx.get(stars.where('actor', '==', actor))).docs) {
        const repositoryId: unknown = doc.get('repositoryId')
        const time: unknown = doc.get('starredAt')
        if (
          typeof repositoryId !== 'string' ||
          !repositoryId ||
          doc.id !== star(actor, repositoryId).id ||
          typeof time !== 'number' ||
          !Number.isSafeInteger(time) ||
          time <= 0
        )
          throw Error('Invalid repository star')
        times.set(repositoryId, time)
      }
      return times
    },
    async load(owner, name) {
      return readSnapshot(await tx.get(records.doc(id(owner, name))), restoreRepository)
    },
    async internal(link) {
      return (await tx.get(records.where('internal', '==', link))).docs.map((d) =>
        requiredSnapshot(d, restoreRepository),
      )
    },
    async owned(owner) {
      return (await tx.get(records.where('owner', '==', owner))).docs.map((doc) =>
        requiredSnapshot(doc, restoreRepository),
      )
    },
    save(record) {
      const { visibility, ...data } = record
      tx.set(
        records.doc(id(record.owner, record.name)),
        visibility.kind === 'internal' ? { ...data, internal: visibility.affiliationId } : data,
      )
    },
    delete(owner, name) {
      tx.delete(records.doc(id(owner, name)))
    },
    async matching(owner, name, subjects) {
      const snapshots = await tx.getAll(...subjects.map((subject) => grant(owner, name, subject)))
      return snapshots.filter((d) => d.exists).map((d) => requiredSnapshot(d, restoreGrant))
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
