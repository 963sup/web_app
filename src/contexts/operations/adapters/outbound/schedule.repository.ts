import type { Database, Transaction } from '../../../../infrastructure/firebase/admin.server'
import type { Booking } from '../../domain/booking.aggregate'
import type { Schedule, Tables } from '../../domain/schedule.repository'

export function scheduleStore(db: Database, tx: Transaction, org: string): Schedule {
  const root = db.collection('operations').doc(org)
  const calendar = (row: Booking) =>
    root
      .collection('calendars')
      .doc(row.kind + ':' + row.resource)
      .collection('entries')
  return {
    async read<TKey extends keyof Tables>(table: TKey, id: string) {
      return (await tx.get(root.collection(table).doc(id))).data() as Tables[TKey] | undefined
    },
    save(table, row) {
      tx.set(root.collection(table).doc(row.id), row)
      if (table === 'bookings') {
        const booking = row as Booking
        const ref = calendar(booking).doc(row.id)
        if (booking.status === 'scheduled') tx.set(ref, booking)
        else tx.delete(ref)
      }
    },
    async calendar(resource, after) {
      const query = root
        .collection('calendars')
        .doc(resource)
        .collection('entries')
        .where('end', '>', after)
      return (await tx.get(query)).docs.map((d) => d.data() as Booking)
    },
    async page<TKey extends keyof Tables>(table: TKey, cursor: string, filter?: [string, string]) {
      const base = root.collection(table)
      const q = filter ? base.where(filter[0], '==', filter[1]) : base
      const ordered = q.orderBy('__name__')
      return (await tx.get((cursor ? ordered.startAfter(cursor) : ordered).limit(26))).docs.map(
        (d) => d.data() as Tables[TKey],
      )
    },
  }
}
