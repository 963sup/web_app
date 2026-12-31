import { Sheet, SheetContent, SheetTitle } from '@/interfaces/shadcn/sheet'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/interfaces/shadcn/table'
import { Fragment, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm, useStore } from '@tanstack/react-form'
import {
  createColumnHelper,
  createExpandedRowModel,
  createSortedRowModel,
  rowExpandingFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import { Button } from '@/interfaces/shadcn/button'
import { formatRelativeAge } from '@/interfaces/shadcn/format'
import { Icon } from '@/interfaces/shadcn/icon'
import { Input } from '@/interfaces/shadcn/input'
import { Label } from '@/interfaces/shadcn/label'
import { MarkdownContent } from '@/interfaces/shadcn/markdown'
import { Textarea } from '@/interfaces/shadcn/textarea'
import type {
  DocumentDetailViewDto,
  DocumentSummaryDto,
} from '../application/documents-workspace.dtos'
import type { documentsApi } from '../application/documents-api.dtos'
import type { Requests, Value } from '../../../shared/primitives/schema'

type Actions = typeof documentsApi.documents
type SubmitFn = {
  [K in keyof Actions]: (
    input: Extract<Requests<typeof documentsApi>, { action: K }>,
  ) => Promise<Value<Actions[K]['response']>>
}
type Source = { org: string; submit: SubmitFn }
type Reader = { kind: 'read'; id: string; version?: number; notice?: string }
type Panel = Reader | { kind: 'create' } | { kind: 'edit'; detail: DocumentDetailViewDto }
const features = tableFeatures({
  rowSortingFeature,
  rowExpandingFeature,
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
  sortedRowModel: createSortedRowModel(),
  expandedRowModel: createExpandedRowModel(),
})
const helper = createColumnHelper<typeof features, DocumentSummaryDto>()
const columns = helper.columns([
  helper.accessor('title', { header: '文件標題', sortFn: 'alphanumeric' }),
  helper.accessor('currentVersion', { header: '版本', sortFn: 'basic' }),
  helper.accessor('updatedAt', { header: '更新時間', sortFn: 'basic' }),
])
const empty: Array<DocumentSummaryDto> = []
const reads = { retry: false, gcTime: 0, refetchOnWindowFocus: false } as const
export function DocumentsPanel({ org, submit }: Source) {
  const [panel, open] = useState<Panel>()
  const list = useQuery({
    ...reads,
    queryKey: ['workspace', 'documents', org, 'list'],
    queryFn: () => submit.list({ op: 'documents', action: 'list', org }),
  })
  const data = list.data?.documents ?? empty
  const grid = useTable({
    features,
    columns,
    data,
    getRowId: (d) => d.id,
    getRowCanExpand: () => true,
    autoResetExpanded: false,
  })
  function read(id: string, version?: number) {
    open({ kind: 'read', id, ...(version === undefined ? {} : { version }) })
  }
  return (
    <section className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {list.isPending && <p role="status">載入文件中…</p>}
        {list.isError && <p role="alert">無法載入組織文件清單。</p>}
        {list.isSuccess && <p role="status">共 {data.length} 份文件</p>}
        <Button variant="outline" disabled={list.isFetching} onClick={() => void list.refetch()}>
          <Icon name="refresh-cw" />
          重新整理
        </Button>
        {list.isSuccess && list.data.canEdit && (
          <Button onClick={() => open({ kind: 'create' })}>建立文件</Button>
        )}
      </div>
      {list.isSuccess && (
        <Table>
          <TableHeader>
            {grid.getHeaderGroups().map((g) => (
              <TableRow key={g.id}>
                {g.headers.map((h) => (
                  <TableHead key={h.id}>
                    <Button variant="ghost" onClick={h.column.getToggleSortingHandler()}>
                      <grid.FlexRender header={h} /> ↕
                    </Button>
                  </TableHead>
                ))}
                <TableHead>操作</TableHead>
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {grid.getRowModel().rows.map((row) => (
              <Fragment key={row.id}>
                <TableRow>
                  <TableCell>
                    <Button
                      variant="link"
                      className="h-auto max-w-72 whitespace-normal break-all text-left"
                      onClick={() => read(row.id)}
                    >
                      {row.original.title}
                    </Button>
                  </TableCell>
                  <TableCell>v{row.original.currentVersion}</TableCell>
                  <TableCell>
                    {row.original.updatedByLabel} · {formatRelativeAge(row.original.updatedAt)}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="outline"
                      size="sm"
                      aria-expanded={row.getIsExpanded()}
                      onClick={row.getToggleExpandedHandler()}
                    >
                      歷史版本
                    </Button>
                  </TableCell>
                </TableRow>
                {row.getIsExpanded() && (
                  <TableRow>
                    <TableCell colSpan={4}>
                      <History org={org} submit={submit} id={row.id} read={read} />
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            ))}
            {!data.length && (
              <TableRow>
                <TableCell colSpan={4}>此組織尚未建立任何文件。</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      )}
      <Sheet
        open={!!panel}
        onOpenChange={(v, event) => {
          if (v) return
          if (panel?.kind === 'read') open(undefined)
          else event.cancel()
        }}
      >
        <SheetContent
          showCloseButton={panel?.kind === 'read'}
          className="overflow-y-auto p-5 data-[side=right]:w-full data-[side=right]:sm:max-w-3xl"
        >
          <SheetTitle>組織文件</SheetTitle>
          {panel?.kind === 'read' && (
            <ReaderPanel org={org} submit={submit} panel={panel} open={open} />
          )}
          {panel && panel.kind !== 'read' && (
            <Editor
              key={panel.kind === 'edit' ? panel.detail.document.currentVersion : 'create'}
              org={org}
              submit={submit}
              initial={panel.kind === 'edit' ? panel.detail : null}
              open={open}
            />
          )}
        </SheetContent>
      </Sheet>
    </section>
  )
}
type Open = (panel?: Panel) => void
function History({
  org,
  submit,
  id,
  read,
}: Source & { id: string; read: (id: string, version: number) => void }) {
  const history = useQuery({
    ...reads,
    queryKey: ['workspace', 'documents', org, 'history', id],
    queryFn: () => submit.revisions({ op: 'documents', action: 'revisions', org, documentId: id }),
  })
  if (history.isError)
    return (
      <p role="alert">
        無法載入歷史版本清單。<Button onClick={() => void history.refetch()}>重試</Button>
      </p>
    )
  if (!history.data) return <p>載入歷史版本中…</p>
  const { document, revisions } = history.data
  return (
    <div className="grid justify-items-start gap-2">
      <p>共 {revisions.length} 個版本</p>
      {revisions.map((r) => (
        <Button key={r.version} variant="ghost" onClick={() => read(r.documentId, r.version)}>
          v{r.version} · {r.title} · {r.authorLabel} ·{' '}
          {new Date(r.createdAt).toLocaleString('zh-TW')}{' '}
          {r.version === document.currentVersion && '目前版本'}
        </Button>
      ))}
    </div>
  )
}
function ReaderPanel({ org, submit, panel, open }: Source & { panel: Reader; open: Open }) {
  const { id, version } = panel
  const detail = useQuery({
    ...reads,
    queryKey: ['workspace', 'documents', org, 'view', id, version],
    queryFn: () =>
      version === undefined
        ? submit.view({ op: 'documents', action: 'view', org, documentId: id })
        : submit.revision({ op: 'documents', action: 'revision', org, documentId: id, version }),
  })
  if (detail.isError)
    return (
      <p role="alert">
        無法載入文件內容，請確認權限及版本是否存在。
        <Button onClick={() => void detail.refetch()}>重試</Button>
      </p>
    )
  if (!detail.data) return <p>載入文件中…</p>
  const detailData = detail.data
  const current = detailData.revision.version === detailData.document.currentVersion
  return (
    <>
      {panel.notice && <p role="status">{panel.notice}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => open()}>
          返回文件列表
        </Button>
        {!current && (
          <Button onClick={() => open({ kind: 'read', id })}>
            檢視最新版本（v{detailData.document.currentVersion}）
          </Button>
        )}
        {current && detailData.canEdit && (
          <Button onClick={() => open({ kind: 'edit', detail: detailData })}>編輯文件</Button>
        )}
      </div>
      <article className="grid gap-4 rounded-xl border border-border bg-card/40 p-5">
        {!current && (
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
            <h2 className="text-lg font-semibold tracking-tight">{detailData.revision.title}</h2>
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
    </>
  )
}
function Editor({
  org,
  submit,
  initial,
  open,
}: Source & { initial: DocumentDetailViewDto | null; open: Open }) {
  const client = useQueryClient()
  const [preview, setPreview] = useState(false)
  const [conflict, setConflict] = useState<number>()
  const [error, fail] = useState('')
  const form = useForm({
    defaultValues: {
      title: initial?.revision.title ?? '',
      content: initial?.revision.content ?? '',
    },
    onSubmit: async ({ value }) => {
      const title = value.title.trim()
      if (!title) {
        fail('請輸入文件標題。')
        return
      }
      fail('')
      const base = { org, op: 'documents' as const, title, content: value.content }
      try {
        const result = initial
          ? await submit.update({
              ...base,
              action: 'update',
              documentId: initial.document.id,
              expectedVersion: initial.document.currentVersion,
            })
          : await submit.create({ ...base, action: 'create' })
        if (!('document' in result)) {
          setConflict(result.currentVersion)
          return
        }
        await client.invalidateQueries({ queryKey: ['workspace', 'documents', org] })
        open({
          kind: 'read',
          id: result.document.id,
          notice: initial
            ? '已儲存新版本 v' + result.document.currentVersion + '。'
            : '已建立文件（v1）。',
        })
      } catch {
        fail('儲存文件失敗，請確認權限、內容格式及目前版本。')
      }
    },
  })
  const reload = useMutation({
    retry: false,
    mutationFn: (documentId: string) =>
      submit.view({ op: 'documents', action: 'view', org, documentId }),
    onSuccess: (latest) => {
      if (!latest.canEdit) {
        fail('已無編輯權限。')
        return
      }
      open({ kind: 'edit', detail: latest })
    },
  })
  const busy = useStore(form.store, (s) => s.isSubmitting) || reload.isPending
  const value = useStore(form.store, (s) => s.values)
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!busy && !conflict) void form.handleSubmit()
      }}
    >
      <h2>
        {initial ? '編輯文件（基準版本 v' + initial.document.currentVersion + '）' : '建立組織文件'}
      </h2>
      <p className="text-xs text-muted-foreground">支援 Markdown，每次儲存都會建立新版本。</p>
      {error && <p role="alert">{error}</p>}
      {reload.isError && <p role="alert">無法重新載入最新版本，請稍後再試。</p>}
      {conflict && initial && (
        <div role="alert">
          版本衝突：最新版本為 v{conflict}，已保留草稿。載入最新版本會取代草稿。
          <Button type="button" disabled={busy} onClick={() => reload.mutate(initial.document.id)}>
            載入最新版本
          </Button>
        </div>
      )}
      <Label>
        文件標題
        <Input
          name="title"
          required
          maxLength={200}
          disabled={busy}
          value={value.title}
          onChange={(e) => form.setFieldValue('title', e.target.value)}
        />
      </Label>
      <Button
        type="button"
        variant="outline"
        aria-pressed={preview}
        onClick={() => setPreview(!preview)}
      >
        {preview ? '繼續編輯' : '預覽'}
      </Button>
      {preview ? (
        <MarkdownContent content={value.content} />
      ) : (
        <Label className="grid">
          文件內容（Markdown）
          <Textarea
            name="content"
            className="min-h-64 font-mono"
            maxLength={100000}
            disabled={busy}
            value={value.content}
            onChange={(e) => form.setFieldValue('content', e.target.value)}
          />
        </Label>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || !!conflict}>
          {initial ? '儲存新版本' : '建立文件'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={() => open(initial ? { kind: 'read', id: initial.document.id } : undefined)}
        >
          取消
        </Button>
      </div>
    </form>
  )
}
