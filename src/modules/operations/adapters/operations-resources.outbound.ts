import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import {
  budget as restoreBudget,
  document as restoreDocument,
  funding as restoreFunding,
  license as restoreLicense,
  replay as restoreReplay,
  revision as restoreRevision,
} from './operations-resources-mapper.outbound'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { Resources } from '../application/operations-resources.ports'

export function resources(db: Database, tx: Transaction, org: string): Resources {
  const root = db.collection('operations').doc(org)
  const ref = (name: string, id: string) => root.collection(name).doc(id)
  async function load<T>(
    restore: (id: string, r: Record<string, unknown>) => T,
    name: string,
    id: string,
  ) {
    return readSnapshot(await tx.get(ref(name, id)), restore)
  }
  async function list<T>(
    restore: (id: string, r: Record<string, unknown>) => T,
    name: string,
    cursor: string,
    filter?: [string, string],
  ) {
    const base = root.collection(name)
    const query = (filter ? base.where(filter[0], '==', filter[1]) : base).orderBy('__name__')
    return (await tx.get((cursor ? query.startAfter(cursor) : query).limit(26))).docs.map((d) =>
      requiredSnapshot(d, restore),
    )
  }
  return {
    budgets: (c) => list(restoreBudget, 'budgets', c),
    funds: (id, c) => list(restoreFunding, 'funding', c, ['budget', id]),
    documents: (id, c) => list(restoreDocument, 'documents', c, ['repositoryId', id]),
    licenses: (c) => list(restoreLicense, 'licenses', c),
    budget: (id) => load(restoreBudget, 'budgets', id),
    saveBudget: (b) => tx.set(ref('budgets', b.id), b),
    funding: (id) => load(restoreFunding, 'funding', id),
    saveFunding: (f) => tx.set(ref('funding', f.id), f),
    document: (id) => load(restoreDocument, 'documents', id),
    saveDocument: (d) => tx.set(ref('documents', d.id), d),
    revision: (id, n) => load(restoreRevision, 'revisions', id + ':' + n),
    publish: (r) => tx.create(ref('revisions', r.id), r),
    license: (id) => load(restoreLicense, 'licenses', id),
    saveLicense: (l) => tx.set(ref('licenses', l.id), l),
    replay: (key) => load(restoreReplay, 'resourceChanges', key),
    record: (key, intent, id, actor, action, subject, target, at) =>
      tx.create(ref('resourceChanges', key), { intent, id, actor, action, subject, target, at }),
  }
}
