import { Button } from '@/interfaces/shadcn/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/interfaces/shadcn/table'
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import { useMemo } from 'react'

type SalaryBandTableRow = {
  id: string
  code: string
  name: string
  minimum: number | null
  midpoint: number | null
  maximum: number | null
}

const salaryBandFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
})

const salaryBandColumnHelper = createColumnHelper<typeof salaryBandFeatures, SalaryBandTableRow>()

const salaryBandColumns = salaryBandColumnHelper.columns([
  salaryBandColumnHelper.accessor('code', {
    header: '代碼',
    cell: (info) => <span className="font-mono text-xs">{info.getValue()}</span>,
  }),
  salaryBandColumnHelper.accessor('name', {
    header: '職級',
    cell: (info) => <span className="font-medium">{info.getValue()}</span>,
  }),
  salaryBandColumnHelper.accessor('minimum', {
    header: '下限',
    sortFn: 'basic',
    sortUndefined: 'last',
    cell: (info) => {
      const value = info.getValue()
      return value === null ? (
        <span className="text-xs text-muted-foreground">未核准</span>
      ) : (
        <span className="font-mono tabular-nums">{value}</span>
      )
    },
  }),
  salaryBandColumnHelper.accessor('midpoint', {
    header: '中點',
    sortFn: 'basic',
    sortUndefined: 'last',
    cell: (info) => {
      const value = info.getValue()
      return value === null ? (
        <span className="text-xs text-muted-foreground">—</span>
      ) : (
        <span className="font-mono tabular-nums">{value}</span>
      )
    },
  }),
  salaryBandColumnHelper.accessor('maximum', {
    header: '上限',
    sortFn: 'basic',
    sortUndefined: 'last',
    cell: (info) => {
      const value = info.getValue()
      return value === null ? (
        <span className="text-xs text-muted-foreground">—</span>
      ) : (
        <span className="font-mono tabular-nums">{value}</span>
      )
    },
  }),
])

export function SalaryBandTable({ rows }: { rows: ReadonlyArray<SalaryBandTableRow> }) {
  const data = useMemo(() => [...rows], [rows])
  const table = useTable({
    features: salaryBandFeatures,
    columns: salaryBandColumns,
    data,
  })
  return (
    <Table>
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id}>
            {group.headers.map((header) => {
              const sorted = header.column.getIsSorted()
              const numeric =
                header.column.id === 'minimum' ||
                header.column.id === 'midpoint' ||
                header.column.id === 'maximum'
              return (
                <TableHead key={header.id} className={numeric ? 'text-right' : undefined}>
                  {header.isPlaceholder ? null : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className={
                        numeric ? 'ml-auto h-7 px-2 font-medium' : '-ml-2 h-7 px-2 font-medium'
                      }
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      <table.FlexRender header={header} />
                      <span aria-hidden="true" className="ml-1 text-[10px] text-muted-foreground">
                        {sorted === 'asc' ? '▲' : sorted === 'desc' ? '▼' : '↕'}
                      </span>
                    </Button>
                  )}
                </TableHead>
              )
            })}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id}>
            {row.getAllCells().map((cell) => {
              const numeric =
                cell.column.id === 'minimum' ||
                cell.column.id === 'midpoint' ||
                cell.column.id === 'maximum'
              return (
                <TableCell key={cell.id} className={numeric ? 'text-right' : undefined}>
                  <table.FlexRender cell={cell} />
                </TableCell>
              )
            })}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
