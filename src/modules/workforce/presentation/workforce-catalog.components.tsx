import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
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
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { familyPattern, levels } from '../../../shared/kernel/job-code'
import type { EditProps } from './workforce-inline.components'
import type { PositionInput } from '../application/workforce-api.dtos'

export function SortHead({
  column,
}: {
  column: {
    columnDef: { header?: unknown }
    getIsSorted: () => false | 'asc' | 'desc'
    getToggleSortingHandler: () => ((event: unknown) => void) | undefined
  }
}) {
  const dir = column.getIsSorted()
  return (
    <TableHead aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}>
      <Button variant="ghost" size="sm" onClick={column.getToggleSortingHandler()}>
        <span className="sr-only">排序依據</span>
        {String(column.columnDef.header)}
        <span aria-hidden="true">{dir === 'asc' ? '↑' : dir === 'desc' ? '↓' : '↕'}</span>
      </Button>
    </TableHead>
  )
}
export type MatrixSlot = (grid: {
  family: string
  code: string
  render: (cell?: (code: string) => ReactNode, editor?: ReactNode) => ReactNode
}) => ReactNode

function field(data: FormData, key: string) {
  const value = data.get(key)
  return typeof value === 'string' ? value.trim() : ''
}
export function Matrix({
  view,
  org,
  save,
  matrix,
  focus,
  onFocus,
  locked,
}: EditProps & {
  matrix: MatrixSlot
  focus: string
  onFocus: (code: string) => void
  locked: boolean
}) {
  const families = view.catalog.filter((e) => !e.maxGrade && e.active)
  const [tab, setTab] = useState('')
  const [editing, editCell] = useState('')
  const retry = useRef<{ code: string; team: string; key: string } | undefined>(undefined)
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, show] = useState('')
  const [edit, setEdit] = useState<{
    code: string
    revision: number
    name: string
    maxGrade: number
  }>()
  const current = families.find((f) => f.code === tab) ?? families.at(0)
  const family = current?.code ?? ''
  const first = view.catalog.find((e) => e.active && e.maxGrade && e.code.slice(0, -1) === family)
  const code = focus || (first?.code ?? family + '1') + '1'
  const frozen = locked || busy
  const counts = new Map<string, number>()
  for (const row of view.rows)
    if (row.state !== 'closed') counts.set(row.jobCode, (counts.get(row.jobCode) ?? 0) + 1)
  async function write(input: PositionInput, done: () => void) {
    setBusy(true)
    show('')
    try {
      await save(input)
      done()
    } catch {
      show(
        input.action === 'create'
          ? '未確認新增結果，請核對名冊。重試相同名額與團隊不會重複建立。'
          : '未能儲存。請核對代碼與最新版本，草稿已保留。',
      )
    } finally {
      setBusy(false)
    }
  }
  function rename(role: string) {
    const entry = view.catalog.find((e) => e.code === role)
    setEdit({
      code: role,
      name: entry?.name ?? '',
      revision: entry?.revision ?? 0,
      maxGrade: role === family ? 0 : (entry?.maxGrade ?? 9),
    })
    show('')
  }
  function render(cell?: (id: string) => ReactNode, editor?: ReactNode) {
    return (
      <div className="min-w-0 overflow-hidden rounded-xl border">
        <Table className="text-xs tabular-nums">
          <TableHeader>
            <TableRow className="bg-muted/60">
              <TableHead className="sticky left-0 z-10 bg-muted">職位 ／ 職等</TableHead>
              {levels.map((n) => (
                <TableHead key={n} className="text-right">
                  {n} 等
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {levels.map((n) => {
              const role = family + n
              const entry = view.catalog.find((e) => e.code === role)
              return (
                <TableRow key={role}>
                  <TableCell className="sticky left-0 z-10 border-r bg-background p-1">
                    {view.owner ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={frozen || !!edit || !entry?.active}
                        aria-label={'編輯 ' + role + ' 職稱'}
                        className="max-w-36 justify-start px-2 text-xs"
                        onClick={() => rename(role)}
                      >
                        <span className="truncate">
                          {role}
                          {entry?.name !== role ? ' ' + (entry?.name ?? '新增') : ''}
                        </span>{' '}
                        ✎
                      </Button>
                    ) : (
                      (entry?.name ?? role)
                    )}
                  </TableCell>
                  {levels.map((g) => {
                    const id = role + g
                    const enabled = entry?.active && g <= entry.maxGrade
                    const count = counts.get(id) ?? 0
                    return (
                      <TableCell key={id} className="border-r p-0 last:border-0">
                        {editing === id && id === code && editor ? (
                          <div className="min-w-32" onBlur={() => editCell('')}>
                            {editor}
                          </div>
                        ) : (
                          <Button
                            aria-label={id + ' · ' + count + ' 個名額'}
                            aria-pressed={id === code}
                            disabled={!enabled || frozen}
                            variant="ghost"
                            onDoubleClick={() => {
                              if (editor) editCell(id)
                            }}
                            onKeyDown={(event) => {
                              if (editor && event.key === 'F2') {
                                event.preventDefault()
                                onFocus(id)
                                editCell(id)
                              }
                            }}
                            onClick={() => {
                              if (editor && focus === id) editCell(id)
                              else onFocus(id)
                            }}
                            className="relative h-11 w-full min-w-20 flex-col items-end gap-0 rounded-none px-2 text-xs aria-pressed:bg-primary/10 aria-pressed:text-primary aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-inset"
                          >
                            {enabled ? (cell ? cell(id) : id) : '—'}
                            {count > 0 && (
                              <span className="text-[10px] text-muted-foreground">
                                {count} 名額
                              </span>
                            )}
                          </Button>
                        )}
                      </TableCell>
                    )
                  })}
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    )
  }
  return (
    <>
      <div className="flex min-w-0 items-center gap-2 border-b pb-2">
        <div role="tablist" aria-label="職系" className="flex min-w-0 gap-1 overflow-x-auto">
          {families.map((f) => (
            <Button
              key={f.code}
              role="tab"
              aria-selected={f.code === family}
              variant={f.code === family ? 'secondary' : 'ghost'}
              disabled={frozen || !!edit}
              onClick={() => {
                setTab(f.code)
                onFocus('')
                show('')
              }}
            >
              {f.name} <span className="font-mono text-xs text-muted-foreground">{f.code}</span>
            </Button>
          ))}
        </div>
        {view.owner && family && !adding && (
          <Button
            className="ml-auto"
            size="sm"
            variant="outline"
            disabled={frozen || !!edit}
            onClick={() => setAdding(true)}
          >
            ＋ 新增職系
          </Button>
        )}
      </div>
      {view.owner && (adding || !family) && (
        <form
          className="flex flex-wrap items-end gap-2 rounded-xl border p-4"
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            const id = field(data, 'code').toUpperCase()
            const name = field(data, 'name')
            if (!familyPattern.test(id) || !name || view.catalog.some((v) => v.code === id))
              return show('請輸入職系名稱和未使用的英文字母代碼。')
            void write(
              {
                op: 'positions',
                org,
                action: 'saveEntry',
                code: id,
                name,
                maxGrade: 0,
                revision: 0,
                active: true,
                key: crypto.randomUUID(),
              },
              () => {
                setAdding(false)
                setTab(id)
                onFocus('')
                show('已建立 ' + id + '，請設定基薪。')
              },
            )
          }}
        >
          <label className="text-sm">
            職系名稱
            <Input name="name" placeholder="工程部" maxLength={80} required />
          </label>
          <label className="text-sm">
            職系代碼
            <Input
              name="code"
              className="w-32 uppercase"
              placeholder="ENG"
              maxLength={30}
              required
            />
          </label>
          <Button disabled={frozen} type="submit">
            建立 9 × 9 矩陣
          </Button>
          {family && (
            <Button variant="ghost" onClick={() => setAdding(false)}>
              取消
            </Button>
          )}
        </form>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {view.owner && edit && (
        <form
          key={edit.code}
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const name = field(new FormData(e.currentTarget), 'title')
            if (!name) return show('名稱不可空白')
            void write(
              {
                op: 'positions',
                org,
                action: 'saveEntry',
                ...edit,
                name,
                active: true,
                key: crypto.randomUUID(),
              },
              () => setEdit(undefined),
            )
          }}
        >
          <label>
            {edit.code}
            <Input name="title" maxLength={80} required defaultValue={edit.name} />
          </label>
          <Button type="submit" disabled={frozen}>
            {edit.maxGrade ? '儲存職稱' : '儲存名稱'}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setEdit(undefined)
              show('')
            }}
          >
            取消
          </Button>
        </form>
      )}
      {family && (view.owner ? matrix({ family, code, render }) : render())}
      {family && view.owner && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            disabled={frozen || !!edit}
            onClick={() => rename(family)}
          >
            編輯職系
          </Button>
          <strong className="font-mono text-sm">{code}</strong>
          <span className="text-sm text-muted-foreground">{counts.get(code) ?? 0} 個名額</span>
          <form
            key={code}
            className="ml-auto flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              const team = field(new FormData(e.currentTarget), 'team')
              const attempt = retry.current
              const key =
                attempt?.code === code && attempt.team === team ? attempt.key : crypto.randomUUID()
              retry.current = { code, team, key }
              void write(
                {
                  op: 'positions',
                  action: 'create',
                  org,
                  jobCode: code,
                  team,
                  key,
                  revision: 0,
                  code: 'S-' + key.replaceAll('-', '').slice(0, 12).toUpperCase(),
                },
                () => {
                  retry.current = undefined
                  onFocus(code)
                  show(code + ' 已新增名額')
                },
              )
            }}
          >
            <NativeSelect aria-label="所屬團隊" name="team">
              <NativeSelectOption value="">未配置團隊</NativeSelectOption>
              {view.teams.map((t) => (
                <NativeSelectOption key={t} value={t}>
                  {t}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <Button
              type="submit"
              disabled={
                frozen ||
                !view.catalog.some(
                  (e) =>
                    e.code === code.slice(0, -1) && e.active && e.maxGrade >= Number(code.at(-1)),
                )
              }
            >
              新增名額
            </Button>
          </form>
        </div>
      )}
    </>
  )
}
