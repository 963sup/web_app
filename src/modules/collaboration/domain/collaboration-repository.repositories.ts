import type { SubjectKey } from './collaboration-grant-subject.value-objects'
import type { Grant, Repository } from './collaboration-repository.aggregates'

export type Catalog = {
  load: (owner: string, name: string) => Promise<Repository | undefined>
  internal: (link: string) => Promise<Array<Repository>>
  owned: (owner: string) => Promise<Array<Repository>>
  save: (record: Repository) => void
  delete: (owner: string, name: string) => void
  matching: (owner: string, name: string, subjects: Array<SubjectKey>) => Promise<Array<Grant>>
  grants: (owner: string, name: string) => Promise<Array<Grant>>
  assigned: (subject: SubjectKey, owner?: string) => Promise<Array<Grant>>
  grant: (grant: Grant) => void
  revoke: (owner: string, name: string, subject: SubjectKey) => void
}
