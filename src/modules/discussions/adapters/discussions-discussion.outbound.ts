import { repositoryReads } from '../../../infrastructure/firebase/repository-reads.server'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import {
  restoreDiscussion,
  restoreDiscussionComment,
} from '../domain/discussions-discussion.aggregates'
import type { DiscussionStore } from '../domain/discussions-discussion.repositories'

export function discussionStore(db: Database, tx: Transaction): DiscussionStore {
  const discussions = db.collection('discussions')
  const comments = db.collection('discussionComments')
  const key = (repoId: string, num: number) => repoId + '_' + num
  return {
    ...repositoryReads(discussions, tx, restoreDiscussion),
    async byNumber(repoId, num) {
      return (
        readSnapshot(await tx.get(discussions.doc(key(repoId, num))), restoreDiscussion) ?? null
      )
    },
    save(value) {
      tx.set(discussions.doc(key(value.repositoryId, value.number)), value)
    },
    async comments(discussionId) {
      return (await tx.get(comments.where('discussionId', '==', discussionId))).docs.map((doc) =>
        requiredSnapshot(doc, restoreDiscussionComment),
      )
    },
    addComment(comment) {
      tx.create(comments.doc(comment.id), comment)
    },
  }
}

export async function discussionCount(db: Database, tx: Transaction, id: string) {
  return (await tx.get(db.collection('discussions').where('repositoryId', '==', id).count())).data()
    .count
}
