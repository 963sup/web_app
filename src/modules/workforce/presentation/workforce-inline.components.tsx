import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useForm } from '@tanstack/react-form'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { TableCell, TableRow } from '@/interfaces/shadcn/table'
import type { PositionInput, Roster } from '../application/workforce-api.dtos'

export type Item = {
  code: string
  id: string
  name: string
  revision: number
  rank?: number
  position?: Roster['rows'][number]
  family: string
  grade: string
  team: string
  person: string
  status: string
  count: number
  band: string
}
type Props = {
  org: string
  view: Roster
  tab: string
  save: (input: PositionInput) => Promise<void>
}
type Choice = 'familyId' | 'jobGradeId' | 'team'
function ChoiceField({
  disabled,
  field,
  view,
  value,
  change,
  label,
}: {
  disabled: boolean
  field: Choice
  view: Roster
  value: string
  change: (v: string) => void
  label: string
}) {
  const options =
    field === 'team'
      ? view.teams.map((id) => ({ id, label: id }))
      : (field === 'familyId' ? view.families : view.grades).map((i) => ({
          id: i.id,
          label: i.code + ' · ' + i.name,
        }))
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
const labels = {
  code: '代碼',
  name: '名稱',
  rank: '排序',
  familyId: '職系',
  jobGradeId: '職等',
  team: '所屬團隊',
}
type Field = keyof typeof labels
function labelFor(tab: string, field: Field) {
  if (field === 'code') return tab + '代碼'
  if (field === 'name') return tab === '職位' ? '職稱' : tab + '名稱'
  return labels[field]
}
function validRank(rank: string) {
  return Number.isSafeInteger(Number(rank)) && Number(rank) > 0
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
    tab === '職位'
      ? ['code', 'name', 'familyId', 'jobGradeId', 'team']
      : tab === '職等'
        ? ['code', 'name', 'rank']
        : ['code', 'name']
  const form = useForm({
    defaultValues: { code: '', name: '', rank: '', familyId: '', jobGradeId: '', team: '' },
    onSubmit: async ({ value }) => {
      const code = value.code.trim().toUpperCase(),
        name = value.name.trim()
      if (
        !/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(code) ||
        !name ||
        name.length > 80 ||
        (tab === '職等' && !validRank(value.rank))
      ) {
        fail('請填妥代碼、名稱與必要欄位。代碼限英數、底線及連字號，排序須為正整數。')
        return
      }
      const base = { op: 'positions' as const, code, org }
      setPending(true)
      fail('')
      try {
        await save(
          tab === '職位'
            ? {
                ...base,
                action: 'create',
                revision: 0,
                key: crypto.randomUUID(),
                title: name,
                familyId: value.familyId,
                jobGradeId: value.jobGradeId,
                team: value.team,
              }
            : tab === '職系'
              ? { ...base, action: 'createFamily', name }
              : { ...base, action: 'createGrade', name, rank: Number(value.rank) },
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
        if (v.code && v.name && (tab !== '職等' || v.rank)) commit()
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
              return field === 'team' || field === 'jobGradeId' || field === 'familyId' ? (
                <ChoiceField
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
                  type={field === 'rank' ? 'number' : 'text'}
                  min={field === 'rank' ? 1 : undefined}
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

type Patch = Partial<Record<Exclude<Field, 'code'>, string>>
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
    const rank = patch.rank ?? String(base.rank)
    if (!name || name.length > 80 || (tab === '職等' && !validRank(rank))) {
      fail('名稱不可空白，排序須為正整數。')
      return
    }
    const familyId = patch.familyId ?? old?.familyId ?? '',
      jobGradeId = patch.jobGradeId ?? old?.jobGradeId ?? '',
      team = patch.team ?? old?.team ?? ''
    if (
      name === base.name &&
      (tab !== '職等' || Number(rank) === base.rank) &&
      (!old ||
        (familyId === (old.familyId ?? '') &&
          jobGradeId === (old.jobGradeId ?? '') &&
          team === old.team))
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
          ? { ...common, action: 'update', title: name, familyId, jobGradeId, team }
          : tab === '職等'
            ? { ...common, action: 'updateGrade', id: base.id, name, rank: Number(rank) }
            : { ...common, action: 'updateFamily', id: base.id, name },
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
  function textCell(field: 'name' | 'rank', value: string) {
    if (!editable) return value
    return (
      <Input
        className={field === 'rank' ? 'w-20' : 'min-w-36'}
        aria-label={item.code + ' ' + labelFor(tab, field)}
        value={draft?.patch[field] ?? value}
        type={field === 'rank' ? 'number' : 'text'}
        min={field === 'rank' ? 1 : undefined}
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
    if (!editable || (field !== 'team' && p?.occupied)) return label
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
        <TableCell>{textCell('name', item.name)}</TableCell>
        {p ? (
          <>
            <TableCell>{choice('familyId', p.familyId ?? '', item.family)}</TableCell>
            <TableCell>{choice('jobGradeId', p.jobGradeId ?? '', item.grade)}</TableCell>
            <TableCell>{choice('team', p.team, item.team)}</TableCell>
            <TableCell>{item.person}</TableCell>
            <TableCell>{item.status}</TableCell>
          </>
        ) : (
          <>
            {tab === '職等' && <TableCell>{textCell('rank', String(item.rank))}</TableCell>}
            <TableCell>{item.count}</TableCell>
          </>
        )}
        {view.owner && tab !== '職系' && <TableCell>{item.band}</TableCell>}
        {p && view.owner && <TableCell>{!draft && !saving && children}</TableCell>}
      </TableRow>
      {error && (
        <TableRow>
          <TableCell colSpan={9} className="whitespace-normal">
            <span role="alert">
              {conflict ? '版本衝突，請核對最新資料。' : error} 目前值：
              {[item.name, item.rank, item.family, item.grade, item.team]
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
