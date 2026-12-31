import { positionsApi } from '../application/workforce-api.dtos'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import type { PositionInput, Roster } from '../application/workforce-api.dtos'

type HistoryRow = {
  title: string
  team: string
  label: string
  start: number
  end: number
  reason: string
}
type Props = {
  org: string
  submit: (input: PositionInput) => Promise<unknown>
  members?: (titles: Map<string, string>) => ReactNode
}
export function PositionsPanel({ org, submit, members }: Props) {
  const [view, setView] = useState<Roster>()
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')
  const [selected, select] = useState('')
  const [history, setHistory] = useState<Array<HistoryRow>>([])
  const [intent, setIntent] = useState('')
  useEffect(() => {
    let current = true
    void submit({ op: 'positions', org, action: 'list' })
      .then((data) => {
        if (current) {
          if (!positionsApi.positions.list.response(data)) throw Error('Invalid roster')
          setView(data)
          setBusy(false)
        }
      })
      .catch(() => {
        if (current) {
          setView(undefined)
          setBusy(false)
          setError('無法載入職位，請確認成員資格。')
        }
      })
    return () => {
      current = false
    }
  }, [org, reload, submit])
  if (members)
    return members(new Map(view?.rows.filter((r) => r.holder).map((r) => [r.holder, r.title])))
  const p = view?.rows.find((r) => r.code === selected)
  async function run(input: PositionInput) {
    setBusy(true)
    setError('')
    try {
      const data = await submit(input)
      if (input.action === 'history') {
        if (!positionsApi.positions.history.response(data)) throw Error('Invalid history')
        setHistory(data)
        setBusy(false)
        return
      }
      setHistory([])
      setIntent('')
      select('')
      setReload((v) => v + 1)
    } catch {
      setError('操作未確認。請重新載入，檢查職位版本、主職與權限。')
      setBusy(false)
    }
  }
  const rows =
    view?.rows.filter((r) =>
      [r.title, r.code, r.team, r.label].join(' ').toLowerCase().includes(filter.toLowerCase()),
    ) ?? []
  return (
    <section className="grid min-w-0 gap-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">職位編制</h2>
        {view?.owner && (
          <Button
            disabled={busy}
            onClick={() => {
              select('')
              setHistory([])
              setIntent('create')
            }}
          >
            新增職位
          </Button>
        )}
      </div>
      {error && (
        <div role="alert">
          {error}{' '}
          <Button
            variant="outline"
            onClick={() => {
              setError('')
              setHistory([])
              setIntent('')
              select('')
              setReload((x) => x + 1)
            }}
          >
            重新載入
          </Button>
        </div>
      )}
      {!view && !error && <p>載入中…</p>}
      {view && (
        <>
          <p className="text-sm text-muted-foreground">
            共 {view.rows.length} 個職位 · 已任職 {view.rows.filter((r) => r.holder).length} ·
            開放空缺{' '}
            {view.rows.filter((r) => !r.occupied && r.state === 'active' && r.teamValid).length}
          </p>
          <Input
            aria-label="搜尋職位"
            placeholder="搜尋職稱、代碼、團隊或成員"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          {view.owner && intent && intent !== 'history' && (
            <form
              key={selected + intent}
              className="grid gap-3 rounded-xl border p-4"
              onSubmit={(e) => {
                e.preventDefault()
                const fd = new FormData(e.currentTarget)
                const value = (key: string) => {
                  const v = fd.get(key)
                  return typeof v === 'string' ? v.trim() : ''
                }
                const common = {
                  op: 'positions' as const,
                  org,
                  key: crypto.randomUUID(),
                  code: p?.code ?? value('code'),
                  revision: p?.revision ?? 0,
                }
                if (intent === 'create' || intent === 'update')
                  void run({
                    ...common,
                    action: intent,
                    title: value('title'),
                    team: value('team'),
                  })
                if (intent === 'assign')
                  void run({ ...common, action: intent, user: value('user') })
                if (intent === 'end')
                  void run({ ...common, action: intent, reason: value('reason') })
                if (intent === 'freeze' || intent === 'resume' || intent === 'close')
                  void run({ ...common, action: intent })
              }}
            >
              <strong>
                {p?.title} ·{' '}
                {
                  {
                    create: '建立職位',
                    update: '修改職位',
                    assign: '指派主職',
                    end: '結束任職',
                    freeze: '凍結職位',
                    resume: '恢復職位',
                    close: '永久關閉，代碼將保留',
                  }[intent]
                }
              </strong>
              {!p && (
                <Input
                  required
                  name="code"
                  aria-label="職位代碼"
                  placeholder="代碼，例如 ENG-01"
                  pattern="[a-zA-Z0-9][a-zA-Z0-9_\\-]{0,31}"
                />
              )}
              {(intent === 'create' || intent === 'update') && (
                <>
                  <Input
                    required
                    name="title"
                    aria-label="職稱"
                    placeholder="職稱"
                    maxLength={80}
                    defaultValue={p?.title}
                  />
                  <NativeSelect
                    name="team"
                    aria-label="所屬團隊"
                    defaultValue={p?.teamValid ? p.team : ''}
                  >
                    <NativeSelectOption value="">未配置團隊</NativeSelectOption>
                    {view.teams.map((t) => (
                      <NativeSelectOption key={t} value={t}>
                        {t}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </>
              )}
              {intent === 'assign' && (
                <NativeSelect name="user" aria-label="任職成員" required defaultValue="">
                  <NativeSelectOption value="">選擇未任職成員</NativeSelectOption>
                  {view.people
                    .filter((u) => !view.rows.some((r) => r.holder === u.id))
                    .map((u) => (
                      <NativeSelectOption key={u.id} value={u.id}>
                        {u.label}
                      </NativeSelectOption>
                    ))}
                </NativeSelect>
              )}
              {intent === 'end' && (
                <Input
                  required
                  name="reason"
                  aria-label="結束原因"
                  placeholder="結束原因"
                  maxLength={160}
                />
              )}
              <div className="flex gap-2">
                <Button disabled={busy || !!error} type="submit">
                  確認
                </Button>
                <Button variant="ghost" type="button" disabled={busy} onClick={() => setIntent('')}>
                  取消
                </Button>
              </div>
            </form>
          )}
          {!rows.length && (
            <p className="text-muted-foreground">{filter ? '沒有符合的職位' : '尚未建立職位'}</p>
          )}
          {rows.map((r) => {
            const choose = (action: string) => {
              select(r.code)
              setHistory([])
              setIntent(action)
            }
            return (
              <article key={r.code} className="grid gap-2 rounded-xl border p-4">
                <div className="flex justify-between gap-2">
                  <strong>{r.title}</strong>
                  <span>
                    {r.state === 'closed'
                      ? '已關閉'
                      : r.state === 'frozen'
                        ? '已凍結'
                        : r.label
                          ? '已補實'
                          : r.occupied
                            ? '待結案'
                            : '空缺'}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {r.code} · {r.teamValid ? r.team || '未配置團隊' : '原團隊已失效'} ·{' '}
                  {r.label || (r.occupied ? '資格失效' : '無現任')}
                </p>
                {view.owner && (
                  <div className="flex flex-wrap gap-2">
                    {r.state !== 'closed' && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => choose('update')}
                        >
                          編輯
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => choose(r.state === 'active' ? 'freeze' : 'resume')}
                        >
                          {r.state === 'active' ? '凍結' : '解凍'}
                        </Button>
                        {r.occupied ? (
                          <Button disabled={busy} size="sm" onClick={() => choose('end')}>
                            結束任職
                          </Button>
                        ) : (
                          <>
                            {r.state === 'active' && r.teamValid && (
                              <Button size="sm" disabled={busy} onClick={() => choose('assign')}>
                                指派主職
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => choose('close')}
                            >
                              關閉職位
                            </Button>
                          </>
                        )}
                      </>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        choose('history')
                        void run({ op: 'positions', action: 'history', org, code: r.code })
                      }}
                    >
                      歷任紀錄
                    </Button>
                  </div>
                )}
                {selected === r.code && intent === 'history' && !busy && (
                  <div className="grid gap-2 text-sm">
                    {history.length
                      ? history.map((h) => (
                          <p key={h.start}>
                            {h.label} · {h.title} {h.team} · {new Date(h.start).toLocaleString()} —{' '}
                            {h.end ? new Date(h.end).toLocaleString() : '未結案'} {h.reason}
                          </p>
                        ))
                      : '尚無紀錄'}
                  </div>
                )}
              </article>
            )
          })}
        </>
      )}
    </section>
  )
}
