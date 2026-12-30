import { capabilities } from '../../src/modules/collaboration/domain/collaboration-repository.aggregates'
import { expect, test } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'
import { notificationStore } from '../../src/modules/notifications/adapters/notifications-notification.outbound'
import { notification } from '../../src/modules/notifications/application/notifications-notification.commands'
import { upsertNotificationFromActivity } from '../../src/modules/notifications/domain/notifications-notification.aggregates'
import { repositoryId } from '../../src/shared/kernel/repository-id'

test('cursor follows equal timestamps across pages and excludes inaccessible threads', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.WEB_APP_FIREBASE_PROJECT).toBe('demo-web-app')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:18080')
  const db = connectFirebase('demo-web-app').firestore
  const recipient = crypto.randomUUID(),
    repo = repositoryId(crypto.randomUUID())
  const ids = Array.from({ length: 29 }, () => crypto.randomUUID()).sort()
  const list = (cursor?: string, view?: string, now = 2000) =>
    db.runTransaction((tx) =>
      notification(
        notificationStore(db, tx),
        (_k, owner, name) =>
          Promise.resolve({
            repositoryId: repo,
            owner,
            name,
            abilities: { ...capabilities(['read']), createIssue: false },
            permission: 'read',
          }),
        recipient,
        { action: 'list', limit: 2, cursor, view },
        now,
      ),
    )
  try {
    await db.runTransaction(async (tx) => {
      const store = notificationStore(db, tx)
      ids.forEach((id, i) =>
        store.saveNotification(
          upsertNotificationFromActivity(undefined, {
            id,
            recipientId: recipient,
            actor: recipient,
            ownerKind: 'personal',
            ownerId: recipient,
            ownerHandle: 'dev',
            threadKind: 'issue',
            threadNumber: i + 1,
            repoName: 'test',
            repositoryId: i < 26 ? repositoryId(crypto.randomUUID()) : repo,
            reason: i === 26 ? 'watching' : i === 27 ? 'assign' : 'mention',
            title: 'Visible',
            summary: 'Activity',
            sourceEventId: id,
            occurredAt: 1000,
          }).notification,
        ),
      )
      await Promise.resolve()
    })
    const deadline = 1000 + 30 * 24 * 60 * 60 * 1000
    for (const now of [deadline - 1, deadline]) {
      await expect(list(undefined, 'focused', now)).resolves.toMatchObject({
        unreadCount: 3,
        items: [{ id: ids[27] }, { id: ids[28] }],
        nextCursor: null,
      })
    }
    await expect(list(undefined, 'focused', deadline + 1)).resolves.toMatchObject({ items: [] })
    const cursor = '1000:' + ids[27]
    await expect(list()).resolves.toMatchObject({
      unreadCount: 3,
      items: [{ id: ids[26] }, { id: ids[27] }],
      nextCursor: cursor,
    })
    await expect(list(cursor)).resolves.toMatchObject({
      items: [{ id: ids[28] }],
      nextCursor: null,
    })
  } finally {
    const rows = await db.collection('notifications').where('recipientId', '==', recipient).get()
    await Promise.all(rows.docs.map((row) => row.ref.delete()))
  }
})
