import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/interfaces/shadcn/sheet'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { useForm } from '@tanstack/react-form'
import { availablePositions } from '../../../shared/kernel/job-code'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/interfaces/shadcn/table'
import type {
  PayCommand,
  CompensationViewProjection as View,
} from '../application/compensation-api.dtos'

type PayProps = { canAdmin: boolean; organizationId: string; loadView: () => Promise<View> } & (
  | { mode: 'personal' }
  | { mode: 'matrix'; submitAction: (payload: PayCommand) => Promise<unknown> }
)
export function CompensationPanel(props: PayProps) {
  if (!props.canAdmin) return <p role="alert">僅組織管理員可查看薪酬。</p>
  if (props.mode === 'personal') return <PayView {...props} />
  return (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" />}>薪資矩陣</SheetTrigger>
      <SheetContent className="overflow-y-auto p-5 data-[side=right]:w-full data-[side=right]:sm:max-w-3xl">
        <SheetTitle>薪資矩陣</SheetTitle>
        <PayView {...props} />
      </SheetContent>
    </Sheet>
  )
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
    gcTime: 0,
    retry: false,
  })
  if (isError)
    return (
      <div role="alert">
        無法讀取薪酬。<Button onClick={() => void refetch()}>重試</Button>
      </div>
    )
  if (!view) return <p>載入中…</p>

  return props.mode === 'matrix' ? (
    <SalaryMatrix view={view} organizationId={organizationId} submitAction={props.submitAction} />
  ) : (
    <PersonalPay view={view} />
  )
}
function PersonalPay({ view }: { view: View }) {
  const [user, select] = useState('')
  const current = view.pay?.find((v) => v.accountId === user)
  return (
    <section className="grid gap-3">
      <h2>個人薪酬 · 每小時 Contribution</h2>
      <NativeSelect aria-label="成員" value={user} onChange={(e) => select(e.target.value)}>
        <NativeSelectOption value="">選擇成員</NativeSelectOption>
        {view.members.map((m) => (
          <NativeSelectOption key={m.id} value={m.id}>
            {m.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {user &&
        (current ? (
          <p>
            {view.members.find((m) => m.id === user)?.job?.title} · {current.jobCode} ·{' '}
            {current.rate || '尚未核定'}
          </p>
        ) : (
          <p>無有效任職</p>
        ))}
      <p>時薪由核准政策和任職代碼決定。請至編制調職或審核政策。</p>
    </section>
  )
}
function SalaryMatrix({
  view,
  organizationId,
  submitAction,
}: {
  view: View
  organizationId: string
  submitAction: (payload: PayCommand) => Promise<unknown>
}) {
  const client = useQueryClient()
  const key = ['workspace', 'workforce', organizationId]
  const [family, filter] = useState('')
  const [message, notify] = useState('')
  const mutation = useMutation({
    mutationFn: submitAction,
    retry: false,
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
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
        payload.action === 'proposePolicy' ? '薪資政策已送審，待另一位 Owner 核准。' : '審核完成。',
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
  const roles = availablePositions(catalog, family)
  const levels = Array.from(
    { length: Math.max(0, ...roles.map((v) => v.maxGrade)) },
    (_, i) => i + 1,
  )
  const bases = catalog.filter((v) => v.active && !v.maxGrade)
  const labels = new Map(view.members.map((m) => [m.id, m.label]))
  return (
    <section className="grid min-w-0 gap-4">
      <h2>薪資政策 · 每小時 Contribution</h2>
      <p>
        職系基薪 × (1 + 職位增幅)<sup>職位 − 1</sup> × (1 + 職等增幅)<sup>職等 − 1</sup>
        。最後四捨五入，升職後時薪可能降低。
      </p>
      {bases.length ? (
        <PolicyForm
          key={JSON.stringify([policy?.id, bases.map((b) => b.code)])}
          bases={bases}
          org={organizationId}
          policy={policy}
          busy={busy}
          submit={submit}
        />
      ) : (
        <p>請先建立職系。</p>
      )}
      {message && <p role="status">{message}</p>}
      <h3>生效時薪</h3>
      {policy ? (
        <>
          <p>
            職位增幅 {policy.positionBps / 100}% · 職等增幅 {policy.gradeBps / 100}%
          </p>
          <NativeSelect
            aria-label="篩選職系"
            value={family}
            onChange={(e) => filter(e.target.value)}
          >
            <NativeSelectOption value="">全部職系</NativeSelectOption>
            {bases.map((b) => (
              <NativeSelectOption key={b.code} value={b.code}>
                {b.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>職位</TableHead>
                {levels.map((n) => (
                  <TableHead key={n}>{n} 等</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.map((r) => (
                <TableRow key={r.code}>
                  <TableCell>
                    {r.code} · {r.name}
                  </TableCell>
                  {levels.map((n) => (
                    <TableCell key={n}>
                      {n > r.maxGrade
                        ? '—'
                        : (policy.rates.find((v) => v.jobCode === r.code + n)?.rate ?? '未定')}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      ) : (
        <p>尚無已核准政策。</p>
      )}
      {view.pendingPolicies?.map((v) => {
        const changes = review.map((r) => ({
          ...r,
          next: v.rates.find((t) => t.jobCode === r.jobCode)?.rate ?? 0,
        }))
        const cuts = changes.some((r) => r.next < r.rate)
        const stale = v.previous !== (policy?.id ?? '') || changes.some((r) => !r.next)
        return (
          <form
            key={v.id + JSON.stringify(review)}
            className="grid gap-2 rounded-lg border p-4"
            onSubmit={(e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              const decision = e.nativeEvent.submitter?.getAttribute('value')
              if (decision !== 'approve' && decision !== 'reject') return
              const approve = decision === 'approve'
              const ref = data.get('consent'),
                reason = data.get('reason')
              if (typeof reason !== 'string') return
              const consent = typeof ref === 'string' ? ref.trim() : ''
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
              {v.bases.map((b) => b.family + ' ' + b.base).join('、')} · 職位 +{v.positionBps / 100}
              % · 職等 +{v.gradeBps / 100}%
            </p>
            {changes.map((r) => (
              <p key={r.accountId}>
                {labels.get(r.accountId)} · {r.jobCode} · {r.rate || '未核定'} → {r.next}（差額{' '}
                {r.next - r.rate}）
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
function PolicyForm({
  org,
  bases,
  policy,
  busy,
  submit,
}: {
  org: string
  bases: NonNullable<View['catalog']>
  policy: View['policy']
  busy: boolean
  submit: (action: PayCommand) => Promise<boolean>
}) {
  const form = useForm({
    defaultValues: {
      position: String((policy?.positionBps ?? 2500) / 100),
      grade: String((policy?.gradeBps ?? 500) / 100),
      amounts: bases.map((b) => String(policy?.bases.find((v) => v.family === b.code)?.base ?? '')),
    },
    onSubmit: async ({ value }) => {
      await submit({
        action: 'proposePolicy',
        organizationId: org,
        previous: policy?.id ?? '',
        positionBps: Math.round(Number(value.position) * 100),
        gradeBps: Math.round(Number(value.grade) * 100),
        bases: bases.map((b, i) => ({ family: b.code, base: Number(value.amounts[i]) })),
      })
    },
  })
  return (
    <form
      className="grid gap-3 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      {bases.map((b, i) => (
        <form.Field key={b.code} name={`amounts[${i}]`}>
          {(field) => (
            <label>
              {b.code} · {b.name} 基薪
              <Input
                aria-label={b.code + ' 基薪'}
                type="number"
                required
                min={1}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
              />
            </label>
          )}
        </form.Field>
      ))}
      {(['position', 'grade'] as const).map((k) => (
        <form.Field key={k} name={k}>
          {(field) => (
            <label>
              {k === 'position' ? '職位' : '職等'}增幅 (%)
              <Input
                type="number"
                required
                min={0}
                step="0.01"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
              />
            </label>
          )}
        </form.Field>
      ))}
      <Button disabled={busy} type="submit">
        提出薪資政策
      </Button>
    </form>
  )
}
