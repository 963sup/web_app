import type { Grant, Repository } from './repository.aggregate'

export type Catalog = {
  load: (owner: string, name: string) => Promise<Repository | undefined>
  internal: (link: string) => Promise<Array<Repository>>
  owned: (owner: string) => Promise<Array<Repository>>
  save: (record: Repository) => void
  matching: (owner: string, name: string, subjects: Array<string>) => Promise<Array<Grant>>
  grants: (owner: string, name: string) => Promise<Array<Grant>>
  assigned: (subject: string, owner?: string) => Promise<Array<Grant>>
  grant: (grant: Grant) => void
  revoke: (owner: string, name: string, subject: string) => void
}
