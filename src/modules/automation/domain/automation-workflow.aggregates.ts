import { uuidV4 } from '../../../shared/primitives/values'

export type Revision = {
  id: string
  name: string
  revision: number
  milestone: string
  target: string
  labels: Array<string>
  assignees: Array<string>
  closed: boolean
  template: 'milestone@1'
}
type Approval = { by: string; scope: string; revision: number; grant: number }
export type Workflow = Revision & {
  enabled: boolean
  generation: number
  approval: Approval | null
}
export function definition({
  id,
  name,
  revision,
  milestone,
  target,
  labels,
  assignees,
  closed,
  template,
}: Workflow): Revision {
  return { id, name, revision, milestone, target, labels, assignees, closed, template }
}
export function sameDefinition(a: Revision, b: Revision) {
  const equal = (x: Array<string>, y: Array<string>) =>
    x.length === y.length && x.every((v) => y.includes(v))
  return (
    a.name === b.name &&
    a.milestone === b.milestone &&
    a.closed === b.closed &&
    equal(a.labels, b.labels) &&
    equal(a.assignees, b.assignees)
  )
}
type Result =
  | { outcome: 'expired'; count: null; number: null }
  | {
      count: number
      number: number | null
      outcome: 'clear' | 'preview' | 'existing' | 'closed' | 'created'
    }
export type Run = {
  id: string
  flow: Revision
  generation: number
  event?: { id: string; transition: number; at: number; approval: Approval }
  reason?: string
  actor: string
  preview: boolean
  attempt: 1
  started: number
  ended: number | null
  status: 'queued' | 'in_progress' | 'completed'
  conclusion: null | 'success' | 'failure'
  result: Result | null
  failure: null | 'inspect' | 'track'
}
function checkRevision(f: Revision) {
  if (
    typeof f !== 'object' ||
    (f.template as unknown) !== 'milestone@1' ||
    !Number.isSafeInteger(f.revision) ||
    f.revision < 1 ||
    typeof f.closed !== 'boolean' ||
    typeof f.name !== 'string' ||
    !f.name.trim() ||
    f.name.length > 120 ||
    typeof f.target !== 'string' ||
    !f.target ||
    !Array.isArray(f.labels) ||
    f.labels.length > 10 ||
    f.labels.some((x) => typeof x !== 'string' || !x || x.includes(',')) ||
    new Set(f.labels).size !== f.labels.length
  )
    throw Error('Invalid workflow')
  if (
    !Array.isArray(f.assignees) ||
    f.assignees.length > 10 ||
    new Set(f.assignees).size !== f.assignees.length
  )
    throw Error('Invalid assignees')
  f.assignees.forEach((x) => uuidV4(x))
  uuidV4(f.id)
  uuidV4(f.milestone)
  return f
}
function checkApproval(a: Approval, f: Revision, generation: number) {
  uuidV4(a.by)
  if (
    !f.closed ||
    typeof a.scope !== 'string' ||
    !a.scope ||
    a.revision !== f.revision ||
    !Number.isSafeInteger(a.grant) ||
    a.grant <= a.revision ||
    a.grant > generation
  )
    throw Error('Invalid approval')
}
export function checkFlow(f: Workflow) {
  checkRevision(f)
  if (
    'version' in f ||
    typeof f.enabled !== 'boolean' ||
    !Number.isSafeInteger(f.generation) ||
    f.generation < f.revision
  )
    throw Error('Invalid workflow state')
  if (f.approval !== null) checkApproval(f.approval, f, f.generation)
  return f
}
export function checkRun(r: Run) {
  checkRevision(r.flow)
  if ('approval' in r.flow || 'enabled' in r.flow || 'generation' in r.flow || 'version' in r.flow)
    throw Error('Invalid revision snapshot')
  if ('event' in r && !r.event) throw Error('Invalid milestone event')
  if (r.event) {
    uuidV4(r.event.id)
    checkApproval(r.event.approval, r.flow, r.generation)
    if (
      r.preview ||
      !Number.isSafeInteger(r.event.at) ||
      !Number.isSafeInteger(r.event.transition) ||
      r.event.transition < 1
    )
      throw Error('Invalid milestone event')
  }
  uuidV4(r.id)
  uuidV4(r.actor)
  if (
    !Number.isSafeInteger(r.generation) ||
    r.generation < r.flow.revision ||
    (r.attempt as unknown) !== 1 ||
    typeof r.preview !== 'boolean' ||
    !Number.isSafeInteger(r.started)
  )
    throw Error('Invalid run')
  if (r.status === 'completed') {
    if (!Number.isSafeInteger(r.ended)) throw Error('Invalid end')
    if (
      r.conclusion === 'failure' &&
      ['inspect', 'track'].includes(r.failure ?? '') &&
      r.result === null
    )
      return r
    const v = r.result
    if (v?.outcome === 'expired') {
      if (
        !r.event ||
        r.conclusion !== 'success' ||
        r.failure !== null ||
        (v.count as unknown) !== null ||
        (v.number as unknown) !== null
      )
        throw Error('Invalid skipped event')
      return r
    }
    if (
      r.conclusion !== 'success' ||
      r.failure !== null ||
      !v ||
      !Number.isSafeInteger(v.count) ||
      v.count < 0 ||
      !['clear', 'preview', 'existing', 'closed', 'created'].includes(v.outcome) ||
      (v.outcome !== 'clear' && !v.count) ||
      (v.outcome === 'preview' && !r.preview) ||
      (v.outcome === 'created' && r.preview)
    )
      throw Error('Invalid result')
    if (
      ['created', 'closed', 'existing'].includes(v.outcome)
        ? !Number.isSafeInteger(v.number) || !v.number || v.number < 1
        : (v.number as unknown) !== null
    )
      throw Error('Invalid link')
  } else if (
    !['queued', 'in_progress'].includes(r.status) ||
    r.conclusion !== null ||
    r.result !== null ||
    r.ended !== null ||
    r.failure !== null
  )
    throw Error('Invalid progress')
  return r
}
