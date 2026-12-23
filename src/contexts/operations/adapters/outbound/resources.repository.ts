import type { Database, Transaction } from '../../../../infrastructure/firebase/admin.server'
import type { Resources } from '../../ports/outbound/resources.port'

export function resources(db: Database, tx: Transaction, org: string): Resources {
  const root = db.collection('operations').doc(org)
  const ref = (name: string, id: string) => root.collection(name).doc(id)
  async function load<T>(name: string, id: string) {
    return (await tx.get(ref(name, id))).data() as T | undefined
  }
  async function list<T>(name: string, cursor: string, filter?: [string, string]) {
    const base = root.collection(name)
    const query = (filter ? base.where(filter[0], '==', filter[1]) : base).orderBy('__name__')
    return (await tx.get((cursor ? query.startAfter(cursor) : query).limit(26))).docs.map(
      (d) => d.data() as T,
    )
  }
  return {
    budgets: (c) => list('budgets', c),
    funds: (id, c) => list('funding', c, ['budget', id]),
    documents: (id, c) => list('documents', c, ['repositoryId', id]),
    licenses: (c) => list('licenses', c),
    budget: (id) => load('budgets', id),
    saveBudget: (b) => tx.set(ref('budgets', b.id), b),
    funding: (id) => load('funding', id),
    saveFunding: (f) => tx.set(ref('funding', f.id), f),
    document: (id) => load('documents', id),
    saveDocument: (d) => tx.set(ref('documents', d.id), d),
    revision: (id, n) => load('revisions', id + ':' + n),
    publish: (r) => tx.create(ref('revisions', r.id), r),
    license: (id) => load('licenses', id),
    saveLicense: (l) => tx.set(ref('licenses', l.id), l),
    replay: (key) => load('resourceChanges', key),
    record: (key, intent, id, actor, action, subject, target, at) =>
      tx.create(ref('resourceChanges', key), { intent, id, actor, action, subject, target, at }),
  }
}
