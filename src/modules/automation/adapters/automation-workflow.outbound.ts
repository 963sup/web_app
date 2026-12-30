import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { WorkflowStore } from '../domain/automation-workflow.repositories'
import { checkFlow, checkRun } from '../domain/automation-workflow.aggregates'
import type { Run, Workflow } from '../domain/automation-workflow.aggregates'
import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'

export function workflowStore(
  db: Database,
  tx: Transaction,
  audit: WorkflowStore['audit'],
): WorkflowStore {
  const root = (repo: string) => db.collection('repositoryActions').doc(repo)
  const flows = (repo: string) => root(repo).collection('workflows')
  const runs = (repo: string) => root(repo).collection('runs')
  function restore<T extends { id: string }>(check: (value: T) => T) {
    return (key: string, data: Record<string, unknown>) => {
      const value = check(data as T)
      if (key !== value.id) throw Error('Invalid workflow key')
      return value
    }
  }
  const flow = restore<Workflow>(checkFlow),
    run = restore<Run>(checkRun)
  return {
    async subscriptions(repo, milestone) {
      return (await tx.get(flows(repo).where('milestone', '==', milestone))).docs.map((doc) =>
        requiredSnapshot(doc, flow),
      )
    },
    async receipt(repo, key) {
      const id: unknown = (await tx.get(root(repo).collection('events').doc(key))).get('run')
      return typeof id === 'string' ? id : undefined
    },
    claim(repo, key, id) {
      tx.create(root(repo).collection('events').doc(key), { run: id })
    },
    async names(repo) {
      return (await tx.get(flows(repo))).docs.map((doc) => {
        const { id, name } = requiredSnapshot(doc, flow)
        return { id, name }
      })
    },
    async list(repo) {
      const [f, r] = await Promise.all([
        tx.get(flows(repo)),
        tx.get(runs(repo).orderBy('started', 'desc')),
      ])
      return {
        flows: f.docs.map((doc) => requiredSnapshot(doc, flow)),
        runs: r.docs.map((doc) => requiredSnapshot(doc, run)),
      }
    },
    async flow(repo, id) {
      return readSnapshot(await tx.get(flows(repo).doc(id)), flow)
    },
    save(repo, f) {
      const ref = flows(repo).doc(f.id)
      tx.create(ref.collection('versions').doc(String(f.version)), checkFlow(f))
      tx.set(ref, f)
    },
    async run(repo, id) {
      return readSnapshot(await tx.get(runs(repo).doc(id)), run)
    },
    put(repo, r) {
      tx.set(runs(repo).doc(r.id), checkRun(r))
    },
    audit,
  }
}
