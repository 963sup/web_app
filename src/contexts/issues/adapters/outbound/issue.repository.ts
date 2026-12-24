import type { Database, Transaction } from '../../../../infrastructure/firebase/admin.server'
import { readSnapshot, requiredSnapshot } from '../../../../shared/primitives/snapshot'
import { restoreComment, restoreIssue } from '../../domain/issue.aggregate'
import type { IssueStore } from '../../domain/issue.repository'

export function issueStore(db: Database, tx: Transaction): IssueStore {
  const issues = db.collection('issues')
  const comments = db.collection('issueComments')
  const key = (repoId: string, num: number) => repoId + '_' + num
  return {
    async list(repoId) {
      return (await tx.get(issues.where('repositoryId', '==', repoId))).docs.map((doc) =>
        requiredSnapshot(doc, restoreIssue),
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
  }
}
