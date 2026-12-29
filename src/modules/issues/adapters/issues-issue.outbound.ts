import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import { restoreComment, restoreIssue } from '../domain/issues-issue.aggregates'
import {
  dependencyKey,
  restoreDependency,
  restoreSublink,
} from '../domain/issues-issue-relation.entities'
import { restoreMilestone } from '../domain/issues-milestone.aggregates'
import type { IssueStore } from '../domain/issues-issue.repositories'

export function issueStore(db: Database, tx: Transaction): IssueStore {
  const issues = db.collection('issues')
  const comments = db.collection('issueComments')
  const milestones = db.collection('milestones')
  const sublinks = db.collection('issueSublinks')
  const dependencies = db.collection('issueDependencies')
  const key = (repoId: string, num: number) => repoId + '_' + num

  return {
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
