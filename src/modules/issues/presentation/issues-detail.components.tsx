import type { LabelCatalog } from './issues-labels.components'
import { IssueLabels, LabelBadges } from './issues-labels.components'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { MarkdownContent } from '@/interfaces/shadcn/markdown'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Textarea } from '@/interfaces/shadcn/textarea'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { ReactNode } from 'react'

export type IssueDetailView = {
  reactions: Array<{ kind: 'thumbsUp' | 'heart'; count: number; active: boolean }>
  issue: {
    id: string
    number: number
    title: string
    body: string
    state: 'open' | 'closed'
    stateReason: string | null
    labels: Array<string>
    assignees: Array<string>
    assigneeEntries: Array<{ id: string; label: string }>
    milestoneNumber: number | null
    author: string
    authorLabel: string
    createdAt: number
  }
  milestone: { number: number; title: string; state: 'open' | 'closed' } | null
  comments: Array<{
    id: string
    author: string
    authorLabel: string
    body: string
    createdAt: number
  }>
  canWrite: boolean
  canTriage: boolean
  canComment: boolean
}

type RelationItem = {
  issueId: string
  redacted: boolean
  title: string
  state: 'open' | 'closed' | null
  ref: { ownerHandle: string; repo: string; number: number } | null
}

export type IssueRelationView = {
  canWrite: boolean
  parent: RelationItem | null
  subIssues: Array<RelationItem>
  blockedBy: Array<RelationItem>
  blocking: Array<RelationItem>
}

export type IssueMilestoneOption = {
  number: number
  title: string
  state: 'open' | 'closed'
}

function formValue(form: HTMLFormElement, name: string) {
  const value = new FormData(form).get(name)
  return typeof value === 'string' ? value.trim() : ''
}

function parseIssueRef(raw: string, fallbackOwner: string, fallbackRepo: string) {
  const trimmed = raw.trim()
  const local = /^#?(\d+)$/.exec(trimmed)
  if (local)
    return { targetOwner: fallbackOwner, targetRepo: fallbackRepo, targetNumber: Number(local[1]) }
  const full = /^([^/\s]+)\/([^#\s]+)#(\d+)$/.exec(trimmed)
  if (full) return { targetOwner: full[1], targetRepo: full[2], targetNumber: Number(full[3]) }
  return null
}

// Initial navigation can finish before the authorized comments mount.
function scrollToLinkedComment(node: HTMLDivElement | null) {
  if (node && window.location.hash === '#' + node.id) node.scrollIntoView()
}

export function IssuesDetail({
  owner,
  repo,
  data,
  relations,
  milestones,
  issueOptions,
  labelCatalog,
  subscriptionSlot,
  onMutate,
}: {
  owner: string
  repo: string
  data: IssueDetailView
  relations: IssueRelationView | null
  milestones: ReadonlyArray<IssueMilestoneOption>
  labelCatalog: LabelCatalog
  issueOptions: ReadonlyArray<{ number: number; title: string; labels: Array<string> }>
  subscriptionSlot?: ReactNode
  onMutate: (payload: Record<string, unknown>, op?: string) => Promise<void>
}) {
  const [relationScope, setRelationScope] = useState('local')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState('')

  async function act(payload: Record<string, unknown>, op = 'issue') {
    setBusy(true)
    setNote('')
    try {
      await onMutate(payload, op)
      if (payload.action !== 'react') setEditing(false)
    } catch {
      setNote('操作失敗，請確認目標、權限或防環限制。')
    } finally {
      setBusy(false)
    }
  }

  const current = data.issue

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <h2 className="text-2xl font-bold">
            <span className="font-mono text-muted-foreground">#{current.number}</span>{' '}
            {current.title}
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span
              className={
                current.state === 'open'
                  ? 'font-medium text-emerald-400'
                  : 'font-medium text-muted-foreground'
              }
            >
              {current.state === 'open' ? '開啟中' : '已關閉'}
              {current.stateReason ? ` (${current.stateReason})` : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span>{current.authorLabel}</span>
            {data.milestone && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-foreground">
                  里程碑 #{data.milestone.number} {data.milestone.title}
                </span>
              </>
            )}
            {current.labels.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <LabelBadges names={current.labels} catalog={labelCatalog} />
              </>
            )}
            <span aria-hidden="true">·</span>
            <Link
              to="/$owner/$repo/issues"
              params={{ owner, repo }}
              className="text-primary hover:underline"
            >
              ← 返回議題列表
            </Link>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {data.reactions.map(({ kind, count, active }) => (
            <Button
              key={kind}
              className="hidden md:inline-flex"
              variant={active ? 'secondary' : 'outline'}
              aria-pressed={active}
              aria-label={(kind === 'heart' ? '愛心' : '讚') + ' ' + count}
              disabled={busy || !data.canComment}
              onClick={() => void act({ action: 'react', reaction: kind, active: !active })}
            >
              <span aria-hidden="true">{kind === 'heart' ? '❤️' : '👍'}</span>
              {count}
            </Button>
          ))}
          {subscriptionSlot}
          {data.canTriage && (
            <>
              {data.canWrite && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setEditing((v) => !v)}
                >
                  {editing ? '取消編輯' : '編輯'}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void act({
                    action: 'state',
                    state: current.state === 'open' ? 'closed' : 'open',
                    reason: current.state === 'open' ? 'completed' : 'reopened',
                  })
                }
              >
                {current.state === 'open' ? '關閉議題' : '重新開啟'}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Phase 1: Assignees & Milestone compact bar */}
      <div className="grid gap-3 border-y border-border py-3 text-xs md:grid-cols-2">
        <div className="grid gap-1.5">
          <span className="font-medium text-foreground">指派人</span>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {current.assigneeEntries.map((entry) => (
              <span key={entry.id} className="inline-flex items-center gap-1 text-foreground">
                <span>{entry.label}</span>
                {data.canTriage && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    className="h-5 px-1 text-muted-foreground hover:text-destructive"
                    onClick={() => void act({ action: 'unassign', assignee: entry.id })}
                  >
                    ×
                  </Button>
                )}
              </span>
            ))}
            {!current.assigneeEntries.length && (
              <span className="text-muted-foreground">尚未指派</span>
            )}
          </div>
          {data.canTriage && (
            <form
              className="flex gap-1.5"
              onSubmit={(e) => {
                e.preventDefault()
                const form = e.currentTarget
                const target = formValue(form, 'assignee')
                if (!target) return
                void act({ action: 'assign', assignee: target })
                form.reset()
              }}
            >
              <Input
                name="assignee"
                placeholder="@handle 或帳號 ID"
                className="min-w-0 flex-1 text-xs"
              />
              <Button type="submit" size="sm" variant="secondary" disabled={busy}>
                指派
              </Button>
            </form>
          )}
        </div>
        <div className="grid gap-1.5">
          <span className="font-medium text-foreground">里程碑</span>
          {data.canTriage ? (
            <NativeSelect
              disabled={busy}
              value={current.milestoneNumber ?? ''}
              onChange={(e) =>
                void act({
                  action: 'setMilestone',
                  milestoneNumber: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="text-xs"
            >
              <NativeSelectOption value="">無里程碑</NativeSelectOption>
              {milestones.map((m) => (
                <NativeSelectOption key={m.number} value={m.number}>
                  #{m.number} {m.title} ({m.state})
                </NativeSelectOption>
              ))}
            </NativeSelect>
          ) : (
            <span className="text-muted-foreground">
              {data.milestone ? `#${data.milestone.number} ${data.milestone.title}` : '無里程碑'}
            </span>
          )}
        </div>
      </div>

      {editing && data.canWrite ? (
        <form
          className="grid gap-2 rounded-xl border border-border bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            void act({
              action: 'edit',
              title: formValue(form, 'title'),
              body: formValue(form, 'body'),
              labels: formValue(form, 'labels'),
            })
          }}
        >
          <Input name="title" required maxLength={200} defaultValue={current.title} />
          <Textarea name="body" rows={4} defaultValue={current.body} />
          <div className="flex flex-wrap gap-2">
            <IssueLabels options={Object.keys(labelCatalog)} initial={current.labels} />
            <Button type="submit" size="sm" disabled={busy}>
              儲存變更
            </Button>
          </div>
        </form>
      ) : (
        <article className="rounded-xl border border-border bg-card p-4">
          {current.body ? (
            <MarkdownContent content={current.body} />
          ) : (
            <p className="text-sm text-muted-foreground">（無內容說明）</p>
          )}
        </article>
      )}

      {/* Phase 3: Sub-issues & Dependencies */}
      {relations && (
        <section className="grid gap-2 rounded-xl border border-border bg-card/60 p-3 text-xs">
          <h3 className="font-semibold text-foreground">議題關聯</h3>
          {relations.parent && (
            <div className="text-muted-foreground">
              父議題：
              <RelationChip item={relations.parent} />
            </div>
          )}
          <div className="grid gap-2 md:grid-cols-2">
            <div className="grid gap-1">
              <span className="text-muted-foreground">子議題 ({relations.subIssues.length})</span>
              {relations.subIssues.map((item) => (
                <div key={item.issueId} className="flex items-center justify-between gap-2">
                  <RelationChip item={item} />
                  {relations.canWrite && item.ref && (
                    <Button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void act(
                          {
                            action: 'removeSubIssue',
                            targetOwner: item.ref?.ownerHandle,
                            targetRepo: item.ref?.repo,
                            targetNumber: item.ref?.number,
                          },
                          'issueRelation',
                        )
                      }
                      className="text-muted-foreground hover:text-rose-300"
                    >
                      移除
                    </Button>
                  )}
                </div>
              ))}
            </div>
            <div className="grid gap-1">
              <span className="text-muted-foreground">
                受阻於 ({relations.blockedBy.length}) / 阻斷 ({relations.blocking.length})
              </span>
              {relations.blockedBy.map((item) => (
                <div key={'b:' + item.issueId} className="flex items-center justify-between gap-2">
                  <span>
                    受阻於 <RelationChip item={item} />
                  </span>
                  {relations.canWrite && item.ref && (
                    <Button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void act(
                          {
                            action: 'removeBlockedBy',
                            targetOwner: item.ref?.ownerHandle,
                            targetRepo: item.ref?.repo,
                            targetNumber: item.ref?.number,
                          },
                          'issueRelation',
                        )
                      }
                      className="text-muted-foreground hover:text-rose-300"
                    >
                      移除
                    </Button>
                  )}
                </div>
              ))}
              {relations.blocking.map((item) => (
                <div key={'k:' + item.issueId}>
                  阻斷 <RelationChip item={item} />
                </div>
              ))}
            </div>
          </div>
          {relations.canWrite && (
            <form
              className="flex flex-wrap gap-1.5 pt-1"
              onSubmit={(e) => {
                e.preventDefault()
                const form = e.currentTarget
                const parsed = parseIssueRef(formValue(form, 'target'), owner, repo)
                if (!parsed) {
                  setNote('格式請輸入 #編號 或 owner/repo#編號')
                  return
                }
                const relAction = formValue(form, 'relAction') || 'addSubIssue'
                void act({ action: relAction, ...parsed }, 'issueRelation')
                form.reset()
              }}
            >
              <NativeSelect
                aria-label="議題範圍"
                value={relationScope}
                onChange={(event) => setRelationScope(event.target.value)}
              >
                <NativeSelectOption value="local">目前儲存庫</NativeSelectOption>
                <NativeSelectOption value="external">其他儲存庫</NativeSelectOption>
              </NativeSelect>
              {relationScope === 'local' ? (
                <NativeSelect
                  name="target"
                  required
                  defaultValue=""
                  aria-label="選擇議題"
                  className="w-full"
                >
                  <NativeSelectOption value="">選擇議題</NativeSelectOption>
                  {issueOptions
                    .filter((item) => item.number !== current.number)
                    .map((item) => (
                      <NativeSelectOption key={item.number} value={item.number}>
                        #{item.number} {item.title}
                      </NativeSelectOption>
                    ))}
                </NativeSelect>
              ) : (
                <Input
                  name="target"
                  required
                  placeholder="owner/repo#編號"
                  className="min-w-0 flex-1"
                />
              )}
              <NativeSelect name="relAction" defaultValue="addSubIssue" className="text-xs">
                <NativeSelectOption value="addSubIssue">加入子議題</NativeSelectOption>
                <NativeSelectOption value="addBlockedBy">受阻於</NativeSelectOption>
              </NativeSelect>
              <Button type="submit" size="sm" variant="secondary" disabled={busy}>
                連結
              </Button>
            </form>
          )}
        </section>
      )}

      {note && <p className="text-sm text-amber-300">{note}</p>}

      <section className="grid gap-3">
        <h3 className="text-sm font-semibold text-foreground tabular-nums">
          留言 ({data.comments.length})
        </h3>
        {data.comments.length > 0 && (
          <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
            {data.comments.map((c) => (
              <div
                key={c.id}
                id={'issuecomment-' + c.id}
                ref={scrollToLinkedComment}
                className="grid scroll-mt-20 gap-1.5 px-4 py-3 text-sm"
              >
                <div className="text-xs text-muted-foreground tabular-nums">
                  {c.authorLabel} ·{' '}
                  <a href={'#issuecomment-' + c.id} className="hover:underline">
                    {new Date(c.createdAt).toLocaleString('zh-TW')}
                  </a>
                </div>
                <MarkdownContent content={c.body} />
              </div>
            ))}
          </div>
        )}
        {data.canComment && (
          <form
            className="grid gap-2 rounded-xl border border-border bg-card p-4"
            onSubmit={(e) => {
              e.preventDefault()
              const form = e.currentTarget
              void act({ action: 'comment', body: formValue(form, 'body') })
              form.reset()
            }}
          >
            <Textarea name="body" required rows={3} placeholder="新增留言…（支援 @handle 提及）" />
            <div>
              <Button type="submit" size="sm" disabled={busy}>
                送出留言
              </Button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}

function RelationChip({ item }: { item: RelationItem }) {
  if (item.redacted || !item.ref) {
    return <span className="italic text-muted-foreground">{item.title}</span>
  }
  return (
    <Link
      to="/$owner/$repo/issues/$number"
      params={{
        owner: item.ref.ownerHandle,
        repo: item.ref.repo,
        number: String(item.ref.number),
      }}
      className="text-sky-300 hover:underline"
    >
      {item.ref.ownerHandle}/{item.ref.repo}#{item.ref.number} {item.title}
    </Link>
  )
}
