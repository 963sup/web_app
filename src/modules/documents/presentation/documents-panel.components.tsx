import { Button } from '@/interfaces/shadcn/button'
import { formatRelativeAge } from '@/interfaces/shadcn/format'
import { Icon } from '@/interfaces/shadcn/icon'
import { Input } from '@/interfaces/shadcn/input'
import { Label } from '@/interfaces/shadcn/label'
import { MarkdownContent } from '@/interfaces/shadcn/markdown'
import { Separator } from '@/interfaces/shadcn/separator'
import { Textarea } from '@/interfaces/shadcn/textarea'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type {
  DocumentDetailViewDto,
  DocumentListViewDto,
  DocumentRevisionsViewDto,
  DocumentSummaryDto,
  DocumentUpdateResultDto,
} from '../application/documents-workspace.dtos'

type DocumentsRequest =
  | { op: 'documents'; action: 'list'; org: string }
  | { op: 'documents'; action: 'view'; org: string; documentId: string }
  | { op: 'documents'; action: 'revisions'; org: string; documentId: string }
  | { op: 'documents'; action: 'revision'; org: string; documentId: string; version: number }
  | { op: 'documents'; action: 'create'; org: string; title: string; content: string }
  | {
      op: 'documents'
      action: 'update'
      org: string
      documentId: string
      expectedVersion: number
      title: string
      content: string
    }

type SubmitFn = {
  (input: Extract<DocumentsRequest, { action: 'list' }>): Promise<DocumentListViewDto>
  (
    input: Extract<DocumentsRequest, { action: 'view' | 'revision' }>,
  ): Promise<DocumentDetailViewDto>
  (input: Extract<DocumentsRequest, { action: 'revisions' }>): Promise<DocumentRevisionsViewDto>
  (input: Extract<DocumentsRequest, { action: 'create' }>): Promise<{
    document: DocumentSummaryDto
    revision: DocumentDetailViewDto['revision']
  }>
  (input: Extract<DocumentsRequest, { action: 'update' }>): Promise<DocumentUpdateResultDto>
}

type PanelMode =
  | { kind: 'list' }
  | { kind: 'create' }
  | { kind: 'view'; documentId: string; version?: number }
  | { kind: 'edit'; documentId: string; expectedVersion: number }
  | { kind: 'history'; documentId: string }

/**
 * Organization documents workspace panel for `/$owner?section=documents`.
 * Supports listing, creating, safe Markdown viewing/editing, immutable revision history,
 * and optimistic concurrency conflict recovery without discarding user drafts.
 */
export function DocumentsPanel({
  org,
  submit,
}: {
  org: string
  submit: (input: DocumentsRequest) => Promise<unknown>
}) {
  const send = submit as SubmitFn
  const [mode, setMode] = useState<PanelMode>({ kind: 'list' })
  const [listData, setListData] = useState<DocumentListViewDto | null>(null)
  const [detailData, setDetailData] = useState<DocumentDetailViewDto | null>(null)
  const [historyData, setHistoryData] = useState<DocumentRevisionsViewDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [preview, setPreview] = useState(false)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftContent, setDraftContent] = useState('')
  const [conflictVersion, setConflictVersion] = useState<number | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)

  useEffect(() => {
    let active = true
    setError('')
    if (mode.kind === 'list') {
      setLoading(true)
      void send({ op: 'documents', action: 'list', org })
        .then((data) => {
          if (active) setListData(data)
        })
        .catch(() => {
          if (active) setError('無法載入組織文件清單。')
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    } else if (mode.kind === 'view') {
      setLoading(true)
      const request =
        mode.version !== undefined
          ? send({
              op: 'documents',
              action: 'revision',
              org,
              documentId: mode.documentId,
              version: mode.version,
            })
          : send({ op: 'documents', action: 'view', org, documentId: mode.documentId })
      void request
        .then((data) => {
          if (active) setDetailData(data)
        })
        .catch(() => {
          if (active) setError('無法載入文件內容，請確認權限及版本是否存在。')
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    } else if (mode.kind === 'history') {
      setLoading(true)
      void send({ op: 'documents', action: 'revisions', org, documentId: mode.documentId })
        .then((data) => {
          if (active) setHistoryData(data)
        })
        .catch(() => {
          if (active) setError('無法載入歷史版本清單。')
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    } else {
      setLoading(false)
    }
    return () => {
      active = false
    }
  }, [
    org,
    mode.kind,
    mode.kind === 'view' ? mode.documentId : '',
    mode.kind === 'view' ? mode.version : undefined,
    mode.kind === 'history' ? mode.documentId : '',
    reloadNonce,
  ])

  function openList() {
    setError('')
    setNotice('')
    setConflictVersion(null)
    setPreview(false)
    setMode({ kind: 'list' })
  }

  function openCreate() {
    setError('')
    setNotice('')
    setConflictVersion(null)
    setPreview(false)
    setDraftTitle('')
    setDraftContent('')
    setMode({ kind: 'create' })
  }

  function openView(documentId: string, version?: number) {
    setError('')
    setConflictVersion(null)
    setPreview(false)
    setDetailData(null)
    setMode({ kind: 'view', documentId, ...(version !== undefined ? { version } : {}) })
  }

  function openHistory(documentId: string) {
    setError('')
    setNotice('')
    setConflictVersion(null)
    setHistoryData(null)
    setMode({ kind: 'history', documentId })
  }

  function openEdit(detail: DocumentDetailViewDto) {
    setError('')
    setNotice('')
    setConflictVersion(null)
    setPreview(false)
    setDraftTitle(detail.revision.title)
    setDraftContent(detail.revision.content)
    setMode({
      kind: 'edit',
      documentId: detail.document.id,
      expectedVersion: detail.document.currentVersion,
    })
  }

  async function reloadLatestIntoEditor(documentId: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const latest = await send({ op: 'documents', action: 'view', org, documentId })
      setDetailData(latest)
      setDraftTitle(latest.revision.title)
      setDraftContent(latest.revision.content)
      setConflictVersion(null)
      setMode({
        kind: 'edit',
        documentId: latest.document.id,
        expectedVersion: latest.document.currentVersion,
      })
      setNotice(`已載入最新版本 v${latest.document.currentVersion}。`)
    } catch {
      setError('無法重新載入最新版本，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  async function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const title = draftTitle.trim()
    if (!title) {
      setError('請輸入文件標題。')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const created = await send({
        op: 'documents',
        action: 'create',
        org,
        title,
        content: draftContent,
      })
      setDetailData({
        canEdit: true,
        document: created.document,
        revision: created.revision,
      })
      setNotice(`已建立文件（v${created.document.currentVersion}）。`)
      setPreview(false)
      setMode({ kind: 'view', documentId: created.document.id })
    } catch {
      setError('建立文件失敗，請確認標題、內容長度及組織擁有者權限。')
    } finally {
      setBusy(false)
    }
  }

  async function handleUpdateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || mode.kind !== 'edit') return
    const title = draftTitle.trim()
    if (!title) {
      setError('請輸入文件標題。')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const outcome = await send({
        op: 'documents',
        action: 'update',
        org,
        documentId: mode.documentId,
        expectedVersion: mode.expectedVersion,
        title,
        content: draftContent,
      })
      if (outcome.kind === 'conflict') {
        // Keep the user's unsaved title and content intact so no edits are lost.
        setConflictVersion(outcome.currentVersion)
        setError(
          `版本衝突：此文件已被更新至 v${outcome.currentVersion}（你目前編輯基準為 v${mode.expectedVersion}）。你的草稿已保留，請載入最新版本確認差異後再儲存。`,
        )
        return
      }
      setConflictVersion(null)
      setDetailData({
        canEdit: true,
        document: outcome.document,
        revision: outcome.revision,
      })
      setNotice(`已儲存新版本 v${outcome.document.currentVersion}。`)
      setPreview(false)
      setMode({ kind: 'view', documentId: outcome.document.id })
    } catch {
      setError('儲存文件失敗，請確認權限、內容格式及目前版本。')
    } finally {
      setBusy(false)
    }
  }

  function renderEditor(isCreate: boolean, expectedVersion?: number) {
    return (
      <form
        className="grid gap-4 rounded-xl border border-border bg-card/40 p-4"
        onSubmit={(event) =>
          void (isCreate ? handleCreateSubmit(event) : handleUpdateSubmit(event))
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="grid gap-0.5">
            <h2 className="text-base font-semibold">
              {isCreate ? '建立組織文件' : `編輯文件（基準版本 v${expectedVersion}）`}
            </h2>
            <p className="text-xs text-muted-foreground">
              支援 Markdown 語法；每次儲存皆會建立新的不可變歷史版本。
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={preview ? 'outline' : 'default'}
              disabled={busy}
              onClick={() => setPreview(false)}
            >
              編輯
            </Button>
            <Button
              type="button"
              size="sm"
              variant={preview ? 'default' : 'outline'}
              disabled={busy}
              onClick={() => setPreview(true)}
            >
              預覽
            </Button>
          </div>
        </div>

        {conflictVersion !== null && mode.kind === 'edit' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
            <span>偵測到版本衝突：最新版本為 v{conflictVersion}，目前草稿未被覆蓋。</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              className="border-destructive/40 text-foreground"
              onClick={() => void reloadLatestIntoEditor(mode.documentId)}
            >
              <Icon name="refresh-cw" className="size-3.5" />
              載入最新版本
            </Button>
          </div>
        )}

        <Label className="grid gap-1.5">
          <span>文件標題</span>
          <Input
            name="title"
            type="text"
            maxLength={200}
            required
            disabled={busy}
            value={draftTitle}
            onChange={(event) => setDraftTitle(event.target.value)}
            placeholder="例如：組織值班與交接規範"
            className="h-10"
          />
        </Label>

        <div className="grid gap-1.5">
          <Label htmlFor="document-content-editor">文件內容（Markdown）</Label>
          {preview ? (
            <div className="min-h-56 rounded-lg border border-border bg-background p-4">
              {draftContent.trim() ? (
                <MarkdownContent content={draftContent} />
              ) : (
                <p className="text-sm text-muted-foreground">尚未輸入內容。</p>
              )}
            </div>
          ) : (
            <Textarea
              id="document-content-editor"
              name="content"
              maxLength={100000}
              disabled={busy}
              value={draftContent}
              onChange={(event) => setDraftContent(event.target.value)}
              placeholder="# 標題&#10;&#10;在此輸入 Markdown 文件內容..."
              className="min-h-64 font-mono text-sm"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={busy || conflictVersion !== null}>
            {busy ? '儲存中…' : isCreate ? '建立文件' : '儲存新版本'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              if (mode.kind === 'edit') openView(mode.documentId)
              else openList()
            }}
          >
            取消
          </Button>
        </div>
      </form>
    )
  }

  return (
    <section className="grid min-w-0 gap-4">
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-border bg-muted/60 px-3.5 py-2.5 text-sm"
        >
          {notice}
        </p>
      )}

      {mode.kind === 'list' && (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="status" className="text-xs text-muted-foreground tabular-nums">
              {loading
                ? '載入文件中…'
                : listData
                  ? `共 ${listData.documents.length} 份文件`
                  : '無法取得文件資訊'}
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loading}
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                <Icon name="refresh-cw" className="size-3.5" />
                重新整理
              </Button>
              {listData?.canEdit && (
                <Button type="button" size="sm" onClick={openCreate}>
                  <Icon name="plus" className="size-3.5" />
                  建立文件
                </Button>
              )}
            </div>
          </div>

          {!loading && listData && listData.documents.length === 0 && !error && (
            <div className="rounded-xl border border-dashed border-border bg-card/30 px-5 py-8 text-center text-sm text-muted-foreground">
              此組織尚未建立任何文件。
            </div>
          )}

          {listData && listData.documents.length > 0 && (
            <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
              {listData.documents.map((doc, idx) => (
                <div key={doc.id}>
                  {idx > 0 && <Separator />}
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto w-full justify-between gap-3 rounded-none px-4 py-3 text-left font-normal hover:bg-muted/50"
                    onClick={() => {
                      setNotice('')
                      openView(doc.id)
                    }}
                  >
                    <div className="grid min-w-0 gap-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{doc.title}</span>
                        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground tabular-nums">
                          v{doc.currentVersion}
                        </span>
                      </div>
                      <span className="truncate text-xs text-muted-foreground">
                        {doc.updatedByLabel} 更新於 {formatRelativeAge(doc.updatedAt)}
                      </span>
                    </div>
                    <Icon name="chevron-right" className="size-4 text-muted-foreground/70" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {mode.kind === 'create' && renderEditor(true)}

      {mode.kind === 'edit' && renderEditor(false, mode.expectedVersion)}

      {mode.kind === 'view' && (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={openList}>
              <Icon name="arrow-left" className="size-4" />
              返回文件列表
            </Button>
            {detailData && (
              <div className="flex flex-wrap items-center gap-2">
                {detailData.revision.version !== detailData.document.currentVersion && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openView(detailData.document.id)}
                  >
                    檢視最新版本（v{detailData.document.currentVersion}）
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openHistory(detailData.document.id)}
                >
                  <Icon name="clock" className="size-3.5" />
                  歷史版本
                </Button>
                {detailData.canEdit &&
                  detailData.revision.version === detailData.document.currentVersion && (
                    <Button type="button" size="sm" onClick={() => openEdit(detailData)}>
                      編輯文件
                    </Button>
                  )}
              </div>
            )}
          </div>

          {loading && <p className="text-sm text-muted-foreground">載入文件中…</p>}

          {detailData && (
            <article className="grid gap-4 rounded-xl border border-border bg-card/40 p-5">
              {detailData.revision.version !== detailData.document.currentVersion && (
                <p
                  role="status"
                  className="rounded-lg border border-border bg-muted/60 px-3.5 py-2 text-xs text-muted-foreground tabular-nums"
                >
                  正在唯讀檢視歷史版本 v{detailData.revision.version}（目前最新版本為 v
                  {detailData.document.currentVersion}）。
                </p>
              )}
              <header className="grid gap-1.5 border-b border-border pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold tracking-tight">
                    {detailData.revision.title}
                  </h2>
                  <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                    v{detailData.revision.version}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {detailData.revision.authorLabel} ·{' '}
                  {new Date(detailData.revision.createdAt).toLocaleString('zh-TW')}
                </p>
              </header>
              {detailData.revision.content.trim() ? (
                <MarkdownContent content={detailData.revision.content} />
              ) : (
                <p className="text-sm text-muted-foreground">此版本尚未包含文字內容。</p>
              )}
            </article>
          )}
        </div>
      )}

      {mode.kind === 'history' && (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => openView(mode.documentId)}
            >
              <Icon name="arrow-left" className="size-4" />
              返回目前文件
            </Button>
            <p role="status" className="text-xs text-muted-foreground tabular-nums">
              {loading
                ? '載入歷史版本中…'
                : historyData
                  ? `${historyData.document.title} · 共 ${historyData.revisions.length} 個版本`
                  : '無法取得歷史版本'}
            </p>
          </div>

          {historyData && historyData.revisions.length > 0 && (
            <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
              {historyData.revisions.map((rev, idx) => (
                <div key={rev.version}>
                  {idx > 0 && <Separator />}
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto w-full justify-between gap-3 rounded-none px-4 py-3 text-left font-normal hover:bg-muted/50"
                    onClick={() => openView(rev.documentId, rev.version)}
                  >
                    <div className="grid min-w-0 gap-1">
                      <div className="flex items-center gap-2">
                        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs font-medium tabular-nums">
                          v{rev.version}
                        </span>
                        <span className="truncate text-sm font-medium">{rev.title}</span>
                        {rev.version === historyData.document.currentVersion && (
                          <span className="shrink-0 text-xs text-primary">目前版本</span>
                        )}
                      </div>
                      <span className="truncate text-xs text-muted-foreground tabular-nums">
                        {rev.authorLabel} · {new Date(rev.createdAt).toLocaleString('zh-TW')}
                      </span>
                    </div>
                    <Icon name="chevron-right" className="size-4 text-muted-foreground/70" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
