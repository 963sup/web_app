import { useRef, useState } from 'react'

const names: Record<string, string> = {
  status: '目前狀態',
  history: '出勤紀錄',
  enter: '簽到',
  leave: '簽退',
  pause: '開始休息',
  resume: '結束休息',
  move: '開始移動',
  arrive: '抵達',
  abort: '取消移動',
  options: '查地點',
  places: '工作地點',
  place: '新增地點',
  editPlace: '修改地點',
  attach: '配置地點',
  detach: '解除配置',
  disable: '停用地點',
  working: '工作中',
  resting: '休息中',
  moving: '移動中',
  off: '未出勤',
}
type Row = {
  id: string
  action?: string
  activity?: string
  duration?: number
  at?: number
  name?: string
  destination?: string
  origin?: string
  active?: boolean
}
type Fields = Record<string, string | number>
export function Attendance({
  org,
  admin,
  post,
}: {
  org: string
  admin: boolean
  post: (
    input: Fields,
  ) => Promise<{ next?: string; state?: string; rows?: Array<Row | null>; destination?: string }>
}) {
  const [state, setState] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [rows, setRows] = useState<Array<Row | null>>([])
  const [job, setJob] = useState('')
  const [site, setSite] = useState('')
  const [next, setNext] = useState('')
  const [pageAction, setPageAction] = useState('')
  const pending = useRef<Fields | null>(null)
  async function run(action: string, form: HTMLFormElement, cursor = '') {
    if (action !== 'retry') pending.current = null
    setBusy(true)
    setNote('')
    setNext('')
    setRows([])
    try {
      const data = new FormData(form)
      const value = (field: string) => {
        const v = data.get(field)
        return typeof v === 'string' ? v.trim() : ''
      }
      const payload: Fields = {
        op: 'attendance',
        org: value('scope'),
        action,
        job,
        site,
        cursor,
        id: action === 'editPlace' ? site : crypto.randomUUID(),
      }
      if (action === 'place' || action === 'editPlace') {
        payload.name = value('title')
        for (const k of ['lat', 'lng', 'radius']) {
          if (!value(k)) throw Error()
          payload[k] = Number(value(k))
        }
      }
      if (action === 'attach' || action === 'detach') payload.destination = value('repo')
      if (['enter', 'leave', 'move', 'arrive'].includes(action)) {
        const p = await new Promise<GeolocationPosition>((ok, fail) =>
          navigator.geolocation.getCurrentPosition(ok, fail, {
            enableHighAccuracy: true,
            timeout: 12000,
            maximumAge: 0,
          }),
        )
        Object.assign(payload, {
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: p.coords.accuracy,
          captured: Math.floor(p.timestamp),
        })
      }
      const request = action === 'retry' ? pending.current! : payload
      pending.current = request
      const result = await post(request)
      pending.current = null
      if (result.state) setState(result.state)
      setPageAction(String(request.action))
      setNext(result.next ?? '')
      setRows(result.rows ?? [])
      setNote(
        result.state
          ? names[result.state] + ' ' + (result.destination ?? '')
          : result.rows
            ? '查詢完成'
            : '已完成',
      )
    } catch {
      setNote('未完成，請確認資格、地點、定位精度與網路後重新查詢。')
    } finally {
      setBusy(false)
    }
  }
  function buttons(...actions: Array<string>) {
    return actions.map((a) => (
      <button type="button" key={a} onClick={(e) => void run(a, e.currentTarget.form!)}>
        {names[a]}
      </button>
    ))
  }
  return (
    <details className="rounded border p-3">
      <summary>出勤與地點</summary>
      <form onSubmit={(e) => e.preventDefault()}>
        <fieldset
          disabled={busy}
          className="grid gap-3 py-3 [&_input]:min-w-0 [&_input]:rounded [&_input]:border [&_input]:p-2 [&_button]:rounded [&_button]:border [&_button]:p-2"
        >
          <input
            name="scope"
            aria-label="出勤組織"
            placeholder="組織代號"
            defaultValue={org}
            readOnly={!!org}
            onChange={() => {
              setState('')
              setNext('')
              setRows([])
              setNote('')
              pending.current = null
            }}
          />
          <div>{buttons('status', 'history')}</div>
          {(state === 'off' || state === 'working') && (
            <>
              <input
                aria-label="工作指派 ID"
                value={job}
                placeholder="本人工作指派 ID（移動請填目的地）"
                onChange={(e) => {
                  setJob(e.target.value)
                  setSite('')
                }}
              />
              {buttons('options')}
            </>
          )}
          {(admin || state === 'off' || state === 'working') && (
            <input
              aria-label="地點 ID"
              placeholder="地點 ID"
              value={site}
              onChange={(e) => setSite(e.target.value)}
            />
          )}
          <div>
            {state === 'off'
              ? buttons('enter')
              : state === 'working'
                ? buttons('pause', 'move', 'leave')
                : state === 'moving'
                  ? buttons('arrive', 'abort')
                  : state === 'resting'
                    ? buttons('resume', 'leave')
                    : null}
          </div>
          {admin && (
            <details>
              <summary>地點管理</summary>
              <div className="grid gap-2">
                {buttons('places')}
                <input name="title" placeholder="地點名稱" />
                <input name="lat" placeholder="緯度" />
                <input name="lng" placeholder="經度" />
                <input name="radius" aria-label="半徑（公尺）" defaultValue="100" />
                <div>{buttons('place', 'editPlace', 'disable')}</div>
                <input name="repo" placeholder="儲存庫名稱" />
                <div>{buttons('attach', 'detach')}</div>
              </div>
            </details>
          )}
          <p role="status">{busy ? '處理中…' : note}</p>
          {!busy && pending.current && (
            <button type="button" onClick={(e) => void run('retry', e.currentTarget.form!)}>
              重送上次請求
            </button>
          )}
          {rows.slice(0, 25).map(
            (r) =>
              r && (
                <div key={r.id} className="break-all">
                  {r.at ? (
                    new Date(r.at).toLocaleString() +
                    ' ' +
                    names[r.action!] +
                    ' ' +
                    r.origin +
                    ' → ' +
                    r.destination +
                    (r.duration
                      ? ' · ' + names[r.activity!] + ' ' + Math.floor(r.duration / 60000) + ' 分鐘'
                      : '')
                  ) : (
                    <button type="button" onClick={() => setSite(r.id)}>
                      {r.name} {r.id} {r.active === false ? '已停用' : ''}
                    </button>
                  )}
                </div>
              ),
          )}
          {(next || rows.length > 25) && (
            <button
              type="button"
              onClick={(e) => void run(pageAction, e.currentTarget.form!, next || rows[24]!.id)}
            >
              下一頁
            </button>
          )}
        </fieldset>
      </form>
    </details>
  )
}
