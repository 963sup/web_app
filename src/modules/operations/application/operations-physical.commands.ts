import type { AssetAllocation } from '../domain/operations-booking.aggregates'
import { overlaps } from '../domain/operations-effective-period.value-objects'
import type { Schedule } from '../domain/operations-schedule.repositories'
import type { ScheduleInput } from '../ports/operations-schedule.ports'
import { label } from '../domain/operations-resource.value-objects'
import { assetCode, transition } from '../domain/operations-asset.aggregates'

export async function physical(
  store: Pick<Schedule, 'asset' | 'saveAsset' | 'calendar' | 'saveBooking'>,
  input: ScheduleInput,
  now: number,
) {
  const { action, id = '' } = input
  if (action === 'asset') {
    const code = assetCode(id)
    if (await store.asset(code)) throw Error('Duplicate code')
    store.saveAsset({ id: code, name: label(input.name), status: 'active', revision: 0 })
    return { id: code }
  }
  if (action === 'maintain' || action === 'retire' || action === 'restore') {
    const asset = await store.asset(assetCode(id))
    if (!asset) throw Error('Unknown asset')
    const busy = (await store.calendar('asset', asset.id, now)).length > 0
    store.saveAsset({ ...asset, status: transition(asset.status, action, busy) })
    return { id: asset.id }
  }
  throw Error('Unknown asset operation')
}

export async function allocateAsset(
  store: Pick<Schedule, 'asset' | 'saveAsset' | 'calendar' | 'saveBooking'>,
  allocation: AssetAllocation,
) {
  const asset = await store.asset(allocation.resource)
  if (
    asset?.status !== 'active' ||
    (await store.calendar('asset', asset.id, allocation.start)).some((row) =>
      overlaps(row, allocation),
    )
  )
    throw Error('Unavailable')
  store.saveAsset({ ...asset, revision: asset.revision + 1 })
  store.saveBooking(allocation)
}
