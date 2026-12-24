import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

export type RepoProjectsView = {
  ownerKind: 'personal' | 'organization'
  ownerSlug: string
  canViewOwnerProjects: boolean
  projects: Array<{
    number: number
    title: string
    description: string
    closed: boolean
    linkedCount: number
  }>
}

export type OwnerProjectItem = {
  number: number
  title: string
  description: string
  closed: boolean
}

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
          className="min-w-52 flex-1 rounded border border-border bg-background px-3 py-1.5 text-sm"
        />
        <Input
          name="description"
          placeholder="簡介（選填）"
          className="min-w-40 flex-1 rounded border border-border bg-background px-3 py-1.5 text-sm"
        />
        <Button
          type="submit"
          disabled={busy}
          className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
        >
          建立專案
        </Button>
        {note && <p className="w-full text-xs text-amber-300">{note}</p>}
      </form>

      <div className="grid gap-2">
        {data.projects.map((p) => {
          const content = (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">#{p.number}</span>
                  <span className="font-medium text-foreground">{p.title}</span>
                  {p.closed && (
                    <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                      已關閉
                    </span>
                  )}
                </div>
                {p.description && (
                  <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>
                )}
              </div>
              <span className="rounded bg-muted px-2.5 py-1 text-xs text-foreground">
                本儲存庫關聯：{p.linkedCount} 項
              </span>
            </div>
          )
          return data.ownerKind === 'organization' ? (
            <Link
              key={p.number}
              to="/orgs/$org/projects/$number"
              params={{ org: data.ownerSlug, number: String(p.number) }}
              className="rounded-lg border border-border bg-card px-4 py-3 hover:border-input"
            >
              {content}
            </Link>
          ) : (
            <Link
              key={p.number}
              to="/users/$owner/projects/$number"
              params={{ owner: data.ownerSlug, number: String(p.number) }}
              className="rounded-lg border border-border bg-card px-4 py-3 hover:border-input"
            >
              {content}
            </Link>
          )
        })}
        {!data.projects.length && (
          <p className="text-sm text-muted-foreground">尚未建立任何專案。</p>
        )}
      </div>
    </div>
  )
}

export function ProjectOwnerSection({
  ownerKind,
  ownerSlug,
  projects,
  canCreate,
  busy,
  onCreate,
}: {
  ownerKind: 'user' | 'organization'
  ownerSlug: string
  projects: ReadonlyArray<OwnerProjectItem>
  canCreate: boolean
  busy: boolean
  onCreate: (payload: { title: string; description: string }) => void
}) {
  return (
    <section className="grid gap-3 rounded-xl border border-border bg-card p-4">
      <h2 className="font-semibold">專案看板 Projects</h2>
      <div className="grid gap-2">
        {projects.map((p) =>
          ownerKind === 'organization' ? (
            <Link
              key={p.number}
              to="/orgs/$org/projects/$number"
              params={{ org: ownerSlug, number: String(p.number) }}
              className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-sm hover:border-input"
            >
              <span className="font-medium text-sky-300">
                #{p.number} {p.title} {p.closed ? '（已關閉）' : ''}
              </span>
              {p.description && (
                <span className="text-xs text-muted-foreground">{p.description}</span>
              )}
            </Link>
          ) : (
            <Link
              key={p.number}
              to="/users/$owner/projects/$number"
              params={{ owner: ownerSlug, number: String(p.number) }}
              className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-sm hover:border-input"
            >
              <span className="font-medium text-sky-300">
                #{p.number} {p.title} {p.closed ? '（已關閉）' : ''}
              </span>
              {p.description && (
                <span className="text-xs text-muted-foreground">{p.description}</span>
              )}
            </Link>
          ),
        )}
        {!projects.length && <p className="text-sm text-muted-foreground">尚無專案。</p>}
      </div>
      {canCreate && (
        <form
          className="flex flex-wrap gap-2 pt-2"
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
            className="min-w-44 flex-1 rounded border border-border bg-background px-3 py-1.5 text-sm"
          />
          <Input
            name="description"
            placeholder="說明（選填）"
            className="min-w-44 flex-1 rounded border border-border bg-background px-3 py-1.5 text-sm"
          />
          <Button
            type="submit"
            disabled={busy}
            className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
          >
            建立專案
          </Button>
        </form>
      )}
    </section>
  )
}
