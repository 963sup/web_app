import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { MarkdownContent } from '@/interfaces/shadcn/markdown'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Textarea } from '@/interfaces/shadcn/textarea'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

export type DiscussionDetailView = {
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

function formValue(form: HTMLFormElement, name: string) {
  const value = new FormData(form).get(name)
  return typeof value === 'string' ? value.trim() : ''
}

export function DiscussionsDetail({
  owner,
  repo,
  data,
  onMutate,
}: {
  owner: string
  repo: string
  data: DiscussionDetailView
  onMutate: (payload: Record<string, string | number | boolean | null | undefined>) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState('')

  async function act(payload: Record<string, string | number | boolean | null | undefined>) {
    setBusy(true)
    setNote('')
    try {
      await onMutate(payload)
      return true
    } catch {
      setNote('操作失敗，請確認權限或輸入內容。')
      return false
    } finally {
      setBusy(false)
    }
  }

  const item = data.discussion

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/$owner/$repo/discussions"
          params={{ owner, repo }}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          ← 返回 Discussions
        </Link>
        <div className="flex items-center gap-2">
          {data.canEdit && (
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
          {data.canModerate && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void act({ action: 'lock', locked: !item.locked })}
            >
              {item.locked ? '解除鎖定' : '鎖定討論'}
            </Button>
          )}
        </div>
      </div>

      <article className="grid gap-3 rounded-xl border border-border bg-card p-4">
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
              <NativeSelect
                name="category"
                defaultValue={item.category}
                className="rounded border border-border bg-background px-2.5 py-1.5 text-sm"
              >
                <NativeSelectOption value="general">一般</NativeSelectOption>
                <NativeSelectOption value="qna">問答 Q&A</NativeSelectOption>
                <NativeSelectOption value="ideas">提案</NativeSelectOption>
                {data.canModerate && (
                  <NativeSelectOption value="announcements">公告</NativeSelectOption>
                )}
              </NativeSelect>
              <Input
                name="title"
                required
                maxLength={200}
                defaultValue={item.title}
                className="min-w-44 flex-1 rounded border border-border bg-background px-3 py-1.5 text-sm"
              />
            </div>
            <Textarea
              name="body"
              rows={4}
              defaultValue={item.body}
              className="rounded border border-border bg-background px-3 py-1.5 text-sm"
            />
            <div>
              <Button
                type="submit"
                disabled={busy}
                className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
              >
                儲存變更
              </Button>
            </div>
          </form>
        ) : (
          <>
            <div className="grid gap-1">
              <h2 className="text-xl font-semibold tracking-tight text-foreground">
                <span className="font-mono text-base text-muted-foreground tabular-nums">
                  #{item.number}
                </span>{' '}
                {item.title}
              </h2>
              <p className="text-xs text-muted-foreground">
                {categoryLabel[item.category]} · {item.authorLabel}
                {item.locked && <span className="text-amber-400"> · 已鎖定</span>}
              </p>
            </div>
            {item.body ? (
              <MarkdownContent content={item.body} />
            ) : (
              <p className="text-sm text-muted-foreground">（無詳細內容）</p>
            )}
          </>
        )}
      </article>

      {note && (
        <p role="alert" className="text-xs text-destructive">
          {note}
        </p>
      )}

      <section className="grid gap-2">
        <h3 className="text-sm font-semibold text-foreground tabular-nums">
          回覆（{data.comments.length}）
        </h3>
        {data.comments.length > 0 ? (
          <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
            {data.comments.map((comment) => {
              const isAnswer = item.answerCommentId === comment.id
              return (
                <div
                  key={comment.id}
                  className={isAnswer ? 'bg-emerald-950/20 px-4 py-3 text-sm' : 'px-4 py-3 text-sm'}
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-x-2">
                      <span>{comment.authorLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {new Date(comment.createdAt).toLocaleString()}
                      </span>
                      {isAnswer && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-emerald-400">已採納解答</span>
                        </>
                      )}
                    </div>
                    {data.canEdit && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          void act({ action: 'answer', commentId: isAnswer ? null : comment.id })
                        }
                      >
                        {isAnswer ? '取消採納' : '標記為解答'}
                      </Button>
                    )}
                  </div>
                  <MarkdownContent content={comment.body} />
                </div>
              )
            })}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">尚無回覆。</p>
        )}
      </section>

      {data.canComment ? (
        <form
          className="grid gap-2 rounded-xl border border-border bg-card p-4"
          onSubmit={async (e) => {
            e.preventDefault()
            const form = e.currentTarget
            const ok = await act({ action: 'comment', body: formValue(form, 'body') })
            if (ok) form.reset()
          }}
        >
          <Textarea
            name="body"
            required
            rows={3}
            placeholder="輸入回覆…"
            className="rounded border border-border bg-background px-3 py-1.5 text-sm"
          />
          <div>
            <Button
              type="submit"
              disabled={busy}
              className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
            >
              送出回覆
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-xs text-amber-300">此討論已鎖定，僅管理權限可繼續回覆。</p>
      )}
    </div>
  )
}
