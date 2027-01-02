import { repositoryReads } from '../../src/infrastructure/firebase/repository-reads.server'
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

test('repository queries deduplicate before batching and validate every snapshot', async () => {
  const queries: Array<unknown> = []
  const records = {
    where(field: string, op: string, ids: Array<string>) {
      queries.push([field, op, ids])
      return ids
    },
  }
  const tx = {
    get: (ids: Array<string>) =>
      Promise.resolve({
        docs: ids.map((id) => ({ id, data: () => (id === 'missing' ? undefined : {}) })),
      }),
  }
  const reads = repositoryReads(records as never, tx as never, (id) => id)
  expect(await reads.listByRepositories([])).toEqual([])
  expect(queries).toEqual([])
  const ids = Array.from({ length: 31 }, (_, i) => String(i))
  expect(await reads.listByRepositories([...ids, '0'])).toEqual(ids)
  expect(queries).toEqual([
    ['repositoryId', 'in', ids.slice(0, 30)],
    ['repositoryId', 'in', ['30']],
  ])
  await expect(reads.listByRepositories([...ids, 'missing'])).rejects.toThrow('Missing record')
})
