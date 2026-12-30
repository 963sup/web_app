import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { MilestoneTracking } from '../../issues/ports/issues-milestone-tracking.ports'
import type { WorkflowStore } from '../domain/automation-workflow.repositories'
import { checkFlow } from '../domain/automation-workflow.aggregates'
import type { Run } from '../domain/automation-workflow.aggregates'
import { uuidV4 } from '../../../shared/primitives/values'

type Input = {
  closed?: boolean
  assignees?: ReadonlyArray<string>
  term?: string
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
  resolve: (term: string) => Promise<string>,
  authorized: (by: string, scope: string) => Promise<boolean>,
) {
  const key = repo.repositoryId,
    canWrite = !repo.archived && repo.abilities.write
  const { action } = input
  if (action === 'names') return { flows: await store.names(key) }
  if (action === 'list') {
    const [{ flows, runs }, options] = await Promise.all([store.list(key), tracking.options()])
    const people = new Map(
      await Promise.all(
        [...new Set(runs.map((r) => r.actor))].map(async (id) => [id, await display(id)] as const),
      ),
    )
    const project = async (f: Run['flow'], historical = false) => {
      const { approval, ...rest } = f
      return {
        ...rest,
        approved: !!approval && approval.scope === repo.approvalScope,
        blocked:
          !historical &&
          !!approval &&
          approval.scope === repo.approvalScope &&
          !(await authorized(approval.by, approval.scope)),
        approver: approval ? await display(approval.by) : null,
        people: await Promise.all(
          (f.assignees ?? []).map(async (id) => ({ id, label: await display(id) })),
        ),
      }
    }
    return {
      canApprove: !!repo.canApproveActions,
      repositoryId: key,
      canWrite,
      archived: !!repo.archived,
      flows: await Promise.all(flows.map((f) => project(f))),
      ...options,
      runs: await Promise.all(
        runs.map(async (r) => ({
          ...r,
          flow: await project(r.flow, true),
          mine: !r.event && r.actor === actor,
          actor: people.get(r.actor) === r.actor ? '使用者' : people.get(r.actor),
        })),
      ),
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
      !prior.event &&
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
  if (action === 'candidate' && typeof input.term === 'string') {
    try {
      const user = await resolve(input.term.trim().replace(/^@/, ''))
      if (await tracking.eligible(user)) return { person: { id: user, label: await display(user) } }
    } catch {
      return { error: '找不到合資格的使用者' }
    }
    return { error: '找不到合資格的使用者' }
  }
  if (!['approve', 'revoke', 'create', 'edit', 'toggle', 'run'].includes(action ?? ''))
    return reject('不支援的操作')
  const id = action === 'create' ? crypto.randomUUID() : uuidV4(input.id ?? '')
  const request = action === 'run' ? uuidV4(input.requestId ?? '') : null
  if (request) {
    const old = await store.run(key, request)
    if (old) {
      if (
        old.event ||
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
      const live = await store.flow(key, id)
      if (!live?.enabled || live.version !== old.flow.version) throw Error('Stale workflow')
      const invalid =
        old.preview &&
        (await Promise.all((old.flow.assignees ?? []).map((x) => tracking.eligible(x)))).includes(
          false,
        )
      const result = await tracking.inspect(
        old.flow.milestone,
        old.flow.labels,
        !old.preview,
        old.flow.assignees,
      )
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
      store.put(key, {
        ...old,
        ...(invalid ? { reason: '有負責人已失去資格' } : {}),
        status: 'completed',
        ended: now,
        result,
        conclusion: 'success',
      })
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
  if ((action === 'approve' || action === 'revoke') && current) {
    if (
      !repo.canApproveActions ||
      !repo.approvalScope ||
      !current.closed ||
      (action === 'approve' && !current.enabled)
    )
      return reject('無法批准或撤銷自動寫入')
    const updated = {
      ...current,
      version: current.version + 1,
      approval: action === 'approve' ? { by: actor, scope: repo.approvalScope } : null,
    }
    store.save(key, updated)
    store.audit(key, actor, action, now, id, updated.version)
    return { id }
  }
  if (action === 'toggle' && current) {
    if (typeof input.active !== 'boolean') return reject('無效狀態')
    const updated = {
      ...current,
      approval: null,
      enabled: input.active,
      version: current.version + 1,
    }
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
  if (
    (input.closed !== undefined && typeof input.closed !== 'boolean') ||
    (input.assignees !== undefined && !Array.isArray(input.assignees))
  )
    return reject('無效設定')
  const assignees = [...new Set(input.assignees ?? [])]
  if (
    assignees.length > 10 ||
    assignees.some((x) => typeof x !== 'string') ||
    (await Promise.all(assignees.map((x) => tracking.eligible(x)))).includes(false)
  )
    return reject('最多選擇 10 位合資格的負責人')
  const f = checkFlow({
    closed: input.closed === true,
    assignees,
    approval: null,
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

export type Closure = {
  event: string
  repository: string
  milestone: string
  transition: number
  actor: string
  at: number
  kind: 'personal' | 'organization'
  ownerId: string
  ownerHandle: string
  name: string
}
export type Dispatch = Closure & { workflow: string; version: number }

export async function matchClosure(
  store: WorkflowStore,
  event: Closure,
  authorized: (by: string, scope: string) => Promise<boolean>,
) {
  const matches: Array<Dispatch> = []
  for (const flow of await store.subscriptions(event.repository, event.milestone)) {
    if (
      flow.enabled &&
      flow.closed &&
      flow.approval &&
      (await authorized(flow.approval.by, flow.approval.scope))
    ) {
      matches.push({ ...event, workflow: flow.id, version: flow.version })
    }
  }
  return matches
}

export async function deliverClosure(
  store: WorkflowStore,
  e: Dispatch,
  phase: 'accept' | 'start' | 'finish',
  now: number,
  resolve: (by: string, scope: string) => Promise<MilestoneTracking | null>,
) {
  const key = e.repository,
    id = uuidV4(e.workflow),
    receipt = uuidV4(e.event) + '_' + id
  const prior = await store.receipt(key, receipt)
  const run = prior ? await store.run(key, prior) : undefined
  if (
    run &&
    (run.event?.id !== e.event ||
      run.event.transition !== e.transition ||
      run.flow.id !== id ||
      run.flow.version !== e.version ||
      run.actor !== e.actor)
  )
    throw Error('Invalid receipt')
  if (prior && !run) throw Error('Missing run')
  if (run?.status === 'completed') return false
  const flow = await store.flow(key, id)
  const audit = (action: string, r?: string, number?: number | null) =>
    store.audit(key, e.actor, action, now, id, e.version, r, number, e.event)
  function stop(reason: string) {
    if (run)
      store.put(key, {
        ...run,
        status: 'completed',
        ended: now,
        conclusion: 'failure',
        failure: 'inspect',
        reason,
      })
    audit((run ? 'failed:' : 'skipped:') + reason, run?.id)
    return false
  }
  if (
    !flow?.enabled ||
    !flow.closed ||
    !flow.approval ||
    flow.version !== e.version ||
    flow.milestone !== e.milestone
  )
    return stop('版本或授權已變更')
  const tracking = await resolve(flow.approval.by, flow.approval.scope)
  if (!tracking) return stop('批准已失效或儲存庫已封存')
  if (!(await tracking.current(e.milestone, e.transition))) return stop('關閉事件已過期')
  if (!run) {
    if (phase !== 'accept') throw Error('Missing dispatch')
    const runId = crypto.randomUUID()
    store.claim(key, receipt, runId)
    store.put(key, {
      id: runId,
      flow,
      actor: e.actor,
      event: { id: e.event, transition: e.transition, at: e.at },
      preview: false,
      attempt: 1,
      started: now,
      ended: null,
      status: 'queued',
      result: null,
      failure: null,
      conclusion: null,
    })
    audit('trigger:milestone.closed', runId)
    return true
  }
  if (phase === 'start' && run.status === 'queued')
    store.put(key, { ...run, status: 'in_progress' })
  if (phase !== 'finish') return true
  if (run.status !== 'in_progress') throw Error('Invalid dispatch state')
  try {
    const result = await tracking.inspect(flow.milestone, flow.labels, true, flow.assignees)
    store.put(key, { ...run, status: 'completed', ended: now, conclusion: 'success', result })
    audit('inspect:success', run.id)
    audit('track:' + result.outcome, run.id, result.number)
    audit('summary:' + result.outcome, run.id, result.number)
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !['Ineligible assignee', 'Invalid source', 'Invalid tracking link'].includes(error.message)
    )
      throw error
    const reason =
      error.message === 'Ineligible assignee' ? '負責人已失去資格' : '來源或追蹤關聯失效'
    store.put(key, {
      ...run,
      status: 'completed',
      ended: now,
      conclusion: 'failure',
      failure: 'track',
      reason,
    })
    audit('failed:' + reason, run.id)
  }
  return false
}
