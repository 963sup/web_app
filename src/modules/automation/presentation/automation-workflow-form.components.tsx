import type { Selection, Submission, WorkflowControls } from './automation-controls.components'
import { cardClass } from './automation-controls.components'
import { useQuery } from '@tanstack/react-query'
import type { ActionsView, Flow, Person } from '../application/automation-workspace.dtos'
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Button } from '@/interfaces/shadcn/button'
import { Input, submitForm } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'

const TEMPLATE_TITLE = '異常自動建立 Issue'
const approvalLabels: Record<Flow['approvalStatus'], string> = {
  none: '未批准自動寫入',
  active: '已批准自動寫入',
  needs_reapproval: '儲存庫已轉移，需重新批准',
  blocked: '批准者目前無權執行',
}

export function WorkflowForm({
  data,
  owner,
  repo,
  editing,
  busy,
  link,
  send,
  setSubmission,
  submit,
}: WorkflowControls & {
  data: ActionsView
  editing?: Flow
  setSubmission: (state: Submission) => void
}) {
  const [name, setName] = useState(editing?.name ?? TEMPLATE_TITLE)
  const [milestone, setMilestone] = useState(editing?.milestone ?? '')
  const [selected, select] = useState(editing?.labels ?? [])
  const [closed, setClosed] = useState(editing?.closed ?? false)
  const [people, setPeople] = useState<Array<Person>>(editing?.people ?? [])
  const [term, setTerm] = useState('')
  const [candidate, setCandidate] = useState<Person | null>(null)

  async function findPerson() {
    setSubmission('pending')
    setCandidate(null)
    try {
      const result = await send({ action: 'candidate', term })
      if (result.person) {
        setCandidate(result.person)
        setSubmission('idle')
      } else setSubmission({ error: result.error ?? '找不到合資格的使用者' })
    } catch {
      setSubmission({ error: '查詢失敗，請重試' })
    }
  }

  return (
    <form
      className={cardClass}
      onSubmit={submitForm(() => {
        void submit({
          ...(editing
            ? { action: 'edit' as const, id: editing.id, generation: editing.generation }
            : { action: 'create' as const }),
          name,
          milestone,
          selected,
          closed,
          assignees: people.map((person) => person.id),
        })
      })}
    >
      <h2 className="font-semibold">
        {editing ? '編輯流程' : '設定流程'} · {owner}/{repo}
      </h2>
      <label className="block">
        名稱
        <Input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="block">
        目標里程碑
        <NativeSelect required value={milestone} onChange={(e) => setMilestone(e.target.value)}>
          <NativeSelectOption value="">選取里程碑</NativeSelectOption>
          {data.milestones.map((item) => (
            <NativeSelectOption key={item.id} value={item.id}>
              #{item.number} {item.title}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
      {!data.milestones.length && (
        <p className="text-sm text-muted-foreground">
          目前尚無里程碑，請先前往{' '}
          <Link
            className="text-primary underline"
            to="/$owner/$repo/milestones"
            params={{ owner, repo }}
          >
            里程碑管理
          </Link>{' '}
          建立。
        </p>
      )}
      <fieldset className="space-y-2">
        <legend>觸發條件</legend>
        <p className="text-sm text-muted-foreground">手動執行（預設啟用）</p>
        <Button
          variant={closed ? 'default' : 'outline'}
          aria-pressed={closed}
          onClick={() => setClosed(!closed)}
        >
          里程碑關閉時自動執行
        </Button>
        {closed && (
          <p className="text-sm text-muted-foreground">
            儲存後須另行批准此版本，關閉指定里程碑時才會自動建立追蹤單。
          </p>
        )}
      </fieldset>
      <fieldset className="space-y-2">
        <legend>預定負責人 · {people.length}/10</legend>
        {people.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {people.map((person) => (
              <Button
                key={person.id}
                variant="outline"
                onClick={() => setPeople(people.filter((item) => item.id !== person.id))}
              >
                {person.label} ×
              </Button>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <Input
            aria-label="搜尋負責人"
            placeholder="輸入 @handle 或帳號 ID"
            disabled={busy}
            value={term}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void findPerson()
              }
            }}
            onChange={(e) => {
              setTerm(e.target.value)
              setCandidate(null)
            }}
          />
          <Button
            variant="outline"
            disabled={busy || !term.trim() || people.length >= 10}
            onClick={() => void findPerson()}
          >
            搜尋
          </Button>
        </div>
        {candidate && (
          <Button
            disabled={people.some((person) => person.id === candidate.id) || people.length >= 10}
            onClick={() => {
              setPeople([...people, candidate])
              setTerm('')
              setCandidate(null)
            }}
          >
            加入 {candidate.label}
          </Button>
        )}
      </fieldset>
      <fieldset className="flex flex-wrap gap-2">
        <legend>標籤（選填，最多 10 個）</legend>
        {[...new Set([...data.labels, ...selected])].map((label) => (
          <Button
            variant={selected.includes(label) ? 'default' : 'outline'}
            aria-pressed={selected.includes(label)}
            key={label}
            onClick={() =>
              select(
                selected.includes(label)
                  ? selected.filter((item) => item !== label)
                  : [...selected, label],
              )
            }
          >
            {label}
          </Button>
        ))}
        {!data.labels.length && (
          <p className="text-sm text-muted-foreground">
            尚無標籤，可至{' '}
            <Link
              className="text-primary underline"
              to="/$owner/$repo/labels"
              params={{ owner, repo }}
            >
              標籤管理
            </Link>{' '}
            新增。
          </p>
        )}
      </fieldset>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || !name.trim() || !milestone || selected.length > 10}>
          儲存
        </Button>
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link {...link({ flow: editing?.id })} />}
        >
          取消
        </Button>
      </div>
    </form>
  )
}

export function WorkflowDetail({
  flow,
  owner,
  repo,
  canWrite,
  mode,
  busy,
  preview,
  request,
  setPreview,
  setRequest,
  link,
  send,
  submit,
  dispatch,
}: WorkflowControls & {
  flow: Flow
  canWrite: boolean
  mode: Selection['mode']
  preview: boolean
  request: string
  setPreview: (value: boolean) => void
  setRequest: (value: string) => void
  dispatch: (target: Pick<Flow, 'id' | 'revision'>, read: boolean, key: string) => void
}) {
  const [showHistory, toggle] = useState(false)
  const revisions = useQuery({
    queryKey: ['workspace', 'workflow-revisions', owner, repo, flow.id, flow.revision],
    enabled: showHistory,
    queryFn: async () => {
      const answer = await send({ action: 'revisions', id: flow.id })
      if (answer.error || !answer.revisions) throw Error(answer.error ?? '無法讀取版本歷史')
      return answer.revisions
    },
  })
  const approvalText =
    flow.approvalStatus === 'active' || flow.approvalStatus === 'blocked'
      ? approvalLabels[flow.approvalStatus] + (flow.approver ? ' · ' + flow.approver : '')
      : approvalLabels[flow.approvalStatus]

  return (
    <section className={cardClass}>
      <h2 className="font-bold">
        {flow.name} · v{flow.revision}
      </h2>
      <p className="text-sm">
        {owner}/{repo} ·{' '}
        <Link
          className="text-primary underline"
          to="/$owner/$repo/milestones"
          params={{ owner, repo }}
        >
          {flow.target}
        </Link>
        {flow.labels.length ? ' · ' + flow.labels.join('、') : ''}
      </p>
      <p className="text-sm">觸發條件 · 手動{flow.closed ? '、里程碑關閉自動觸發' : ''}</p>
      <p className="break-all text-sm">
        預定負責人 · {flow.people.map((person) => person.label).join('、') || '未指定'}
      </p>
      {flow.closed && (
        <div className="space-y-2">
          <p className="text-sm">{approvalText}</p>
          {flow.approvalAction && (
            <Button
              disabled={busy}
              variant="outline"
              onClick={() =>
                flow.approvalAction &&
                void submit({
                  action: flow.approvalAction,
                  id: flow.id,
                  generation: flow.generation,
                })
              }
            >
              {flow.approvalAction === 'revoke' ? '撤銷自動寫入' : '批准自動建單與指派'}
            </Button>
          )}
        </div>
      )}
      {canWrite &&
        (mode === 'dispatch' && flow.canRun ? (
          <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
            <h3 className="font-semibold">執行流程</h3>
            <label className="block text-sm">
              執行模式
              <NativeSelect
                disabled={busy}
                value={preview ? 'preview' : 'live'}
                onChange={(e) => {
                  setPreview(e.target.value === 'preview')
                  setRequest('')
                }}
              >
                <NativeSelectOption value="preview">預覽（僅檢查，不建單）</NativeSelectOption>
                <NativeSelectOption value="live">正式執行（有未結工作時建單）</NativeSelectOption>
              </NativeSelect>
            </label>
            {!preview && (
              <p className="text-sm text-muted-foreground">
                確認在 {owner}/{repo} 為 {flow.target} 建立最多一張追蹤
                Issue，附上未結數量及來源連結。原工作維持不變。
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button disabled={busy} onClick={() => dispatch(flow, preview, request)}>
                {preview ? '開始預覽' : '確認正式執行'}
              </Button>
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link {...link({ flow: flow.id })} />}
              >
                取消
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {flow.canRun && (
              <Button
                nativeButton={false}
                render={<Link {...link({ mode: 'dispatch', flow: flow.id })} />}
              >
                執行流程
              </Button>
            )}
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link {...link({ mode: 'edit', flow: flow.id })} />}
            >
              編輯
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                flow.nextEnabled !== null &&
                void submit({
                  action: 'toggle',
                  id: flow.id,
                  generation: flow.generation,
                  active: flow.nextEnabled,
                })
              }
            >
              {flow.enabled ? '停用流程' : '啟用流程'}
            </Button>
          </div>
        ))}
      {(!canWrite || mode !== 'dispatch' || !flow.canRun) && (
        <Button variant="outline" aria-expanded={showHistory} onClick={() => toggle(!showHistory)}>
          {showHistory ? '收合版本歷史' : '版本歷史'}
        </Button>
      )}
      {showHistory && revisions.isFetching && <p role="status">讀取中…</p>}
      {showHistory && revisions.isError && (
        <p role="alert">
          {revisions.error.message}
          <Button onClick={() => void revisions.refetch()}>重試</Button>
        </p>
      )}
      {showHistory &&
        revisions.data &&
        (revisions.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">尚無歷史版本紀錄。</p>
        ) : (
          <ol className="divide-y rounded-lg border text-sm">
            {revisions.data.map((item) => (
              <li key={item.revision} className="space-y-1 p-3">
                <p className="font-medium">
                  v{item.revision} · {item.name}
                </p>
                <p className="text-muted-foreground">
                  {item.target} · 手動{item.closed ? '、里程碑關閉自動觸發' : ''}
                  {item.labels.length ? ' · ' + item.labels.join('、') : ''}
                </p>
                {item.people.length > 0 && (
                  <p className="text-muted-foreground">
                    負責人：{item.people.map((person) => person.label).join('、')}
                  </p>
                )}
              </li>
            ))}
          </ol>
        ))}
    </section>
  )
}
