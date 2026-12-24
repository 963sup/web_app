import { expect, test } from 'vitest'
import { readConfig } from '../../src/infrastructure/config/env.server'
import { logStartup } from '../../src/infrastructure/observability/logging.server'

const local = {
  WEB_APP_ENV: 'local',
  WEB_APP_FIREBASE_PROJECT: 'demo-web-app',
  FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:19099',
  FIRESTORE_EMULATOR_HOST: '127.0.0.1:18080',
}
const cloud = { WEB_APP_ENV: 'preview', WEB_APP_FIREBASE_PROJECT: 'example-preview' }
test('requires explicit target and isolates emulators', () => {
  expect(readConfig(local).mode).toBe('local')
  expect(readConfig(cloud).mode).toBe('preview')
  expect(readConfig({ ...cloud, WEB_APP_ENV: 'production' }).mode).toBe('production')
  for (const env of [
    {},
    { ...local, FIRESTORE_EMULATOR_HOST: undefined },
    { ...local, VERCEL: '1' },
    { ...local, WEB_APP_FIREBASE_PROJECT: 'example-live' },
    { ...cloud, VERCEL_ENV: 'production' },
    { ...cloud, FIREBASE_AUTH_EMULATOR_HOST: 'localhost:9099' },
  ]) {
    expect(() => readConfig(env)).toThrow()
  }
})
test('startup logs contain only operational fields', () => {
  logStartup('firebase.failed', (line) =>
    expect(JSON.parse(line)).toEqual({
      level: 'error',
      time: expect.any(String),
      event: 'firebase.failed',
    }),
  )
})

test('Firestore workload identity requires Vercel production and a numeric project number', () => {
  const production = {
    WEB_APP_ENV: 'production',
    VERCEL_ENV: 'production',
    WEB_APP_FIREBASE_PROJECT: 'test-project',
    WEB_APP_WIF_PROJECT_NUMBER: '123456789012',
  }
  expect(readConfig(production).projectNumber).toBe('123456789012')
  expect(() => readConfig({ ...production, WEB_APP_WIF_PROJECT_NUMBER: 'invalid' })).toThrow()
  expect(() =>
    readConfig({ ...production, WEB_APP_ENV: 'preview', VERCEL_ENV: 'preview' }),
  ).toThrow()
})
