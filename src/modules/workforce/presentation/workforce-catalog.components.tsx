import { parseJob } from '../../../shared/kernel/job-code'
import { useMemo, useState } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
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

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from '@/interfaces/shadcn/sheet'
import { CatalogRow, NewRow, useDirtyRows } from './workforce-inline.components'
import type { EditProps, Entry } from './workforce-inline.components'

export function SortHead({
  column,
}: {
  column: {
    columnDef: { header?: unknown }
    getIsSorted: () => false | 'asc' | 'desc'
    getToggleSortingHandler: () => ((event: unknown) => void) | undefined
  }
}) {
  const dir = column.getIsSorted()
  return (
    <TableHead aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}>
      <Button variant="ghost" size="sm" onClick={column.getToggleSortingHandler()}>
        <span className="sr-only">排序依據</span>
        {String(column.columnDef.header)}
        <span aria-hidden="true">{dir === 'asc' ? '↑' : dir === 'desc' ? '↓' : '↕'}</span>
      </Button>
    </TableHead>
  )
}
const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
})

const helper = createColumnHelper<typeof features, Entry>()
const columns = helper.columns([
  helper.accessor('code', { header: '代碼' }),
  helper.accessor('name', { header: '名稱' }),
  helper.accessor('maxGrade', { header: '最高職等', sortFn: 'basic' }),
  helper.accessor('count', { header: '編制數', sortFn: 'basic' }),
])
export function CatalogSheet({ disabled, ...props }: EditProps & { disabled: boolean }) {
  const { view } = props
  const [adding, add] = useState<'family' | 'position'>()
  const { dirty, track } = useDirtyRows()
  const [filter, search] = useState('')
  const locked = !!adding || dirty.size > 0
  const data = useMemo(() => {
    const counts = new Map<string, number>()
    for (const row of view.rows) {
      if (row.state === 'closed') continue
      const { family, position } = parseJob(row.jobCode)
      for (const code of [family, position]) counts.set(code, (counts.get(code) ?? 0) + 1)
    }
    const query = filter.trim().toLowerCase()
    return view.catalog
      .filter(
        (e) =>
          dirty.has(e.code) || [e.code, e.name, e.maxGrade].join(' ').toLowerCase().includes(query),
      )
      .map((e) => ({ ...e, count: counts.get(e.code) ?? 0 }))
  }, [view, filter, dirty])
  const table = useTable({ features, columns, data, getRowId: (r) => r.code })
  return (
    <Sheet
      onOpenChange={(open, event) => {
        if (!open && locked) event.cancel()
      }}
    >
      <SheetTrigger disabled={disabled} render={<Button variant="outline" />}>
        職務目錄
      </SheetTrigger>
      <SheetContent className="overflow-y-auto p-5 data-[side=right]:w-full data-[side=right]:sm:max-w-3xl">
        <SheetTitle>職務目錄</SheetTitle>
        <SheetDescription>
          職系使用大寫英文字母，例如 ENG。職位代碼在職系後加一位數，例如 ENG3。最高職等為 1 至 9。
        </SheetDescription>
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label="搜尋職務目錄"
            className="min-w-40 flex-1"
            placeholder="搜尋職系或職位"
            disabled={locked}
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          {view.owner && (
            <>
              <Button
                disabled={locked}
                variant="outline"
                onClick={() => {
                  search('')
                  add('family')
                }}
              >
                新增職系
              </Button>
              <Button
                disabled={locked}
                onClick={() => {
                  search('')
                  add('position')
                }}
              >
                新增職位
              </Button>
            </>
          )}
        </div>
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((g) => (
              <TableRow key={g.id}>
                {g.headers.map((h) => (
                  <SortHead key={h.id} column={h.column} />
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {adding && view.owner && (
              <NewRow {...props} kind={adding} close={() => add(undefined)} span={columns.length} />
            )}
            {table.getRowModel().rows.map((row) => (
              <CatalogRow
                key={row.id}
                {...props}
                item={row.original}
                span={columns.length}
                dirty={track(row.id)}
              />
            ))}
            {!data.length && !adding && (
              <TableRow>
                <TableCell colSpan={columns.length}>
                  {filter ? '沒有符合的資料' : '尚無職系或職位'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        {view.owner && (
          <p className="text-xs text-muted-foreground">
            按 Enter 或離開欄位儲存，Esc 取消。請完成或放棄草稿後再關閉。
          </p>
        )}
      </SheetContent>
    </Sheet>
  )
}
