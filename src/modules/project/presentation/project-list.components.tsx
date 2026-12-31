import { useMutation } from '@tanstack/react-query'
import type { OwnerProjectItem, RepoProjectsView } from '../application/project-workspace.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

function formValue(form: HTMLFormElement, name: string) {
  const value = new FormData(form).get(name)
  return typeof value === 'string' ? value.trim() : ''
}

export function ProjectRepoList({
  data,
  onCreate,
}: {
  data: RepoProjectsView
  onCreate: (payload: { title: string; description: string }) => Promise<{ number: number }>
}) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  if (!data.canViewOwnerProjects) {
    return (
      <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
        專案由擁有者（{data.ownerSlug}）管理，僅擁有者或組織成員可檢視跨儲存庫專案。
      </p>
    )
  }

  return (
    <div className="grid gap-4">
      <form
        className="flex flex-wrap gap-2 rounded-xl border border-border bg-card p-4"
        onSubmit={async (e) => {
          e.preventDefault()
          const form = e.currentTarget
          setBusy(true)
          setNote('')
          try {
            const res = await onCreate({
              title: formValue(form, 'title'),
              description: formValue(form, 'description'),
            })
            form.reset()
            setNote(`已建立專案 #${res.number}`)
          } catch {
            setNote('建立專案失敗。')
          } finally {
            setBusy(false)
          }
        }}
      >
        <Input
          name="title"
          required
          maxLength={120}
          placeholder="在擁有者底下建立跨儲存庫專案（支援追蹤多 Repo 議題）"
          className="min-w-52 flex-1"
        />
        <Input name="description" placeholder="簡介（選填）" className="min-w-40 flex-1" />
        <Button type="submit" size="sm" disabled={busy}>
          建立專案
        </Button>
        {note && <p className="w-full text-xs text-amber-300">{note}</p>}
      </form>

      {data.projects.length > 0 ? (
        <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          {data.projects.map((p) => {
            const content = (
              <div className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-muted/50">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      #{p.number}
                    </span>
                    <span className="font-medium text-foreground">{p.title}</span>
                    {p.closed && <span className="text-xs text-muted-foreground">· 已關閉</span>}
                  </div>
                  {p.description && (
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{p.description}</p>
                  )}
                </div>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                  關聯 {p.linkedCount} 項
                </span>
              </div>
            )
            return data.ownerKind === 'organization' ? (
              <Link
                key={p.number}
                to="/orgs/$org/projects/$number"
                params={{ org: data.ownerSlug, number: String(p.number) }}
                className="block"
              >
                {content}
              </Link>
            ) : (
              <Link
                key={p.number}
                to="/users/$owner/projects/$number"
                params={{ owner: data.ownerSlug, number: String(p.number) }}
                className="block"
              >
                {content}
              </Link>
            )
          })}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">尚未建立任何專案。</p>
      )}
    </div>
  )
}

export function ProjectOwnerSection({
  ownerKind,
  ownerSlug,
  projects,
  canCreate,
  submit,
  onSaved,
}: {
  ownerKind: 'user' | 'organization'
  ownerSlug: string
  projects: ReadonlyArray<OwnerProjectItem>
  canCreate: boolean
  submit: (operation: {
    op: 'project'
    owner: string
    action: 'create'
    title: string
    description: string
  }) => Promise<unknown>
  onSaved: () => void
}) {
  const {
    mutate: onCreate,
    isPending: busy,
    isError,
  } = useMutation({
    mutationFn: ({ title, description }: { title: string; description: string }) =>
      submit({ op: 'project', owner: ownerSlug, action: 'create', title, description }),
    onSuccess: onSaved,
  })

  return (
    <section className="grid gap-4">
      {isError && (
        <p role="alert" className="text-sm text-destructive">
          操作失敗，請確認名稱格式及存取權限。
        </p>
      )}
      {projects.length > 0 ? (
        <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          {projects.map((p) => {
            const inner = (
              <>
                <span className="min-w-0 truncate font-medium text-foreground">
                  <span className="mr-1.5 font-mono text-xs text-muted-foreground tabular-nums">
                    #{p.number}
                  </span>
                  {p.title}
                  {p.closed && (
                    <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                      · 已關閉
                    </span>
                  )}
                </span>
                {p.description && (
                  <span className="max-w-[45%] truncate text-xs text-muted-foreground">
                    {p.description}
                  </span>
                )}
              </>
            )
            return ownerKind === 'organization' ? (
              <Link
                key={p.number}
                to="/orgs/$org/projects/$number"
                params={{ org: ownerSlug, number: String(p.number) }}
                className="flex min-h-13 items-center justify-between gap-2 px-4 py-2.5 text-sm transition-colors hover:bg-muted/50"
              >
                {inner}
              </Link>
            ) : (
              <Link
                key={p.number}
                to="/users/$owner/projects/$number"
                params={{ owner: ownerSlug, number: String(p.number) }}
                className="flex min-h-13 items-center justify-between gap-2 px-4 py-2.5 text-sm transition-colors hover:bg-muted/50"
              >
                {inner}
              </Link>
            )
          })}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">尚無專案。</p>
      )}
      {canCreate && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            onCreate({
              title: formValue(form, 'title'),
              description: formValue(form, 'description'),
            })
            form.reset()
          }}
        >
          <Input
            name="title"
            required
            placeholder="新專案名稱（自動編號 #1, #2…）"
            className="min-w-44 flex-1"
          />
          <Input name="description" placeholder="說明（選填）" className="min-w-44 flex-1" />
          <Button type="submit" disabled={busy}>
            建立專案
          </Button>
        </form>
      )}
    </section>
  )
}
