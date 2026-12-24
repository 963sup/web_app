import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { callWorkspace, formValue } from '../features/workspace/api'
import { useWorkspace } from '../features/workspace/hooks/use-workspace'

type DiscussionDetail = {
  discussion: {
    id: string
    number: number
    category: 'general' | 'qna' | 'ideas' | 'announcements'
    title: string
    body: string
    author: string
    authorLabel: string
    locked: boolean
    answerCommentId: string | null
    createdAt: number
  }
  comments: Array<{
    id: string
    author: string
    authorLabel: string
    body: string
    createdAt: number
  }>
  canModerate: boolean
  canEdit: boolean
  canComment: boolean
}

const categoryLabel: Record<string, string> = {
  general: '一般',
  qna: '問答 Q&A',
  ideas: '提案',
  announcements: '公告',
}

export const Route = createFileRoute('/$owner/$repo/discussions/$number')({
  component: DiscussionDetailPage,
})

function DiscussionDetailPage() {
  const { owner, repo, number } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<DiscussionDetail>(
    'discussion:' + owner + ':' + repo + ':' + number,
    () =>
      callWorkspace<DiscussionDetail>({
        op: 'discussion',
        owner,
        repo,
        action: 'view',
        number: Number(number),
      }),
  )
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState('')

  async function act(payload: Record<string, string | number | boolean | null | undefined>) {
    setBusy(true)
    setNote('')
    try {
      await callWorkspace({
        op: 'discussion',
        owner,
        repo,
        number: Number(number),
        ...payload,
      })
      reload()
      return true
    } catch {
      setNote('操作失敗，請確認權限或輸入內容。')
      return false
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
        {error || '找不到此討論或無權檢視。'}
      </p>
    )

  const item = data.discussion

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/$owner/$repo/discussions"
          params={{ owner, repo }}
          className="text-xs text-slate-400 hover:text-white"
        >
          ← 返回 Discussions
        </Link>
        <div className="flex items-center gap-2">
          {data.canEdit && (
            <button
              disabled={busy}
              onClick={() => setEditing((v) => !v)}
              className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-200 hover:bg-slate-800"
            >
              {editing ? '取消編輯' : '編輯'}
            </button>
          )}
          {data.canModerate && (
            <button
              disabled={busy}
              onClick={() => void act({ action: 'lock', locked: !item.locked })}
              className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-200 hover:bg-slate-800"
            >
              {item.locked ? '解除鎖定' : '鎖定討論'}
            </button>
          )}
        </div>
      </div>

      <article className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4">
        {editing && data.canEdit ? (
          <form
            className="grid gap-2"
            onSubmit={async (e) => {
              e.preventDefault()
              const form = e.currentTarget
              const ok = await act({
                action: 'edit',
                category: formValue(form, 'category'),
                title: formValue(form, 'title'),
                body: formValue(form, 'body'),
              })
              if (ok) setEditing(false)
            }}
          >
            <div className="flex flex-wrap gap-2">
              <select
                name="category"
                defaultValue={item.category}
                className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm"
              >
                <option value="general">一般</option>
                <option value="qna">問答 Q&A</option>
                <option value="ideas">提案</option>
                {data.canModerate && <option value="announcements">公告</option>}
              </select>
              <input
                name="title"
                required
                maxLength={200}
                defaultValue={item.title}
                className="min-w-44 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
              />
            </div>
            <textarea
              name="body"
              rows={4}
              defaultValue={item.body}
              className="rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
            />
            <div>
              <button
                disabled={busy}
                className="rounded bg-white px-3 py-1.5 text-sm font-medium text-slate-950"
              >
                儲存變更
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm text-slate-400">#{item.number}</span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                {categoryLabel[item.category]}
              </span>
              <h2 className="text-lg font-semibold text-white">{item.title}</h2>
              {item.locked && (
                <span className="rounded bg-amber-950 px-2 py-0.5 text-xs text-amber-300">
                  已鎖定
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">發起者：{item.authorLabel}</p>
            <p className="whitespace-pre-wrap text-sm text-slate-200">
              {item.body || '（無詳細內容）'}
            </p>
          </>
        )}
      </article>

      {note && <p className="text-xs text-amber-300">{note}</p>}

      <section className="grid gap-2">
        <h3 className="text-sm font-semibold text-slate-300">回覆（{data.comments.length}）</h3>
        {data.comments.map((comment) => {
          const isAnswer = item.answerCommentId === comment.id
          return (
            <div
              key={comment.id}
              className={
                isAnswer
                  ? 'rounded-lg border border-emerald-500/60 bg-emerald-950/20 p-3 text-sm'
                  : 'rounded-lg border border-slate-800 bg-slate-900 p-3 text-sm'
              }
            >
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <span>{comment.authorLabel}</span>
                  <span>{new Date(comment.createdAt).toLocaleString()}</span>
                  {isAnswer && (
                    <span className="rounded bg-emerald-900/60 px-2 py-0.5 text-emerald-300">
                      已採納解答
                    </span>
                  )}
                </div>
                {data.canEdit && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      void act({ action: 'answer', commentId: isAnswer ? null : comment.id })
                    }
                    className="text-xs text-slate-300 hover:underline"
                  >
                    {isAnswer ? '取消採納' : '標記為解答'}
                  </button>
                )}
              </div>
              <p className="whitespace-pre-wrap text-slate-200">{comment.body}</p>
            </div>
          )
        })}
        {!data.comments.length && <p className="text-sm text-slate-500">尚無回覆。</p>}
      </section>

      {data.canComment ? (
        <form
          className="grid gap-2 rounded-xl border border-slate-800 bg-slate-900 p-4"
          onSubmit={async (e) => {
            e.preventDefault()
            const form = e.currentTarget
            const ok = await act({ action: 'comment', body: formValue(form, 'body') })
            if (ok) form.reset()
          }}
        >
          <textarea
            name="body"
            required
            rows={3}
            placeholder="輸入回覆…"
            className="rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
          />
          <div>
            <button
              disabled={busy}
              className="rounded bg-white px-3 py-1.5 text-sm font-medium text-slate-950"
            >
              送出回覆
            </button>
          </div>
        </form>
      ) : (
        <p className="text-xs text-amber-300">此討論已鎖定，僅管理權限可繼續回覆。</p>
      )}
    </div>
  )
}
