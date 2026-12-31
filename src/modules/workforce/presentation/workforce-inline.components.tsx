import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useForm } from '@tanstack/react-form'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { TableCell, TableRow } from '@/interfaces/shadcn/table'
import type { PositionInput, Roster } from '../application/workforce-api.dtos'

import { availablePositions, familyPattern, positionPattern } from '../../../shared/kernel/job-code'

export type Item = {
  active?: boolean
  code: string
  id: string
  name: string
  revision: number
  maxGrade?: number
  position?: Roster['rows'][number]
  family: string
  grade: string
  team: string
  person: string
  status: string
  count: number
  hourly: string
}
type Props = {
  org: string
  view: Roster
  tab: string
  save: (input: PositionInput) => Promise<void>
}
type Choice = 'jobCode' | 'team'
function ChoiceField({
  disabled,
  creating = false,
  field,
  view,
  value,
  change,
  label,
}: {
  disabled: boolean
  creating?: boolean
  field: Choice
  view: Roster
  value: string
  change: (v: string) => void
  label: string
}) {
  const [family, setFamily] = useState('')
  const [role, setRole] = useState('')
  const [query, search] = useState('')
  const roles = field === 'jobCode' ? availablePositions(view.catalog, family) : []
  const options =
    field === 'team'
      ? view.teams.map((id) => ({ id, label: id }))
      : roles
          .filter((e) => !role || e.code === role)
          .flatMap((e) =>
            Array.from({ length: e.maxGrade }, (_, i) => ({
              id: e.code + (i + 1),
              label: e.code + (i + 1) + ' · ' + e.name + ' · ' + (i + 1) + ' 等',
            })),
          )
  return (
    <div className="grid gap-1">
      {field === 'jobCode' && creating && (
        <>
          <Input
            aria-label="搜尋完整職務代碼"
            placeholder="例如 ENG32"
            value={query}
            onChange={(e) => {
              const v = e.target.value.trim().toUpperCase()
              search(v)
              setFamily('')
              setRole('')
              change(options.some((o) => o.id === v) ? v : '')
            }}
          />
          <NativeSelect
            aria-label="職系"
            value={family}
            onChange={(e) => {
              setFamily(e.target.value)
              setRole('')
              search('')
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
              setRole(e.target.value)
              search('')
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
        </>
      )}
      <NativeSelect
        disabled={disabled}
        aria-label={label}
        value={value}
        className="min-w-32"
        onChange={(event) => {
          search('')
          change(event.target.value)
        }}
      >
        <NativeSelectOption value="">未指定</NativeSelectOption>
        {value && !options.some((o) => o.id === value) && (
          <NativeSelectOption disabled value={value}>
            已失效
          </NativeSelectOption>
        )}
        {options
          .filter((o) => o.id.startsWith(query))
          .map((o) => (
            <NativeSelectOption key={o.id} value={o.id}>
              {o.label}
            </NativeSelectOption>
          ))}
      </NativeSelect>
    </div>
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
function labelFor(tab: string, field: Field) {
  if (field === 'code') return tab + '代碼'
  if (field === 'name') return tab + '名稱'
  return labels[field]
}
function validGrade(maxGrade: string) {
  return Number.isSafeInteger(Number(maxGrade)) && Number(maxGrade) > 0 && Number(maxGrade) <= 9
}
export function NewRow({
  org,
  view,
  tab,
  save,
  close,
  span,
}: Props & { close: () => void; span: number }) {
  const [error, fail] = useState('')
  const [pending, setPending] = useState(false)
  const composing = useRef(false)
  const fields: Array<Field> =
    tab === '編制'
      ? ['code', 'jobCode', 'team']
      : tab === '職位'
        ? ['code', 'name', 'maxGrade']
        : ['code', 'name']
  const form = useForm({
    defaultValues: { code: '', name: '', maxGrade: '', jobCode: '', team: '' },
    onSubmit: async ({ value }) => {
      const code = value.code.trim().toUpperCase(),
        name = value.name.trim()
      if (
        (tab === '編制'
          ? !value.jobCode || !/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(code)
          : !name || !(tab === '職系' ? familyPattern : positionPattern).test(code)) ||
        name.length > 80 ||
        (tab === '職位' && !validGrade(value.maxGrade))
      ) {
        fail('請檢查代碼及必要欄位。職系如 ENG，職位如 ENG3，最高職等為 1–9。')
        return
      }
      const base = { op: 'positions' as const, code, org }
      setPending(true)
      fail('')
      try {
        await save(
          tab === '編制'
            ? {
                ...base,
                action: 'create',
                revision: 0,
                key: crypto.randomUUID(),
                jobCode: value.jobCode,
                team: value.team,
              }
            : {
                ...base,
                action: 'saveEntry',
                revision: 0,
                key: crypto.randomUUID(),
                active: true,
                name,
                maxGrade: tab === '職系' ? 0 : Number(value.maxGrade),
              },
        )
        close()
      } catch {
        fail('建立未確認，請檢查代碼是否重複。草稿已保留。')
      } finally {
        setPending(false)
      }
    },
  })
  function commit() {
    if (!pending && !form.state.isSubmitting && !composing.current) void form.handleSubmit()
  }
  return (
    <TableRow
      className="bg-muted/40"
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget) || composing.current || error) return
        const v = form.state.values
        if (v.code && (tab === '編制' ? v.jobCode : v.name && (tab !== '職位' || v.maxGrade)))
          commit()
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || composing.current || event.keyCode === 229 || pending)
          return
        if (event.key === 'Escape') {
          event.preventDefault()
          close()
        }
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
          event.preventDefault()
          commit()
        }
      }}
    >
      {fields.map((field) => (
        <TableCell key={field}>
          <form.Field name={field}>
            {(f) => {
              const label = labelFor(tab, field)
              return field === 'team' || field === 'jobCode' ? (
                <ChoiceField
                  creating
                  disabled={pending}
                  field={field}
                  view={view}
                  label={label}
                  value={f.state.value}
                  change={(v) => f.handleChange(v)}
                />
              ) : (
                <Input
                  className="min-w-28"
                  autoFocus={field === 'code'}
                  aria-label={label}
                  placeholder={label}
                  type={field === 'maxGrade' ? 'number' : 'text'}
                  min={field === 'maxGrade' ? 1 : undefined}
                  maxLength={field === 'code' ? 32 : 80}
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
        </TableCell>
      ))}
      <TableCell colSpan={span - fields.length}>
        <Button size="sm" disabled={pending} onClick={commit}>
          建立{tab}
        </Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={close}>
          取消
        </Button>
        {error && (
          <p role="alert" className="max-w-56 whitespace-normal text-destructive">
            {error}
          </p>
        )}
      </TableCell>
    </TableRow>
  )
}

type Patch = Partial<Record<Exclude<Field, 'code'>, string>> & { active?: boolean }
export function EditRow({
  item,
  org,
  tab,
  view,
  save,
  children,
  dirty,
}: Props & { item: Item; children?: ReactNode; dirty: (value: boolean) => void }) {
  const p = item.position
  const editable = view.owner && p?.state !== 'closed' && tab !== '任職紀錄' && tab !== '任職'
  const [draft, setDraft] = useState<{ base: Item; patch: Patch }>()
  const [error, fail] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, mark] = useState(false)
  const composing = useRef(false)
  const lock = useRef(false)
  function clear() {
    setDraft(undefined)
    dirty(false)
    fail('')
  }
  function change(patch: Patch) {
    const next = { base: draft?.base ?? item, patch: { ...draft?.patch, ...patch } }
    setDraft(next)
    dirty(true)
    mark(false)
    return next
  }
  async function commit(next = draft, confirm = false) {
    if (!next || lock.current || composing.current || (!confirm && error)) return
    const base = confirm ? item : next.base
    const patch = next.patch
    const old = base.position
    const name = (patch.name ?? base.name).trim()
    const maxGrade = patch.maxGrade ?? String(base.maxGrade)
    if (!name || name.length > 80 || (tab === '職位' && !validGrade(maxGrade))) {
      fail('名稱不可空白，最高職等為 1–9。')
      return
    }
    const jobCode = patch.jobCode ?? old?.jobCode ?? '',
      team = patch.team ?? old?.team ?? ''
    if (
      name === base.name &&
      (patch.active ?? base.active) === base.active &&
      (tab !== '職位' || Number(maxGrade) === base.maxGrade) &&
      (!old || (jobCode === old.jobCode && team === old.team))
    ) {
      clear()
      return
    }
    const common = {
      op: 'positions' as const,
      org,
      key: crypto.randomUUID(),
      code: base.code,
      revision: base.revision,
    }
    lock.current = true
    setSaving(true)
    try {
      await save(
        old
          ? { ...common, action: 'update', jobCode, team }
          : {
              ...common,
              action: 'saveEntry',
              name,
              maxGrade: Number(maxGrade),
              active: patch.active ?? base.active ?? true,
            },
      )
      clear()
      mark(true)
    } catch {
      fail('儲存未確認，請核對最新資料。')
    } finally {
      lock.current = false
      setSaving(false)
    }
  }
  function textCell(field: 'name' | 'maxGrade', value: string) {
    if (!editable) return value
    return (
      <Input
        className={field === 'maxGrade' ? 'w-20' : 'min-w-36'}
        aria-label={item.code + ' ' + labelFor(tab, field)}
        value={draft?.patch[field] ?? value}
        type={field === 'maxGrade' ? 'number' : 'text'}
        min={field === 'maxGrade' ? 1 : undefined}
        maxLength={80}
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
            clear()
            mark(false)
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
  function choice(field: Choice, current: string, label: string) {
    if (!editable || p?.occupied) return label
    return (
      <ChoiceField
        disabled={saving}
        view={view}
        field={field}
        label={item.code + ' ' + labels[field]}
        value={draft?.patch[field] ?? current}
        change={(v) => {
          if (!lock.current) void commit(change({ [field]: v }))
        }}
      />
    )
  }
  const conflict = draft && draft.base.revision !== item.revision
  return (
    <>
      <TableRow>
        <TableCell className="font-mono">
          {item.code}
          <span className="block text-xs text-muted-foreground" role="status">
            {saving ? '儲存中…' : error ? '未儲存' : saved ? '已儲存' : ''}
          </span>
        </TableCell>
        <TableCell>{p ? item.name : textCell('name', item.name)}</TableCell>
        {p ? (
          <>
            <TableCell>{item.family}</TableCell>
            <TableCell>{choice('jobCode', p.jobCode, item.grade)}</TableCell>
            <TableCell>{choice('team', p.team, item.team)}</TableCell>
            <TableCell>{item.person}</TableCell>
            <TableCell>{item.status}</TableCell>
          </>
        ) : (
          <>
            {tab === '職位' && <TableCell>{textCell('maxGrade', String(item.maxGrade))}</TableCell>}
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
          </>
        )}
        {p && view.owner && <TableCell>{item.hourly}</TableCell>}
        {p && view.owner && <TableCell>{!draft && !saving && children}</TableCell>}
      </TableRow>
      {error && (
        <TableRow>
          <TableCell colSpan={9} className="whitespace-normal">
            <span role="alert">
              {conflict ? '版本衝突，請核對最新資料。' : error} 目前值：
              {[item.name, item.maxGrade, item.family, item.grade, item.team]
                .filter(Boolean)
                .join(' · ')}
            </span>
            <Button
              size="sm"
              disabled={saving || !editable}
              onClick={() => void commit(draft, true)}
            >
              {conflict ? '確認套用草稿' : '重試儲存'}
            </Button>
            <Button size="sm" variant="ghost" disabled={saving} onClick={clear}>
              放棄草稿
            </Button>
          </TableCell>
        </TableRow>
      )}
    </>
  )
}
