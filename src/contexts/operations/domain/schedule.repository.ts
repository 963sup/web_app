import type { Asset } from './asset.aggregate'
import type { Engagement, Worker } from './worker.aggregate'
import type { Booking } from './booking.aggregate'

export type Tables = {
  assets: Asset
  workers: Worker
  terms: Engagement
  bookings: Booking
  links: { id: string; worker: string }
}
export type Schedule = {
  read: <TKey extends keyof Tables>(table: TKey, id: string) => Promise<Tables[TKey] | undefined>
  save: <TKey extends keyof Tables>(table: TKey, row: Tables[TKey]) => void
  calendar: (resource: string, after: number) => Promise<Array<Booking>>
  page: <TKey extends keyof Tables>(
    table: TKey,
    cursor: string,
    filter?: [string, string],
  ) => Promise<Array<Tables[TKey]>>
}
