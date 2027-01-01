import { parseJob } from '../../../shared/kernel/job-code'
import { positionsApi } from '../application/workforce-api.dtos'
import { Fragment, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import type { PositionInput, Roster } from '../application/workforce-api.dtos'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createExpandedRowModel,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_equalsString,
  filterFn_includesString,
  globalFilteringFeature,
  rowExpandingFeature,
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

import { Checkbox } from '@/interfaces/shadcn/checkbox'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { SeatRow, seatOptions, useDirtyRows } from './workforce-inline.components'
import type { EditProps, Seat } from './workforce-inline.components'
import type { MatrixSlot } from './workforce-catalog.components'
import { Matrix, SortHead } from './workforce-catalog.components'
import { History, SeatActions } from './workforce-assignment.components'
import type { ReviewPay } from './workforce-assignment.components'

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
  columnVisibilityFeature,
  columnFilteringFeature,
  globalFilteringFeature,
  rowExpandingFeature,
  filterFns: { includesString: filterFn_includesString, equalsString: filterFn_equalsString },
  filteredRowModel: createFilteredRowModel(),
  expandedRowModel: createExpandedRowModel(),
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
})

const helper = createColumnHelper<typeof features, Seat>()
const seatColumns = helper.columns([
  helper.accessor('code', { header: '編制代碼', enableHiding: false }),
  helper.accessor('title', { header: '職稱' }),

  helper.accessor('jobCode', { header: '職務代碼' }),
  helper.accessor('grade', { header: '職等', sortFn: 'basic' }),

  helper.accessor('person', { header: '任職人員' }),
  helper.accessor('status', {
    header: '狀態',
    filterFn: (row, id, value) =>
      value === '已任職' ? !!row.original.holder : row.getValue(id) === value,
  }),
])
const ownerColumns = helper.columns([
  ...seatColumns,
  helper.accessor('hourly', { header: '標準時薪' }),
])
function seatStatus(row: Roster['rows'][number]) {
  if (row.state === 'closed') return '已關閉'
  if (row.state === 'frozen') return '已凍結'
  if (row.holder) return '已補實'
  return row.occupied ? '待結案' : '空缺'
}

function seatRows(view: Roster): Array<Seat> {
  const rates = new Map(view.quotes?.map((q) => [q.jobCode, q.rate]))
  return view.rows.map((r) => ({
    ...r,
    grade: parseJob(r.jobCode).grade,

    person: r.label || (r.occupied ? '資格失效' : '無現任'),
    status: seatStatus(r),
    hourly: String(rates.get(r.jobCode) || '尚未核定'),
  }))
}

type PanelProps = RosterProps & {
  initialTeam: string
  initialCode: string
  onConfigured: () => void
  matrix: MatrixSlot
  reviewPay: ReviewPay
}
function Seats({
  org,
  view,
  submit,
  reviewPay,
  matrix,
  save,
  initialTeam,
  initialCode,
}: PanelProps & EditProps) {
  const [tab, setTab] = useState(initialCode)
  const families = view.catalog.filter((e) => !e.maxGrade && e.active)
  const family = families.find((f) => f.code === tab)?.code ?? families.at(0)?.code ?? ''
  const [focus, setFocus] = useState('')
  const { dirty, track } = useDirtyRows()
  const data = useMemo(() => seatRows(view), [view])
  const options = useMemo(() => seatOptions(view, family), [view, family])
  const table = useTable({
    features,
    data,
    columns: view.owner ? ownerColumns : seatColumns,
    getRowId: (r) => r.code,
    getRowCanExpand: () => view.owner,
    autoResetExpanded: false,
    globalFilterFn: 'includesString',
  })
  const filtered = table
    .getRowModel()
    .rows.filter((r) =>
      focus ? r.original.jobCode === focus : !family || r.original.jobCode.slice(0, -2) === family,
    )
  // A concurrent update can move a failed draft outside the active filters.
  const rows = dirty.size
    ? filtered.concat(
        table
          .getCoreRowModel()
          .rows.filter(
            (row) => dirty.has(row.id) && !filtered.some((match) => match.id === row.id),
          ),
      )
    : filtered
  const visible = table
    .getVisibleLeafColumns()
    .map((c) => c.id)
    .filter((id) => id !== 'code')
  const span = visible.length + 1 + Number(view.owner)
  const locked = dirty.size > 0
  function statusFilter() {
    const id = 'status',
      label = '狀態'
    const column = table.getColumn(id)
    const current = column?.getFilterValue()
    const values = new Set(data.map((r) => r[id]))
    values.add('已任職')
    if (typeof current === 'string' && current) values.add(current)
    return (
      <NativeSelect
        disabled={locked}
        aria-label={'依' + label + '篩選'}
        value={typeof current === 'string' ? current : ''}
        onChange={(e) => column?.setFilterValue(e.target.value)}
      >
        <NativeSelectOption value="">全部{label}</NativeSelectOption>
        {Array.from(values, (v) => (
          <NativeSelectOption key={v} value={v}>
            {v}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    )
  }
  return (
    <>
      <Matrix
        family={family}
        initialTeam={initialTeam}
        setTab={setTab}
        families={families}
        org={org}
        view={view}
        save={save}
        matrix={matrix}
        locked={locked}
        focus={focus}
        onFocus={(code) => {
          table.resetColumnFilters()
          table.resetGlobalFilter()
          setFocus(code)
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{focus || family || '全部'} · 編制名冊</h2>
        {focus && (
          <Button variant="outline" size="sm" disabled={locked} onClick={() => setFocus('')}>
            全部編制
          </Button>
        )}
        <p className="text-sm text-muted-foreground">
          共 {rows.length} 個編制 · 已任職 {rows.filter((r) => r.original.holder).length} · 開放空缺{' '}
          {
            rows.filter(({ original: r }) => !r.occupied && r.state === 'active' && r.teamValid)
              .length
          }
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="搜尋編制"
          className="min-w-40 flex-1"
          placeholder="搜尋代碼、職稱或任職人員"
          disabled={locked}
          value={String(table.state.globalFilter ?? '')}
          onChange={(e) => table.setGlobalFilter(e.target.value)}
        />

        {statusFilter()}
        <details className="relative">
          <summary className="cursor-pointer rounded-lg border px-3 py-1 text-sm">欄位</summary>
          <div className="absolute right-0 z-10 mt-1 grid min-w-36 gap-3 rounded-lg border bg-popover p-3 text-sm shadow-md">
            {table
              .getAllLeafColumns()
              .filter((c) => c.getCanHide())
              .map((c) => (
                <label key={c.id} className="flex items-center gap-2">
                  <Checkbox
                    disabled={locked}
                    checked={c.getIsVisible()}
                    onCheckedChange={(value) => c.toggleVisibility(value)}
                  />
                  <span className="sr-only">顯示</span>
                  {String(c.columnDef.header)}
                </label>
              ))}
          </div>
        </details>
      </div>
      <div className="min-w-0 rounded-xl border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((g) => (
              <TableRow key={g.id}>
                {g.headers.map((h) => (
                  <SortHead key={h.id} column={h.column} />
                ))}
                {view.owner && <TableHead>操作</TableHead>}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <Fragment key={row.id}>
                <SeatRow
                  org={org}
                  item={row.original}
                  span={span}
                  view={view}
                  save={save}
                  columns={visible}
                  options={options}
                  dirty={track(row.id)}
                >
                  <div className="flex gap-1">
                    {row.original.state !== 'closed' && (
                      <SeatActions
                        key={row.original.revision}
                        row={row.original}
                        org={org}
                        view={view}
                        save={save}
                        reviewPay={reviewPay}
                      />
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-expanded={row.getIsExpanded()}
                      onClick={row.getToggleExpandedHandler()}
                    >
                      歷任紀錄
                    </Button>
                  </div>
                </SeatRow>
                {view.owner && row.getIsExpanded() && (
                  <TableRow>
                    <TableCell colSpan={span} className="bg-muted/30 p-4">
                      <History row={row.original} org={org} submit={submit} />
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            ))}
            {!rows.length && (
              <TableRow>
                <TableCell colSpan={span} className="py-8 text-center text-muted-foreground">
                  {data.length ? '沒有符合的資料' : '尚無編制'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {view.owner && (
        <p className="text-xs text-muted-foreground">
          編制欄位變更後自動儲存。使用「管理」指派、調職或結束任職。
        </p>
      )}
    </>
  )
}
export function PositionsPanel(props: PanelProps) {
  const { org, submit } = props
  const query = useRoster({ org, submit })
  const client = useQueryClient()
  const mutation = useMutation({
    mutationFn: async (input: PositionInput) => {
      const result = await submit(input)
      if (!positionsApi.positions[input.action].response(result)) throw Error('Invalid response')
    },
    retry: false,
    onSettled: async (_, error, input) => {
      if (!error && input.action === 'configureTeam') props.onConfigured()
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

  return (
    <section className="grid min-w-0 gap-4">
      {query.isError && (
        <p role="alert">
          資料更新失敗，請重新確認權限。
          <Button onClick={() => void query.refetch()}>重新載入</Button>
        </p>
      )}

      <Seats {...props} view={view} save={mutation.mutateAsync} />
    </section>
  )
}
