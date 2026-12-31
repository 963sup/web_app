import { readActionsView } from './automation-workspace.dtos'
import type { Commands } from '../../../shared/primitives/schema'
import {
  either,
  endpoint,
  flag,
  list,
  numeric,
  optional,
  shape,
  text,
} from '../../../shared/primitives/schema'

const repo = { owner: text, repo: text }
const identified = shape({ id: text })
const stringList = list(text)
const flow = { ...repo, repositoryId: text }
const version = { ...flow, id: text, generation: numeric }
const definition = {
  ...flow,
  name: text,
  milestone: text,
  selected: stringList,
  closed: optional(flag),
  assignees: optional(stringList),
}
const rejected = shape({ error: text })
const saved = either(identified, rejected)
export const automationApi = {
  actions: {
    list: endpoint(repo, readActionsView),
    names: endpoint(repo, shape({ flows: list(shape({ id: text, name: text })) })),
    candidate: endpoint(
      { ...flow, term: text },
      either(rejected, shape({ person: shape({ id: text, label: text }) })),
    ),
    create: endpoint(definition, saved),
    edit: endpoint({ ...definition, ...version }, saved),
    approve: endpoint(version, saved),
    revoke: endpoint(version, saved),
    toggle: endpoint({ ...version, active: flag }, saved),
    run: endpoint(
      { ...flow, requestId: text, id: text, revision: numeric, preview: optional(flag) },
      either(shape({ runId: text }), rejected),
    ),
  },
}
export type WorkflowCommand = Commands<
  typeof automationApi.actions,
  'owner' | 'repo' | 'repositoryId',
  Exclude<keyof typeof automationApi.actions, 'list' | 'names'>
>
