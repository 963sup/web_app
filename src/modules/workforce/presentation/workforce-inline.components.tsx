import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { TableCell, TableRow } from '@/interfaces/shadcn/table'
import type { PositionInput, Roster } from '../application/workforce-api.dtos'

import { availablePositions } from '../../../shared/kernel/job-code'

export type Seat = Roster['rows'][number] & {
  grade: number
  teamLabel: string
  person: string
  status: string
  hourly: string
}

export type EditProps = {
  org: string
  view: Roster
  save: (input: PositionInput) => Promise<void>
}
type Choice = 'jobCode' | 'team'

type Option = { id: string; label: string }
function jobOptions(roles: Roster['catalog']) {
  return roles.flatMap((e) =>
    Array.from({ length: e.maxGrade }, (_, i) => ({
      id: e.code + (i + 1),
      label: e.code + (i + 1) + ' · ' + e.name + ' · ' + (i + 1) + ' 等',
    })),
  )
}
function teamOptions(teams: Roster['teams']) {
  return teams.map((id) => ({ id, label: id }))
}
export function seatOptions(view: Roster) {
  return {
    team: teamOptions(view.teams),
    jobCode: jobOptions(availablePositions(view.catalog, '')),
  }
}
type SelectProps = {
  value: string
  change: (value: string) => void
  disabled: boolean
  label: string
}
function ChoiceField({
  optional,
  options,
  disabled,
  label,
  value,
  change,
}: SelectProps & { optional: boolean; options: Array<Option> }) {
  return (
    <NativeSelect
      disabled={disabled}
      aria-label={label}
      value={value}
      className="min-w-32"

      onChange={(event) => change(event.target.value)}
    >
      {optional && <NativeSelectOption value="">未指定</NativeSelectOption>}
      {value && !options.some((o) => o.id === value) && (
        <NativeSelectOption disabled value={value}>
          已失效
        </NativeSelectOption>
      )}
      {options.map((o) => (
        <NativeSelectOption key={o.id} value={o.id}>
          {o.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}
const labels = { jobCode: '職務代碼', team: '所屬團隊' }
type Patch = Partial<Record<Choice, string>>
const saveLabels = { idle: '', saving: '儲存中…', saved: '已儲存' }

export function useDirtyRows() {
  const [dirty, mark] = useState(new Set<string>())
  function track(code: string) {
    return (value: boolean) =>
      mark((prev) => {
        const next = new Set(prev)
        if (value) next.add(code)
        else next.delete(code)
        return next
      })
  }
  return { dirty, track }
}
type RowProps = EditProps & { dirty: (value: boolean) => void; span: number }
function useDraft({ org, item, dirty, span, save, view }: RowProps & { item: Seat }) {
  const editable = view.owner && item.state !== 'closed'
  const [draft, setDraft] = useState<{ base: Seat; patch: Patch }>()
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | { error: string }>('idle')
  const saving = status === 'saving'
  const error = typeof status === 'object' ? status.error : ''
  const lock = useRef(false)
  function clear() {
    setDraft(undefined)
    dirty(false)
    setStatus('idle')
  }
  function change(patch: Patch) {
    const next = { base: draft?.base ?? item, patch: { ...draft?.patch, ...patch } }
    setDraft(next)
    dirty(true)
    if (status === 'saved') setStatus('idle')
    return next
  }
  async function commit(next = draft, confirm = false) {
    if (!next || lock.current || (!confirm && error)) return
    const base = confirm ? item : next.base
    const patch = next.patch
    const common = {
      op: 'positions' as const,
      org,
      key: crypto.randomUUID(),
      code: base.code,
      revision: base.revision,
    }

    const { jobCode = base.jobCode, team = base.team } = patch
    if (jobCode === base.jobCode && team === base.team) return clear()
    const command: PositionInput = { ...common, action: 'update', jobCode, team }
    lock.current = true
    setStatus('saving')
    try {
      await save(command)
      clear()
      setStatus('saved')
    } catch {
      setStatus({ error: '儲存未確認，請核對最新資料。' })
    } finally {
      lock.current = false
    }
  }
  const conflict = draft && draft.base.revision !== item.revision

  const codeCell = (
    <TableCell className="font-mono">
      {item.code}
      <span className="block text-xs text-muted-foreground" role="status">
        {typeof status === 'object' ? '未儲存' : saveLabels[status]}
      </span>
    </TableCell>
  )
  const feedback = error && (
    <TableRow>
      <TableCell colSpan={span} className="whitespace-normal">
        <span role="alert">
          {conflict ? '版本衝突，請核對最新資料。' : error} 目前值：
          {[item.title, item.familyName, item.jobCode, item.teamLabel].join(' · ')}
        </span>
        <Button size="sm" disabled={saving || !editable} onClick={() => void commit(draft, true)}>
          {conflict ? '確認套用草稿' : '重試儲存'}
        </Button>
        <Button size="sm" variant="ghost" disabled={saving} onClick={clear}>
          放棄草稿
        </Button>
      </TableCell>
    </TableRow>
  )
  return { codeCell, feedback, editable, draft, saving, lock, change, commit, clear }
}
export function SeatRow(
  props: RowProps & {
    item: Seat
    options: ReturnType<typeof seatOptions>
    columns: ReadonlyArray<string>
    children: ReactNode
  },
) {
  const { item, view, columns, children } = props
  const { codeCell, feedback, editable, draft, saving, lock, change, commit } = useDraft(props)
  function choice(field: Choice, current: string, label: string) {
    if (!editable || item.occupied) return label
    return (
      <ChoiceField
        optional={field === 'team'}
        disabled={saving}

        options={props.options[field]}
        label={item.code + ' ' + labels[field]}
        value={draft?.patch[field] ?? current}
        change={(v) => {
          if (!lock.current) void commit(change({ [field]: v }))
        }}
      />
    )
  }

  const cells: Record<string, ReactNode> = {
    title: item.title,
    grade: item.grade,
    familyName: item.familyName,
    jobCode: choice('jobCode', item.jobCode, item.jobCode),
    teamLabel: choice('team', item.team, item.teamLabel),
    person: item.person,
    status: item.status,
    hourly: item.hourly,
  }
  return (
    <>
      <TableRow>
        {codeCell}
        {columns.map((id) => (
          <TableCell key={id}>{cells[id]}</TableCell>
        ))}
        {view.owner && <TableCell>{!draft && !saving && children}</TableCell>}
      </TableRow>
      {feedback}
    </>
  )
}
