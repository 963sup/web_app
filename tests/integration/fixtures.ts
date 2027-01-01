import { expect } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'
import { exchange } from '../../src/interfaces/web/identity.server'

export function emulator() {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.WEB_APP_FIREBASE_PROJECT).toBe('demo-web-app')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:18080')
  return connectFirebase('demo-web-app').firestore
}
export function register(subject: string = crypto.randomUUID()) {
  return exchange(
    'register',
    { provider: 'firebase', issuer: 'demo', subject, proof: crypto.randomUUID() },
    null,
  )
}
