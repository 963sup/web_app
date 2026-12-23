import type { Database, Transaction } from '../../../../infrastructure/firebase/admin.server'
import type { Booking } from '../../domain/booking.aggregate'
import type { Schedule } from '../../domain/schedule.repository'

export function scheduleStore(db: Database, tx: Transaction, org: string): Schedule {
  const root = db.collection('operations').doc(org)
  const calendar = (row: Booking) =>
    root
      .collection('calendars')
      .doc(row.kind + ':' + row.resource)
      .collection('entries')
  async function read<T>(table: string, id: string) {
    return (await tx.get(root.collection(table).doc(id))).data() as T | undefined
  }
  return {
    location: (id) => read('places', id),
    saveLocation: (row) => tx.set(root.collection('places').doc(row.id), row),
    duty: (id) => read('duty', id),
    saveDuty: (row) => tx.set(root.collection('duty').doc(row.id), row),
    saveChange: (row) => tx.set(root.collection('changes').doc(row.id), row),
    receipt: (id) => read('receipts', id),
    saveReceipt: (row) => tx.set(root.collection('receipts').doc(row.id), row),
    asset: (id) => read('assets', id),
    saveAsset: (row) => tx.set(root.collection('assets').doc(row.id), row),
    worker: (id) => read('workers', id),
    saveWorker: (row) => tx.set(root.collection('workers').doc(row.id), row),
    engagement: (id) => read('terms', id),
    saveEngagement: (row) => tx.set(root.collection('terms').doc(row.id), row),
    link: (id) => read('links', id),
    saveLink: (row) => tx.set(root.collection('links').doc(row.id), row),

    attachment: (repo, site) => read('sites', repo + ':' + site),
    saveAttachment: (row) => {
      const id = row.repositoryId + ':' + row.site
      tx.set(root.collection('sites').doc(id), { ...row, id })
    },
    booking: (id) => read('bookings', id),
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
      return (await tx.get(query)).docs.map((d) => d.data() as Booking)
    },
    assignments: (cursor, worker) => page('bookings', cursor, ['worker', worker]),
    history: (cursor, id) => page('bookings', cursor, id ? ['repositoryId', id] : undefined),
    listWorkers: (cursor) => page('workers', cursor),
    listAssets: (cursor) => page('assets', cursor),
    listTerms: (cursor) => page('terms', cursor),
    locations: (cursor) => page('places', cursor),
    changes: (cursor, id) => page('changes', cursor, ['worker', id]),
    attachments: (cursor, id) => page('sites', cursor, ['repositoryId', id]),
  }
  async function page<T>(table: string, cursor: string, filter?: [string, string]) {
    const base = root.collection(table)
    const q = filter ? base.where(filter[0], '==', filter[1]) : base
    const ordered = q.orderBy('__name__')
    return (await tx.get((cursor ? ordered.startAfter(cursor) : ordered).limit(26))).docs.map(
      (d) => d.data() as T,
    )
  }
}
