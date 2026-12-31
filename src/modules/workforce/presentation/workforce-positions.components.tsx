import { availablePositions, parseJob } from '../../../shared/kernel/job-code'
import { positionsApi } from '../application/workforce-api.dtos'
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import type { PositionInput, Roster } from '../application/workforce-api.dtos'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/interfaces/shadcn/table'
import { EditRow, NewRow } from './workforce-inline.components'
import type { Item } from './workforce-inline.components'

type HistoryRow = {
  familyName: string
  jobCode: string
  title: string
  team: string
  label: string
  start: number
  end: number
  reason: string
}
type Props = {
  matrix?: ReactNode
  org: string
  submit: (input: PositionInput) => Promise<unknown>
  members?: (titles: Map<string, string>) => ReactNode
}

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
})
const helper = createColumnHelper<typeof features, Item>()
const labels = {
  assign: '指派主職',
  transfer: '調職調等',
  end: '結束任職',
  freeze: '凍結',
  resume: '解凍',
  close: '永久關閉編制',
  history: '歷任紀錄',
}
type Action = keyof typeof labels
type Seat = Roster['rows'][number]

function Actions({
  row,
  org,
  view,
  save,
  submit,
  historyOnly,
}: {
  row: Seat
  org: string
  view: Roster
  save: (input: PositionInput) => Promise<void>
  submit: Props['submit']
  historyOnly: boolean
}) {
  const [intent, choose] = useState<Action>()
  const [error, fail] = useState(false)
  const [busy, setBusy] = useState(false)
  const [selected, pick] = useState('')
  const [target, move] = useState(row.jobCode)
  const changing = intent === 'assign' || intent === 'transfer'
  const code = intent === 'transfer' ? target : row.jobCode
  const rate = view.quotes?.find((q) => q.jobCode === code)?.rate ?? 0
  const previousRate =
    view.people.find((v) => v.id === (intent === 'transfer' ? row.holder : selected))
      ?.previousRate ?? 0
  const history = useQuery<Array<HistoryRow>>({
    queryKey: ['workspace', 'positions-history', org, row.code, row.revision],
    enabled: intent === 'history',
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const data = await submit({ op: 'positions', org, action: 'history', code: row.code })
      if (!positionsApi.positions.history.response(data)) throw Error('Invalid history')
      return data
    },
  })
  function button(action: Action) {
    return (
      <Button
        size="sm"
        variant={action === 'assign' ? 'default' : 'outline'}
        onClick={() => {
          fail(false)
          choose(action)
        }}
      >
        {labels[action]}
      </Button>
    )
  }
  if (!intent)
    return (
      <div className="flex gap-1">
        {!historyOnly && row.state !== 'closed' && (
          <>
            {row.occupied
              ? button('end')
              : row.state === 'active' && row.teamValid && button('assign')}
            {row.holder && row.state === 'active' && row.teamValid && button('transfer')}
            {button(row.state === 'active' ? 'freeze' : 'resume')}
            {!row.occupied && button('close')}
          </>
        )}
        {button('history')}
      </div>
    )
  const cancel = (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      disabled={busy}
      onClick={() => choose(undefined)}
    >
      取消
    </Button>
  )
  if (intent === 'history')
    return (
      <div className="grid gap-2 whitespace-normal min-w-60">
        {history.isError ? (
          <p role="alert">無法讀取紀錄</p>
        ) : !history.data ? (
          '載入中…'
        ) : history.data.length ? (
          history.data.map((h) => (
            <p key={h.start}>
              {h.label} · {h.title} · {h.team} · {h.familyName} · {h.jobCode} ·{' '}
              {new Date(h.start).toLocaleString()} —{' '}
              {h.end ? new Date(h.end).toLocaleString() : '未結案'} {h.reason}
            </p>
          ))
        ) : (
          '尚無紀錄'
        )}
        {cancel}
      </div>
    )
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        const fd = new FormData(event.currentTarget)
        const consent = fd.get('consent'),
          user = fd.get('user'),
          reason = fd.get('reason')
        const command = {
          op: 'positions' as const,
          org,
          code: row.code,
          revision: row.revision,
          key: crypto.randomUUID(),
        }
        const quote = view.policyId
          ? {
              policyId: view.policyId,
              rate,
              previousRate,
              consent: typeof consent === 'string' ? consent : '',
            }
          : undefined
        setBusy(true)
        fail(false)
        void save(
          intent === 'assign'
            ? {
                ...command,
                ...(quote ? { quote } : {}),
                action: intent,
                user: typeof user === 'string' ? user : '',
              }
            : intent === 'transfer'
              ? {
                  ...command,
                  action: intent,
                  jobCode: target,
                  reason: typeof reason === 'string' ? reason : '',
                  ...(quote ? { quote } : {}),
                }
              : intent === 'end'
                ? { ...command, action: intent, reason: typeof reason === 'string' ? reason : '' }
                : { ...command, action: intent },
        )
          .then(() => choose(undefined))
          .catch(() => fail(true))
          .finally(() => setBusy(false))
      }}
    >
      <strong>{labels[intent]}</strong>
      {intent === 'assign' && (
        <NativeSelect
          name="user"
          aria-label="任職成員"
          required
          value={selected}
          onChange={(e) => pick(e.target.value)}
        >
          <NativeSelectOption value="">選擇未任職成員</NativeSelectOption>
          {view.people
            .filter((person) => !view.rows.some((r) => r.holder === person.id))
            .map((person) => (
              <NativeSelectOption key={person.id} value={person.id}>
                {person.label}
              </NativeSelectOption>
            ))}
        </NativeSelect>
      )}
      {intent === 'transfer' && (
        <>
          <NativeSelect
            aria-label="目標職位"
            value={parseJob(target).position}
            onChange={(e) => move(e.target.value + '1')}
          >
            {availablePositions(view.catalog, '').map((r) => (
              <NativeSelectOption key={r.code} value={r.code}>
                {r.code} · {r.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect aria-label="目標職等" value={target} onChange={(e) => move(e.target.value)}>
            {Array.from(
              {
                length:
                  view.catalog.find((e) => e.code === parseJob(target).position)?.maxGrade ?? 0,
              },
              (_, i) => parseJob(target).position + (i + 1),
            ).map((v) => (
              <NativeSelectOption key={v} value={v}>
                {v}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </>
      )}
      {changing &&
        (view.policyId ? (
          rate ? (
            <div key={JSON.stringify([selected, code, previousRate, rate, view.policyId])}>
              <p>
                {code} 每小時 {previousRate || '未核定'} → {rate}（差額 {rate - previousRate}）
              </p>
              {rate < previousRate && (
                <label>
                  降薪，請先取得必要同意
                  <Input
                    name="consent"
                    aria-label="降薪同意紀錄編號"
                    required
                    pattern=".*\S.*"
                    placeholder="同意紀錄編號"
                  />
                </label>
              )}
            </div>
          ) : (
            <p>須先核准此職系的基薪。</p>
          )
        ) : (
          <p>尚無生效政策，此次只記錄任職。</p>
        ))}
      {(intent === 'end' || intent === 'transfer') && (
        <Input
          name="reason"
          aria-label={intent === 'transfer' ? '異動原因' : '結束原因'}
          placeholder="結束原因"
          maxLength={160}
          required
        />
      )}
      <Button
        size="sm"
        type="submit"
        disabled={
          busy ||
          (changing && !!view.policyId && !rate) ||
          (intent === 'transfer' && code === row.jobCode)
        }
      >
        確認
      </Button>
      {cancel}
      {error && <span role="alert">操作未確認，請核對版本與資格。</span>}
    </form>
  )
}

function Grid({
  adding,
  add,
  dirty,
  mark,
  org,
  submit,
  view,
  tab,
  save,
}: {
  adding: boolean
  add: (v: boolean) => void
  dirty: Set<string>
  mark: (fn: (prev: Set<string>) => Set<string>) => void
  org: string
  submit: Props['submit']
  view: Roster
  tab: string
  save: (input: PositionInput) => Promise<void>
}) {
  const [filter, search] = useState('')

  const catalog = tab === '職系' || tab === '職位'
  const showRate = view.owner && !catalog
  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor('code', { header: '代碼' }),
        helper.accessor('name', { header: catalog ? '名稱' : '職稱' }),
        ...(catalog
          ? [
              ...(tab === '職位'
                ? [helper.accessor('maxGrade', { header: '最高職等', sortFn: 'basic' as const })]
                : []),
              helper.accessor('count', { header: '編制數', sortFn: 'basic' as const }),
            ]
          : [
              helper.accessor('family', { header: '職系' }),
              helper.accessor('grade', { header: '職務代碼' }),
              helper.accessor('team', { header: '團隊' }),
              helper.accessor('person', { header: '任職人員' }),
              helper.accessor('status', { header: '狀態' }),
            ]),
        ...(showRate
          ? [helper.accessor('hourly', { header: '標準時薪', enableSorting: false })]
          : []),
      ]),
    [catalog, showRate, tab],
  )
  const data = useMemo(() => {
    function range(id: string) {
      return String(view.quotes?.find((q) => q.jobCode === id)?.rate || '尚未核定')
    }
    const entries: Array<Item> = catalog
      ? view.catalog
          .filter((e) => (tab === '職位') === !!e.maxGrade)
          .map((entry) => ({
            ...entry,
            id: entry.code,
            family: '',
            grade: '',
            team: '',
            person: '',
            status: '',
            count: view.rows.filter(
              (r) =>
                r.state !== 'closed' &&
                (tab === '職位' ? parseJob(r.jobCode).position : parseJob(r.jobCode).family) ===
                  entry.code,
            ).length,
            hourly: '',
          }))
      : view.rows
          .filter((r) => tab !== '任職' || r.occupied)
          .map((r) => {
            return {
              id: r.code,
              code: r.code,
              name: r.title,
              revision: r.revision,
              position: r,
              count: 0,
              family: r.familyName,
              grade: r.jobCode,
              team: r.teamValid ? r.team || '未配置團隊' : '原團隊已失效',
              person: r.label || (r.occupied ? '資格失效' : '無現任'),
              status:
                r.state === 'closed'
                  ? '已關閉'
                  : r.state === 'frozen'
                    ? '已凍結'
                    : r.holder
                      ? '已補實'
                      : r.occupied
                        ? '待結案'
                        : '空缺',
              hourly: range(r.jobCode),
            }
          })
    return entries.filter(
      (i) =>
        dirty.has(i.id) ||
        [i.name, i.code, i.family, i.grade, i.team, i.person, i.status, i.maxGrade]
          .join(' ')
          .toLowerCase()
          .includes(filter.trim().toLowerCase()),
    )
  }, [catalog, view, tab, filter, dirty])
  const table = useTable({ features, columns, data })
  const span = columns.length + Number(view.owner && !catalog)
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex gap-2">
        <Input
          aria-label={'搜尋' + tab}
          placeholder={'搜尋' + tab}
          value={filter}
          onChange={(ev) => search(ev.target.value)}
        />
        {view.owner && (catalog || tab === '編制') && (
          <Button
            disabled={adding}
            onClick={() => {
              search('')
              add(true)
            }}
          >
            新增{tab}
          </Button>
        )}
      </div>
      {tab === '編制' && (
        <p className="text-sm text-muted-foreground">
          共 {view.rows.length} 個編制 · 已任職 {view.rows.filter((r) => r.holder).length} ·
          開放空缺{' '}
          {view.rows.filter((r) => !r.occupied && r.state === 'active' && r.teamValid).length}
        </p>
      )}
      {view.owner && (catalog || tab === '編制') && (
        <p className="text-xs text-muted-foreground">
          直接編輯，按 Enter 或離開欄位儲存，Esc 取消。
          {tab === '編制'
            ? '先結束任職再調動。'
            : tab === '職位'
              ? '代碼為職系加一位數，職等由 1 開始。'
              : '請用大寫英文字母，例如 ENG。'}
        </p>
      )}
      <div className="min-w-0 rounded-xl border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted()
                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={
                        sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'
                      }
                    >
                      {header.column.getCanSort() ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          <span className="sr-only">排序依據</span>
                          <table.FlexRender header={header} />
                          <span aria-hidden="true">
                            {sorted === 'asc' ? '↑' : sorted === 'desc' ? '↓' : '↕'}
                          </span>
                        </Button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </TableHead>
                  )
                })}
                {view.owner && !catalog && <TableHead>操作</TableHead>}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {adding && view.owner && (
              <NewRow
                org={org}
                tab={tab}
                view={view}
                span={span}
                save={save}
                close={() => add(false)}
              />
            )}
            {table.getRowModel().rows.map(({ original: item }) => (
              <EditRow
                key={item.id}
                item={item}
                tab={tab}
                view={view}
                org={org}
                save={save}
                dirty={(value) =>
                  mark((prev) => {
                    const next = new Set(prev)
                    if (value) next.add(item.id)
                    else next.delete(item.id)
                    return next
                  })
                }
              >
                {item.position && view.owner && (
                  <Actions
                    key={item.revision}
                    row={item.position}
                    historyOnly={tab === '任職紀錄'}
                    org={org}
                    view={view}
                    save={save}
                    submit={submit}
                  />
                )}
              </EditRow>
            ))}
            {!data.length && !adding && (
              <TableRow>
                <TableCell className="py-8 text-center text-muted-foreground" colSpan={span}>
                  {filter ? '沒有符合的資料' : '尚無' + tab}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

export function PositionsPanel({ org, submit, members, matrix }: Props) {
  const client = useQueryClient()
  const [adding, add] = useState(false)
  const [dirty, mark] = useState<Set<string>>(new Set())
  const [tab, setTab] = useState('編制')
  const key = ['workspace', 'positions', org]
  const query = useQuery({
    queryKey: key,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const data = await submit({ op: 'positions', org, action: 'list' })
      if (!positionsApi.positions.list.response(data)) throw Error('Invalid roster')
      return data
    },
  })
  const mutation = useMutation({
    mutationFn: async (input: PositionInput) => {
      const result = await submit(input)
      if (!positionsApi.positions[input.action].response(result)) throw Error('Invalid response')
    },
    retry: false,
    onSettled: async (_, error) => {
      await client.invalidateQueries({ queryKey: key })
      if (!error) await client.invalidateQueries({ queryKey: ['workspace', 'workforce', org] })
    },
  })
  const view = query.data
  if (members)
    return members(new Map(view?.rows.filter((r) => r.holder).map((r) => [r.holder, r.title])))
  if (!view)
    return query.isError ? (
      <p role="alert">
        無法載入人力編制。<Button onClick={() => void query.refetch()}>重試</Button>
      </p>
    ) : (
      <p>載入中…</p>
    )
  const active = !view.owner && tab === '任職紀錄' ? '編制' : tab
  return (
    <section className="grid min-w-0 gap-4">
      <nav aria-label="人力編制" className="flex flex-wrap items-center gap-2">
        {[
          '編制',
          '職系',
          '職位',
          '任職',
          ...(view.owner ? ['任職紀錄', ...(matrix ? ['薪資矩陣'] : [])] : []),
        ].map((item) => (
          <Button
            key={item}
            aria-pressed={active === item}
            variant={active === item ? 'default' : 'outline'}
            disabled={view.owner && (adding || dirty.size > 0 || mutation.isPending)}
            onClick={() => setTab(item)}
          >
            {item}
          </Button>
        ))}
      </nav>
      {query.isError && (
        <p role="alert">
          資料更新失敗，請重新確認權限。
          <Button onClick={() => void query.refetch()}>重新載入</Button>
        </p>
      )}
      {active === '薪資矩陣' && view.owner ? (
        matrix
      ) : (
        <Grid
          adding={adding}
          add={add}
          dirty={dirty}
          mark={mark}
          key={active}
          org={org}
          view={view}
          tab={active}
          save={mutation.mutateAsync}
          submit={submit}
        />
      )}
    </section>
  )
}
