import type { Value } from '../../../shared/primitives/schema'
import {
  dictionary,
  either,
  flag,
  list,
  nil,
  numeric,
  one,
  readonlyList,
  shape,
  text,
} from '../../../shared/primitives/schema'

export const readProjectView = shape({
  risk: shape({
    visible: numeric,
    open: numeric,
    conflicts: numeric,
    closedWithOpen: flag,
    samples: list(shape({ title: text, status: text })),
  }),
  project: shape({ id: text, number: numeric, title: text, description: text, closed: flag }),
  nextState: either(nil, one('closed', 'open')),
  canWrite: flag,
  fields: list(
    shape({
      id: text,
      name: text,
      kind: one('number', 'text', 'date', 'single_select', 'iteration'),
      options: readonlyList(shape({ id: text, name: text })),
      iterations: readonlyList(
        shape({ id: text, title: text, startDate: numeric, durationDays: numeric }),
      ),
    }),
  ),
  items: list(
    shape({
      id: text,
      kind: one('issue', 'draft'),
      title: text,
      status: one('todo', 'in_progress', 'done'),
      fieldValues: dictionary(either(text, numeric)),
      redacted: flag,
      issueState: either(nil, one('closed', 'open')),
      issueRef: either(nil, shape({ ownerHandle: text, repo: text, number: numeric })),
    }),
  ),
})
export const readRepoProjectsView = shape({
  ownerKind: one('personal', 'organization'),
  ownerSlug: text,
  canViewOwnerProjects: flag,
  projects: list(
    shape({ number: numeric, title: text, description: text, closed: flag, linkedCount: numeric }),
  ),
})

export type ProjectView = Value<typeof readProjectView>
export type RepoProjectsView = Value<typeof readRepoProjectsView>
export type ProjectFieldView = ProjectView['fields'][number]
export type OwnerProjectItem = Omit<RepoProjectsView['projects'][number], 'linkedCount'>
