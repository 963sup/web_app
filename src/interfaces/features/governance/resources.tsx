import { useRef, useState } from 'react'

const actions = {
  mine: '我的工作指派',
  summary: '儲存庫資源摘要',
  assets: '設備清單',
  asset: '登記設備',
  allocate: '配置設備',
  release: '解除配置',
  maintain: '送修',
  restore: '維修完成',
  retire: '報廢',
  workers: '人員清單',
  worker: '登記人員',
  link: '連結帳號',
  terms: '工作關係清單',
  engage: '建立工作關係',
  terminate: '結束工作關係',
  assign: '指派人員',
  complete: '完成指派',
  bookings: '配置與指派歷史',
  cancel: '取消預定',
}
type Action = keyof typeof actions
type Row = {
  id: string
  name?: string
  status?: string
  destination?: string
  kind?: string
  resource?: string
  worker?: string
  start?: number
  end?: number
  endedAt?: number
  closedAt?: number
}
type Result = { rows?: Array<Row>; next?: string; id?: string }
const states: Record<string, string | number> = {
  scheduled: '已排定',
  expired: '已到期',
  cancelled: '已取消',
  released: '已解除',
  completed: '已完成',
  active: '可用',
  maintenance: '維修中',
  retired: '已報廢',
}
export function Resources({
  org,
  admin,
  post,
}: {
  org: string
  admin: boolean
  post: (input: Record<string, string | number>) => Promise<Result>
}) {
  const [action, setAction] = useState<Action>('mine')
  const [result, setResult] = useState<Result>({})
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const requestId = useRef('')
  const book = action === 'allocate' || action === 'assign'
  const timed = book || action === 'engage'
  const label = action === 'asset' || action === 'worker'
  const code = ['asset', 'maintain', 'restore', 'retire'].includes(action)
  const booking = ['release', 'cancel', 'complete'].includes(action)
  function clear() {
    setNote('')
    setResult({})
  }
  async function submit(form: FormData) {
    const payload: Record<string, string | number> = { op: 'operations', action }
    for (const [key, value] of form.entries())
      if (typeof value === 'string')
        payload[key] = key === 'start' || key === 'end' ? new Date(value).getTime() : value.trim()
    if (book) {
      requestId.current ||= crypto.randomUUID()
      payload.id = requestId.current
    }
    setBusy(true)
    clear()
    try {
      const data = await post(payload)
      setResult(data)
      setNote(data.id ? '已完成 · ' + data.id : data.rows?.length ? '' : '目前沒有紀錄')
    } catch {
      setNote('操作未完成，請檢查資格、代號及時段。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <details className="rounded border border-slate-600 p-3">
      <summary className="cursor-pointer">營運資源</summary>
      <fieldset disabled={busy} className="grid gap-3 pt-3">
        <label>
          資源操作
          <select
            className="ml-2 rounded bg-slate-800 p-2"
            value={action}
            onChange={(e) => {
              clear()
              requestId.current = ''
              setAction(e.target.value as Action)
            }}
          >
            {Object.entries(actions)
              .filter(([key]) => admin || key === 'mine' || key === 'summary')
              .map(([key, title]) => (
                <option key={key} value={key}>
                  {title}
                </option>
              ))}
          </select>
        </label>
        {!admin && <small>管理資源請先選取您擁有的組織。</small>}
        <form
          className="grid gap-2"
          key={action}
          onChange={() => {
            requestId.current = ''
            clear()
          }}
          onSubmit={(e) => {
            e.preventDefault()
            void submit(
              new FormData(
                e.currentTarget,
                e.nativeEvent instanceof SubmitEvent ? e.nativeEvent.submitter : null,
              ),
            )
          }}
        >
          <label>
            組織代號
            <input name="org" defaultValue={org} readOnly={admin} required />
          </label>
          {(book || action === 'summary') && (
            <label>
              儲存庫名稱
              <input name="destination" required />
            </label>
          )}
          {(code || booking || action === 'link' || action === 'terminate') && (
            <label>
              {code
                ? '設備編號'
                : booking
                  ? '配置或指派 ID'
                  : action === 'link'
                    ? '人員 ID'
                    : '工作關係 ID'}
              <input name="id" required />
            </label>
          )}
          {label && (
            <label>
              名稱
              <input name="name" required />
            </label>
          )}
          {(timed || action === 'link' || action === 'worker') && (
            <label>
              {action === 'assign'
                ? '工作關係 ID'
                : action === 'allocate'
                  ? '設備編號'
                  : action === 'engage'
                    ? '人員 ID'
                    : '帳號 ID' + (action === 'worker' ? '（選填）' : '')}
              <input name="target" required={action !== 'worker'} />
            </label>
          )}
          {timed && (
            <>
              <label>
                開始時間
                <input name="start" type="datetime-local" required />
              </label>
              <label>
                結束時間
                <input name="end" type="datetime-local" required />
              </label>
            </>
          )}
          <button>{actions[action]}</button>
          {result.next && (
            <button name="cursor" value={result.next}>
              下一頁資源
            </button>
          )}
        </form>
        <output>{note}</output>
        {result.rows?.map((r) => (
          <article className="grid gap-1 border-t border-slate-700 py-2" key={r.id}>
            <strong>
              {r.name ??
                r.destination ??
                (r.kind === 'asset' ? '設備' : r.kind ? '工作指派' : '工作關係')}{' '}
              {r.resource} {r.endedAt ? '已結束' : r.status ? states[r.status] : ''}
            </strong>
            <small>ID · {r.id}</small>
            {r.worker && <small>人員 · {r.worker}</small>}
            {r.start !== undefined && r.end !== undefined && (
              <span>
                {new Date(r.start).toLocaleString()} – {new Date(r.end).toLocaleString()}
              </span>
            )}
          </article>
        ))}
      </fieldset>
    </details>
  )
}
