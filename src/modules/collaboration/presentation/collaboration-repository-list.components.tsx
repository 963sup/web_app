import { Button } from '@/interfaces/shadcn/button'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RepositoryForm } from './collaboration-create.components'
import type { CreateRepository } from './collaboration-create.components'
import type { OwnerRepoItem, RepoLinkItem } from '../application/collaboration-workspace.dtos'
import { MenuRow, row } from '@/interfaces/shadcn/result-group'
import { Link } from '@tanstack/react-router'

export const permissionLabels: Record<string, string> = {
  admin: '管理',
  triage: '分類',
  moderate: '審核',
  maintain: '維護',
  write: '寫入',
  read: '讀取',
}

export function CollaborationOwnerReposSection({
  ownerSlug,
  repos,
  canCreate,
  kind,
  submit,
  onSaved,
}: {
  ownerSlug: string
  repos: ReadonlyArray<OwnerRepoItem>
  canCreate: boolean
  kind: 'personal' | 'organization'
  submit: CreateRepository
  onSaved: () => void
}) {
  return (
    <section className="grid gap-4">
      {repos.length > 0 ? (
        <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          <CollaborationRepoLinks repos={repos.map((r) => ({ ...r, owner: ownerSlug }))} compact />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">尚無儲存庫。</p>
      )}
      {canCreate && (
        <RepositoryForm kind={kind} ownerId={ownerSlug} submit={submit} onSaved={onSaved} />
      )}
    </section>
  )
}

/** Reusable flat hairline repository list linking to repository overview. */
export function CollaborationRepoLinks({
  repos,
  compact,
}: {
  repos: ReadonlyArray<RepoLinkItem>
  compact?: boolean
}) {
  return (
    <>
      {repos.map((r) => (
        <Link
          className={row}
          key={r.owner + '/' + r.name}
          to="/$owner/$repo"
          params={{ owner: r.owner, repo: r.name }}
        >
          <MenuRow
            icon="book"
            tone="zinc"
            label={compact ? r.name : r.owner + '/' + r.name}
            hint={permissionLabels[r.permission] ?? r.permission}
          />
        </Link>
      ))}
    </>
  )
}

export function ProfileStars({
  user,
  load,
}: {
  user: string
  load: () => Promise<ReadonlyArray<RepoLinkItem>>
}) {
  const [open, setOpen] = useState(false)
  const stars = useQuery({
    queryKey: ['workspace', 'stars', user],
    queryFn: load,
    enabled: open,
  })
  return (
    <>
      {' '}
      <Button variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
        我的 Stars
      </Button>
      {open &&
        (stars.isFetching ? (
          <p>載入中…</p>
        ) : stars.isError ? (
          <p role="alert">無法載入 Stars</p>
        ) : stars.data?.length ? (
          <CollaborationRepoLinks repos={stars.data} />
        ) : (
          <p>尚未加星</p>
        ))}
    </>
  )
}
