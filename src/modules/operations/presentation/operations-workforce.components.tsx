import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { Label } from '@/interfaces/shadcn/label'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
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
import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'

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

function SalaryBandTable({ rows }: { rows: ReadonlyArray<SalaryBandTableRow> }) {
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

type Post = (operation: Record<string, unknown>) => Promise<unknown>
type LocationPolicy = {
  mode: 'unrestricted' | 'location_required' | 'geofence_required'
  maxAccuracy: number
  latitude?: number
  longitude?: number
  radius?: number
}
type SalaryBandRow = {
  jobGradeId: string
  minimum: number
  midpoint: number
  maximum: number
}
function captureLocation() {
  return new Promise<{ latitude: number; longitude: number; accuracy: number; capturedAt: number }>(
    (resolve, reject) => {
      if (!('geolocation' in navigator)) {
        reject(Error('此裝置不支援定位'))
        return
      }
      navigator.geolocation.getCurrentPosition(
        ({ coords, timestamp }) =>
          resolve({
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy,
            capturedAt: Math.round(timestamp),
          }),
        () => reject(Error('無法取得定位，請確認定位授權並重試。')),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
      )
    },
  )
}
export type WorkforceView = {
  activeLocationPolicy: LocationPolicy | null
  settlementRows: Array<{
    attendanceId: string
    label: string
    amount: number
    canDecide: boolean
    canPay: boolean
  }>
  completedAttendances: Array<{ id: string; label: string; clockInAt: number; clockOutAt: number }>
  members: Array<{ id: string; label: string }>
  attendance: { organizationId: string; clockInAt: number } | null
  grades: Array<{ id: string; code: string; name: string }>
  bands?: Array<SalaryBandRow>
  salaryRequests: Array<{
    id: string
    jobGradeId: string
    minimum: number
    midpoint: number
    maximum: number
  }>
  compensationRequests: Array<{
    id: string
    accountId: string
    label: string
    jobGradeId: string
    rate: number
    effectiveFrom: number
  }>
}
type Field = readonly [name: string, label: string, type?: string]
type WorkforceSection = 'attendance' | 'salaryBand' | 'compensation' | 'settlement'

const sectionTitles: Record<WorkforceSection, string> = {
  attendance: '出勤打卡',
  salaryBand: '薪資帶',
  compensation: '個人薪酬',
  settlement: '出勤結算',
}

const actions: Record<
  string,
  { label: string; group: WorkforceSection; fields: ReadonlyArray<Field> }
> = {
  clockIn: { label: '上班打卡', group: 'attendance', fields: [['repositoryName', '場域名稱']] },
  transferAttendance: {
    label: '切換場域',
    group: 'attendance',
    fields: [['repositoryName', '場域名稱']],
  },
  clockOut: { label: '下班打卡', group: 'attendance', fields: [] },
  createGrade: {
    label: '建立職級',
    group: 'salaryBand',
    fields: [
      ['code', '職級代碼'],
      ['name', '名稱'],
      ['rank', '排序', 'number'],
    ],
  },
  proposeSalaryBand: {
    label: '申請薪資帶',
    group: 'salaryBand',
    fields: [
      ['jobGradeId', '職級'],
      ['minimum', '每小時下限', 'number'],
      ['midpoint', '每小時中點', 'number'],
      ['maximum', '每小時上限', 'number'],
    ],
  },
  decideSalaryBand: {
    label: '審核薪資帶',
    group: 'salaryBand',
    fields: [
      ['id', '待審批申請'],
      ['reason', '理由'],
    ],
  },
  proposeCompensation: {
    label: '申請個人薪酬',
    group: 'compensation',
    fields: [
      ['accountId', '成員'],
      ['jobGradeId', '職級'],
      ['rate', '每小時費率（Contribution）', 'number'],
      ['effectiveFrom', '生效時間', 'datetime-local'],
    ],
  },
  decideCompensation: {
    label: '審核個人薪酬',
    group: 'compensation',
    fields: [
      ['id', '待審批申請'],
      ['reason', '理由'],
    ],
  },
  proposeSettlement: {
    label: '建立結算',
    group: 'settlement',
    fields: [['attendanceId', '出勤紀錄']],
  },
  decideSettlement: {
    label: '審核結算',
    group: 'settlement',
    fields: [
      ['attendanceId', '出勤紀錄'],
      ['reason', '理由'],
    ],
  },
  paySettlement: {
    label: '支付結算',
    group: 'settlement',
    fields: [['attendanceId', '出勤紀錄']],
  },
}

export function OperationsWorkforce({
  organizationId,
  section,
  canAdmin,
  repositories,
  view,
  viewError,
  onReload,
  post,
}: {
  organizationId: string
  section: WorkforceSection
  canAdmin: boolean
  repositories: ReadonlyArray<{ name: string; permission: string }>
  view: WorkforceView | null
  viewError: boolean
  onReload: () => void
  post: Post
}) {
  const [policyRepo, setPolicyRepo] = useState('')
  const [policy, setPolicy] = useState<LocationPolicy | null>(null)
  const [action, setAction] = useState('')
  const [selectedGradeId, setSelectedGradeId] = useState('')

  const [outcome, setOutcome] = useState<
    { kind: 'idle' | 'busy' } | { kind: 'success' | 'error'; message: string }
  >({ kind: 'idle' })
  const busy = outcome.kind === 'busy'
  const result = outcome.kind === 'success' ? outcome.message : ''
  const error = outcome.kind === 'error' ? outcome.message : ''

  const bands = view?.bands ?? []
  const grades = view?.grades ?? []
  const available = Object.entries(actions).filter(([key, config]) => {
    if (config.group !== section) return false
    if (key === 'clockIn') return !!view && !view.attendance
    if (key === 'clockOut') return !!view?.attendance
    if (key === 'transferAttendance') return view?.attendance?.organizationId === organizationId
    return canAdmin
  })
  const selected = available.find(([key]) => key === action)
  const gradeName = (id: string) => grades.find((grade) => grade.id === id)?.name ?? '職級'
  const requests =
    action === 'decideSalaryBand'
      ? (view?.salaryRequests ?? []).map((r) => ({
          id: r.id,
          label:
            gradeName(r.jobGradeId) + ' · ' + r.minimum + ' / ' + r.midpoint + ' / ' + r.maximum,
        }))
      : (view?.compensationRequests ?? []).map((r) => ({
          id: r.id,
          label:
            gradeName(r.jobGradeId) +
            ' · 每小時 ' +
            r.rate +
            ' · ' +
            new Date(r.effectiveFrom).toLocaleString('zh-TW') +
            ' · ' +
            r.label,
        }))
  const attendanceChoices =
    action === 'proposeSettlement'
      ? (view?.completedAttendances ?? []).map((row) => ({
          id: row.id,
          label:
            row.label +
            ' · ' +
            new Date(row.clockInAt).toLocaleString('zh-TW') +
            ' – ' +
            new Date(row.clockOutAt).toLocaleString('zh-TW'),
        }))
      : (view?.settlementRows ?? [])
          .filter((row) => (action === 'decideSettlement' ? row.canDecide : row.canPay))
          .map((row) => ({
            id: row.attendanceId,
            label: row.label + ' · ' + row.amount + ' Contribution',
          }))
  const writable = repositories.filter((repo) => ['write', 'admin'].includes(repo.permission))
  const effectiveGradeId = selectedGradeId || (grades.length === 1 ? grades[0].id : '')
  const activeBandForGrade = effectiveGradeId
    ? bands.find((item) => item.jobGradeId === effectiveGradeId)
    : undefined

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (!selected || busy) return
    const [key, config] = selected
    const operation: Record<string, unknown> = { action: key, organizationId }
    for (const [name, , type] of config.fields) {
      const raw = form.get(name)
      const value = typeof raw === 'string' ? raw.trim() : ''
      operation[name] =
        type === 'number'
          ? Number(value)
          : type === 'datetime-local'
            ? new Date(value).getTime()
            : value
    }
    if (key === 'proposeSalaryBand') {
      const min = Number(operation.minimum)
      const mid = Number(operation.midpoint)
      const max = Number(operation.maximum)
      if (min > mid || mid > max) {
        setOutcome({ kind: 'error', message: '薪資帶須符合「下限 ≤ 中點 ≤ 上限」。' })
        return
      }
    }
    if (key.startsWith('decide')) operation.status = form.get('status')
    setOutcome({ kind: 'busy' })
    try {
      if (['clockIn', 'transferAttendance', 'clockOut'].includes(key)) {
        const currentPolicy =
          key === 'clockOut'
            ? view?.activeLocationPolicy
            : ((await post({
                action: 'locationPolicy',
                organizationId,
                repositoryName: operation.repositoryName,
              })) as LocationPolicy)
        if (currentPolicy && currentPolicy.mode !== 'unrestricted') {
          try {
            operation.location = await captureLocation()
          } catch (cause) {
            setOutcome({
              kind: 'error',
              message: cause instanceof Error ? cause.message : '定位失敗',
            })
            return
          }
        }
      }
      await post(operation)
      setOutcome({ kind: 'success', message: config.label + '完成' })
      setAction('')
      setSelectedGradeId('')
      onReload()
    } catch {
      setOutcome({ kind: 'error', message: '操作失敗，請確認資料、權限及目前狀態。' })
    }
  }

  function renderForm() {
    if (!selected) return null
    const [key, config] = selected
    const fieldNames = new Set(config.fields.map(([name]) => name))
    const missingChoices =
      (fieldNames.has('attendanceId') && !attendanceChoices.length) ||
      (fieldNames.has('accountId') && !view?.members.length) ||
      (fieldNames.has('id') && !requests.length) ||
      (fieldNames.has('jobGradeId') && !grades.length) ||
      (fieldNames.has('repositoryName') && !writable.length)

    const emptyHint =
      fieldNames.has('repositoryName') && !writable.length
        ? '尚未有可寫入的組織儲存庫作為工作場域，請先於「儲存庫」建立或取得寫入權限。'
        : fieldNames.has('jobGradeId') && !grades.length
          ? '尚未建立任何職級，請先點擊「建立職級」。'
          : fieldNames.has('id') && !requests.length
            ? '目前無可審核項目（提案人不可審核自己的申請，須由另一位組織擁有者審核）。'
            : '目前沒有可選擇的資料或待審批項目。'

    return (
      <form
        key={key}
        className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4"
        onSubmit={(event) => void submit(event)}
      >
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold">{config.label}</h4>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            className="shrink-0 whitespace-nowrap"
            onClick={() => setAction('')}
          >
            取消
          </Button>
        </div>

        {key === 'proposeSalaryBand' && (
          <p className="text-xs text-muted-foreground">
            數值規則：下限 ≤ 中點 ≤ 上限；送出後須由另一位組織擁有者審核才會生效。
          </p>
        )}

        {key === 'proposeCompensation' && effectiveGradeId && (
          <p className="text-xs text-muted-foreground tabular-nums">
            {activeBandForGrade
              ? `此職級生效薪資帶：${activeBandForGrade.minimum} – ${activeBandForGrade.maximum}（中點 ${activeBandForGrade.midpoint}）`
              : '此職級尚未有核准生效的薪資帶，請先至「薪資帶」完成審核。'}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {config.fields.map(([name, label, type]) => (
            <Label key={name} className="grid gap-1.5">
              <span>{label}</span>
              {name === 'repositoryName' ? (
                <NativeSelect
                  name={name}
                  required
                  disabled={busy || !writable.length}
                  defaultValue={writable.length === 1 ? writable[0].name : ''}
                  className="w-full"
                >
                  <NativeSelectOption value="">選擇工作場域</NativeSelectOption>
                  {writable.map((repo) => (
                    <NativeSelectOption key={repo.name} value={repo.name}>
                      {repo.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : name === 'jobGradeId' ? (
                <NativeSelect
                  name={name}
                  required
                  disabled={busy || !grades.length}
                  value={effectiveGradeId}
                  onChange={(event) => setSelectedGradeId(event.target.value)}
                  className="w-full"
                >
                  <NativeSelectOption value="">選擇職級</NativeSelectOption>
                  {grades.map((grade) => (
                    <NativeSelectOption key={grade.id} value={grade.id}>
                      {grade.code} · {grade.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : name === 'attendanceId' ? (
                <NativeSelect
                  name={name}
                  required
                  disabled={busy || !attendanceChoices.length}
                  defaultValue=""
                  className="w-full"
                >
                  <NativeSelectOption value="">選擇出勤或結算紀錄</NativeSelectOption>
                  {attendanceChoices.map((row) => (
                    <NativeSelectOption key={row.id} value={row.id}>
                      {row.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : name === 'accountId' ? (
                <NativeSelect
                  name={name}
                  required
                  disabled={busy || !view?.members.length}
                  defaultValue=""
                  className="w-full"
                >
                  <NativeSelectOption value="">選擇成員</NativeSelectOption>
                  {view?.members.map((member) => (
                    <NativeSelectOption key={member.id} value={member.id}>
                      {member.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : name === 'id' ? (
                <NativeSelect
                  name={name}
                  required
                  disabled={busy || !requests.length}
                  defaultValue=""
                  className="w-full"
                >
                  <NativeSelectOption value="">選擇待審批申請</NativeSelectOption>
                  {requests.map((request) => (
                    <NativeSelectOption key={request.id} value={request.id}>
                      {request.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : (
                <Input
                  name={name}
                  type={type ?? 'text'}
                  min={type === 'number' ? 0 : undefined}
                  required
                  disabled={busy}
                  className="h-10 tabular-nums"
                />
              )}
            </Label>
          ))}
          {key.startsWith('decide') && (
            <Label className="grid gap-1.5">
              <span>決定</span>
              <NativeSelect
                name="status"
                required
                defaultValue=""
                disabled={busy}
                className="w-full"
              >
                <NativeSelectOption value="">選擇審批決定</NativeSelectOption>
                <NativeSelectOption value="approved">核准</NativeSelectOption>
                <NativeSelectOption value="rejected">駁回</NativeSelectOption>
              </NativeSelect>
            </Label>
          )}
        </div>

        {missingChoices && <p className="text-xs text-muted-foreground">{emptyHint}</p>}

        <div>
          <Button
            className="h-10 shrink-0 px-4 whitespace-nowrap"
            disabled={busy || missingChoices}
            type="submit"
          >
            {busy ? '處理中' : '確認' + config.label}
          </Button>
        </div>
      </form>
    )
  }

  return (
    <section className="grid gap-5 rounded-xl border border-border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold tracking-tight">{sectionTitles[section]}</h2>
        <p role="status" className="text-xs text-muted-foreground tabular-nums">
          {viewError
            ? '無法載入資料'
            : !view
              ? '載入中…'
              : section === 'attendance'
                ? view.attendance
                  ? '上班中 · ' + new Date(view.attendance.clockInAt).toLocaleString('zh-TW')
                  : '尚未上班'
                : section === 'salaryBand'
                  ? `職級 ${grades.length} · 生效 ${bands.length} · 待審 ${view.salaryRequests.length}`
                  : section === 'compensation'
                    ? `待審 ${view.compensationRequests.length}`
                    : `待建立 ${view.completedAttendances.length} · 待審 ${view.settlementRows.filter((row) => row.canDecide).length} · 待付 ${view.settlementRows.filter((row) => row.canPay).length}`}
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {result && (
        <p
          role="status"
          className="rounded-lg border border-border bg-muted/60 px-3.5 py-2.5 text-sm"
        >
          {result}
        </p>
      )}

      {viewError && (
        <div>
          <Button type="button" variant="outline" size="sm" onClick={onReload}>
            重新載入
          </Button>
        </div>
      )}

      {section === 'salaryBand' && (
        <>
          <p className="text-xs text-muted-foreground">
            流程：① 建立職級 → ② 申請薪資帶（下限 ≤ 中點 ≤ 上限）→ ③ 由另一位組織擁有者審核生效。
          </p>
          {grades.length > 0 && (
            <SalaryBandTable
              rows={grades.map((grade) => {
                const band = bands.find((item) => item.jobGradeId === grade.id)
                return {
                  id: grade.id,
                  code: grade.code,
                  name: grade.name,
                  minimum: band?.minimum ?? null,
                  midpoint: band?.midpoint ?? null,
                  maximum: band?.maximum ?? null,
                }
              })}
            />
          )}
        </>
      )}

      {available.length > 0 && (
        <div
          className="flex flex-wrap gap-2"
          aria-label={section === 'attendance' ? '出勤操作' : undefined}
        >
          {available.map(([key, config]) => (
            <Button
              key={key}
              type="button"
              variant={action === key ? 'default' : 'outline'}
              aria-pressed={action === key}
              disabled={busy}
              className="h-10 shrink-0 px-4 whitespace-nowrap"
              onClick={() => {
                setAction((prev) => (prev === key ? '' : key))
                setSelectedGradeId('')
                setOutcome({ kind: 'idle' })
              }}
            >
              {config.label}
            </Button>
          ))}
        </div>
      )}

      {renderForm()}

      {section === 'attendance' && canAdmin && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">
            工作場域定位政策
          </summary>
          <div className="mt-3 grid gap-3 rounded-lg border border-border bg-muted/20 p-4">
            <NativeSelect
              aria-label="設定場域"
              value={policyRepo}
              disabled={busy}
              className="w-full"
              onChange={async (event) => {
                const repositoryName = event.target.value
                setPolicyRepo(repositoryName)
                setPolicy(null)
                if (!repositoryName) return
                setOutcome({ kind: 'busy' })
                try {
                  setPolicy(
                    (await post({
                      action: 'locationPolicy',
                      organizationId,
                      repositoryName,
                    })) as LocationPolicy,
                  )
                  setOutcome({ kind: 'idle' })
                } catch {
                  setOutcome({ kind: 'error', message: '無法載入定位政策' })
                }
              }}
            >
              <NativeSelectOption value="">選擇場域</NativeSelectOption>
              {writable.map((repo) => (
                <NativeSelectOption key={repo.name} value={repo.name}>
                  {repo.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            {policy && (
              <div className="grid gap-3 sm:grid-cols-2">
                <NativeSelect
                  aria-label="定位政策"
                  value={policy.mode}
                  disabled={busy}
                  className="w-full"
                  onChange={(event) =>
                    setPolicy({ ...policy, mode: event.target.value as LocationPolicy['mode'] })
                  }
                >
                  <NativeSelectOption value="unrestricted">遠端／不要求定位</NativeSelectOption>
                  <NativeSelectOption value="location_required">要求定位</NativeSelectOption>
                  <NativeSelectOption value="geofence_required">地理圍欄</NativeSelectOption>
                </NativeSelect>
                {policy.mode !== 'unrestricted' && (
                  <Label className="grid gap-1.5">
                    <span>最大定位誤差（公尺）</span>
                    <Input
                      type="number"
                      min={1}
                      max={10000}
                      className="tabular-nums"
                      value={policy.maxAccuracy}
                      onChange={(event) =>
                        setPolicy({ ...policy, maxAccuracy: Number(event.target.value) })
                      }
                    />
                  </Label>
                )}
                {policy.mode === 'geofence_required' && (
                  <>
                    <div className="grid gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={busy}
                        onClick={async () => {
                          setOutcome({ kind: 'busy' })
                          try {
                            const location = await captureLocation()
                            setPolicy({
                              ...policy,
                              latitude: location.latitude,
                              longitude: location.longitude,
                              radius: policy.radius ?? 150,
                            })
                            setOutcome({ kind: 'idle' })
                          } catch {
                            setOutcome({ kind: 'error', message: '無法取得場域定位' })
                          }
                        }}
                      >
                        使用目前位置設定場域中心
                      </Button>
                      <p className="text-xs text-muted-foreground">
                        {policy.latitude === undefined ? '尚未設定中心' : '已設定場域中心'}
                      </p>
                    </div>
                    <Label className="grid gap-1.5">
                      <span>圍欄半徑（公尺）</span>
                      <Input
                        type="number"
                        min={1}
                        max={100000}
                        className="tabular-nums"
                        value={policy.radius ?? 150}
                        onChange={(event) =>
                          setPolicy({ ...policy, radius: Number(event.target.value) })
                        }
                      />
                    </Label>
                  </>
                )}
                <div className="sm:col-span-2">
                  <Button
                    type="button"
                    disabled={
                      busy || (policy.mode === 'geofence_required' && policy.latitude === undefined)
                    }
                    onClick={async () => {
                      setOutcome({ kind: 'busy' })
                      try {
                        setPolicy(
                          (await post({
                            action: 'configureLocationPolicy',
                            organizationId,
                            repositoryName: policyRepo,
                            policy,
                          })) as LocationPolicy,
                        )
                        setOutcome({ kind: 'success', message: '定位政策已儲存' })
                        onReload()
                      } catch {
                        setOutcome({ kind: 'error', message: '定位政策儲存失敗' })
                      }
                    }}
                  >
                    儲存定位政策
                  </Button>
                </div>
              </div>
            )}
          </div>
        </details>
      )}
    </section>
  )
}
