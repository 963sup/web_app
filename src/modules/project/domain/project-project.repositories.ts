import type { Project, ProjectItem, ProjectOwnerKind } from './project-project.aggregates'
import type { ProjectField } from './project-project-field.aggregates'

export type ProjectStore = {
  list: (ownerKind: ProjectOwnerKind, ownerId: string) => Promise<Array<Project>>
  byNumber: (
    ownerKind: ProjectOwnerKind,
    ownerId: string,
    number: number,
  ) => Promise<Project | undefined>
  save: (project: Project) => void
  items: (projectId: string) => Promise<Array<ProjectItem>>
  item: (id: string) => Promise<ProjectItem | undefined>
  saveItem: (item: ProjectItem) => void
  deleteItem: (id: string) => void
  fields: (projectId: string) => Promise<Array<ProjectField>>
  field: (id: string) => Promise<ProjectField | undefined>
  saveField: (field: ProjectField) => void
  deleteField: (id: string) => void
}
