import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import { uuidV4 } from '../../../shared/primitives/values'
import {
  issueLabel,
  issueReaction,
  restoreComment,
  restoreIssue,
} from '../domain/issues-issue.aggregates'
import {
  dependencyKey,
  restoreDependency,
  restoreSublink,
} from '../domain/issues-issue-relation.entities'
import { restoreMilestone } from '../domain/issues-milestone.aggregates'
import type { TrackingIssueStore } from '../domain/issues-issue.repositories'

export function issueStore(db: Database, tx: Transaction): TrackingIssueStore {
  const issues = db.collection('issues')
  const reactions = db.collection('issueReactions')
  const comments = db.collection('issueComments')
  const milestones = db.collection('milestones')
  const sublinks = db.collection('issueSublinks')
  const dependencies = db.collection('issueDependencies')
  const key = (repoId: string, num: number) => repoId + '_' + num

  const trackingRef = (repo: string, id: string) =>
    db.collection('issueMilestoneTracking').doc(repo + '_' + uuidV4(id))
  return {
    async labels(id) {
      const snap = await tx.get(db.collection('issueLabels').doc(id))
      if (!snap.exists) return []
      const names: unknown = snap.get('names')
      if (!Array.isArray(names)) throw Error('Invalid labels')
      const details = snap.get('details') as
        | Record<string, { color: string; description: string }>
        | undefined
      return names.map((name) => {
        const detail = details?.[name]
        return issueLabel(name, detail?.color, detail?.description)
      })
    },
    saveLabels(id, labels) {
      tx.set(db.collection('issueLabels').doc(id), {
        names: labels.map((l) => l.name),
        details: Object.fromEntries(
          labels.map(({ name, color, description }) => [name, { color, description }]),
        ),
      })
    },
    async trackingNumber(repo, id) {
      const snap = await tx.get(trackingRef(repo, id))
      if (!snap.exists) return undefined
      const n: unknown = snap.get('number')
      if (
        snap.get('repositoryId') !== repo ||
        typeof n !== 'number' ||
        !Number.isSafeInteger(n) ||
        n < 1
      )
        throw Error('Invalid tracking number')
      return n
    },
    track(repo, id, number) {
      tx.create(trackingRef(repo, id), { repositoryId: repo, number })
    },
    async list(repoId) {
      return (await tx.get(issues.where('repositoryId', '==', repoId))).docs.map((doc) =>
        requiredSnapshot(doc, restoreIssue),
      )
    },
    async listByRepositories(repoIds) {
      const unique = [...new Set(repoIds)]
      if (!unique.length) return []
      const chunks: Array<Array<string>> = []
      for (let i = 0; i < unique.length; i += 30) chunks.push(unique.slice(i, i + 30))
      const snaps = await Promise.all(
        chunks.map((chunk) => tx.get(issues.where('repositoryId', 'in', chunk))),
      )
      return snaps.flatMap((snap) => snap.docs.map((doc) => requiredSnapshot(doc, restoreIssue)))
    },
    async listByAuthor(authorId) {
      return (await tx.get(issues.where('author', '==', authorId))).docs.map((doc) =>
        requiredSnapshot(doc, restoreIssue),
      )
    },
    async listByAssignee(assigneeId) {
      return (await tx.get(issues.where('assignees', 'array-contains', assigneeId))).docs.map(
        (doc) => requiredSnapshot(doc, restoreIssue),
      )
    },
    async byNumber(repoId, num) {
      return readSnapshot(await tx.get(issues.doc(key(repoId, num))), restoreIssue)
    },
    save(value) {
      tx.set(issues.doc(key(value.repositoryId, value.number)), value)
    },
    async commentCounts(ids) {
      const counts = new Map<string, number>()
      for (let i = 0; i < ids.length; i += 30) {
        const rows = await tx.get(
          comments.where('issueId', 'in', ids.slice(i, i + 30)).select('issueId'),
        )
        for (const doc of rows.docs) {
          const id = uuidV4(doc.get('issueId'))
          counts.set(id, (counts.get(id) ?? 0) + 1)
        }
      }
      return counts
    },
    async reactions(issueId) {
      return (await tx.get(reactions.where('issueId', '==', issueId))).docs.map((doc) => {
        const actor = uuidV4(doc.get('actor'))
        const kind = issueReaction(doc.get('kind'))
        if (doc.id !== [issueId, actor, kind].join('_')) throw Error('Invalid reaction key')
        return { actor, kind }
      })
    },
    setReaction(issueId, actor, kind, active) {
      const ref = reactions.doc([issueId, actor, kind].join('_'))
      if (active) tx.set(ref, { issueId, actor, kind })
      else tx.delete(ref)
    },
    async comments(issueId) {
      return (await tx.get(comments.where('issueId', '==', issueId))).docs.map((doc) =>
        requiredSnapshot(doc, restoreComment),
      )
    },
    addComment(comment) {
      tx.create(comments.doc(comment.id), comment)
    },
    async listMilestones(repoId) {
      return (await tx.get(milestones.where('repositoryId', '==', repoId))).docs.map((doc) =>
        requiredSnapshot(doc, restoreMilestone),
      )
    },
    async milestoneByNumber(repoId, num) {
      return readSnapshot(await tx.get(milestones.doc(key(repoId, num))), restoreMilestone)
    },
    saveMilestone(value) {
      tx.set(milestones.doc(key(value.repositoryId, value.number)), value)
    },
    deleteMilestone(repoId, num) {
      tx.delete(milestones.doc(key(repoId, num)))
    },
    async sublinkByChild(childIssueId) {
      return readSnapshot(await tx.get(sublinks.doc(childIssueId)), restoreSublink)
    },
    async sublinksByParent(parentIssueId) {
      return (await tx.get(sublinks.where('parentIssueId', '==', parentIssueId))).docs.map((doc) =>
        requiredSnapshot(doc, restoreSublink),
      )
    },
    saveSublink(link) {
      tx.create(sublinks.doc(link.childIssueId), link)
    },
    deleteSublink(childIssueId) {
      tx.delete(sublinks.doc(childIssueId))
    },
    async dependenciesOfBlocked(blockedIssueId) {
      return (await tx.get(dependencies.where('blockedIssueId', '==', blockedIssueId))).docs.map(
        (doc) => requiredSnapshot(doc, restoreDependency),
      )
    },
    async dependenciesOfBlocking(blockingIssueId) {
      return (await tx.get(dependencies.where('blockingIssueId', '==', blockingIssueId))).docs.map(
        (doc) => requiredSnapshot(doc, restoreDependency),
      )
    },
    async dependencyByPair(blockedIssueId, blockingIssueId) {
      return readSnapshot(
        await tx.get(dependencies.doc(dependencyKey(blockedIssueId, blockingIssueId))),
        restoreDependency,
      )
    },
    saveDependency(dep) {
      tx.create(dependencies.doc(dep.id), dep)
    },
    deleteDependency(blockedIssueId, blockingIssueId) {
      tx.delete(dependencies.doc(dependencyKey(blockedIssueId, blockingIssueId)))
    },
  }
}

export async function openIssueCount(db: Database, tx: Transaction, id: string) {
  return (
    await tx.get(
      db.collection('issues').where('repositoryId', '==', id).where('state', '==', 'open').count(),
    )
  ).data().count
}
