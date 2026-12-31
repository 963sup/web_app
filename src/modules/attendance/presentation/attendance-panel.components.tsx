import { useQuery } from '@tanstack/react-query'
import type {
  AttendanceViewProjection,
  LocationPolicyDto,
} from '../application/attendance-api.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { Label } from '@/interfaces/shadcn/label'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { useState } from 'react'
import type { FormEvent } from 'react'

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

const actions = {
  clockIn: { label: '上班打卡', needsRepo: true },
  transferAttendance: { label: '切換場域', needsRepo: true },
  clockOut: { label: '下班打卡', needsRepo: false },
} as const

type ActionKey = keyof typeof actions

export function AttendancePanel({
  organizationId,
  canAdmin,
  repositories,
  loadView,
  loadPolicy,
  configurePolicy,
  submitAction,
}: {
  organizationId: string
  canAdmin: boolean
  repositories: ReadonlyArray<{ name: string; permission: string }>
  loadView: () => Promise<AttendanceViewProjection>
  loadPolicy: (repositoryName: string) => Promise<LocationPolicyDto>
  configurePolicy: (repositoryName: string, policy: LocationPolicyDto) => Promise<LocationPolicyDto>
  submitAction: (
    request:
      | {
          action: 'clockIn' | 'transferAttendance'
          repositoryName: string
          location?: LocationSample
        }
      | { action: 'clockOut'; location?: LocationSample },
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
  const onReload = () => void refetch()
  const [policyRepo, setPolicyRepo] = useState('')
  const [policy, setPolicy] = useState<LocationPolicyDto | null>(null)
  const [action, setAction] = useState<ActionKey | ''>('')
  const [outcome, setOutcome] = useState<
    { kind: 'idle' | 'busy' } | { kind: 'success' | 'error'; message: string }
  >({ kind: 'idle' })

  const busy = outcome.kind === 'busy'
  const result = outcome.kind === 'success' ? outcome.message : ''
  const error = outcome.kind === 'error' ? outcome.message : ''

  const available = (Object.keys(actions) as Array<ActionKey>).filter((key) => {
    if (key === 'clockIn') return !!view && !view.attendance
    if (key === 'clockOut') return !!view?.attendance
    return view?.attendance?.organizationId === organizationId
  })
  const selected = action && available.includes(action) ? action : ''
  const writable = repositories.filter((repo) => ['write', 'admin'].includes(repo.permission))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || busy) return
    const form = new FormData(event.currentTarget)
    const rawRepo = form.get('repositoryName')
    const repositoryName = typeof rawRepo === 'string' ? rawRepo.trim() : ''
    const config = actions[selected]
    setOutcome({ kind: 'busy' })
    try {
      let location: LocationSample | undefined
      const currentPolicy =
        selected === 'clockOut' ? view?.activeLocationPolicy : await loadPolicy(repositoryName)
      if (currentPolicy && currentPolicy.mode !== 'unrestricted') {
        try {
          location = await captureLocation()
        } catch (cause) {
          setOutcome({
            kind: 'error',
            message: cause instanceof Error ? cause.message : '定位失敗',
          })
          return
        }
      }
      if (selected === 'clockOut') {
        await submitAction({ action: 'clockOut', ...(location ? { location } : {}) })
      } else {
        await submitAction({
          action: selected,
          repositoryName,
          ...(location ? { location } : {}),
        })
      }
      setOutcome({ kind: 'success', message: config.label + '完成' })
      setAction('')
      onReload()
    } catch {
      setOutcome({ kind: 'error', message: '操作失敗，請確認資料、權限及目前狀態。' })
    }
  }

  return (
    <section className="grid gap-5">
      <p role="status" className="text-xs text-muted-foreground tabular-nums">
        {viewError
          ? '無法載入資料'
          : !view
            ? '載入中…'
            : view.attendance
              ? '上班中 · ' + new Date(view.attendance.clockInAt).toLocaleString('zh-TW')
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

      {available.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="出勤操作">
          {available.map((key) => (
            <Button
              key={key}
              type="button"
              variant={selected === key ? 'default' : 'outline'}
              aria-pressed={selected === key}
              disabled={busy}
              className="h-10 shrink-0 px-4 whitespace-nowrap"
              onClick={() => {
                setAction((prev) => (prev === key ? '' : key))
                setOutcome({ kind: 'idle' })
              }}
            >
              {actions[key].label}
            </Button>
          ))}
        </div>
      )}

      {selected && (
        <form
          key={selected}
          className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4"
          onSubmit={(event) => void submit(event)}
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">{actions[selected].label}</h4>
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

          {actions[selected].needsRepo && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Label className="grid gap-1.5">
                <span>場域名稱</span>
                <NativeSelect
                  name="repositoryName"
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
              </Label>
            </div>
          )}

          {actions[selected].needsRepo && !writable.length && (
            <p className="text-xs text-muted-foreground">
              尚未有可寫入的組織儲存庫作為工作場域，請先於「儲存庫」建立或取得寫入權限。
            </p>
          )}

          <div>
            <Button
              className="h-10 shrink-0 px-4 whitespace-nowrap"
              disabled={busy || (actions[selected].needsRepo && !writable.length)}
              type="submit"
            >
              {busy ? '處理中' : '確認' + actions[selected].label}
            </Button>
          </div>
        </form>
      )}

      {canAdmin && (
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
                  setPolicy(await loadPolicy(repositoryName))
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
                    setPolicy({ ...policy, mode: event.target.value as LocationPolicyDto['mode'] })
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
                        setPolicy(await configurePolicy(policyRepo, policy))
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
