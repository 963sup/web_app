import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import type { InputHTMLAttributes, ReactNode } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Input, formValue } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption, selectOption } from '@/interfaces/shadcn/native-select'

import { calculateGrid } from '../../../shared/kernel/job-code'
import type {
  PayCommand,
  CompensationViewProjection as View,
} from '../application/compensation-api.dtos'

type Grid = {
  family: string
  code: string
  render: (cell?: (id: string) => ReactNode, editor?: ReactNode) => ReactNode
}
type PayProps = {
  canAdmin: boolean
  organizationId: string
  loadView: () => Promise<View>
  submitAction: (payload: PayCommand) => Promise<unknown>
  grid?: Grid
}
export function CompensationPanel(props: PayProps) {
  if (!props.canAdmin) return <p role="alert">沒有查看薪酬的權限。</p>
  return <PayView {...props} />
}
function PayView(props: PayProps) {
  const { organizationId, loadView } = props
  const key = ['workspace', 'workforce', organizationId]
  const {
    data: view,
    isError,
    refetch,
  } = useQuery({
    queryKey: key,
    queryFn: loadView,
    refetchOnMount: 'always',
  })
  if (isError)
    return (
      <>
        <div role="alert">
          無法讀取薪酬。<Button onClick={() => void refetch()}>重試</Button>
        </div>
        {props.grid?.render()}
      </>
    )
  if (!view) return <p>載入中…</p>

  return <SalaryMatrix {...props} view={view} />
}
function PersonalPay({ view }: { view: View }) {
  const [user, select] = useState('')
  const current = view.pay?.find((v) => v.accountId === user)
  return (
    <section className="grid gap-3">
      <h2>個人薪酬 · 每小時 Contribution</h2>
      <NativeSelect aria-label="成員" value={user} onChange={(e) => select(e.target.value)}>
        <NativeSelectOption value="">選擇成員</NativeSelectOption>
        {view.members.map((m) => selectOption(m.id, m.label))}
      </NativeSelect>
      {user &&
        (current ? (
          <p>
            {view.members.find((m) => m.id === user)?.job?.title} ·{' '}
            {[current.jobCode, ...(current.secondary ?? [])].join(' + ')} ·{' '}
            {current.rate || '尚未核定'}
          </p>
        ) : (
          <p>無有效任職</p>
        ))}
      <p>時薪由核准政策和任職代碼決定。調任請至目標團隊的成員名單。薪資政策需另行審核。</p>
    </section>
  )
}
function SalaryMatrix({ grid, view, organizationId, submitAction }: PayProps & { view: View }) {
  const client = useQueryClient()
  const [message, notify] = useState('')
  const mutation = useMutation({
    mutationFn: submitAction,
    onSettled: async () => {
      await Promise.all([
        ...['approvalQueue', 'home', 'inbox'].map((k) =>
          client.invalidateQueries({ queryKey: ['workspace', k] }),
        ),
        client.invalidateQueries({ queryKey: ['workspace', 'workforce', organizationId] }),
        client.invalidateQueries({ queryKey: ['workspace', 'positions', organizationId] }),
      ])
    },
  })
  const busy = mutation.isPending
  async function submit(payload: PayCommand) {
    notify('')
    try {
      await mutation.mutateAsync(payload)
      notify(
        payload.action === 'proposePolicy' ? '薪資政策已送審，待其他審批人核准。' : '審核完成。',
      )
      return true
    } catch {
      notify('未能確認操作。請檢查權限、任職、職務代碼、費率與版本。')
      return false
    }
  }
  const catalog = view.catalog ?? [],
    policy = view.policy,
    review = view.pay ?? []
  const bases = catalog.filter((v) => v.active && !v.maxGrade)
  const labels = new Map(view.members.map((m) => [m.id, m.label]))
  return (
    <section className="grid min-w-0 gap-4">
      {!grid ? (
        <PersonalPay view={view} />
      ) : view.canPropose !== false ? (
        <PolicyForm
          key={policy?.id ?? 'initial'}
          grid={grid}
          bases={bases}
          org={organizationId}
          {...{ policy, busy, submit }}
        />
      ) : (
        grid.render()
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      {grid && !!view.pendingPolicies?.length && (
        <Link
          className="text-primary underline"
          to="/$owner"
          params={{ owner: organizationId }}
          search={{ section: 'compensation' }}
        >
          前往薪酬審核政策
        </Link>
      )}
      {!grid &&
        view.pendingPolicies?.map((v) => {
          const changes = review.map((r) => ({
            ...r,
            next:
              (v.rates.find((t) => t.jobCode === r.jobCode)?.rate ?? 0) +
              (r.secondary ?? []).reduce(
                (sum, code) => sum + (v.rates.find((t) => t.jobCode === code)?.allowance ?? 0),
                0,
              ),
          }))
          const cuts = changes.some((r) => r.next < r.rate)
          const stale =
            bases.length !== v.bases.length ||
            bases.some((b) => !v.bases.some((row) => row.family === b.code)) ||
            v.previous !== (policy?.id ?? '') ||
            changes.some((r) => !r.next)
          return (
            <form
              key={v.id + JSON.stringify(review)}
              className="grid gap-2 rounded-lg border p-4"
              onSubmit={(e) => {
                e.preventDefault()
                const decision = e.nativeEvent.submitter?.getAttribute('value')
                if (decision !== 'approve' && decision !== 'reject') return
                const approve = decision === 'approve'
                const consent = formValue(e.currentTarget, 'consent')
                const reason = formValue(e.currentTarget, 'reason')
                if (approve && cuts && !consent) {
                  notify('請填寫降薪同意紀錄編號。')
                  return
                }
                void submit({
                  action: 'decidePolicy',
                  organizationId,
                  id: v.id,
                  status: approve ? 'approved' : 'rejected',
                  reason,
                  review: [...review],
                  consent,
                })
              }}
            >
              <strong>待審核 · {v.requestedBy}</strong>
              <p>
                {v.bases
                  .map(
                    (b) =>
                      `${b.family} ${b.base} · 職位 +${b.positionBps / 100}% · 職等 +${b.gradeBps / 100}% · ${b.allowSecondary ? '兼任 ' + (b.secondaryBps ?? 0) / 100 + '%' : '不可兼任'}`,
                  )
                  .join('、')}
              </p>
              <details>
                <summary className="cursor-pointer">檢視提案費率與公式</summary>
                {v.bases.flatMap((b) =>
                  (b.overrides ?? []).map((o) => (
                    <p key={o.code} className="font-mono">
                      {o.code} · {o.formula}
                    </p>
                  )),
                )}
                {v.rates.map((r) => (
                  <p key={r.jobCode}>
                    {r.jobCode} · {r.rate}
                  </p>
                ))}
              </details>
              {changes.map((r) => (
                <p key={r.accountId}>
                  {labels.get(r.accountId)} · {[r.jobCode, ...(r.secondary ?? [])].join(' + ')} ·{' '}
                  {r.rate || '未核定'} → {r.next}（差額 {r.next - r.rate}）
                </p>
              ))}
              {stale ? (
                <p>基準已變動，請駁回後重新提案。</p>
              ) : (
                cuts && (
                  <label>
                    此案包含降薪。請確認所有受影響成員的必要同意。
                    <Input name="consent" placeholder="同意紀錄編號" />
                  </label>
                )
              )}
              <Input name="reason" required aria-label="審核理由" placeholder="審核理由" />
              <Button value="approve" type="submit" disabled={busy || stale}>
                確認並立即生效
              </Button>
              <Button type="submit" variant="outline" value="reject" disabled={busy}>
                駁回
              </Button>
            </form>
          )
        })}
    </section>
  )
}
type Draft = {
  enabled: Record<string, boolean>
  bps: Record<string, number>
  position: Record<string, string>
  grade: Record<string, string>
  amounts: Record<string, string>
  formulas: Record<string, string>
}
function PolicyForm({
  org,
  bases,
  policy,
  busy,
  submit,
  grid,
}: {
  org: string
  bases: NonNullable<View['catalog']>
  policy: View['policy']
  busy: boolean
  submit: (action: PayCommand) => Promise<boolean>
  grid: Grid
}) {
  const { family, code } = grid
  function initial(): Draft {
    const values: Draft = {
      enabled: {},
      bps: {},
      position: {},
      grade: {},
      amounts: {},
      formulas: {},
    }
    const byFamily = new Map(policy?.bases.map((b) => [b.family, b]))
    for (const { code: id } of bases) {
      const b = byFamily.get(id)
      const defaults = new Map([
        ['CON', 2000],
        ['HSE', 2000],
        ['SUP', 3000],
        ['ADM', 1000],
        ['QAC', 2000],
      ])
      values.enabled[id] = b?.allowSecondary ?? (!b && defaults.has(id))
      values.bps[id] = b?.secondaryBps ?? defaults.get(id) ?? 0
      values.position[id] = String((b?.positionBps ?? 2500) / 100)
      values.grade[id] = String((b?.gradeBps ?? 500) / 100)
      values.amounts[id] = String(b?.base ?? '')
    }
    for (const b of byFamily.values())
      for (const o of b.overrides ?? []) values.formulas[o.code] = o.formula
    return values
  }
  const [sent, setSent] = useState('')
  const beforeEdit = useRef('')
  const [draft, set] = useState(initial)
  const { formulas, amounts } = draft
  const original = initial()
  const dirty =
    bases.some(
      (b) =>
        draft.enabled[b.code] !== original.enabled[b.code] ||
        draft.bps[b.code] !== original.bps[b.code],
    ) ||
    bases.some((b) => draft.position[b.code] !== original.position[b.code]) ||
    bases.some((b) => draft.grade[b.code] !== original.grade[b.code]) ||
    bases.some((b) => (amounts[b.code] ?? '') !== original.amounts[b.code]) ||
    [...Object.keys(formulas), ...Object.keys(original.formulas)].some(
      (k) => (formulas[k] ?? '') !== (original.formulas[k] ?? ''),
    )
  const rows = bases.map(({ code: id }) => {
    const overrides = Object.entries(formulas)
      .filter(([key, v]) => key.slice(0, -2) === id && v.trim())
      .map(([key, formula]) => ({ code: key, formula: formula.trim().toUpperCase() }))
    return {
      family: id,
      allowSecondary: draft.enabled[id],
      secondaryBps: draft.bps[id],
      positionBps: Math.round(Number(draft.position[id]) * 100),
      gradeBps: Math.round(Number(draft.grade[id]) * 100),
      base: Number(amounts[id]),
      ...(overrides.length ? { overrides } : {}),
    }
  })
  const draftId = JSON.stringify(rows)
  let issue = ''
  let preview: ((id: string) => number) | undefined
  for (const row of rows) {
    try {
      if (
        ![draft.position[row.family] ?? '', draft.grade[row.family] ?? ''].every((v) =>
          /^\d+(\.\d{1,2})?$/.test(v),
        )
      )
        throw Error('增幅最多兩位小數')
      const read = calculateGrid(row.family, row.base, row.positionBps, row.gradeBps, row.overrides)
      if (row.family === family) preview = read
    } catch (e) {
      issue ||= row.family + ' · ' + (e instanceof Error ? e.message : '公式錯誤')
    }
  }
  const active = policy?.rates.find((r) => r.jobCode === code)?.rate
  const factor = (percent: string, index: number) =>
    `(1 + ${percent}%)^${Number(code.at(index)) - 1}`
  const formulaInput: InputHTMLAttributes<HTMLInputElement> = {
    placeholder: `=BASE × ${factor(draft.position[family], -2)} × ${factor(draft.grade[family], -1)}`,
    maxLength: 120,
    onFocus: (e) => {
      beforeEdit.current = e.target.value
    },
    onChange: (e) => change(e.target.value),
    onKeyDown: (e) => {
      if (e.nativeEvent.isComposing) return
      if (e.key === 'Escape') change(beforeEdit.current)
      if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
    },
  }
  function change(value: string) {
    set({ ...draft, formulas: { ...formulas, [code]: value } })
  }
  return (
    <>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="grid gap-1">
          可兼任
          <NativeSelect
            aria-label="可兼任"
            value={draft.enabled[family] ? 'yes' : 'no'}
            onChange={(e) =>
              set({ ...draft, enabled: { ...draft.enabled, [family]: e.target.value === 'yes' } })
            }
          >
            {selectOption('yes', '可')}
            {selectOption('no', '不可')}
          </NativeSelect>
        </label>
        <label className="grid gap-1">
          兼任係數
          <NativeSelect
            aria-label="兼任係數"
            disabled={!draft.enabled[family]}
            value={String(draft.bps[family])}
            onChange={(e) =>
              set({ ...draft, bps: { ...draft.bps, [family]: Number(e.target.value) } })
            }
          >
            {Array.from({ length: 21 }, (_, i) => selectOption(String(i * 500), i * 5 + '%'))}
          </NativeSelect>
        </label>
        <label className="grid gap-1">
          {family} 基薪
          <Input
            className="w-32"
            type="number"
            min={1}
            placeholder="每小時"
            value={amounts[family] ?? ''}
            onChange={(e) => set({ ...draft, amounts: { ...amounts, [family]: e.target.value } })}
          />
        </label>
        {(['position', 'grade'] as const).map((k) => (
          <label className="grid gap-1" key={k}>
            {k === 'position' ? '職位' : '職等'}增幅 (%)
            <Input
              className="w-24"
              type="number"
              min={0}
              step="0.01"
              value={draft[k][family] ?? ''}
              onChange={(e) => set({ ...draft, [k]: { ...draft[k], [family]: e.target.value } })}
            />
          </label>
        ))}
        <span className="text-muted-foreground">增幅只套用此團隊 · Contribution／小時</span>
      </div>
      <div className="flex min-w-0 items-center gap-2 rounded-lg border bg-muted/30 p-1.5">
        <span className="px-2 font-mono text-sm font-semibold">{code}</span>
        <span className="font-serif italic text-muted-foreground">ƒx</span>
        <Input
          key={code}
          aria-label={code + ' 公式'}
          className="min-w-0 flex-1 bg-background font-mono"
          value={formulas[code] ?? ''}
          {...formulaInput}
        />
        <Button size="sm" variant="ghost" disabled={!formulas[code]} onClick={() => change('')}>
          還原
        </Button>
      </div>
      <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
        <span>雙擊或再點選一次即可編輯。輸入金額或公式，例如 =BASE * 1.05。</span>
        <span>
          {code} 生效 {active?.toLocaleString('en-US') ?? '未核定'} · 預覽{' '}
          {preview?.(code).toLocaleString('en-US') ?? '—'}
        </span>
      </div>
      <div className="text-xs">
        {' '}
        {issue ? (
          <span role="alert" className="text-destructive">
            {issue}
          </span>
        ) : (
          <span className="text-muted-foreground">
            {dirty ? '草稿預覽 · 另一位 Owner 核准後生效' : '目前生效費率'}
          </span>
        )}
      </div>
      {grid.render(
        (id) => (
          <span className={formulas[id] ? 'font-semibold text-blue-600 dark:text-blue-400' : ''}>
            {formulas[id] ? 'ƒ ' : ''}
            {preview?.(id).toLocaleString('en-US') ?? '—'}
          </span>
        ),
        <Input
          aria-label={code + ' 行內公式'}
          key={code}
          autoFocus
          className="h-11 rounded-none font-mono text-xs"
          defaultValue={formulas[code] ?? ''}
          {...formulaInput}
        />,
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button
          className="ml-auto"
          variant="ghost"
          disabled={busy || !dirty}
          onClick={() => set(initial())}
        >
          捨棄草稿
        </Button>
        <Button
          disabled={busy || !!issue || !dirty || sent === draftId}
          onClick={() =>
            void submit({
              action: 'proposePolicy',
              organizationId: org,
              previous: policy?.id ?? '',

              bases: rows,
            }).then((ok) => {
              if (ok) setSent(draftId)
            })
          }
        >
          {sent === draftId ? '已送審' : '提出薪資政策'}
        </Button>
      </div>
    </>
  )
}
