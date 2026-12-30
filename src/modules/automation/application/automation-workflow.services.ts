import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { MilestoneTracking } from '../../issues/ports/issues-milestone-tracking.ports'
import type { WorkflowStore } from '../domain/automation-workflow.repositories'
import { checkFlow } from '../domain/automation-workflow.aggregates'
import type { Run } from '../domain/automation-workflow.aggregates'
import { uuidV4 } from '../../../shared/primitives/values'

type Input = {
  action?: string
  id?: string
  name?: string
  revision?: number
  milestone?: string
  selected?: Array<string>
  preview?: boolean
  requestId?: string
  active?: boolean
  repositoryId?: string
}
export async function workflows(
  store: WorkflowStore,
  tracking: MilestoneTracking,
  repo: Awaited<ReturnType<AnyRepositoryAccess>>,
  actor: string,
  input: Input,
  now: number,
  display: (id: string) => Promise<string>,
  phase: 'accept' | 'start' | 'finish',
) {
  const key = repo.repositoryId,
    canWrite = !repo.archived && (repo.permission === 'admin' || repo.permission === 'write')
  const { action } = input
  if (action === 'names') return { flows: await store.names(key) }
  if (action === 'list') {
    const [{ flows, runs }, options] = await Promise.all([store.list(key), tracking.options()])
    const people = new Map(
      await Promise.all(
        [...new Set(runs.map((r) => r.actor))].map(async (id) => [id, await display(id)] as const),
      ),
    )
    return {
      repositoryId: key,
      canWrite,
      archived: !!repo.archived,
      flows,
      ...options,
      runs: runs.map((r) => ({
        ...r,
        mine: r.actor === actor,
        actor: people.get(r.actor) === r.actor ? '使用者' : people.get(r.actor),
      })),
    }
  }
  function reject(message: string) {
    store.audit(key, actor, 'rejected:' + message, now)
    return { error: message }
  }
  if (action === 'run' && input.repositoryId === key && !canWrite && input.requestId) {
    const prior = await store.run(key, uuidV4(input.requestId))
    if (
      prior &&
      prior.actor === actor &&
      prior.status !== 'completed' &&
      prior.flow.id === input.id &&
      prior.flow.version === input.revision &&
      prior.preview === input.preview
    ) {
      store.put(key, {
        ...prior,
        status: 'completed',
        ended: now,
        conclusion: 'failure',
        failure: 'inspect',
      })
      store.audit(key, actor, 'failed:permission', now, prior.flow.id, prior.flow.version, prior.id)
    }
  }
  if (input.repositoryId !== key || !canWrite) return reject('沒有寫入權限或儲存庫已封存')
  if (!['create', 'edit', 'toggle', 'run'].includes(action ?? '')) return reject('不支援的操作')
  const id = action === 'create' ? crypto.randomUUID() : uuidV4(input.id ?? '')
  const request = action === 'run' ? uuidV4(input.requestId ?? '') : null
  if (request) {
    const old = await store.run(key, request)
    if (old) {
      if (
        old.actor !== actor ||
        old.flow.id !== id ||
        old.flow.version !== input.revision ||
        old.preview !== input.preview
      )
        return reject('請求識別衝突')
      if (old.status === 'completed') return { runId: request }
      if (phase === 'accept') return { pending: true }
      if (phase === 'start') {
        if (old.status === 'queued') store.put(key, { ...old, status: 'in_progress' })
        return { pending: true }
      }
      if (old.status !== 'in_progress') return reject('執行狀態已變更')
      const result = await tracking.inspect(old.flow.milestone, old.flow.labels, !old.preview)
      store.audit(key, actor, 'inspect:success', now, id, old.flow.version, request)
      store.audit(
        key,
        actor,
        'track:' + (old.preview ? 'preview' : result.outcome),
        now,
        id,
        old.flow.version,
        request,
        result.number,
      )
      store.put(key, { ...old, status: 'completed', ended: now, result, conclusion: 'success' })
      store.audit(
        key,
        actor,
        'summary:' + result.outcome,
        now,
        id,
        old.flow.version,
        request,
        result.number,
      )
      return { runId: request }
    }
    if (phase !== 'accept' || typeof input.preview !== 'boolean') return reject('無效執行參數')
  }
  const current = action === 'create' ? undefined : await store.flow(key, id)
  if (action !== 'create' && (!current || current.version !== input.revision))
    return reject('版本已變更，請重新載入')
  if (request && current) {
    if (!current.enabled) return reject('工作流程已停用')
    const run: Run = {
      id: request,
      flow: current,
      actor,
      preview: input.preview === true,
      started: now,
      attempt: 1,
      ended: null,
      status: 'queued',
      result: null,
      failure: null,
      conclusion: null,
    }
    store.put(key, run)
    store.audit(key, actor, 'dispatch', now, id, current.version, request)
    return { pending: true }
  }
  if (action === 'toggle' && current) {
    if (typeof input.active !== 'boolean') return reject('無效狀態')
    const updated = { ...current, enabled: input.active, version: current.version + 1 }
    if (updated.enabled !== current.enabled) {
      store.save(key, updated)
      store.audit(key, actor, updated.enabled ? 'enable' : 'disable', now, id, updated.version)
    }
    return { id }
  }
  const options = await tracking.options()
  const ms = options.milestones.find((x) => x.id === input.milestone)
  const labels = input.selected
  if (
    !ms ||
    typeof input.name !== 'string' ||
    !input.name.trim() ||
    input.name.length > 120 ||
    !Array.isArray(labels) ||
    labels.length > 10 ||
    new Set(labels).size !== labels.length ||
    labels.some((x) => !options.labels.includes(x))
  )
    return reject('請確認名稱、里程碑及標籤')
  const f = checkFlow({
    id,
    name: input.name.trim(),
    version: (current?.version ?? 0) + 1,
    enabled: current?.enabled ?? true,
    milestone: ms.id,
    target: '#' + ms.number + ' ' + ms.title,
    labels,
    template: 'milestone@1',
  })
  store.save(key, f)
  store.audit(key, actor, current ? 'edit' : 'create', now, id, f.version)
  return { id }
}
