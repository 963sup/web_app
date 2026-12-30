import { uuidV4 } from '../../../shared/primitives/values'

export type Workflow = {
  id: string
  name: string
  version: number
  enabled: boolean
  milestone: string
  target: string
  labels: Array<string>
  template: 'milestone@1'
}
type Result = {
  count: number
  number: number | null
  outcome: 'clear' | 'preview' | 'existing' | 'closed' | 'created'
}
export type Run = {
  id: string
  flow: Workflow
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
export function checkFlow(f: Workflow) {
  if (
    typeof f !== 'object' ||
    (f.template as unknown) !== 'milestone@1' ||
    !Number.isSafeInteger(f.version) ||
    f.version < 1 ||
    typeof f.enabled !== 'boolean' ||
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
  uuidV4(f.id)
  uuidV4(f.milestone)
  return f
}
export function checkRun(r: Run) {
  checkFlow(r.flow)
  uuidV4(r.id)
  uuidV4(r.actor)
  if (
    !r.flow.enabled ||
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
        : v.number !== null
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
