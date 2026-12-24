import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import {
  asset as restoreAsset,
  attachment as restoreAttachment,
  booking as restoreBooking,
  change as restoreChange,
  duty as restoreDuty,
  engagement as restoreEngagement,
  link as restoreLink,
  receipt as restoreReceipt,
  site as restoreSite,
  restoreWorker,
} from './operations-schedule-mapper.outbound'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { Booking } from '../domain/operations-booking.aggregates'
import type { Schedule } from '../domain/operations-schedule.repositories'

export function scheduleStore(db: Database, tx: Transaction, org: string): Schedule {
  const root = db.collection('operations').doc(org)
  const calendar = (row: Booking) =>
    root
      .collection('calendars')
      .doc(row.kind + ':' + row.resource)
      .collection('entries')
  async function read<T>(
    restore: (id: string, r: Record<string, unknown>) => T,
    table: string,
    id: string,
  ) {
    return readSnapshot(await tx.get(root.collection(table).doc(id)), restore)
  }
  return {
    location: (id) => read(restoreSite, 'places', id),
    saveLocation: (row) => tx.set(root.collection('places').doc(row.id), row),
    duty: (id) => read(restoreDuty, 'duty', id),
    saveDuty: (row) => tx.set(root.collection('duty').doc(row.id), row),
    saveChange: (row) => tx.set(root.collection('changes').doc(row.id), row),
    receipt: (id) => read(restoreReceipt, 'receipts', id),
    saveReceipt: (row) => tx.set(root.collection('receipts').doc(row.id), row),
    asset: (id) => read(restoreAsset, 'assets', id),
    saveAsset: (row) => tx.set(root.collection('assets').doc(row.id), row),
    worker: (id) => read(restoreWorker, 'workers', id),
    saveWorker: (row) => tx.set(root.collection('workers').doc(row.id), row),
    engagement: (id) => read(restoreEngagement, 'terms', id),
    saveEngagement: (row) => tx.set(root.collection('terms').doc(row.id), row),
    link: (id) => read(restoreLink, 'links', id),
    saveLink: (row) => tx.set(root.collection('links').doc(row.id), row),

    attachment: (repo, site) => read(restoreAttachment, 'sites', repo + ':' + site),
    saveAttachment: (row) => {
      const id = row.repositoryId + ':' + row.site
      tx.set(root.collection('sites').doc(id), { ...row, id })
    },
    booking: (id) => read(restoreBooking, 'bookings', id),
    saveBooking(booking) {
      tx.set(root.collection('bookings').doc(booking.id), booking)
      const ref = calendar(booking).doc(booking.id)
      if (booking.status === 'scheduled') tx.set(ref, booking)
      else tx.delete(ref)
    },
    async calendar(kind, resource, after) {
      const query = root
        .collection('calendars')
        .doc(kind + ':' + resource)
        .collection('entries')
        .where('end', '>', after)
      return (await tx.get(query)).docs.map((d) =>
        (() => {
          const entry = requiredSnapshot(d, restoreBooking)
          if (entry.kind !== kind || entry.resource !== resource || entry.status !== 'scheduled')
            throw Error('Invalid calendar')
          return entry
        })(),
      )
    },
    assignments: (cursor, worker) => page(restoreBooking, 'bookings', cursor, ['worker', worker]),
    history: (cursor, id) =>
      page(restoreBooking, 'bookings', cursor, id ? ['repositoryId', id] : undefined),
    listWorkers: (cursor) => page(restoreWorker, 'workers', cursor),
    listAssets: (cursor) => page(restoreAsset, 'assets', cursor),
    listTerms: (cursor) => page(restoreEngagement, 'terms', cursor),
    locations: (cursor) => page(restoreSite, 'places', cursor),
    changes: (cursor, id) => page(restoreChange, 'changes', cursor, ['worker', id]),
    attachments: (cursor, id) => page(restoreAttachment, 'sites', cursor, ['repositoryId', id]),
  }
  async function page<T>(
    restore: (id: string, r: Record<string, unknown>) => T,
    table: string,
    cursor: string,
    filter?: [string, string],
  ) {
    const base = root.collection(table)
    const q = filter ? base.where(filter[0], '==', filter[1]) : base
    const ordered = q.orderBy('__name__')
    return (await tx.get((cursor ? ordered.startAfter(cursor) : ordered).limit(26))).docs.map((d) =>
      requiredSnapshot(d, restore),
    )
  }
}
