import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { callWorkspace, formValue } from '../features/workspace/api'
import { useWorkspace } from '../features/workspace/hooks/use-workspace'

type IssueDetailView = {
  issue: {
    id: string
    number: number
    title: string
    body: string
    state: 'open' | 'closed'
    stateReason: string | null
    labels: Array<string>
    assignees: Array<string>
    assigneeEntries?: Array<{ id: string; label: string }>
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
  canComment: boolean
}

type RelationItem = {
  issueId: string
  redacted: boolean
  title: string
  state: 'open' | 'closed' | null
  ref: { ownerHandle: string; repo: string; number: number } | null
}

type IssueRelationView = {
  canWrite: boolean
  parent: RelationItem | null
  subIssues: Array<RelationItem>
  blockedBy: Array<RelationItem>
  blocking: Array<RelationItem>
}

type MilestoneListView = {
  milestones: Array<{ number: number; title: string; state: 'open' | 'closed' }>
}

type SubscriptionView = {
  repository: 'watching' | 'participating' | 'ignored' | null
  thread: 'watching' | 'participating' | 'ignored' | null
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

export const Route = createFileRoute('/$owner/$repo/issues/$number')({ component: IssueDetailPage })

function IssueDetailPage() {
  const { owner, repo, number } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<IssueDetailView>(
    `issue:${owner}:${repo}:${number}`,
    () => callWorkspace<IssueDetailView>({ op: 'issue', owner, repo, action: 'view', number }),
  )
  const relations = useWorkspace<IssueRelationView>(`rel:${owner}:${repo}:${number}`, () =>
    callWorkspace<IssueRelationView>({ op: 'issueRelation', owner, repo, action: 'view', number }),
  )
  const milestones = useWorkspace<MilestoneListView>(`ms:${owner}:${repo}`, () =>
    callWorkspace<MilestoneListView>({ op: 'milestone', owner, repo, action: 'list' }),
  )
  const sub = useWorkspace<SubscriptionView>(`sub:issue:${owner}:${repo}:${number}`, () =>
    callWorkspace<SubscriptionView>({
      op: 'subscription',
      owner,
      repo,
      action: 'get',
      threadKind: 'issue',
      threadNumber: Number(number),
    }),
  )
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState('')

  async function act(payload: Record<string, unknown>, op = 'issue') {
    setBusy(true)
    setNote('')
    try {
      await callWorkspace({ op, owner, repo, number, ...payload })
      setEditing(false)
      reload()
      if (op === 'issueRelation') relations.reload()
      if (op === 'subscription') sub.reload()
    } catch {
      setNote('操作失敗，請確認目標、權限或防環限制。')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <p className="text-sm text-slate-400">載入中…</p>
  if (error || !data)
    return (
      <p
        role="alert"
        className="rounded-lg border border-amber-500/40 bg-amber-950/40 p-3 text-sm text-amber-200"
      >
        {error || '找不到此議題。'}
      </p>
    )

  const current = data.issue
  const threadSub = sub.data?.thread ?? null

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <h2 className="text-2xl font-bold">
            <span className="font-mono text-slate-400">#{current.number}</span> {current.title}
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span
              className={
                current.state === 'open'
                  ? 'rounded bg-emerald-900/60 px-2 py-0.5 text-emerald-300'
                  : 'rounded bg-slate-800 px-2 py-0.5 text-slate-300'
              }
            >
              {current.state}
              {current.stateReason ? ` (${current.stateReason})` : ''}
            </span>
            <span>{current.authorLabel}</span>
            {data.milestone && (
              <span className="rounded border border-sky-800 bg-sky-950/60 px-2 py-0.5 text-sky-300">
                里程碑 #{data.milestone.number} {data.milestone.title}
              </span>
            )}
            {current.labels.map((label) => (
              <span key={label} className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                {label}
              </span>
            ))}
            <Link
              to="/$owner/$repo/issues"
              params={{ owner, repo }}
              className="text-sky-300 hover:underline"
            >
              ← 返回議題列表
            </Link>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={busy}
            onClick={() =>
              void act(
                {
                  action: 'setThread',
                  threadKind: 'issue',
                  threadNumber: current.number,
                  state: threadSub === 'watching' ? 'ignored' : 'watching',
                },
                'subscription',
              )
            }
            className="rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs hover:bg-slate-800"
          >
            {threadSub === 'watching'
              ? '通知：訂閱中'
              : threadSub === 'ignored'
                ? '通知：已靜音'
                : '訂閱通知'}
          </button>
          {data.canWrite && (
            <>
              <button
                disabled={busy}
                onClick={() => setEditing((v) => !v)}
                className="rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm hover:bg-slate-800"
              >
                {editing ? '取消編輯' : '編輯'}
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  void act({
                    action: 'state',
                    state: current.state === 'open' ? 'closed' : 'open',
                    reason: current.state === 'open' ? 'completed' : 'reopened',
                  })
                }
                className="rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm hover:bg-slate-800"
              >
                {current.state === 'open' ? '關閉議題' : '重新開啟'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Phase 1: Assignees & Milestone compact bar */}
      <div className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs md:grid-cols-2">
        <div className="grid gap-1.5">
          <span className="font-medium text-slate-300">指派人</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(current.assigneeEntries ?? []).map((entry) => (
              <span
                key={entry.id}
                className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 text-slate-200"
              >
                {entry.label}
                {data.canWrite && (
                  <button
                    disabled={busy}
                    onClick={() => void act({ action: 'unassign', assignee: entry.id })}
                    className="text-slate-400 hover:text-rose-300"
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
            {!(current.assigneeEntries ?? []).length && (
              <span className="text-slate-500">尚未指派</span>
            )}
          </div>
          {data.canWrite && (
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
              <input
                name="assignee"
                placeholder="@handle 或帳號 ID"
                className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
              />
              <button
                disabled={busy}
                className="rounded bg-slate-700 px-2 py-1 text-white hover:bg-slate-600"
              >
                指派
              </button>
            </form>
          )}
        </div>
        <div className="grid gap-1.5">
          <span className="font-medium text-slate-300">里程碑</span>
          {data.canWrite ? (
            <select
              disabled={busy}
              value={current.milestoneNumber ?? ''}
              onChange={(e) =>
                void act({
                  action: 'setMilestone',
                  milestoneNumber: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
            >
              <option value="">無里程碑</option>
              {(milestones.data?.milestones ?? []).map((m) => (
                <option key={m.number} value={m.number}>
                  #{m.number} {m.title} ({m.state})
                </option>
              ))}
            </select>
          ) : (
            <span className="text-slate-400">
              {data.milestone ? `#${data.milestone.number} ${data.milestone.title}` : '無里程碑'}
            </span>
          )}
        </div>
      </div>

      {editing && data.canWrite ? (
        <form
          className="grid gap-2 rounded-xl border border-slate-800 bg-slate-900 p-4"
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
          <input
            name="title"
            required
            maxLength={200}
            defaultValue={current.title}
            className="rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
          />
          <textarea
            name="body"
            rows={4}
            defaultValue={current.body}
            className="rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <input
              name="labels"
              defaultValue={current.labels.join(', ')}
              placeholder="標籤（以逗號分隔）"
              className="min-w-44 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
            />
            <button
              disabled={busy}
              className="rounded bg-white px-3 py-1.5 text-sm font-medium text-slate-950"
            >
              儲存變更
            </button>
          </div>
        </form>
      ) : (
        <article className="whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-900 p-4 text-sm text-slate-200">
          {current.body || '（無內容說明）'}
        </article>
      )}

      {/* Phase 3: Sub-issues & Dependencies */}
      {relations.data && (
        <section className="grid gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
          <h3 className="font-semibold text-slate-300">子議題與依賴關係</h3>
          {relations.data.parent && (
            <div className="text-slate-400">
              父議題：
              <RelationChip item={relations.data.parent} />
            </div>
          )}
          <div className="grid gap-2 md:grid-cols-2">
            <div className="grid gap-1">
              <span className="text-slate-400">子議題 ({relations.data.subIssues.length})</span>
              {relations.data.subIssues.map((item) => (
                <div key={item.issueId} className="flex items-center justify-between gap-2">
                  <RelationChip item={item} />
                  {relations.data?.canWrite && item.ref && (
                    <button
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
                      className="text-slate-500 hover:text-rose-300"
                    >
                      移除
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="grid gap-1">
              <span className="text-slate-400">
                受阻於 ({relations.data.blockedBy.length}) / 阻斷 ({relations.data.blocking.length})
              </span>
              {relations.data.blockedBy.map((item) => (
                <div key={'b:' + item.issueId} className="flex items-center justify-between gap-2">
                  <span>
                    受阻於 <RelationChip item={item} />
                  </span>
                  {relations.data?.canWrite && item.ref && (
                    <button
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
                      className="text-slate-500 hover:text-rose-300"
                    >
                      移除
                    </button>
                  )}
                </div>
              ))}
              {relations.data.blocking.map((item) => (
                <div key={'k:' + item.issueId}>
                  阻斷 <RelationChip item={item} />
                </div>
              ))}
            </div>
          </div>
          {relations.data.canWrite && (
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
              <input
                name="target"
                placeholder="#編號 或 owner/repo#編號"
                className="min-w-40 flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
              />
              <select
                name="relAction"
                defaultValue="addSubIssue"
                className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
              >
                <option value="addSubIssue">加入子議題</option>
                <option value="addBlockedBy">受阻於</option>
              </select>
              <button
                disabled={busy}
                className="rounded bg-slate-700 px-2.5 py-1 text-white hover:bg-slate-600"
              >
                連結
              </button>
            </form>
          )}
        </section>
      )}

      {note && <p className="text-sm text-amber-300">{note}</p>}

      <section className="grid gap-3">
        <h3 className="text-sm font-semibold text-slate-300">討論 ({data.comments.length})</h3>
        {data.comments.map((c) => (
          <div
            key={c.id}
            className="grid gap-1 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-sm"
          >
            <div className="text-xs text-slate-400">
              {c.authorLabel} · {new Date(c.createdAt).toLocaleString('zh-TW')}
            </div>
            <p className="whitespace-pre-wrap text-slate-200">{c.body}</p>
          </div>
        ))}
        {data.canComment && (
          <form
            className="grid gap-2 rounded-xl border border-slate-800 bg-slate-900 p-4"
            onSubmit={(e) => {
              e.preventDefault()
              const form = e.currentTarget
              void act({ action: 'comment', body: formValue(form, 'body') })
              form.reset()
            }}
          >
            <textarea
              name="body"
              required
              rows={3}
              placeholder="新增留言…（支援 @handle 提及）"
              className="rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <div>
              <button
                disabled={busy}
                className="rounded bg-white px-3 py-1.5 text-sm font-medium text-slate-950"
              >
                送出留言
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}

function RelationChip({ item }: { item: RelationItem }) {
  if (item.redacted || !item.ref) {
    return <span className="italic text-slate-500">{item.title}</span>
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
