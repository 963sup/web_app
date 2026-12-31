import { outboxStore, outboxWriter } from '../../src/infrastructure/firebase/outbox.server'
import { enqueueOutboxEvent } from '../../src/platform/execution/outbox.server'
import { expect, test } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('local Auth and Firestore work while anonymous clients are denied', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  const services = connectFirebase('demo-web-app')
  expect(connectFirebase('demo-web-app').firestore).toBe(services.firestore)
  expect(connectFirebase('demo-web-app').auth).toBe(services.auth)
  const { auth, firestore } = services
  const { uid } = await auth.createUser({})
  const ref = firestore.collection('integration').doc(uid)
  try {
    expect((await auth.getUser(uid)).uid).toBe(uid)
    await firestore.runTransaction(async (tx) => {
      expect((await tx.get(ref)).exists).toBe(false)
      tx.create(ref, { uid })
    })
    expect((await ref.get()).data()).toEqual({ uid })
    const response = await fetch(
      'http://127.0.0.1:18080/v1/projects/demo-web-app/databases/(default)/documents/' + ref.path,
    )
    expect(response.status).toBe(403)
  } finally {
    await Promise.all([auth.deleteUser(uid), ref.delete()])
  }
}, 30000)

test('rollback leaves no event and expired workers cannot settle a reclaimed event', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toMatch(/:18080$/)
  const db = connectFirebase('demo-web-app').firestore
  const store = outboxStore(db)
  const id = crypto.randomUUID()
  const ref = db.collection('outboxEvents').doc(id)
  try {
    const submit = (abort: boolean) =>
      db.runTransaction(async (tx) => {
        expect((await tx.get(ref)).exists).toBe(false)
        enqueueOutboxEvent(
          outboxWriter(db, tx),
          { id, type: 'issue.closed', aggregateId: id, payload: {} },
          1,
        )
        if (abort) throw Error('abort')
      })
    await expect(submit(true)).rejects.toThrow('abort')
    expect((await ref.get()).exists).toBe(false)
    await submit(false)
    const [original] = await store.claimDue(1, 1)
    expect(original.event.id).toBe(id)
    expect(await store.claimDue(2, 1)).toEqual([])
    const [current] = await store.claimDue(30002, 1)
    expect(current.event.id).toBe(id)
    expect(current.lease).not.toBe(original.lease)
    expect(
      await store.settle(original, { status: 'dead_letter', attempts: 5, lastError: 'late' }),
    ).toBe(false)
    expect(
      await store.settle(current, { status: 'delivered', deliveredAtMs: 30003, lastError: null }),
    ).toBe(true)
    expect(
      await store.settle(original, {
        status: 'pending',
        attempts: 1,
        lastError: 'late',
        availableAtMs: 31000,
      }),
    ).toBe(false)
    expect((await ref.get()).data()).toMatchObject({
      status: 'delivered',
      lastError: null,
      deliveredAtMs: 30003,
    })
  } finally {
    await ref.delete()
  }
})
