import type { Change, Duty } from './workforce/attendance.aggregate'
import type { Asset } from './physical/asset.aggregate'
import type { Engagement, Worker } from './workforce/worker.aggregate'
import type { Booking } from './booking.aggregate'

import type { Site } from './physical/work-location.aggregate'

export type Schedule = {
  asset: (id: string) => Promise<Asset | undefined>
  saveAsset: (asset: Asset) => void
  worker: (id: string) => Promise<Worker | undefined>
  saveWorker: (worker: Worker) => void
  engagement: (id: string) => Promise<Engagement | undefined>
  saveEngagement: (term: Engagement) => void
  link: (account: string) => Promise<{ worker: string } | undefined>
  saveLink: (link: { id: string; worker: string }) => void
  booking: (id: string) => Promise<Booking | undefined>
  saveBooking: (booking: Booking) => void
  calendar: (kind: Booking['kind'], resource: string, after: number) => Promise<Array<Booking>>
  assignments: (cursor: string, worker: string) => Promise<Array<Booking>>
  history: (cursor: string, repositoryId?: string) => Promise<Array<Booking>>
  listAssets: (cursor: string) => Promise<Array<Asset>>
  listWorkers: (cursor: string) => Promise<Array<Worker>>
  listTerms: (cursor: string) => Promise<Array<Engagement>>
  location: (id: string) => Promise<Site | undefined>
  saveLocation: (site: Site) => void
  locations: (cursor: string) => Promise<Array<Site>>
  attachment: (repo: string, site: string) => Promise<{ enabled: boolean } | undefined>
  saveAttachment: (link: { repositoryId: string; site: string; enabled: boolean }) => void
  attachments: (
    cursor: string,
    repositoryId: string,
  ) => Promise<Array<{ id: string; site: string; enabled: boolean }>>
  duty: (worker: string) => Promise<Duty | undefined>
  saveDuty: (duty: Duty) => void
  saveChange: (change: Change) => void
  changes: (cursor: string, worker: string) => Promise<Array<Change>>
  receipt: (id: string) => Promise<{ intent: string; state: Duty['state'] } | undefined>
  saveReceipt: (receipt: { id: string; intent: string; state: Duty['state'] }) => void
}
