import { capabilities } from '../../src/modules/collaboration/domain/collaboration-repository.aggregates'
import { describe, expect, test } from 'vitest'
import type { AnyRepositoryAccess } from '../../src/modules/collaboration/ports/collaboration-repository-access.ports'
import { discussion } from '../../src/modules/discussions/application/discussions-discussion.commands'
import type { DiscussionActivityEvent } from '../../src/modules/discussions/domain/discussions-discussion-activity.events'
import type {
  Discussion,
  DiscussionComment,
} from '../../src/modules/discussions/domain/discussions-discussion.aggregates'
import type { DiscussionStore } from '../../src/modules/discussions/domain/discussions-discussion.repositories'
import type { SequenceStore } from '../../src/platform/execution/sequence.contract'
import { repositoryId } from '../../src/shared/kernel/repository-id'

function memoryDiscussions(): DiscussionStore {
  const rows = new Map<string, Discussion>()
  const comments: Array<DiscussionComment> = []
  return {
    list(repoId) {
      return Promise.resolve([...rows.values()].filter((d) => d.repositoryId === repoId))
    },
    listByRepositories(repoIds) {
      const allowed = new Set(repoIds)
      return Promise.resolve([...rows.values()].filter((d) => allowed.has(d.repositoryId)))
    },
    listByAuthor(authorId) {
      return Promise.resolve([...rows.values()].filter((d) => d.author === authorId))
    },
    byNumber(repoId, num) {
      return Promise.resolve(rows.get(repoId + '_' + num) ?? null)
    },
    save(value) {
      rows.set(value.repositoryId + '_' + value.number, value)
    },
    comments(discussionId) {
      return Promise.resolve(comments.filter((c) => c.discussionId === discussionId))
    },
    addComment(comment) {
      comments.push(comment)
    },
  }
}

function memorySequence(): SequenceStore {
  const counts = new Map<string, number>()
  return {
    next(scope) {
      const value = (counts.get(scope) ?? 0) + 1
      counts.set(scope, value)
      return Promise.resolve(value)
    },
  }
}

describe('Discussions oracle', () => {
  test('enforces monotonic numbering, category moderation, lock state, and Q&A answers', async () => {
    const store = memoryDiscussions()
    const seq = memorySequence()
    const events: Array<DiscussionActivityEvent> = []
    const repoId = repositoryId(crypto.randomUUID())
    const reader = crypto.randomUUID()
    const maintainer = crypto.randomUUID()
    const outsider = crypto.randomUUID()

    const accessFor =
      (actor: string): AnyRepositoryAccess =>
      (kind, ownerId, name) => {
        if (actor === outsider) return Promise.reject(Error('Denied'))
        return Promise.resolve({
          repositoryId: repoId,
          owner: kind + ':' + ownerId,
          name,
          abilities: {
            ...capabilities([actor === maintainer ? 'write' : 'read']),
            createIssue: true,
          },
          permission: actor === maintainer ? 'write' : 'read',
        })
      }

    // Reader cannot create announcements
    await expect(
      discussion(
        store,
        seq,
        accessFor(reader),
        reader,
        {
          action: 'create',
          kind: 'organization',
          ownerId: 'acme',
          name: 'app',
          category: 'announcements',
          title: '公告',
        },
        1000,
      ),
    ).rejects.toThrow('Denied')

    // Reader can start a Q&A discussion (#1) and author a second (#2)
    const d1 = await discussion(
      store,
      seq,
      accessFor(reader),
      reader,
      {
        action: 'create',
        kind: 'organization',
        ownerId: 'acme',
        name: 'app',
        category: 'qna',
        title: '如何設定群組槽位？',
        body: '請問指令格式',
      },
      1000,
      { emitActivity: (event) => events.push(event) },
    )
    expect(d1).toMatchObject({ number: 1 })

    const d2 = await discussion(
      store,
      seq,
      accessFor(maintainer),
      maintainer,
      {
        action: 'create',
        kind: 'organization',
        ownerId: 'acme',
        name: 'app',
        category: 'announcements',
        title: '版本發布',
      },
      1001,
    )
    expect(d2).toMatchObject({ number: 2 })

    // Maintainer replies to #1 and author marks it as accepted answer
    const reply = (await discussion(
      store,
      seq,
      accessFor(maintainer),
      maintainer,
      {
        action: 'comment',
        kind: 'organization',
        ownerId: 'acme',
        name: 'app',
        number: 1,
        body: '使用 @Bot 綁定 acme/app 即可',
      },
      1002,
      { emitActivity: (event) => events.push(event) },
    )) as { id: string }

    await discussion(
      store,
      seq,
      accessFor(reader),
      reader,
      {
        action: 'answer',
        kind: 'organization',
        ownerId: 'acme',
        name: 'app',
        number: 1,
        commentId: reply.id,
      },
      1003,
      { emitActivity: (event) => events.push(event) },
    )

    const change = (actor: string, number: number, action: string, commentId: string | null) =>
      discussion(
        store,
        seq,
        accessFor(actor),
        actor,
        {
          kind: 'organization',
          ownerId: 'acme',
          name: 'app',
          number,
          action,
          commentId,
          category: 'general',
        },
        1004,
      )
    await expect(change(maintainer, 2, 'answer', null)).rejects.toThrow('Only Q&A')
    await expect(change(reader, 1, 'answer', crypto.randomUUID())).rejects.toThrow('Not found')
    await expect(change(crypto.randomUUID(), 1, 'answer', null)).rejects.toThrow('Denied')
    await expect(change(reader, 1, 'edit', null)).rejects.toThrow('Clear accepted answer')
    expect(events.map((event) => event.type)).toEqual([
      'discussions.created',
      'discussions.commented',
      'discussions.answered',
    ])

    // Reader cannot lock; maintainer locks #1 and blocks further reader comments
    await expect(
      discussion(
        store,
        seq,
        accessFor(reader),
        reader,
        {
          action: 'lock',
          kind: 'organization',
          ownerId: 'acme',
          name: 'app',
          number: 1,
          locked: true,
        },
        1004,
      ),
    ).rejects.toThrow('Denied')

    await discussion(
      store,
      seq,
      accessFor(maintainer),
      maintainer,
      {
        action: 'lock',
        kind: 'organization',
        ownerId: 'acme',
        name: 'app',
        number: 1,
        locked: true,
      },
      1005,
    )

    await expect(
      discussion(
        store,
        seq,
        accessFor(reader),
        reader,
        {
          action: 'comment',
          kind: 'organization',
          ownerId: 'acme',
          name: 'app',
          number: 1,
          body: '再補一句',
        },
        1006,
      ),
    ).rejects.toThrow('Locked')

    // Outsider denied
    await expect(
      discussion(
        store,
        seq,
        accessFor(outsider),
        outsider,
        { action: 'list', kind: 'organization', ownerId: 'acme', name: 'app' },
        1007,
      ),
    ).rejects.toThrow('Denied')

    const viewed = (await discussion(
      store,
      seq,
      accessFor(reader),
      reader,
      { action: 'view', kind: 'organization', ownerId: 'acme', name: 'app', number: 1 },
      1008,
    )) as { discussion: Discussion; comments: Array<DiscussionComment>; canComment: boolean }
    expect(viewed.discussion.answerCommentId).toBe(reply.id)
    expect(viewed.discussion.locked).toBe(true)
    expect(viewed.canComment).toBe(false)
    expect(viewed.comments).toHaveLength(1)
  })
})
