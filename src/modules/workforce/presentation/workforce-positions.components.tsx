import { positionsApi } from '../application/workforce-api.dtos'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import type { PositionInput, Roster } from '../application/workforce-api.dtos'

type HistoryRow = {
  familyId?: string
  jobGradeId?: string
  title: string
  team: string
  label: string
  start: number
  end: number
  reason: string
}
type Props = {
  salaryLink?: ReactNode
  org: string
  submit: (input: PositionInput) => Promise<unknown>
  members?: (titles: Map<string, string>) => ReactNode
}
export function PositionsPanel({ org, submit, members, salaryLink }: Props) {
  const [tab, setTab] = useState('職位')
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
      setError(
        input.action === 'createFamily' || input.action === 'createGrade'
          ? '建立未確認。請重新載入，檢查代碼是否已使用、名稱與排序是否有效。'
          : '操作未確認。請重新載入，檢查職位版本、主職與權限。',
      )
      setBusy(false)
    }
  }
  const family = (id?: string) => view?.families.find((f) => f.id === id)
  const grade = (id?: string) => view?.grades.find((g) => g.id === id)
  const classification = (r: { familyId?: string; jobGradeId?: string }) =>
    [
      family(r.familyId)?.name ?? (r.familyId ? '職系失效' : '未分職系'),
      grade(r.jobGradeId)?.code ?? (r.jobGradeId ? '職等失效' : '未定職等'),
    ].join(' · ')
  const range = (id?: string) => {
    const band = view?.bands?.find((item) => item.jobGradeId === id)
    return band
      ? '生效薪資帶（每小時） ' + band.minimum + ' / ' + band.midpoint + ' / ' + band.maximum
      : '尚無生效薪資帶'
  }
  const catalog = tab === '職系' || tab === '職等'
  const rows =
    view?.rows.filter(
      (r) =>
        (tab !== '任職' || r.occupied) &&
        [
          r.title,
          r.code,
          r.team,
          r.label,
          classification(r),
          grade(r.jobGradeId)?.name,
          family(r.familyId)?.code,
        ]
          .join(' ')
          .toLowerCase()
          .includes(filter.toLowerCase()),
    ) ?? []
  return (
    <section className="grid min-w-0 gap-4">
      {view && (
        <nav aria-label="人力編制" className="flex flex-wrap items-center gap-2">
          {['職位', '職系', '職等', '任職', ...(view.owner ? ['任職紀錄'] : [])].map((item) => (
            <Button
              key={item}
              disabled={busy}
              aria-pressed={tab === item}
              variant={tab === item ? 'default' : 'outline'}
              onClick={() => {
                setTab(item)
                setFilter('')
                select('')
                setHistory([])
                setIntent('')
                setError('')
              }}
            >
              {item}
            </Button>
          ))}
          {view.owner && salaryLink}
        </nav>
      )}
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
          {catalog ? (
            <div className="grid gap-3">
              <p className="text-sm text-muted-foreground">
                {tab === '職等'
                  ? '依排序由低至高排列。不同職系可共用職等。'
                  : '職系用來區分工作類別，例如工程、財務或設計。'}
              </p>
              {view.owner && (
                <form
                  key={tab + reload}
                  className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const fd = new FormData(e.currentTarget)
                    const code = fd.get('code'),
                      name = fd.get('name')
                    if (typeof code !== 'string' || typeof name !== 'string') return
                    const entry = {
                      op: 'positions' as const,
                      org,
                      code,
                      name,
                    }
                    void run(
                      tab === '職等'
                        ? { ...entry, action: 'createGrade', rank: Number(fd.get('rank')) }
                        : { ...entry, action: 'createFamily' },
                    )
                  }}
                >
                  <label>
                    {tab}代碼
                    <Input
                      name="code"
                      required
                      maxLength={32}
                      pattern={'[a-zA-Z0-9][a-zA-Z0-9_\\-]{0,31}'}
                      placeholder={tab === '職等' ? 'G1' : 'ENG'}
                    />
                  </label>
                  <label>
                    {tab}名稱
                    <Input
                      name="name"
                      required
                      maxLength={80}
                      placeholder={tab === '職等' ? '初階' : '工程'}
                    />
                  </label>
                  {tab === '職等' && (
                    <label>
                      排序
                      <Input
                        type="number"
                        name="rank"
                        min={1}
                        required
                        defaultValue={(view.grades.at(-1)?.rank ?? 0) + 1}
                      />
                    </label>
                  )}
                  <Button type="submit" disabled={busy} className="self-end">
                    建立{tab}
                  </Button>
                </form>
              )}
              {(tab === '職等' ? view.grades : view.families).map((item) => (
                <article key={item.id} className="grid gap-1 rounded-xl border p-4">
                  <strong>
                    {item.code} · {item.name}
                  </strong>
                  <span>
                    {tab === '職等' ? '排序 ' + grade(item.id)?.rank + ' · ' : ''}
                    {
                      view.rows.filter(
                        (r) =>
                          r.state !== 'closed' &&
                          (tab === '職等' ? r.jobGradeId : r.familyId) === item.id,
                      ).length
                    }{' '}
                    個職位
                  </span>
                  {view.owner && tab === '職等' && <span>{range(item.id)}</span>}
                </article>
              ))}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">{tab}</h2>
                {view.owner && tab === '職位' && (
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
              {tab === '職位' && view.owner && (!view.families.length || !view.grades.length) && (
                <p className="text-sm text-muted-foreground">
                  可先在「職系」與「職等」建立分類，再新增職位。尚未分類也能建立職位。
                </p>
              )}
              {tab === '任職' && view.owner && (
                <p className="text-sm text-muted-foreground">
                  請從「職位」選擇空缺並指派主職。調任前請先結束原任職。
                </p>
              )}
              {tab === '任職紀錄' && <p>選擇職位查看歷任紀錄，包含已關閉的職位。</p>}
              <p className="text-sm text-muted-foreground">
                共 {view.rows.length} 個職位 · 已任職 {view.rows.filter((r) => r.holder).length} ·
                開放空缺{' '}
                {view.rows.filter((r) => !r.occupied && r.state === 'active' && r.teamValid).length}
              </p>
              <Input
                aria-label="搜尋職位"
                placeholder="搜尋職稱、代碼、職系、職等、團隊或成員"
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
                        familyId: p?.occupied ? p.familyId : value('familyId'),
                        jobGradeId: p?.occupied ? p.jobGradeId : value('jobGradeId'),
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
                      pattern={'[a-zA-Z0-9][a-zA-Z0-9_\\-]{0,31}'}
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
                      {(
                        [
                          ['familyId', '職系', view.families],
                          ['jobGradeId', '職等', view.grades],
                        ] as const
                      ).map(([key, label, items]) => (
                        <label key={key}>
                          {label}
                          <NativeSelect
                            name={key}
                            aria-label={label}
                            disabled={p?.occupied}
                            defaultValue={p?.[key] ?? ''}
                          >
                            <NativeSelectOption value="">未指定{label}</NativeSelectOption>
                            {items.map((item) => (
                              <NativeSelectOption key={item.id} value={item.id}>
                                {item.code} · {item.name}
                              </NativeSelectOption>
                            ))}
                          </NativeSelect>
                        </label>
                      ))}
                      {p?.occupied && <p>變更分類前請先結束任職。</p>}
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
                    <Button
                      variant="ghost"
                      type="button"
                      disabled={busy}
                      onClick={() => setIntent('')}
                    >
                      取消
                    </Button>
                  </div>
                </form>
              )}
              {!rows.length && (
                <p className="text-muted-foreground">
                  {filter ? '沒有符合的職位' : tab === '任職' ? '尚無任職' : '尚未建立職位'}
                </p>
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
                      <div>
                        <strong>{r.title}</strong>
                        <p className="text-sm text-muted-foreground">{classification(r)}</p>
                        {view.owner && r.jobGradeId && (
                          <p className="text-sm">{range(r.jobGradeId)}</p>
                        )}
                      </div>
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
                        {tab !== '任職紀錄' && r.state !== 'closed' && (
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
                                  <Button
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => choose('assign')}
                                  >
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
                                {h.label} · {classification(h)} · {h.title} {h.team} ·{' '}
                                {new Date(h.start).toLocaleString()} —{' '}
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
        </>
      )}
    </section>
  )
}
