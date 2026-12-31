import { Button } from '@/interfaces/shadcn/button'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RepositoryForm } from './collaboration-create.components'
import type { CreateRepository } from './collaboration-create.components'
import type { OwnerRepoItem, RepoLinkItem } from '../application/collaboration-workspace.dtos'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import { Item, ItemContent, ItemDescription, ItemTitle } from '@/interfaces/shadcn/item'
import { Separator } from '@/interfaces/shadcn/separator'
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
          {repos.map((r) => (
            <Link
              key={r.name}
              to="/$owner/$repo"
              params={{ owner: ownerSlug, repo: r.name }}
              className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-muted/50"
            >
              <span className="flex min-w-0 items-center gap-3">
                <IconTile name="book" tone="zinc" />
                <span className="truncate font-medium text-foreground">{r.name}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                <span>{permissionLabels[r.permission] ?? r.permission}</span>
                <Icon name="chevron-right" className="size-4 text-muted-foreground/70" />
              </span>
            </Link>
          ))}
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
export function CollaborationRepoLinks({ repos }: { repos: ReadonlyArray<RepoLinkItem> }) {
  return (
    <>
      {repos.map((r, idx) => (
        <div key={r.owner + '/' + r.name}>
          {idx > 0 && <Separator inset />}
          <Item
            size="sm"
            className="min-h-14 rounded-none px-4"
            render={<Link to="/$owner/$repo" params={{ owner: r.owner, repo: r.name }} />}
          >
            <IconTile name="book" tone="zinc" />
            <ItemContent>
              <ItemTitle>
                {r.owner}/{r.name}
              </ItemTitle>
              <ItemDescription>{permissionLabels[r.permission] ?? r.permission}</ItemDescription>
            </ItemContent>
            <Icon name="chevron-right" className="text-muted-foreground/70" />
          </Item>
        </div>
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
    staleTime: 0,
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
