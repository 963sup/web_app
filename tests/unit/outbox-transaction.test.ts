import { beforeEach, expect, test, vi } from 'vitest'
import { withOutboxTransaction } from '../../src/interfaces/web/notifications.server'
import { enqueueOutboxEvent } from '../../src/platform/execution/outbox.server'

const fake = vi.hoisted(() => ({ claimDue: vi.fn(), deferred: vi.fn(), transaction: vi.fn() }))
vi.mock('../../src/infrastructure/firebase/runtime.server', () => ({
  firebaseTransaction: fake.transaction,
  firebaseOutbox: () => ({ claimDue: fake.claimDue }),
}))
vi.mock('../../src/infrastructure/firebase/outbox.server', () => ({
  outboxWriter: () => ({ enqueue: vi.fn() }),
}))
vi.mock('../../src/infrastructure/observability/logging.server', () => ({
  logStartup: fake.deferred,
}))
vi.mock('../../src/modules/notifications/infrastructure/notifications-delivery.di', () => ({
  notificationDelivery: () => vi.fn(),
}))
beforeEach(() => {
  vi.resetAllMocks()
  fake.claimDue.mockResolvedValue([])
  fake.transaction.mockImplementation((run: () => Promise<unknown>) => run())
})
const event = { id: 'evt', type: 'actions.milestone.closed', aggregateId: 'repo', payload: {} }

test('discarded closure writes cannot drain when a retry finds a receipt', async () => {
  fake.transaction.mockImplementationOnce(async (run: () => Promise<unknown>) => {
    await run()
    return run()
  })
  let attempt = 0
  const result = await withOutboxTransaction(100, (_db, _tx, writer) => {
    if (++attempt === 1) enqueueOutboxEvent(writer, event, 100)
    return Promise.resolve(attempt)
  })
  expect(result).toBe(2)
  expect(fake.claimDue).not.toHaveBeenCalled()
})

test('rejected commit never drains', async () => {
  fake.transaction.mockImplementationOnce(async (run: () => Promise<unknown>) => {
    await run()
    throw Error('abort')
  })
  await expect(
    withOutboxTransaction(100, (_db, _tx, writer) =>
      Promise.resolve(enqueueOutboxEvent(writer, event, 100)),
    ),
  ).rejects.toThrow('abort')
  expect(fake.claimDue).not.toHaveBeenCalled()
})

test('only committed closures schedule a second batch', async () => {
  await withOutboxTransaction(100, (_db, _tx, writer) =>
    Promise.resolve(enqueueOutboxEvent(writer, event, 100)),
  )
  expect(fake.claimDue).toHaveBeenCalledTimes(2)
  await withOutboxTransaction(100, (_db, _tx, writer) =>
    Promise.resolve(enqueueOutboxEvent(writer, { ...event, type: 'activity.issue' }, 100)),
  )
  expect(fake.claimDue).toHaveBeenCalledTimes(3)
})

test('an unavailable worker cannot reverse the committed reply', async () => {
  fake.claimDue.mockRejectedValueOnce(Error('offline'))
  await expect(
    withOutboxTransaction(100, (_db, _tx, writer) => {
      enqueueOutboxEvent(writer, event, 100)
      return Promise.resolve('saved')
    }),
  ).resolves.toBe('saved')
  expect(fake.deferred).toHaveBeenCalledWith('outbox.drain.deferred')
})
