import { parseJob } from '../../../shared/kernel/job-code'
import { positionsApi } from '../application/workforce-api.dtos'
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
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
import { EditRow, NewRow, editors, titles } from './workforce-inline.components'
import type { Item, TableTab } from './workforce-inline.components'

import { SeatActions } from './workforce-assignment.components'
import type { ReviewPay } from './workforce-assignment.components'

type Seat = Roster['rows'][number]
type RosterProps = { org: string; submit: (input: PositionInput) => Promise<unknown> }
function useRoster({ org, submit }: RosterProps) {
  return useQuery({
    queryKey: ['workspace', 'positions', org],
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const data = await submit({ op: 'positions', org, action: 'list' })
      if (!positionsApi.positions.list.response(data)) throw Error('Invalid roster')
      return data
    },
  })
}
export function MemberTitles({
  org,
  submit,
  children,
}: RosterProps & { children: (titles: ReadonlyMap<string, string>) => ReactNode }) {
  const { data } = useRoster({ org, submit })
  return children(new Map(data?.rows.filter((r) => r.holder).map((r) => [r.holder, r.title])))
}
const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
})
const helper = createColumnHelper<typeof features, Item>()
function catalogRows(view: Roster, tab: 'position' | 'family'): Array<Item> {
  const counts = new Map<string, number>()
  for (const row of view.rows) {
    if (row.state === 'closed') continue
    const key = parseJob(row.jobCode)[tab]
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return view.catalog
    .filter((e) => Boolean(e.maxGrade) === (tab === 'position'))
    .map((entry) => ({
      ...entry,
      count: counts.get(entry.code) ?? 0,
      family: '',
      grade: '',
      team: '',
      person: '',
      status: '',
      hourly: '',
    }))
}
function seatStatus(row: Seat) {
  if (row.state === 'closed') return '已關閉'
  if (row.state === 'frozen') return '已凍結'
  if (row.holder) return '已補實'
  return row.occupied ? '待結案' : '空缺'
}
function seatRows(view: Roster, occupiedOnly: boolean): Array<Item> {
  const rates = new Map(view.quotes?.map((q) => [q.jobCode, q.rate]))
  return view.rows
    .filter((r) => !occupiedOnly || r.occupied)
    .map((r) => ({
      code: r.code,
      name: r.title,
      revision: r.revision,
      position: r,
      count: 0,
      family: r.familyName,
      grade: r.jobCode,
      team: r.teamValid ? r.team || '未配置團隊' : '原團隊已失效',

      person: r.label || (r.occupied ? '資格失效' : '無現任'),
      status: seatStatus(r),
      hourly: String(rates.get(r.jobCode) || '尚未核定'),
    }))
}
const codeColumn = helper.accessor('code', { header: '代碼' })
const nameColumn = helper.accessor('name', { header: '名稱' })
const countColumn = helper.accessor('count', { header: '編制數', sortFn: 'basic' })
const familyColumns = helper.columns([codeColumn, nameColumn, countColumn])
const positionColumns = helper.columns([
  codeColumn,
  nameColumn,
  helper.accessor('maxGrade', { header: '最高職等', sortFn: 'basic' }),
  countColumn,
])
const seatColumns = helper.columns([
  codeColumn,
  helper.accessor('name', { header: '職稱' }),
  helper.accessor('family', { header: '職系' }),
  helper.accessor('grade', { header: '職務代碼' }),
  helper.accessor('team', { header: '團隊' }),
  helper.accessor('person', { header: '任職人員' }),
  helper.accessor('status', { header: '狀態' }),
])
const ownerColumns = helper.columns([
  ...seatColumns,
  helper.accessor('hourly', { header: '標準時薪', enableSorting: false }),
])
const catalogColumns = { family: familyColumns, position: positionColumns }
function Grid({
  reviewPay,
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
  submit: RosterProps['submit']
  reviewPay: ReviewPay
  view: Roster
  tab: TableTab
  save: (input: PositionInput) => Promise<void>
}) {
  const [filter, search] = useState('')

  const catalog = tab === 'family' || tab === 'position'
  const editor = view.owner && (catalog || tab === 'seat') ? tab : undefined
  const actions = view.owner && !catalog
  const { columns, entries } = useMemo(() => {
    if (catalog) return { columns: catalogColumns[tab], entries: catalogRows(view, tab) }
    return {
      columns: actions ? ownerColumns : seatColumns,
      entries: seatRows(view, tab === 'assignment'),
    }
  }, [tab, actions, view, catalog])
  const data = useMemo(() => {
    const query = filter.trim().toLowerCase()
    if (!query) return entries
    return entries.filter(
      (i) =>
        dirty.has(i.code) ||
        [i.name, i.code, i.family, i.grade, i.team, i.person, i.status, i.maxGrade]
          .join(' ')
          .toLowerCase()
          .includes(query),
    )
  }, [entries, filter, dirty])
  const table = useTable({ features, columns, data })
  const span = columns.length + Number(actions)
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex gap-2">
        <Input
          aria-label={'搜尋' + titles[tab]}
          placeholder={'搜尋' + titles[tab]}
          value={filter}
          onChange={(ev) => search(ev.target.value)}
        />
        {editor && (
          <Button
            disabled={adding}
            onClick={() => {
              search('')
              add(true)
            }}
          >
            新增{titles[tab]}
          </Button>
        )}
      </div>
      {tab === 'seat' && (
        <p className="text-sm text-muted-foreground">
          共 {view.rows.length} 個編制 · 已任職 {view.rows.filter((r) => r.holder).length} ·
          開放空缺{' '}
          {view.rows.filter((r) => !r.occupied && r.state === 'active' && r.teamValid).length}
        </p>
      )}

      {editor && (
        <p className="text-xs text-muted-foreground">
          直接編輯，按 Enter 或離開欄位儲存，Esc 取消。{editors[editor].hint}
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
                {actions && <TableHead>操作</TableHead>}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {adding && editor && (
              <NewRow
                org={org}
                tab={editor}
                view={view}
                span={span}
                save={save}
                close={() => add(false)}
              />
            )}
            {table.getRowModel().rows.map(({ original: item }) => (
              <EditRow
                key={item.code}
                item={item}
                tab={tab}
                view={view}
                org={org}
                save={save}
                dirty={(value) =>
                  mark((prev) => {
                    const next = new Set(prev)
                    if (value) next.add(item.code)
                    else next.delete(item.code)
                    return next
                  })
                }
              >
                {item.position && view.owner && (
                  <SeatActions
                    reviewPay={reviewPay}
                    key={item.revision}
                    row={item.position}
                    historyOnly={tab === 'history'}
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
                  {filter ? '沒有符合的資料' : '尚無' + titles[tab]}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

export function PositionsPanel({
  org,
  submit,
  matrix,
  reviewPay,
}: RosterProps & { matrix?: ReactNode; reviewPay: ReviewPay }) {
  const query = useRoster({ org, submit })
  const client = useQueryClient()
  const [adding, add] = useState(false)
  const [dirty, mark] = useState<Set<string>>(new Set())
  const [tab, setTab] = useState<keyof typeof titles>('seat')
  const mutation = useMutation({
    mutationFn: async (input: PositionInput) => {
      const result = await submit(input)
      if (!positionsApi.positions[input.action].response(result)) throw Error('Invalid response')
    },
    retry: false,
    onSettled: async (_, error) => {
      await client.invalidateQueries({ queryKey: ['workspace', 'positions', org] })
      if (!error) await client.invalidateQueries({ queryKey: ['workspace', 'workforce', org] })
    },
  })
  const view = query.data
  if (!view)
    return query.isError ? (
      <p role="alert">
        無法載入編制。<Button onClick={() => void query.refetch()}>重試</Button>
      </p>
    ) : (
      <p>載入中…</p>
    )

  const tabs: Array<keyof typeof titles> = ['seat', 'family', 'position', 'assignment']
  if (view.owner) {
    tabs.push('history')
    if (matrix) tabs.push('matrix')
  }
  const active = tabs.includes(tab) ? tab : 'seat'
  return (
    <section className="grid min-w-0 gap-4">
      <nav aria-label="編制" className="flex flex-wrap items-center gap-2">
        {tabs.map((item) => (
          <Button
            key={item}
            aria-pressed={active === item}
            variant={active === item ? 'default' : 'outline'}
            disabled={view.owner && (adding || dirty.size > 0 || mutation.isPending)}
            onClick={() => setTab(item)}
          >
            {titles[item]}
          </Button>
        ))}
      </nav>
      {query.isError && (
        <p role="alert">
          資料更新失敗，請重新確認權限。
          <Button onClick={() => void query.refetch()}>重新載入</Button>
        </p>
      )}
      {active === 'matrix' ? (
        matrix
      ) : (
        <Grid
          reviewPay={reviewPay}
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
