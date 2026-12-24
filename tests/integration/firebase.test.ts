import { expect, test } from 'vitest'
import { getServices } from '../../src/interfaces/app/server/root.server'

test('local Auth and Firestore work while anonymous clients are denied', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  const services = getServices()
  expect(getServices()).toBe(services)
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
