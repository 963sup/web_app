import { useRef, useState } from 'react'

const catalog = {
  budgets: '預算清單',
  budget: '建立預算',
  balance: '預算餘額',
  fund: '配置預算',
  funds: '預算配置紀錄',
  unfund: '解除預算配置',
  closeBudget: '關閉預算',
  documents: '文件清單',
  document: '建立文件',
  publish: '發布新版本',
  version: '讀取文件版本',
  archive: '封存文件',
  licenses: '授權清單',
  license: '登記授權',
  seat: '指派席次',
  unseat: '撤銷席次',
  availability: '可用席次',
  entitlement: '我的使用權',
  terminateLicense: '終止授權',
}
const actions = {
  ...catalog,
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
  available?: number
  amount?: number
  currency?: string
  version?: number
  seats?: number
  archived?: boolean
  terminated?: boolean
  closed?: boolean
  repositoryId?: string
  releasedAt?: number | null
  endedAt?: number
  closedAt?: number
}
type Result = {
  available?: number
  currency?: string
  body?: string
  version?: number
  active?: boolean
  rows?: Array<Row>
  next?: string
  id?: string
}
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
  const extra = Object.hasOwn(catalog, action)
  const info = ['documents', 'document', 'publish', 'version', 'archive'].includes(action)
  const create = ['document', 'budget', 'license'].includes(action)
  const mutation =
    extra &&
    ![
      'balance',
      'availability',
      'version',
      'entitlement',
      'funds',
      'budgets',
      'documents',
      'licenses',
    ].includes(action)
  const timed = action === 'budget' || action === 'license' || book || action === 'engage'
  const label = create || action === 'asset' || action === 'worker'
  const code = ['asset', 'maintain', 'restore', 'retire'].includes(action)
  const booking = ['release', 'cancel', 'complete'].includes(action)
  function clear() {
    setNote('')
    setResult({})
  }
  async function submit(form: FormData) {
    const payload: Record<string, string | number> = {
      op: extra ? 'resource' : 'operations',
      action,
    }
    for (const [key, value] of form.entries())
      if (typeof value === 'string' && value !== '')
        payload[key] =
          key === 'start' || key === 'end'
            ? new Date(value).getTime()
            : ['version', 'amount', 'seats'].includes(key)
              ? Number(value)
              : key === 'body'
                ? value
                : value.trim()
    if (mutation) {
      requestId.current ||= crypto.randomUUID()
      payload.requestId = requestId.current
    }
    if (book) {
      requestId.current ||= crypto.randomUUID()
      payload.id = requestId.current
    }
    setBusy(true)
    clear()
    try {
      const data = await post(payload)
      setResult(data)
      setNote(
        data.active !== undefined
          ? data.active
            ? '使用權有效'
            : '使用權無效'
          : data.available !== undefined
            ? '可用 · ' +
              data.available +
              ' ' +
              (data.currency === 'USD' ? '美分' : (data.currency ?? '席'))
            : data.body !== undefined
              ? '版本 ' + data.version
              : data.id
                ? '已完成 · ' + data.id
                : data.rows?.length
                  ? ''
                  : '目前沒有紀錄',
      )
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
              .filter(
                ([key]) =>
                  admin ||
                  key === 'mine' ||
                  key === 'summary' ||
                  ['documents', 'document', 'publish', 'version', 'entitlement'].includes(key),
              )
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
          {(book || info || action === 'fund' || action === 'summary') && (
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
          {((timed && !extra) ||
            action === 'seat' ||
            action === 'unseat' ||
            action === 'link' ||
            action === 'worker') && (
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
          {extra && !create && !['budgets', 'licenses', 'documents'].includes(action) && (
            <label>
              {info
                ? '文件 ID'
                : ['fund', 'funds', 'balance', 'unfund', 'closeBudget'].includes(action)
                  ? '預算 ID'
                  : '授權 ID'}
              <input name="id" required />
            </label>
          )}
          {action === 'unfund' && (
            <label>
              配置 ID
              <input name="target" required />
            </label>
          )}
          {['budget', 'fund'].includes(action) && (
            <>
              <label>
                金額（TWD 元或 USD 美分）
                <input name="amount" type="number" min="1" required />
              </label>
              <label>
                幣別
                <select name="currency">
                  <option>TWD</option>
                  <option>USD</option>
                </select>
              </label>
            </>
          )}
          {action === 'license' && (
            <label>
              席次
              <input name="seats" type="number" min="1" max="100" required />
            </label>
          )}
          {['document', 'publish'].includes(action) && (
            <label>
              文件內容
              <textarea name="body" maxLength={8000} required />
            </label>
          )}
          {['publish', 'version'].includes(action) && (
            <label>
              {action === 'publish' ? '目前版本號' : '版本號（預設最新）'}
              <input name="version" type="number" min="1" required={action === 'publish'} />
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
        {result.body !== undefined && (
          <p className="whitespace-pre-wrap break-words">{result.body}</p>
        )}
        {result.rows?.map((r) => (
          <article className="grid gap-1 border-t border-slate-700 py-2" key={r.id}>
            <strong>
              {r.name ??
                r.repositoryId ??
                r.destination ??
                (r.kind === 'asset' ? '設備' : r.kind ? '工作指派' : '工作關係')}{' '}
              {r.resource} {r.endedAt ? '已結束' : r.status ? states[r.status] : ''}
            </strong>
            <small>ID · {r.id}</small>
            {r.version !== undefined && (
              <span>
                版本 {r.version} {r.archived ? '已封存' : ''}
              </span>
            )}
            {r.amount !== undefined && (
              <span>
                {r.amount} {r.currency === 'USD' ? '美分' : r.currency}{' '}
                {r.closed ? '已關閉' : r.releasedAt ? '已解除' : ''}
              </span>
            )}
            {r.seats !== undefined && (
              <span>
                {r.seats} 席 {r.terminated ? '已終止' : ''}
              </span>
            )}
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
