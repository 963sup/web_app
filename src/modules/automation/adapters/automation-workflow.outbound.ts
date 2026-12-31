import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import { checkGrant } from '../domain/automation-grant.aggregates'
import type { Grant } from '../domain/automation-grant.aggregates'
import { checkReceipt, checkRun } from '../domain/automation-run.aggregates'
import type { Run } from '../domain/automation-run.aggregates'
import {
  checkRevision,
  checkWorkflow,
  snapshotRevision,
} from '../domain/automation-workflow.aggregates'
import type { Workflow } from '../domain/automation-workflow.aggregates'
import type { WorkflowStore } from '../domain/automation-workflow.repositories'

const DEFAULT_RUN_LIMIT = 50

/** Firestore adapter persisting workflows, revisions, independent grants, receipts, and runs. */
export function workflowStore(
  db: Database,
  tx: Transaction,
  audit: WorkflowStore['audit'],
): WorkflowStore {
  const root = (repo: string) => db.collection('repositoryActions').doc(repo)
  const flows = (repo: string) => root(repo).collection('workflows')
  const grants = (repo: string) => root(repo).collection('grants')
  const receipts = (repo: string) => root(repo).collection('events')
  const runs = (repo: string) => root(repo).collection('runs')
  const runCounter = (repo: string) => root(repo).collection('meta').doc('runCounter')

  function restore<T extends { id: string }>(check: (value: T) => T) {
    return (key: string, data: Record<string, unknown>) => {
      const value = check(data as T)
      if (key !== value.id) throw Error('Invalid workflow key')
      return value
    }
  }

  const restoreFlow = restore<Workflow>(checkWorkflow)
  const restoreGrant = restore<Grant>(checkGrant)
  const restoreRun = restore<Run>(checkRun)
  const restoreReceipt = (key: string, data: Record<string, unknown>) => {
    const value = checkReceipt(data)
    if (key !== value.key) throw Error('Invalid receipt key')
    return value
  }
  const restoreRevision = (key: string, data: Record<string, unknown>) => {
    const value = checkRevision(data)
    if (key !== String(value.revision)) throw Error('Invalid revision key')
    return value
  }

  return {
    async subscriptions(repo, milestone) {
      const snapshot = await tx.get(
        flows(repo).where('definition.config.milestone', '==', milestone),
      )
      return snapshot.docs.map((doc) => requiredSnapshot(doc, restoreFlow))
    },
    async receipt(repo, key) {
      return readSnapshot(await tx.get(receipts(repo).doc(key)), restoreReceipt)
    },
    claim(repo, receipt) {
      const checked = checkReceipt(receipt)
      tx.create(receipts(repo).doc(checked.key), checked)
    },
    async grant(repo, id) {
      return readSnapshot(await tx.get(grants(repo).doc(id)), restoreGrant)
    },
    saveGrant(repo, grant) {
      const checked = checkGrant(grant)
      tx.set(grants(repo).doc(checked.id), checked)
    },
    async names(repo) {
      return (await tx.get(flows(repo))).docs.map((doc) => {
        const flow = requiredSnapshot(doc, restoreFlow)
        return { id: flow.id, name: flow.definition.name }
      })
    },
    async list(repo, limit = DEFAULT_RUN_LIMIT) {
      const [flowDocs, runDocs] = await Promise.all([
        tx.get(flows(repo)),
        tx.get(runs(repo).orderBy('started', 'desc').limit(limit)),
      ])
      return {
        flows: flowDocs.docs.map((doc) => requiredSnapshot(doc, restoreFlow)),
        runs: runDocs.docs.map((doc) => requiredSnapshot(doc, restoreRun)),
      }
    },
    async flow(repo, id) {
      return readSnapshot(await tx.get(flows(repo).doc(id)), restoreFlow)
    },
    async revisions(repo, id) {
      const snapshot = await tx.get(
        flows(repo).doc(id).collection('versions').orderBy('revision', 'desc'),
      )
      return snapshot.docs.map((doc) => requiredSnapshot(doc, restoreRevision))
    },
    async nextRunNumber(repo) {
      const ref = runCounter(repo)
      const snapshot = await tx.get(ref)
      const current: unknown = snapshot.exists ? snapshot.get('next') : 0
      if (typeof current !== 'number' || !Number.isSafeInteger(current) || current < 0)
        throw Error('Invalid run counter')
      const next = current + 1
      tx.set(ref, { next })
      return next
    },
    update(repo, workflow) {
      const checked = checkWorkflow(workflow)
      tx.set(flows(repo).doc(checked.id), checked)
    },
    publish(repo, workflow) {
      const checked = checkWorkflow(workflow)
      const ref = flows(repo).doc(checked.id)
      tx.create(
        ref.collection('versions').doc(String(checked.revision)),
        snapshotRevision(checked.definition),
      )
      tx.set(ref, checked)
    },
    async run(repo, id) {
      return readSnapshot(await tx.get(runs(repo).doc(id)), restoreRun)
    },
    put(repo, run) {
      const checked = checkRun(run)
      tx.set(runs(repo).doc(checked.id), checked)
    },
    audit,
  }
}
