import { panelClass } from '@/interfaces/shadcn/result-group'
import type { RepoLinkItem } from '../application/collaboration-workspace.dtos'
import { CollaborationRepoLinks } from './collaboration-repository-list.components'
import { RepositoryForm } from './collaboration-create.components'
import type { CreateRepository } from './collaboration-create.components'

export function PersonalRepositories({
  userId,
  allRepos,
  create,
  reload,
}: {
  userId: string
  allRepos: ReadonlyArray<RepoLinkItem>
  create: CreateRepository
  reload: () => void
}) {
  return (
    <section className="grid gap-4">
      <RepositoryForm
        personalShortcut
        kind="personal"
        ownerId={userId}
        submit={create}
        onSaved={reload}
      />
      {allRepos.length > 0 ? (
        <div className={panelClass}>
          <CollaborationRepoLinks repos={allRepos} />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">尚無儲存庫。組織儲存庫請於組織頁建立。</p>
      )}
    </section>
  )
}
