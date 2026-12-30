import { repositoryId } from '../../../shared/kernel/repository-id'
import { invariant, timestamp, uuidV4 } from '../../../shared/primitives/values'
import type { RepositoryId } from '../../../shared/kernel/repository-id'

type DiscussionCategory = 'general' | 'qna' | 'ideas' | 'announcements'

const categories = new Set<DiscussionCategory>(['general', 'qna', 'ideas', 'announcements'])

export type Discussion = Readonly<{
  id: string
  repositoryId: RepositoryId
  number: number
  category: DiscussionCategory
  title: string
  body: string
  author: string
  locked: boolean
  answerCommentId: string | null
  createdAt: number
  updatedAt: number
}>

export type DiscussionComment = Readonly<{
  id: string
  discussionId: string
  author: string
  body: string
  createdAt: number
}>

function cleanTitle(raw?: string) {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value || value.length > 200) throw Error('Invalid discussion title')
  return value
}

function cleanBody(raw?: string) {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (value.length > 8000) throw Error('Invalid discussion body')
  return value
}

function cleanCategory(raw?: string): DiscussionCategory {
  if (!raw) return 'general'
  if (categories.has(raw as DiscussionCategory)) return raw as DiscussionCategory
  throw Error('Invalid discussion category')
}

export function discussionNumber(value: unknown) {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw Error('Invalid discussion number')
  return parsed
}

export function startDiscussion(
  id: string,
  repoId: RepositoryId,
  number: number,
  author: string,
  category: string | undefined,
  title: string | undefined,
  body: string | undefined,
  now: number,
): Discussion {
  return {
    id: uuidV4(id),
    repositoryId: repoId,
    number: discussionNumber(number),
    category: cleanCategory(category),
    title: cleanTitle(title),
    body: cleanBody(body),
    author: uuidV4(author),
    locked: false,
    answerCommentId: null,
    createdAt: timestamp(now),
    updatedAt: timestamp(now),
  }
}

export function editDiscussion(
  discussion: Discussion,
  category: string | undefined,
  title: string | undefined,
  body: string | undefined,
  now: number,
): Discussion {
  const next = category !== undefined ? cleanCategory(category) : discussion.category
  if (discussion.answerCommentId && next !== 'qna') throw Error('Clear accepted answer first')
  return {
    ...discussion,
    category: next,
    title: title !== undefined ? cleanTitle(title) : discussion.title,
    body: body !== undefined ? cleanBody(body) : discussion.body,
    updatedAt: timestamp(now),
  }
}

export function setDiscussionLocked(
  discussion: Discussion,
  locked: boolean,
  now: number,
): Discussion {
  return { ...discussion, locked, updatedAt: timestamp(now) }
}

export function setDiscussionAnswer(
  discussion: Discussion,
  commentId: string | null,
  now: number,
): Discussion {
  if (discussion.category !== 'qna') throw Error('Only Q&A accepts answers')
  return {
    ...discussion,
    answerCommentId: commentId ? uuidV4(commentId) : null,
    updatedAt: timestamp(now),
  }
}

export function createDiscussionComment(
  id: string,
  discussionId: string,
  author: string,
  body: string | undefined,
  now: number,
): DiscussionComment {
  const text = cleanBody(body)
  if (!text) throw Error('Empty reply')
  return {
    id: uuidV4(id),
    discussionId: uuidV4(discussionId),
    author: uuidV4(author),
    body: text,
    createdAt: timestamp(now),
  }
}

export function restoreDiscussion(key: string, row: Record<string, unknown>): Discussion {
  const {
    id,
    repositoryId: repo,
    number,
    category,
    title,
    body,
    author,
    locked,
    answerCommentId,
    createdAt,
    updatedAt,
  } = row
  invariant(
    typeof id === 'string' &&
      typeof repo === 'string' &&
      typeof number === 'number' &&
      typeof category === 'string' &&
      typeof title === 'string' &&
      typeof body === 'string' &&
      typeof author === 'string' &&
      typeof locked === 'boolean' &&
      (answerCommentId === null || typeof answerCommentId === 'string') &&
      typeof createdAt === 'number' &&
      typeof updatedAt === 'number',
  )
  const repoId = repositoryId(repo)
  const num = discussionNumber(number)
  invariant(key === repoId + '_' + num)
  return {
    id: uuidV4(id),
    repositoryId: repoId,
    number: num,
    category: cleanCategory(category),
    title: cleanTitle(title),
    body: cleanBody(body),
    author: uuidV4(author),
    locked,
    answerCommentId: answerCommentId ? uuidV4(answerCommentId) : null,
    createdAt: timestamp(createdAt),
    updatedAt: timestamp(updatedAt),
  }
}

export function restoreDiscussionComment(
  id: string,
  row: Record<string, unknown>,
): DiscussionComment {
  const { discussionId, author, body, createdAt } = row
  invariant(
    row.id === id &&
      typeof discussionId === 'string' &&
      typeof author === 'string' &&
      typeof body === 'string' &&
      typeof createdAt === 'number',
  )
  return createDiscussionComment(id, discussionId, author, body, createdAt)
}
