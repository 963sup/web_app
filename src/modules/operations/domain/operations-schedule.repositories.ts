import type { Change, Duty } from './operations-attendance.aggregates'
import type { Asset } from './operations-asset.aggregates'
import type { Engagement, Worker } from './operations-worker.aggregates'
import type { Booking } from './operations-booking.aggregates'

import type { Site } from './operations-work-location.aggregates'

export type Schedule = {
  asset: (id: string) => Promise<Asset | undefined>
  saveAsset: (asset: Asset) => void
  worker: (id: Worker['id']) => Promise<Worker | undefined>
  saveWorker: (worker: Worker) => void
  engagement: (id: Engagement['id']) => Promise<Engagement | undefined>
  saveEngagement: (term: Engagement) => void
  link: (account: string) => Promise<{ worker: Worker['id'] } | undefined>
  saveLink: (link: { id: string; worker: Worker['id'] }) => void
  booking: (id: Booking['id']) => Promise<Booking | undefined>
  saveBooking: (booking: Booking) => void
  calendar: (kind: Booking['kind'], resource: string, after: number) => Promise<Array<Booking>>
  assignments: (cursor: string, worker: Worker['id']) => Promise<Array<Booking>>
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
  duty: (worker: Worker['id']) => Promise<Duty | undefined>
  saveDuty: (duty: Duty) => void
  saveChange: (change: Change) => void
  changes: (
    cursor: string,
    worker: Worker['id'],
  ) => Promise<
    Array<
      Pick<
        Change,
        'id' | 'worker' | 'at' | 'previousAt' | 'before' | 'action' | 'destination' | 'origin'
      >
    >
  >
  receipt: (id: string) => Promise<{ intent: string; state: Duty['state'] } | undefined>
  saveReceipt: (receipt: { id: string; intent: string; state: Duty['state'] }) => void
}
