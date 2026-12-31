import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useForm, useStore } from '@tanstack/react-form'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { TableCell, TableRow } from '@/interfaces/shadcn/table'
import type { PositionInput, Roster } from '../application/workforce-api.dtos'

import { availablePositions, familyPattern, positionPattern } from '../../../shared/kernel/job-code'

const titles = {
  seat: '編制',
  family: '職系',
  position: '職位',
}
const editors = {
  seat: {
    fields: ['code', 'jobCode', 'team'],
    pattern: /^[A-Z0-9][A-Z0-9_-]{0,31}$/,
  },
  family: {
    fields: ['code', 'name'],
    pattern: familyPattern,
  },
  position: {
    fields: ['code', 'name', 'maxGrade'],
    pattern: positionPattern,
  },
} as const
type Editor = keyof typeof editors

export type Seat = Roster['rows'][number] & {
  grade: number
  teamLabel: string
  person: string
  status: string
  hourly: string
}
export type Entry = Roster['catalog'][number] & { count: number }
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
  options,
  disabled,
  label,
  value,
  change,
}: SelectProps & { options: Array<Option> }) {
  return (
    <NativeSelect
      disabled={disabled}
      aria-label={label}
      value={value}
      className="min-w-32"

      onChange={(event) => change(event.target.value)}
    >
      <NativeSelectOption value="">未指定</NativeSelectOption>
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
function NewJob({ view, change, ...props }: SelectProps & { view: Roster }) {
  const [{ family, role, query }, pick] = useState({ family: '', role: '', query: '' })
  const roles = availablePositions(view.catalog, family)
  const options = jobOptions(roles.filter((e) => !role || e.code === role))
  return (
    <fieldset disabled={props.disabled} className="grid min-w-0 gap-1">
      <Input
        aria-label="搜尋完整職務代碼"
        placeholder="例如 ENG32"
        value={query}
        onChange={(e) => {
          const v = e.target.value.trim().toUpperCase()

          pick({ family: '', role: '', query: v })
          change(jobOptions(availablePositions(view.catalog, '')).some((o) => o.id === v) ? v : '')
        }}
      />
      <NativeSelect
        aria-label="職系"
        value={family}
        onChange={(e) => {
          pick({ family: e.target.value, role: '', query: '' })
          change('')
        }}
      >
        <NativeSelectOption value="">全部職系</NativeSelectOption>
        {view.catalog
          .filter((e) => !e.maxGrade && e.active)
          .map((e) => (
            <NativeSelectOption key={e.code} value={e.code}>
              {e.code} · {e.name}
            </NativeSelectOption>
          ))}
      </NativeSelect>
      <NativeSelect
        aria-label="職位"
        value={role}
        onChange={(e) => {
          pick({ family, role: e.target.value, query: '' })
          change(e.target.value ? e.target.value + '1' : '')
        }}
      >
        <NativeSelectOption value="">全部職位</NativeSelectOption>
        {roles.map((e) => (
          <NativeSelectOption key={e.code} value={e.code}>
            {e.code} · {e.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>

      <ChoiceField
        {...props}
        options={options.filter((o) => o.id.startsWith(query))}
        change={(v) => {
          pick({ family, role, query: '' })
          change(v)
        }}
      />
    </fieldset>
  )
}
const labels = {
  code: '代碼',
  name: '名稱',
  maxGrade: '最高職等',
  jobCode: '職務代碼',
  team: '所屬團隊',
}
type Field = keyof typeof labels

function labelFor(kind: Editor, field: Field) {
  return (field === 'code' || field === 'name' ? titles[kind] : '') + labels[field]
}
const inputProps = {
  code: { type: 'text', maxLength: 32 },
  name: { type: 'text', maxLength: 80 },
  maxGrade: { type: 'number', min: 1, maxLength: 80 },
} as const
function validGrade(maxGrade: string) {
  return Number.isSafeInteger(Number(maxGrade)) && Number(maxGrade) > 0 && Number(maxGrade) <= 9
}
export function NewRow({
  org,
  view,
  kind,
  save,
  close,
  span,
}: EditProps & { kind: Editor; close: () => void; span: number }) {
  const [error, fail] = useState('')
  const composing = useRef(false)

  const { fields, pattern } = editors[kind]
  const form = useForm({
    defaultValues: { code: '', name: '', maxGrade: '', jobCode: '', team: '' },
    onSubmit: async ({ value }) => {
      const code = value.code.trim().toUpperCase(),
        name = value.name.trim()

      if (
        !pattern.test(code) ||
        fields.some((field) => field !== 'team' && !value[field].trim()) ||
        name.length > 80 ||
        (kind === 'position' && !validGrade(value.maxGrade))
      ) {
        fail('請檢查代碼及必要欄位。職系如 ENG，職位如 ENG3，最高職等為 1–9。')
        return
      }
      const base = { op: 'positions' as const, code, org, revision: 0, key: crypto.randomUUID() }
      fail('')
      try {
        await save(
          kind === 'seat'
            ? {
                ...base,
                action: 'create',
                jobCode: value.jobCode,
                team: value.team,
              }
            : {
                ...base,
                action: 'saveEntry',
                active: true,
                name,
                maxGrade: kind === 'family' ? 0 : Number(value.maxGrade),
              },
        )
        close()
      } catch {
        fail('建立未確認，請檢查代碼是否重複。草稿已保留。')
      }
    },
  })
  const pending = useStore(form.store, (state) => state.isSubmitting)
  function commit() {
    if (!form.state.isSubmitting && !composing.current) void form.handleSubmit()
  }
  return (
    <TableRow
      className="bg-muted/40"
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget) || composing.current || error) return
        const v = form.state.values

        if (fields.every((field) => field === 'team' || v[field])) commit()
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || composing.current || event.keyCode === 229 || pending)
          return
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          close()
        }
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
          event.preventDefault()
          commit()
        }
      }}
    >
      <TableCell colSpan={span}>
        <div className="flex flex-wrap items-start gap-2 whitespace-normal">
          {fields.map((field) => (
            <div className="grid min-w-32 flex-1 gap-1" key={field}>
              <span className="text-xs text-muted-foreground">{labelFor(kind, field)}</span>
              <form.Field name={field}>
                {(f) => {
                  const label = labelFor(kind, field)

                  const input = {
                    label,
                    disabled: pending,
                    value: f.state.value,
                    change: (v: string) => {
                      fail('')
                      f.handleChange(v)
                    },
                  }
                  if (field === 'jobCode') return <NewJob {...input} view={view} />
                  if (field === 'team')
                    return <ChoiceField {...input} options={teamOptions(view.teams)} />
                  return (
                    <Input
                      className="min-w-28"
                      autoFocus={field === 'code'}
                      aria-label={label}
                      placeholder={label}
                      {...inputProps[field]}
                      value={f.state.value}
                      readOnly={pending}
                      onCompositionStart={() => {
                        composing.current = true
                      }}
                      onCompositionEnd={() => {
                        composing.current = false
                      }}
                      onChange={(event) => {
                        fail('')
                        f.handleChange(event.target.value)
                      }}
                    />
                  )
                }}
              </form.Field>
            </div>
          ))}
          <div className="pt-5">
            <Button size="sm" disabled={pending} onClick={commit}>
              建立{titles[kind]}
            </Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={close}>
              取消
            </Button>
            {error && (
              <p role="alert" className="max-w-56 whitespace-normal text-destructive">
                {error}
              </p>
            )}
          </div>
        </div>
      </TableCell>
    </TableRow>
  )
}

type Patch = Partial<Record<Exclude<Field, 'code'>, string>> & { active?: boolean }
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
function useDraft({ org, item, dirty, span, save, view }: RowProps & { item: Seat | Entry }) {
  const editable = view.owner && (!('state' in item) || item.state !== 'closed')
  const [draft, setDraft] = useState<{ base: Seat | Entry; patch: Patch }>()
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | { error: string }>('idle')
  const saving = status === 'saving'
  const error = typeof status === 'object' ? status.error : ''
  const composing = useRef(false)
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
    if (!next || lock.current || composing.current || (!confirm && error)) return
    const base = confirm ? item : next.base
    const patch = next.patch
    const common = {
      op: 'positions' as const,
      org,
      key: crypto.randomUUID(),
      code: base.code,
      revision: base.revision,
    }

    let command: PositionInput
    if ('jobCode' in base) {
      const { jobCode = base.jobCode, team = base.team } = patch
      if (jobCode === base.jobCode && team === base.team) return clear()
      command = { ...common, action: 'update', jobCode, team }
    } else {
      const name = (patch.name ?? base.name).trim()
      const grade = patch.maxGrade ?? String(base.maxGrade)
      if (!name || name.length > 80 || (base.maxGrade > 0 && !validGrade(grade))) {
        setStatus({ error: '名稱不可空白，最高職等為 1–9。' })
        return
      }
      const maxGrade = Number(grade)
      const active = patch.active ?? base.active
      if (name === base.name && active === base.active && maxGrade === base.maxGrade) return clear()
      command = { ...common, action: 'saveEntry', name, maxGrade, active }
    }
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
          {('jobCode' in item
            ? [item.title, item.familyName, item.jobCode, item.teamLabel]
            : [item.name, item.maxGrade]
          )
            .filter(Boolean)
            .join(' · ')}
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
  return { codeCell, feedback, editable, draft, saving, composing, lock, change, commit, clear }
}
export function CatalogRow(props: RowProps & { item: Entry }) {
  const { item } = props
  const kind = item.maxGrade ? 'position' : 'family'
  const { codeCell, feedback, editable, draft, saving, composing, change, commit, clear } =
    useDraft(props)
  function textCell(field: 'name' | 'maxGrade', value: string) {
    if (!editable) return value
    return (
      <Input
        className={field === 'maxGrade' ? 'w-20' : 'min-w-36'}
        aria-label={item.code + ' ' + labelFor(kind, field)}
        value={draft?.patch[field] ?? value}
        {...inputProps[field]}
        readOnly={saving}
        onCompositionStart={() => {
          composing.current = true
        }}
        onCompositionEnd={() => {
          composing.current = false
        }}
        onChange={(ev) => change({ [field]: ev.target.value })}
        onKeyDown={(ev) => {
          if (ev.nativeEvent.isComposing || composing.current || ev.keyCode === 229 || saving)
            return
          if (ev.key === 'Escape') {
            ev.preventDefault()
            ev.stopPropagation()
            clear()
          }
          if (ev.key === 'Enter') {
            ev.preventDefault()
            ev.currentTarget.blur()
          }
        }}
        onBlur={() => void commit()}
      />
    )
  }

  return (
    <>
      <TableRow>
        {codeCell}
        <TableCell>{textCell('name', item.name)}</TableCell>
        <TableCell>{item.maxGrade ? textCell('maxGrade', String(item.maxGrade)) : '—'}</TableCell>
        <TableCell>
          {item.count}{' '}
          {editable ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={saving || !!draft}
              onClick={() => void commit(change({ active: !item.active }))}
            >
              {item.active ? '停用' : '啟用'}
            </Button>
          ) : !item.active ? (
            '已停用'
          ) : (
            ''
          )}
        </TableCell>
      </TableRow>
      {feedback}
    </>
  )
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
