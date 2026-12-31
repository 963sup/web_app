import { Checkbox } from '@/interfaces/shadcn/checkbox'
import { useMemo, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { createColumnHelper, tableFeatures, useTable } from '@tanstack/react-table'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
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

type Grade = View['grades'][number]
type Band = NonNullable<View['bands']>[number]
type Cell = { grade: Grade; family?: Grade; band?: Band }
type Submit = (input: PayCommand) => Promise<boolean>
function percent(n: number, d: number) {
  return d > 0 ? ((100 * n) / d).toFixed(1) + '%' : '—'
}
function CellForm({
  cell,
  org,
  switching,
  submit,
  close,
  busy,
}: {
  cell: Cell
  org: string
  switching: boolean
  submit: Submit
  close: () => void
  busy: boolean
}) {
  const [error, setError] = useState('')
  const form = useForm({
    defaultValues: {
      minimum: String(cell.band?.minimum ?? ''),
      midpoint: String(cell.band?.midpoint ?? ''),
      maximum: String(cell.band?.maximum ?? ''),
      activate: false,
    },
    onSubmit: async ({ value }) => {
      const minimum = Number(value.minimum),
        midpoint = Number(value.midpoint),
        maximum = Number(value.maximum)
      if (
        ![minimum, midpoint, maximum].every((n) => Number.isSafeInteger(n) && n >= 0) ||
        minimum > midpoint ||
        midpoint > maximum
      ) {
        setError('請輸入非負整數，下限 ≤ 中點 ≤ 上限。')
        return
      }
      if (
        await submit({
          action: 'proposeSalaryBand',
          organizationId: org,
          jobGradeId: cell.grade.id,
          ...(cell.family ? { familyId: cell.family.id } : {}),
          ...(value.activate ? { activate: true } : {}),
          minimum,
          midpoint,
          maximum,
        })
      )
        close()
    },
  })
  return (
    <form
      className="grid min-w-56 gap-2 rounded-lg border p-3"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <strong>
        {cell.grade.code} · {cell.family?.name ?? '共用'}
      </strong>
      {(
        [
          ['minimum', '下限'],
          ['midpoint', '中點'],
          ['maximum', '上限'],
        ] as const
      ).map(([key, label]) => (
        <form.Field key={key} name={key}>
          {(field) => (
            <label className="flex items-center gap-2">
              {label}
              <Input
                required
                aria-label={label}
                type="number"
                min={0}
                step={1}
                value={field.state.value}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </label>
          )}
        </form.Field>
      ))}
      {switching && (
        <form.Field name="activate">
          {(field) => (
            <label className="whitespace-normal">
              <Checkbox
                checked={field.state.value}
                onCheckedChange={(checked) => field.handleChange(checked)}
              />{' '}
              一併申請切換全組織選帶模式
            </label>
          )}
        </form.Field>
      )}
      {error && <p role="alert">{error}</p>}
      <Button type="submit" disabled={busy}>
        確認申請薪資帶
      </Button>
      <Button type="button" variant="ghost" disabled={busy} onClick={close}>
        取消
      </Button>
    </form>
  )
}
const features = tableFeatures({})
const helper = createColumnHelper<typeof features, Grade>()
export function SalaryBandTable({
  view,
  org,
  submit,
  busy,
}: {
  view: View
  org: string
  submit: Submit
  busy: boolean
}) {
  const [familyMode, select] = useState(!!view.familyMode)
  const [editing, edit] = useState<Cell>()
  const switching = familyMode !== !!view.familyMode
  const data = useMemo(() => [...view.grades], [view.grades])
  const families = useMemo(
    () => (familyMode ? (view.families ?? []) : [undefined]),
    [view.families, familyMode],
  )
  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor('code', { header: '職等' }),
        ...families.map((f) =>
          helper.display({
            id: f?.id ?? 'common',
            header: f ? f.code + ' · ' + f.name : '共用薪資帶',
          }),
        ),
      ]),
    [families],
  )
  const table = useTable({ features, columns, data })
  const bands = new Map(view.bands?.map((b) => [b.jobGradeId + ':' + (b.familyId ?? ''), b]))
  const mode = familyMode ? '職系 × 職等' : '職等制'
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {[false, true].map((value) => (
          <Button
            key={String(value)}
            variant={value === familyMode ? 'default' : 'outline'}
            aria-pressed={value === familyMode}
            disabled={busy || !!editing}
            onClick={() => select(value)}
          >
            {value ? '職系 × 職等' : '職等制'}
            {value === !!view.familyMode ? ' · 生效中' : ''}
          </Button>
        ))}
      </div>
      {switching && (
        <p className="rounded-lg border p-3 text-sm">
          正在準備{mode}。先逐格核准，再於最後一格申請切換。另一位 Owner
          核准時，所有未關閉職位都須有對應帶。
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        每小時 Contribution · 下限／中點／上限。點選儲存格提案。相鄰指標依同欄下一職等計算。
      </p>
      {!data.length || !families.length ? (
        <p>請先建立{!data.length ? '職等' : '職系'}。</p>
      ) : (
        <div className="min-w-0 rounded-xl border">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((group) => (
                <TableRow key={group.id}>
                  {group.headers.map((h) => (
                    <TableHead key={h.id}>
                      <table.FlexRender header={h} />
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.map(({ original: grade, index }) => (
                <TableRow key={grade.id}>
                  <TableCell className="sticky left-0 bg-background font-medium">
                    {grade.code}
                    <br />
                    {grade.name}
                  </TableCell>
                  {families.map((family) => {
                    const suffix = ':' + (family?.id ?? ''),
                      band = bands.get(grade.id + suffix),
                      next = bands.get(data[index + 1]?.id + suffix)
                    const active =
                      editing && editing.grade.id === grade.id && editing.family?.id === family?.id
                    return (
                      <TableCell key={suffix}>
                        {active ? (
                          <CellForm
                            cell={editing}
                            switching={switching}
                            submit={submit}
                            org={org}
                            busy={busy}
                            close={() => edit(undefined)}
                          />
                        ) : (
                          <>
                            <Button
                              aria-label={
                                '編輯 ' + grade.code + ' ' + (family?.name ?? '共用') + ' 薪資帶'
                              }
                              variant="outline"
                              disabled={busy || !!editing}
                              onClick={() => edit({ grade, family, band })}
                            >
                              {band
                                ? [band.minimum, band.midpoint, band.maximum].join(' / ')
                                : '＋ 待設定'}
                            </Button>
                            {band && (
                              <div className="mt-1 grid text-xs text-muted-foreground">
                                <span>
                                  展幅{' '}
                                  <span>{percent(band.maximum - band.minimum, band.minimum)}</span>
                                </span>
                                {next && (
                                  <>
                                    <span>
                                      中點增幅{' '}
                                      {percent(next.midpoint - band.midpoint, band.midpoint)}
                                    </span>
                                    <span>
                                      重疊額{' '}
                                      {Math.max(
                                        0,
                                        Math.min(next.maximum, band.maximum) -
                                          Math.max(next.minimum, band.minimum),
                                      )}
                                    </span>
                                  </>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
