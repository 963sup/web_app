import type { CatalogCommand } from '../application/issues-api.dtos'
import type { IssueListView, MilestoneListView } from '../application/issues-workspace.dtos'
import { LabelBadges, LabelFields } from './issues-labels.components'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { Textarea } from '@/interfaces/shadcn/textarea'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

type Entry = MilestoneListView['milestones'][number] | string
export function IssueCatalog({
  owner,
  repo,
  data,
  save,
}: {
  owner: string
  repo: string
  data: IssueListView | MilestoneListView
  save: (payload: CatalogCommand) => Promise<void>
}) {
  const labels = 'labelCatalog' in data
  const title = labels ? '標籤' : '里程碑'
  const writable = labels ? data.canManageLabels : data.canWrite
  const entries: Array<Entry> = labels ? Object.keys(data.labelCatalog) : data.milestones
  const [edit, setEdit] = useState<Entry | null | undefined>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const milestone = typeof edit === 'object' ? edit : null
  async function submit(payload: CatalogCommand) {
    setBusy(true)
    setError('')
    try {
      await save(payload)
      setEdit(undefined)
    } catch {
      setError('操作失敗，請檢查名稱、權限或關聯議題。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="grid gap-4">
      <Link
        className="text-sm text-muted-foreground"
        to="/$owner/$repo/issues"
        params={{ owner, repo }}
      >
        ← 議題
      </Link>
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-bold">
          {title} · {entries.length}
        </h1>
        {writable && (
          <Button
            disabled={busy}
            onClick={() => {
              setError('')
              setEdit(null)
            }}
          >
            新增{title}
          </Button>
        )}
      </header>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {writable && edit !== undefined && (
        <form
          key={typeof edit === 'string' ? 'label:' + edit : (milestone?.number ?? 'new')}
          className="grid gap-3 rounded-lg border p-3"
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            const field = (name: string) => {
              const v = form.get(name)
              return typeof v === 'string' ? v : ''
            }
            const values = {
              title: field('title'),
              description: field('description'),
            }
            if (labels) {
              const color = field('color')
              void submit(
                typeof edit === 'string'
                  ? { ...values, op: 'issue', action: 'editLabel', labels: edit, color }
                  : { ...values, op: 'issue', action: 'createLabel', color },
              )
            } else {
              const dueOn = field('dueOn') || null
              void submit(
                milestone
                  ? { ...values, op: 'milestone', action: 'edit', number: milestone.number, dueOn }
                  : { ...values, op: 'milestone', action: 'create', dueOn },
              )
            }
          }}
        >
          <label className="grid gap-1 text-sm">
            {title}名稱
            <Input
              required
              name="title"
              defaultValue={typeof edit === 'string' ? edit : milestone?.title}
              {...(labels
                ? {
                    maxLength: 39,
                    pattern: '[a-zA-Z0-9]+(-[a-zA-Z0-9]+)*',
                    placeholder: '英數字與連字號，例如 good-first-issue',
                  }
                : {})}
            />
          </label>
          {labels && (
            <LabelFields label={typeof edit === 'string' ? data.labelCatalog[edit] : undefined} />
          )}
          {!labels && (
            <>
              <label>
                說明
                <Textarea name="description" defaultValue={milestone?.description} />
              </label>
              <label>
                到期日
                <Input
                  name="dueOn"
                  type="date"
                  defaultValue={
                    milestone?.dueOn != null
                      ? new Date(milestone.dueOn).toISOString().slice(0, 10)
                      : ''
                  }
                />
              </label>
            </>
          )}
          <div className="flex gap-2">
            <Button disabled={busy} type="submit">
              儲存
            </Button>
            <Button
              disabled={busy}
              type="button"
              variant="outline"
              onClick={() => setEdit(undefined)}
            >
              取消
            </Button>
          </div>
        </form>
      )}
      {!entries.length && edit === undefined && (
        <p className="py-6 text-center text-muted-foreground">尚無{title}</p>
      )}
      <ul className="divide-y border-y">
        {entries.map((entry) => {
          const ms = typeof entry === 'string' ? null : entry
          const name = typeof entry === 'string' ? entry : entry.title
          const linked = ms ? ms.openIssues + ms.closedIssues : 0
          return (
            <li
              key={ms?.number ?? name}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0 flex-1 basis-48 break-words">
                {labels ? (
                  <>
                    <LabelBadges names={[name]} catalog={data.labelCatalog} />
                    <p className="text-sm text-muted-foreground">
                      {data.labelCatalog[name].description}
                    </p>
                  </>
                ) : (
                  <strong>{name}</strong>
                )}
                {ms && (
                  <>
                    <p className="whitespace-pre-wrap text-sm">{ms.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {ms.state === 'open' ? '進行中' : '已關閉'} · 已完成 {ms.closedIssues}/
                      {linked}
                      {ms.dueOn != null
                        ? ' · 到期 ' + new Date(ms.dueOn).toISOString().slice(0, 10)
                        : ''}
                    </p>
                  </>
                )}
              </div>
              {writable && (
                <div className="flex gap-2">
                  {ms && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        ms.nextState &&
                        void submit({
                          op: 'milestone',
                          action: 'state',
                          number: ms.number,
                          state: ms.nextState,
                        })
                      }
                    >
                      {ms.state === 'open' ? '關閉' : '重新開啟'}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setError('')
                      setEdit(entry)
                    }}
                  >
                    編輯
                  </Button>
                  {(labels || ms?.canDelete) && (
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            '刪除「' + name + '」？' + (ms ? '' : '所有議題都會移除此標籤。'),
                          )
                        )
                          void submit(
                            ms
                              ? { op: 'milestone', action: 'delete', number: ms.number }
                              : { op: 'issue', action: 'deleteLabel', labels: name },
                          )
                      }}
                    >
                      刪除
                    </Button>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
