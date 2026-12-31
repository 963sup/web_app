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
  familyId?: string
  jobGradeId?: string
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
  end: '結束任職',
  freeze: '凍結',
  resume: '解凍',
  close: '永久關閉職位',
  history: '歷任紀錄',
}
type Action = keyof typeof labels
type Position = Roster['rows'][number]

function Actions({
  row,
  org,
  view,
  save,
  submit,
  historyOnly,
}: {
  row: Position
  org: string
  view: Roster
  save: (input: PositionInput) => Promise<void>
  submit: Props['submit']
  historyOnly: boolean
}) {
  const [intent, choose] = useState<Action>()
  const [error, fail] = useState(false)
  const [busy, setBusy] = useState(false)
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
              {h.label} · {h.title} · {h.team} ·{' '}
              {view.families.find((f) => f.id === h.familyId)?.name}{' '}
              {view.grades.find((g) => g.id === h.jobGradeId)?.code} ·{' '}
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
        const user = fd.get('user'),
          reason = fd.get('reason')
        const command = {
          op: 'positions' as const,
          org,
          code: row.code,
          revision: row.revision,
          key: crypto.randomUUID(),
        }
        setBusy(true)
        fail(false)
        void save(
          intent === 'assign'
            ? { ...command, action: intent, user: typeof user === 'string' ? user : '' }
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
        <NativeSelect name="user" aria-label="任職成員" required defaultValue="">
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
      {intent === 'end' && (
        <Input
          name="reason"
          aria-label="結束原因"
          placeholder="結束原因"
          maxLength={160}
          required
        />
      )}
      <Button size="sm" type="submit" disabled={busy}>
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

  const catalog = tab === '職系' || tab === '職等'
  const showBand = view.owner && tab !== '職系'
  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor('code', { header: '代碼' }),
        helper.accessor('name', { header: catalog ? '名稱' : '職稱' }),
        ...(catalog
          ? [
              ...(tab === '職等'
                ? [helper.accessor('rank', { header: '排序', sortFn: 'basic' as const })]
                : []),
              helper.accessor('count', { header: '職位數', sortFn: 'basic' as const }),
            ]
          : [
              helper.accessor('family', { header: '職系' }),
              helper.accessor('grade', { header: '職等' }),
              helper.accessor('team', { header: '團隊' }),
              helper.accessor('person', { header: '任職人員' }),
              helper.accessor('status', { header: '狀態' }),
            ]),
        ...(showBand
          ? [helper.accessor('band', { header: '生效薪資帶（每小時）', enableSorting: false })]
          : []),
      ]),
    [catalog, showBand, tab],
  )
  const data = useMemo(() => {
    function range(id?: string, familyId?: string) {
      if (view.familyMode && !familyId) return catalog ? '依職系查閱矩陣' : '缺少職系'
      const band = view.bands?.find(
        (b) => b.jobGradeId === id && b.familyId === (view.familyMode ? familyId : undefined),
      )
      return !id
        ? '—'
        : band
          ? [band.minimum, band.midpoint, band.maximum].join(' / ')
          : '尚無生效薪資帶'
    }
    const entries: Array<Item> = catalog
      ? (tab === '職等' ? view.grades : view.families).map((entry) => ({
          ...entry,
          rank: view.grades.find((g) => g.id === entry.id)?.rank,
          family: '',
          grade: '',
          team: '',
          person: '',
          status: '',
          count: view.rows.filter(
            (r) =>
              r.state !== 'closed' && (tab === '職等' ? r.jobGradeId : r.familyId) === entry.id,
          ).length,
          band: range(entry.id),
        }))
      : view.rows
          .filter((r) => tab !== '任職' || r.occupied)
          .map((r) => {
            const family = view.families.find((f) => f.id === r.familyId),
              grade = view.grades.find((g) => g.id === r.jobGradeId)
            return {
              id: r.code,
              code: r.code,
              name: r.title,
              revision: r.revision,
              position: r,
              count: 0,
              family: family ? family.code + ' · ' + family.name : '未分職系',
              grade: grade ? grade.code + ' · ' + grade.name : '未定職等',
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
              band: range(r.jobGradeId, r.familyId),
            }
          })
    return entries.filter(
      (i) =>
        dirty.has(i.id) ||
        [i.name, i.code, i.family, i.grade, i.team, i.person, i.status, i.rank]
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
        {view.owner && (catalog || tab === '職位') && (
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
      {tab === '職位' && (
        <p className="text-sm text-muted-foreground">
          共 {view.rows.length} 個職位 · 已任職 {view.rows.filter((r) => r.holder).length} ·
          開放空缺{' '}
          {view.rows.filter((r) => !r.occupied && r.state === 'active' && r.teamValid).length}
        </p>
      )}
      {view.owner && (catalog || tab === '職位') && (
        <p className="text-xs text-muted-foreground">
          直接編輯，按 Enter 或離開欄位儲存，Esc 取消。
          {tab === '職位'
            ? '已任職須先結束任職才能變更職系與職等。'
            : tab === '職等'
              ? '排序由低至高，同職等共用薪資帶。'
              : '職系可跨團隊共用。'}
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
  const [tab, setTab] = useState('職位')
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
  const active = !view.owner && tab === '任職紀錄' ? '職位' : tab
  return (
    <section className="grid min-w-0 gap-4">
      <nav aria-label="人力編制" className="flex flex-wrap items-center gap-2">
        {[
          '職位',
          '職系',
          '職等',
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
