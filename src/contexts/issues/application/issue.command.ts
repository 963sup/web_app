import type { AnyRepositoryAccess } from '../../collaboration/contracts/repository-access.query.contract'
import type { SequenceStore } from '../../../platform/execution/sequence.contract'
import {
  createComment,
  editIssue,
  issueNumber,
  openIssue,
  setIssueState,
} from '../domain/issue.aggregate'
import type { IssueStore } from '../domain/issue.repository'

export type IssueInput = {
  action?: string
  kind?: string
  ownerId?: string
  name?: string
  number?: number | string
  title?: string
  body?: string
  labels?: string
  state?: string
  reason?: string
}

function parseLabels(raw?: string) {
  if (raw === undefined) return undefined
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
}

export async function issue(
  store: IssueStore,
  sequence: SequenceStore,
  repoAccess: AnyRepositoryAccess,
  actor: string,
  input: IssueInput,
  now: number,
) {
  const kind = input.kind === 'organization' ? 'organization' : 'personal'
  const repo = await repoAccess(kind, input.ownerId ?? '', input.name ?? '')
  const canWrite = repo.permission === 'write' || repo.permission === 'admin'
  const { action } = input
  if (action === 'list') {
    const items = await store.list(repo.repositoryId)
    items.sort((a, b) => b.number - a.number)
    return {
      repositoryId: repo.repositoryId,
      canWrite,
      items: items.map((item) => ({
        id: item.id,
        number: item.number,
        title: item.title,
        state: item.state,
        stateReason: item.stateReason,
        author: item.author,
        labels: item.labels,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      })),
    }
  }
  if (action === 'create') {
    if (!canWrite) throw Error('Denied')
    const num = await sequence.next('repo:' + repo.repositoryId + ':issue')
    const created = openIssue(
      crypto.randomUUID(),
      repo.repositoryId,
      num,
      actor,
      input.title,
      input.body,
      parseLabels(input.labels),
      now,
    )
    store.save(created)
    return { number: created.number, id: created.id }
  }
  const num = issueNumber(input.number)
  const existing = await store.byNumber(repo.repositoryId, num)
  if (!existing) throw Error('Not found')
  if (action === 'view') {
    const comments = await store.comments(existing.id)
    comments.sort((a, b) => a.createdAt - b.createdAt)
    return {
      issue: existing,
      comments,
      canWrite,
      canComment: true,
    }
  }
  if (action === 'comment') {
    const created = createComment(crypto.randomUUID(), existing.id, actor, input.body, now)
    store.addComment(created)
    return { id: created.id }
  }
  if (!canWrite) throw Error('Denied')
  if (action === 'edit') {
    const updated = editIssue(existing, input.title, input.body, parseLabels(input.labels), now)
    store.save(updated)
    return { number: updated.number }
  }
  if (action === 'state') {
    const updated = setIssueState(existing, input.state, input.reason, now)
    store.save(updated)
    return { number: updated.number, state: updated.state }
  }
  throw Error('Unknown operation')
}
