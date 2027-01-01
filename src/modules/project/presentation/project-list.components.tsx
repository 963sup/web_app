import { useMutation } from '@tanstack/react-query'
import type { OwnerProjectItem, RepoProjectsView } from '../application/project-workspace.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Input, formValue, submitForm } from '@/interfaces/shadcn/input'
import { Link } from '@tanstack/react-router'

export function ProjectRepoList({
  data,
  onCreate,
}: {
  data: RepoProjectsView
  onCreate: (payload: { title: string; description: string }) => Promise<{ number: number }>
}) {
  if (!data.canViewOwnerProjects) {
    return (
      <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
        專案由擁有者（{data.ownerSlug}）管理，僅擁有者或組織成員可檢視跨儲存庫專案。
      </p>
    )
  }

  return (
    <>
      {' '}
      <h1 className="text-xl font-semibold">專案 · {data.projects.length} 筆</h1>
      <Projects
        owner={data.ownerSlug}
        organization={data.ownerKind === 'organization'}
        projects={data.projects}
        create={onCreate}
      />
    </>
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
  return (
    <Projects
      owner={ownerSlug}
      organization={ownerKind === 'organization'}
      projects={projects}
      create={
        canCreate
          ? async (fields) => {
              await submit({ op: 'project', owner: ownerSlug, action: 'create', ...fields })
              onSaved()
            }
          : undefined
      }
    />
  )
}

type Project = Pick<OwnerProjectItem, 'title' | 'number' | 'closed'> & {
  description?: string
  linkedCount?: number
}
export function ProjectLinks({
  owner,
  organization = false,
  projects,
}: {
  owner: string
  organization?: boolean
  projects: ReadonlyArray<Project>
}) {
  if (!projects.length) return <p className="text-sm text-muted-foreground">尚無專案。</p>
  return (
    <div className="divide-y rounded-xl border bg-card">
      {projects.map((p) => {
        const number = String(p.number)
        const content = (
          <div className="grid min-h-14 gap-1 px-4 py-3 text-sm hover:bg-muted">
            <span className="font-medium wrap-anywhere">
              {p.title} <span className="text-xs text-muted-foreground">#{number}</span>
            </span>
            <span className="text-xs text-muted-foreground wrap-anywhere">
              {[
                p.closed ? '已關閉' : '進行中',
                p.linkedCount === undefined ? '' : '關聯 ' + p.linkedCount + ' 項',
                p.description,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
        )
        return organization ? (
          <Link
            key={number}
            className="block"
            to="/orgs/$org/projects/$number"
            params={{ org: owner, number }}
          >
            {content}
          </Link>
        ) : (
          <Link
            key={number}
            className="block"
            to="/users/$owner/projects/$number"
            params={{ owner, number }}
          >
            {content}
          </Link>
        )
      })}
    </div>
  )
}
function Projects({
  create,
  ...list
}: Parameters<typeof ProjectLinks>[0] & {
  create?: (fields: { title: string; description: string }) => Promise<{ number: number } | void>
}) {
  const action = useMutation({ mutationFn: create })
  return (
    <section className="grid min-w-0 gap-3">
      {create && (
        <details className="rounded-xl border bg-card px-4">
          <summary className="cursor-pointer py-3 text-sm font-medium">
            建立專案 · {list.owner}
          </summary>
          <form
            className="grid gap-3 pb-4"
            onSubmit={submitForm((form) => {
              if (action.isPending) return
              action.mutate(
                { title: formValue(form, 'title'), description: formValue(form, 'description') },
                { onSuccess: () => form.reset() },
              )
            })}
          >
            <Input
              name="title"
              required
              pattern=".*\S.*"
              maxLength={120}
              disabled={action.isPending}
              aria-label="專案名稱"
              placeholder="專案名稱"
            />
            <Input
              name="description"
              aria-label="專案簡介"
              disabled={action.isPending}
              placeholder="簡介（選填）"
            />
            <Button type="submit" disabled={action.isPending}>
              建立專案
            </Button>
            {action.isError && (
              <p role="alert" className="text-sm text-destructive">
                建立失敗，請確認名稱與權限。
              </p>
            )}
          </form>
        </details>
      )}
      {action.isSuccess && (
        <p role="status">已建立專案{action.data ? ' #' + action.data.number : ''}</p>
      )}
      <ProjectLinks {...list} />
    </section>
  )
}
