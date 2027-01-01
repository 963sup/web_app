import type { UseMutationResult } from '@tanstack/react-query'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Input, formValue, submitForm } from '@/interfaces/shadcn/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/interfaces/shadcn/table'
import { familyPattern, levels } from '../../../shared/kernel/job-code'
import type { PositionInput, Roster } from '../application/workforce-api.dtos'
import { Link } from '@tanstack/react-router'

export type MatrixSlot = (grid: {
  family: string
  code: string
  render: (cell?: (code: string) => ReactNode, editor?: ReactNode) => ReactNode
}) => ReactNode

export function Matrix({
  org,
  view,
  change,
  matrix,
  initialTeam,
}: {
  org: string
  view: Roster
  change: UseMutationResult<void, Error, PositionInput>
  matrix: MatrixSlot
  initialTeam: string
}) {
  const [tab, setTab] = useState('')
  const [focus, onFocus] = useState('')
  const families = view.catalog.filter((e) => !e.maxGrade && e.active)
  const selected = tab || view.departments.find((d) => d.team === initialTeam)?.code
  const family = families.find((e) => e.code === selected)?.code ?? families.at(0)?.code ?? ''
  const [editing, editCell] = useState('')
  const configuring = view.canManage && view.teams.includes(initialTeam) && !!initialTeam
  const busy = change.isPending
  const [notice, show] = useState('')
  const [edit, setEdit] = useState<Roster['catalog'][number]>()
  const first = view.catalog.find((e) => e.active && e.maxGrade && e.code.slice(0, -1) === family)
  const code = focus || (first?.code ?? family + '1') + '1'

  const counts = new Map<string, number>()
  for (const row of view.assignments) counts.set(row.jobCode, (counts.get(row.jobCode) ?? 0) + 1)
  const team = view.departments.find((d) => d.code === family)?.team
  function write(input: PositionInput, done: () => void) {
    show('')
    change.mutate(input, {
      onSuccess: done,
      onError: () => show('未能儲存。請核對代碼與最新版本，草稿已保留。'),
    })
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
                    {view.canManage ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy || !!edit || !entry?.active}
                        aria-label={'編輯 ' + role + ' 職稱'}
                        className="max-w-36 justify-start px-2 text-xs"
                        onClick={() => {
                          setEdit(entry)
                          show('')
                        }}
                      >
                        <span className="truncate">
                          {role}
                          {entry && entry.name !== role ? ' ' + entry.name : ''}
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
                            aria-label={id + ' · ' + count + ' 人'}
                            aria-pressed={id === code}
                            disabled={!enabled || busy}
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
                              <span className="text-[10px] text-muted-foreground">{count} 人</span>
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
      {!configuring && families.length > 0 && (
        <div role="tablist" aria-label="團隊" className="flex min-w-0 gap-1 overflow-x-auto">
          {families.map((f) => (
            <Button
              key={f.code}
              role="tab"
              aria-selected={f.code === family}
              variant={f.code === family ? 'secondary' : 'ghost'}
              disabled={busy || !!edit}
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
      )}
      {!configuring && view.canManage && view.teams.length > 0 && (
        <div className="grid gap-2 rounded-xl border bg-card p-4">
          <h2 className="font-semibold">待啟用編制</h2>
          {view.teams.map((slug) => (
            <Link
              key={slug}
              to="/$owner"
              params={{ owner: org }}
              search={{ section: 'positions', team: slug }}
              className="flex min-h-11 items-center justify-between gap-2 border-t text-sm"
            >
              <span>{slug}</span>
              <span className="text-primary">啟用編制 →</span>
            </Link>
          ))}
        </div>
      )}
      {!family && !view.teams.length && (
        <p className="rounded-xl border p-4 text-sm">
          目前沒有編制。
          <Link
            className="text-primary underline"
            to="/$owner"
            params={{ owner: org }}
            search={{ section: 'teams' }}
          >
            前往團隊
          </Link>
        </p>
      )}
      {configuring && (
        <form
          className="grid gap-4 rounded-xl border bg-card p-4 [&_input]:h-10"
          onSubmit={submitForm((element) => {
            const data = element
            const id = formValue(data, 'code').toUpperCase()
            const name = formValue(data, 'name')
            if (!familyPattern.test(id) || !name || view.catalog.some((v) => v.code === id))
              return show('請填寫編制名稱，代碼限未使用的英文字母。')
            write(
              {
                op: 'positions',
                org,
                action: 'configureTeam',
                team: initialTeam,
                code: id,
                name,
                revision: 0,
                key: crypto.randomUUID(),
              },
              () => {
                setTab(id)
                onFocus('')
                show('已建立 ' + id + '，請設定基薪。')
              },
            )
          })}
        >
          <h2 className="font-semibold">為 {initialTeam} 啟用編制</h2>
          <fieldset disabled={busy} className="grid gap-4 text-sm">
            <label className="grid gap-1.5">
              編制名稱
              <Input name="name" placeholder="例如工程部" maxLength={80} required />
            </label>
            <label className="grid gap-1.5">
              職位代碼前綴
              <Input
                name="code"
                className="uppercase"
                placeholder="例如 ENG"
                maxLength={30}
                required
              />
            </label>
          </fieldset>{' '}
          <p className="text-sm text-muted-foreground">
            建立 9 個職位，每個職位有 9 個職等。啟用後再設定職稱與基薪。
          </p>
          <Button className="min-h-11" disabled={busy} type="submit">
            啟用編制
          </Button>
        </form>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {view.canManage && edit && (
        <form
          key={edit.code}
          className="flex flex-wrap items-center gap-2"
          onSubmit={submitForm((element) => {
            const name = formValue(element, 'title')
            if (!name) return show('名稱不可空白')
            write(
              {
                op: 'positions',
                org,
                action: 'saveEntry',
                ...edit,
                name,
                key: crypto.randomUUID(),
              },
              () => setEdit(undefined),
            )
          })}
        >
          <label>
            {edit.code}
            <Input name="title" maxLength={80} required defaultValue={edit.name} />
          </label>
          <Button type="submit" disabled={busy}>
            儲存職稱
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
      {!configuring && family && matrix({ family, code, render })}
      {!configuring && family && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <strong>
            {code} · {counts.get(code) ?? 0} 人
          </strong>
          {view.assignments
            .filter((a) => a.jobCode === code)
            .map((a) => (
              <span key={a.id}>{a.label}</span>
            ))}
          {team && (
            <Link
              className="ml-auto font-medium text-primary hover:underline"
              to="/orgs/$org/teams/$team"
              params={{ org, team }}
              search={{ grade: view.canManage ? focus || undefined : undefined }}
            >
              {view.canManage && focus ? focus + ' · ' : ''}團隊成員與任職 →
            </Link>
          )}
        </div>
      )}
    </>
  )
}
