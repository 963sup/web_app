import { readProjectView, readRepoProjectsView } from './project-workspace.dtos'
import type { Commands } from '../../../shared/primitives/schema'
import {
  either,
  endpoint,
  flag,
  list,
  nil,
  numeric,
  one,
  optional,
  shape,
  text,
} from '../../../shared/primitives/schema'

const repo = { owner: text, repo: text }
const number = either(numeric, text)
const created = shape({ number: numeric, id: text })
const identified = shape({ id: text })
const transition = one('open', 'closed')
const optionalText = optional(text)
const stringList = list(text)
const board = { owner: text, number }
const item = { ...board, itemId: text }
const field = { ...board, fieldId: text }
const fieldResult = shape({ field: shape({ id: text, name: text, kind: text }) })
export const projectApi = {
  repoProjects: { '': endpoint(repo, readRepoProjectsView) },
  project: {
    list: endpoint(
      { owner: text },
      shape({
        canCreate: flag,
        projects: list(shape({ id: text, number: numeric, title: text, closed: flag })),
      }),
    ),
    view: endpoint(board, readProjectView),
    create: endpoint({ owner: text, title: text, description: optionalText }, created),
    state: endpoint({ ...board, state: transition }, shape({ number: numeric, closed: flag })),
    addDraft: endpoint({ ...board, title: text }, identified),
    addIssue: endpoint(
      { ...board, issueOwner: optionalText, issueRepo: text, issueNumber: number },
      identified,
    ),
    moveItem: endpoint({ ...item, status: text }, identified),
    removeItem: endpoint(item, identified),
    setItemField: endpoint(
      { ...item, fieldId: text, value: either(number, nil) },
      shape({ id: text, fieldId: text, value: either(number, nil) }),
    ),
  },
  projectField: {
    list: endpoint(
      board,
      shape({ fields: list(shape({ id: text, name: text, kind: text })), canWrite: flag }),
    ),
    create: endpoint(
      { ...board, name: text, fieldKind: text, options: optional(stringList) },
      fieldResult,
    ),
    addOption: endpoint({ ...field, optionName: text }, fieldResult),
    addIteration: endpoint(
      { ...field, iterationTitle: text, startDate: number, durationDays: number },
      fieldResult,
    ),
    delete: endpoint(field, shape({ fieldId: text, deleted: flag })),
  },
}
type BoardScope = 'owner' | 'number'
export type BoardCommand =
  | Commands<
      typeof projectApi.project,
      BoardScope,
      'state' | 'addIssue' | 'addDraft' | 'moveItem' | 'removeItem' | 'setItemField'
    >
  | ({ op: 'projectField' } & Commands<
      typeof projectApi.projectField,
      BoardScope,
      Exclude<keyof typeof projectApi.projectField, 'list'>
    >)
