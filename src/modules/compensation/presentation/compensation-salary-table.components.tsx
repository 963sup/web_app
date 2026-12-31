import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { useState } from 'react'
import { availablePositions } from '../../../shared/kernel/job-code'
import { useForm } from '@tanstack/react-form'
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

type Band = NonNullable<View['bands']>[number]
type Cell = { jobCode: string; band?: Band }
type Submit = (input: PayCommand) => Promise<boolean>
function percent(n: number, d: number) {
  return d > 0 ? ((100 * n) / d).toFixed(1) + '%' : '—'
}
function CellForm({
  cell,
  org,
  submit,
  close,
  busy,
}: {
  cell: Cell
  org: string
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
          jobCode: cell.jobCode,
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
      <strong>{cell.jobCode}</strong>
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
  const [family, select] = useState('')
  const [editing, edit] = useState<string>()
  const catalog = view.catalog ?? []
  const roles = availablePositions(catalog, family)
  const levels = Array.from(
    { length: Math.max(0, ...roles.map((e) => e.maxGrade)) },
    (_, i) => i + 1,
  )
  const bands = new Map(view.bands?.map((b) => [b.jobCode, b]))
  return (
    <div className="grid gap-3 min-w-0">
      <label>
        職系{' '}
        <NativeSelect
          aria-label="篩選職系"
          value={family}
          disabled={busy}
          onChange={(event) => {
            select(event.target.value)
            edit(undefined)
          }}
        >
          <NativeSelectOption value="">全部職系</NativeSelectOption>
          {catalog
            .filter((e) => !e.maxGrade && e.active)
            .map((e) => (
              <NativeSelectOption key={e.code} value={e.code}>
                {e.code} · {e.name}
              </NativeSelectOption>
            ))}
        </NativeSelect>
      </label>
      {!roles.length ? (
        <p>請先建立有效職系與職位。</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>職位</TableHead>
              {levels.map((n) => (
                <TableHead key={n}>{n} 等 · 每小時</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {roles.map((r) => (
              <TableRow key={r.code}>
                <TableCell>
                  {r.code} · {r.name}
                </TableCell>
                {levels.map((n) => {
                  const jobCode = r.code + n,
                    band = bands.get(jobCode),
                    next = bands.get(r.code + (n + 1))
                  return (
                    <TableCell key={n}>
                      {n > r.maxGrade ? (
                        '—'
                      ) : editing === jobCode ? (
                        <CellForm
                          cell={{ jobCode, band }}
                          org={org}
                          busy={busy}
                          submit={submit}
                          close={() => edit(undefined)}
                        />
                      ) : (
                        <>
                          <Button
                            disabled={busy}
                            variant="outline"
                            aria-label={'編輯 ' + jobCode + ' 薪資帶'}
                            onClick={() => edit(jobCode)}
                          >
                            {jobCode}
                          </Button>
                          {band ? (
                            <div>
                              {[band.minimum, band.midpoint, band.maximum].join(' / ')}
                              <p>
                                幅寬{' '}
                                <span>{percent(band.maximum - band.minimum, band.minimum)}</span>
                              </p>
                              {next && n < r.maxGrade && (
                                <p>
                                  中點增幅 {percent(next.midpoint - band.midpoint, band.midpoint)} ·
                                  重疊額{' '}
                                  {Math.max(
                                    0,
                                    Math.min(band.maximum, next.maximum) -
                                      Math.max(band.minimum, next.minimum),
                                  )}
                                </p>
                              )}
                            </div>
                          ) : (
                            ' 尚未設定'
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
      )}
    </div>
  )
}
