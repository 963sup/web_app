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
  const list = (cursor?: string) =>
    db.runTransaction((tx) =>
      notification(
        notificationStore(db, tx),
        (_k, owner, name) =>
          Promise.resolve({ repositoryId: repo, owner, name, permission: 'read' }),
        recipient,
        { action: 'list', limit: 2, cursor },
        2000,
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
            reason: 'mention',
            title: 'Visible',
            summary: 'Activity',
            sourceEventId: id,
            occurredAt: 1000,
          }).notification,
        ),
      )
      await Promise.resolve()
    })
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
