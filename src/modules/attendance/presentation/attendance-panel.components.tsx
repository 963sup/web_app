import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  AttendanceViewProjection,
  LocationPolicyDto,
} from '../application/attendance-api.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Input, formValue, submitForm } from '@/interfaces/shadcn/input'
import { Label } from '@/interfaces/shadcn/label'
import { NativeSelect, NativeSelectOption, selectOption } from '@/interfaces/shadcn/native-select'
import { useState } from 'react'
import { Link } from '@tanstack/react-router'

type LocationSample = {
  latitude: number
  longitude: number
  accuracy: number
  capturedAt: number
}

function captureLocation() {
  return new Promise<LocationSample>((resolve, reject) => {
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
  })
}

const labels = { clockIn: '上班打卡', transferAttendance: '切換場域', clockOut: '下班打卡' }
type ActionKey = keyof typeof labels
function availableActions(view: AttendanceViewProjection | null, org: string): Array<ActionKey> {
  if (!view) return []
  if (!view.attendance) return ['clockIn']
  return view.attendance.organizationId === org ? ['transferAttendance', 'clockOut'] : ['clockOut']
}
export function AttendancePanel({
  initialAction,
  organizationId,
  canAdmin,
  repositories,
  loadView,
  loadPolicy,
  configurePolicy,
  resolveAddress,
  submitAction,
}: {
  initialAction?: 'clockIn' | 'clockOut'
  organizationId: string
  canAdmin: boolean
  repositories: ReadonlyArray<{ name: string; permission: string }>
  loadView: () => Promise<AttendanceViewProjection>
  loadPolicy: (repositoryName: string) => Promise<LocationPolicyDto>
  resolveAddress: (
    repositoryName: string,
    address: string,
  ) => Promise<{ latitude: number; longitude: number; formattedAddress: string }>
  configurePolicy: (repositoryName: string, policy: LocationPolicyDto) => Promise<LocationPolicyDto>
  submitAction: (
    request:
      | {
          action: 'clockIn' | 'transferAttendance'
          repositoryName: string
          location?: LocationSample
        }
      | { action: 'clockOut'; organizationId: string; location?: LocationSample },
  ) => Promise<unknown>
}) {
  const {
    data: view = null,
    isError: viewError,
    refetch,
  } = useQuery<AttendanceViewProjection>({
    queryKey: ['workspace', 'workforce', organizationId],
    queryFn: loadView,
    enabled: typeof window !== 'undefined',
  })
  const queries = useQueryClient()
  const onReload = () => void refetch()
  const [choice, setAction] = useState<ActionKey | ''>(initialAction ?? '')
  const available = availableActions(viewError ? null : view, organizationId)
  const selected = choice && available.includes(choice) ? choice : ''
  const writable = repositories.filter((repo) => ['write', 'admin'].includes(repo.permission))

  const change = useMutation({
    mutationFn: async ({
      action,
      repositoryName,
    }: {
      action: ActionKey
      repositoryName: string
    }) => {
      const policy =
        action === 'clockOut' ? view?.activeLocationPolicy : await loadPolicy(repositoryName)
      let location: LocationSample | undefined
      if (policy && policy.mode !== 'unrestricted') {
        try {
          location = await captureLocation()
        } catch (cause) {
          throw new LocationFailure(cause instanceof Error ? cause.message : '定位失敗')
        }
      }
      const evidence = location ? { location } : {}
      if (action === 'clockOut') {
        if (!view?.attendance) throw Error('Denied')
        await submitAction({ action, organizationId: view.attendance.organizationId, ...evidence })
      } else await submitAction({ action, repositoryName, ...evidence })
      return action === 'clockOut' ? view?.attendance?.organizationId : undefined
    },
    onSuccess: async (owner) => {
      setAction('')
      await Promise.all([
        refetch(),
        ...[
          ['workday'],
          ['time', owner ?? organizationId],
          ['payroll', owner ?? organizationId],
        ].map((key) => queries.invalidateQueries({ queryKey: ['workspace', ...key] })),
      ])
    },
  })
  const busy = change.isPending
  const error =
    change.error instanceof LocationFailure
      ? change.error.message
      : change.isError
        ? '操作失敗，請確認資料、權限及目前狀態。'
        : ''
  function submit(form: HTMLFormElement) {
    if (selected && !busy && !viewError)
      change.mutate({ action: selected, repositoryName: formValue(form, 'repositoryName') })
  }
  return (
    <section className="grid gap-5">
      <p role="status" className="text-sm font-medium tabular-nums">
        {viewError
          ? '無法載入資料'
          : !view
            ? '載入中…'
            : view.attendance
              ? '上班中 · ' +
                view.attendance.organizationId +
                ' · ' +
                new Date(view.attendance.clockInAt).toLocaleString('zh-TW')
              : '尚未上班'}
      </p>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {change.isSuccess && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3 text-sm"
        >
          <span>{labels[change.variables.action]}完成</span>
          {change.data && (
            <Link
              className="py-2 font-medium text-primary underline"
              to="/$owner"
              params={{ owner: change.data }}
              search={{ section: 'timesheet' }}
            >
              核對 {change.data} 工時 →
            </Link>
          )}
        </div>
      )}
      {viewError && (
        <Button variant="outline" onClick={onReload}>
          重新載入
        </Button>
      )}
      {!selected && available.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="出勤操作">
          {available.map((key) => (
            <Button
              key={key}
              variant={key === 'transferAttendance' ? 'outline' : 'default'}
              disabled={busy}
              className="h-10 shrink-0 px-4 whitespace-nowrap"
              onClick={() => {
                setAction(key)
                change.reset()
              }}
            >
              {labels[key]}
            </Button>
          ))}
        </div>
      )}

      {selected && (
        <form
          key={selected}
          className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4"
          onSubmit={submitForm(submit)}
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-lg font-semibold">{labels[selected]}</h4>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              className="shrink-0 whitespace-nowrap"
              onClick={() => setAction('')}
            >
              取消
            </Button>
          </div>

          <p className="text-sm text-muted-foreground">
            {selected === 'clockOut'
              ? '確認後會結束「' + view?.attendance?.organizationId + '」本次出勤。'
              : selected === 'clockIn'
                ? '選擇本次上班的工作場域。'
                : '確認後會切換到所選場域。'}
            {selected !== 'clockOut'
              ? '若場域要求定位，確認時會取得目前位置。'
              : view?.activeLocationPolicy && view.activeLocationPolicy.mode !== 'unrestricted'
                ? '確認時需要取得目前位置。'
                : ''}
          </p>
          {selected !== 'clockOut' &&
            (writable.length ? (
              <Label className="grid">
                場域名稱
                <NativeSelect
                  name="repositoryName"
                  required
                  disabled={busy}
                  defaultValue={writable.length === 1 ? writable[0].name : ''}
                  className="w-full"
                >
                  <NativeSelectOption value="">選擇工作場域</NativeSelectOption>
                  {writable.map((repo) => selectOption(repo.name))}
                </NativeSelect>
              </Label>
            ) : (
              <p role="status">目前沒有可打卡的工作場域，請先取得組織儲存庫的寫入權限。</p>
            ))}
          <Button
            className="h-11 sm:justify-self-start"
            disabled={busy || (selected !== 'clockOut' && !writable.length)}
            type="submit"
          >
            {busy ? '處理中' : '確認' + labels[selected]}
          </Button>
        </form>
      )}

      {canAdmin && (
        <PolicyEditor
          key={organizationId}
          {...{ organizationId, writable, loadPolicy, configurePolicy, resolveAddress }}
        />
      )}
    </section>
  )
}
class LocationFailure extends Error {}
export function PolicyEditor({
  organizationId,
  writable,
  loadPolicy,
  configurePolicy,
  resolveAddress,
  repositoryName,
}: {
  organizationId: string
  writable?: ReadonlyArray<{ name: string }>
  repositoryName?: string
  loadPolicy: (repositoryName: string) => Promise<LocationPolicyDto>
  resolveAddress: (
    repositoryName: string,
    address: string,
  ) => Promise<{ latitude: number; longitude: number; formattedAddress: string }>
  configurePolicy: (repositoryName: string, policy: LocationPolicyDto) => Promise<LocationPolicyDto>
}) {
  const [policyRepo, setPolicyRepo] = useState(repositoryName ?? '')
  const client = useQueryClient()
  const queryKey = ['workspace', 'attendance-policy', organizationId, policyRepo]
  const [draft, setPolicy] = useState<LocationPolicyDto | null>(null)
  const read = useQuery({
    queryKey,
    queryFn: () => loadPolicy(policyRepo),
    enabled: !!policyRepo,
  })
  const policy = draft ?? read.data
  const lookup = useMutation({
    gcTime: 0,
    mutationFn: (address: string) => resolveAddress(policyRepo, address),
    onSuccess: ({ latitude, longitude }) => {
      if (policy) setPolicy({ ...policy, latitude, longitude })
    },
  })
  const locate = useMutation({
    gcTime: 0,
    mutationFn: captureLocation,
    onSuccess: (location) => {
      if (policy)
        setPolicy({
          ...policy,
          address: undefined,
          latitude: location.latitude,
          longitude: location.longitude,
          radius: policy.radius ?? 150,
        })
    },
  })
  const save = useMutation({
    gcTime: 0,
    mutationFn: (next: LocationPolicyDto) => configurePolicy(policyRepo, next),
    onSuccess: (next) => {
      client.setQueryData(queryKey, next)
      setPolicy(null)
      lookup.reset()
      void client.invalidateQueries({ queryKey: ['workspace', 'workforce', organizationId] })
    },
  })
  const busy = read.isFetching || locate.isPending || lookup.isPending || save.isPending
  function edit(next: LocationPolicyDto) {
    save.reset()
    setPolicy(next)
  }
  const invalidFence =
    policy?.mode === 'geofence_required' &&
    (policy.latitude === undefined ||
      policy.longitude === undefined ||
      !policy.radius ||
      policy.radius < 1 ||
      policy.radius > 100000)
  return (
    <details className="text-sm" open={repositoryName ? true : undefined}>
      <summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">
        {repositoryName ? '工作場域地址與定位政策' : '工作場域定位政策'}
      </summary>
      <div className="mt-3 grid gap-3 rounded-lg border border-border bg-muted/20 p-4">
        {writable && (
          <NativeSelect
            aria-label="設定場域"
            value={policyRepo}
            disabled={busy}
            className="w-full"
            onChange={(event) => {
              lookup.reset()
              setPolicyRepo(event.target.value)
              setPolicy(null)
              locate.reset()
              save.reset()
            }}
          >
            <NativeSelectOption value="">選擇場域</NativeSelectOption>
            {writable.map((repo) => selectOption(repo.name))}
          </NativeSelect>
        )}

        {read.isError && (
          <p role="alert">
            無法載入定位政策<Button onClick={() => void read.refetch()}>重試</Button>
          </p>
        )}
        {save.isError && <p role="alert">定位政策儲存失敗</p>}
        {locate.isError && <p role="alert">無法取得場域定位</p>}
        {save.isSuccess && <p role="status">定位政策已儲存</p>}
        {policy && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2 sm:col-span-2">
              {' '}
              <Label htmlFor="workplace-address">儲存庫地址</Label>
              <Input
                id="workplace-address"
                autoComplete="street-address"
                maxLength={240}
                placeholder="縣市、區、路段與門牌號碼"
                disabled={busy}
                value={policy.address ?? ''}
                onChange={(e) => {
                  lookup.reset()
                  locate.reset()
                  edit({
                    ...policy,
                    address: e.target.value || undefined,
                    latitude: undefined,
                    longitude: undefined,
                  })
                }}
              />
            </div>
            <NativeSelect
              aria-label="定位政策"
              value={policy.mode}
              disabled={busy}
              className="w-full"
              onChange={(event) =>
                edit({ ...policy, mode: event.target.value as LocationPolicyDto['mode'] })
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
                  disabled={busy}
                  value={policy.maxAccuracy || ''}
                  onChange={(event) => edit({ ...policy, maxAccuracy: Number(event.target.value) })}
                />
              </Label>
            )}
            {policy.mode === 'geofence_required' && (
              <>
                <div className="grid gap-2 sm:col-span-2">
                  <p className="text-xs text-muted-foreground">
                    查詢會將地址傳送至 Google Maps。請核對結果，再儲存圍欄。
                  </p>
                  <Button
                    variant="outline"
                    disabled={busy || !policy.address?.trim()}
                    onClick={() => {
                      save.reset()
                      locate.reset()
                      if (policy.address) lookup.mutate(policy.address)
                    }}
                  >
                    {lookup.isPending ? '查詢中…' : '查詢地址'}
                  </Button>
                  {lookup.isError && <p role="alert">無法確認唯一位置，請補齊門牌或稍後重試。</p>}
                  {lookup.data && <p role="status">Google Maps · {lookup.data.formattedAddress}</p>}
                </div>
                <div className="grid gap-1.5">
                  <Button
                    variant="outline"
                    disabled={busy || !!policy.address}
                    onClick={() => {
                      save.reset()
                      lookup.reset()
                      locate.mutate()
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
                    disabled={busy}
                    value={policy.radius || ''}
                    placeholder="輸入半徑"
                    onChange={(event) => edit({ ...policy, radius: Number(event.target.value) })}
                  />
                </Label>
              </>
            )}
            <div className="sm:col-span-2">
              <Button
                disabled={
                  busy ||
                  invalidFence ||
                  policy.maxAccuracy < 1 ||
                  policy.maxAccuracy > 10000 ||
                  (policy.mode === 'geofence_required' && lookup.isError)
                }
                onClick={() => save.mutate(policy)}
              >
                儲存定位政策
              </Button>
            </div>
          </div>
        )}
      </div>
    </details>
  )
}
