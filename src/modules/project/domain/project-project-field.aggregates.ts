import { invariant, timestamp, uuidV4 } from '../../../shared/primitives/values'

type ProjectFieldKind = 'text' | 'number' | 'date' | 'single_select' | 'iteration'

type SelectOption = Readonly<{
  id: string
  name: string
}>

export type IterationCycle = Readonly<{
  id: string
  title: string
  startDate: number
  durationDays: number
}>

export type ProjectField = Readonly<{
  id: string
  projectId: string
  name: string
  kind: ProjectFieldKind
  options: ReadonlyArray<SelectOption>
  iterations: ReadonlyArray<IterationCycle>
  createdAt: number
  updatedAt: number
}>

export type FieldValue = string | number | null

const fieldKinds = new Set<ProjectFieldKind>([
  'text',
  'number',
  'date',
  'single_select',
  'iteration',
])
const dayMs = 86_400_000
const maxFieldNameLength = 60
const maxOptionNameLength = 60
const maxTextValueLength = 200
const maxIterationDays = 365

function fieldKind(value: unknown): ProjectFieldKind {
  if (typeof value === 'string' && fieldKinds.has(value as ProjectFieldKind)) {
    return value as ProjectFieldKind
  }
  throw Error('Invalid field kind')
}

export function cleanFieldName(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value || value.length > maxFieldNameLength) throw Error('Invalid field name')
  return value
}

function cleanOptionName(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value || value.length > maxOptionNameLength) throw Error('Invalid option name')
  return value
}

export function cleanDurationDays(raw: unknown): number {
  const parsed = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maxIterationDays) {
    throw Error('Invalid iteration duration')
  }
  return parsed
}

export function cleanDateMs(raw: unknown): number {
  let parsed: number
  if (typeof raw === 'number') {
    parsed = raw
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim()
    parsed = /^\d+$/.test(trimmed) ? Number(trimmed) : Date.parse(trimmed)
  } else {
    parsed = Number.NaN
  }
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 8640000000000000) {
    throw Error('Invalid date')
  }
  return parsed
}

export function iterationEndDate(cycle: IterationCycle): number {
  return cycle.startDate + cycle.durationDays * dayMs
}

export function createProjectField(
  id: string,
  projectId: string,
  name: unknown,
  kind: unknown,
  now: number,
  initialOptions?: ReadonlyArray<string>,
): ProjectField {
  const resolvedKind = fieldKind(kind)
  const at = timestamp(now)
  const options: Array<SelectOption> = []
  if (resolvedKind === 'single_select' && initialOptions?.length) {
    const seen = new Set<string>()
    for (const raw of initialOptions) {
      const cleaned = cleanOptionName(raw)
      const lower = cleaned.toLowerCase()
      if (seen.has(lower)) continue
      seen.add(lower)
      options.push({ id: uuidV4(crypto.randomUUID()), name: cleaned })
    }
  }
  return {
    id: uuidV4(id),
    projectId: uuidV4(projectId),
    name: cleanFieldName(name),
    kind: resolvedKind,
    options,
    iterations: [],
    createdAt: at,
    updatedAt: at,
  }
}

export function addFieldSelectOption(
  field: ProjectField,
  optionId: string,
  name: unknown,
  now: number,
): ProjectField {
  if (field.kind !== 'single_select') throw Error('Field does not support options')
  const cleaned = cleanOptionName(name)
  if (field.options.some((opt) => opt.name.toLowerCase() === cleaned.toLowerCase())) {
    throw Error('Duplicate option name')
  }
  return {
    ...field,
    options: [...field.options, { id: uuidV4(optionId), name: cleaned }],
    updatedAt: timestamp(now),
  }
}

export function addFieldIteration(
  field: ProjectField,
  cycleId: string,
  title: unknown,
  startDate: unknown,
  durationDays: unknown,
  now: number,
): ProjectField {
  if (field.kind !== 'iteration') throw Error('Field does not support iterations')
  const cycle: IterationCycle = {
    id: uuidV4(cycleId),
    title: cleanOptionName(title),
    startDate: cleanDateMs(startDate),
    durationDays: cleanDurationDays(durationDays),
  }
  const iterations = [...field.iterations, cycle].sort((a, b) => a.startDate - b.startDate)
  return {
    ...field,
    iterations,
    updatedAt: timestamp(now),
  }
}

export function validateFieldValue(field: ProjectField, raw: unknown): FieldValue {
  if (raw === null || raw === undefined || raw === '') return null
  if (field.kind === 'text') {
    if (typeof raw !== 'string') throw Error('Invalid text value')
    const trimmed = raw.trim()
    if (!trimmed) return null
    if (trimmed.length > maxTextValueLength) throw Error('Text value too long')
    return trimmed
  }
  if (field.kind === 'number') {
    const parsed = typeof raw === 'number' ? raw : Number(raw)
    if (!Number.isFinite(parsed)) throw Error('Invalid number value')
    return parsed
  }
  if (field.kind === 'date') {
    return cleanDateMs(raw)
  }
  if (field.kind === 'single_select') {
    if (typeof raw !== 'string') throw Error('Invalid option value')
    const matched = field.options.find((opt) => opt.id === raw)
    if (!matched) throw Error('Unknown select option')
    return matched.id
  }
  if (typeof raw !== 'string') throw Error('Invalid iteration value')
  const matched = field.iterations.find((cycle) => cycle.id === raw)
  if (!matched) throw Error('Unknown iteration')
  return matched.id
}

export function restoreProjectField(id: string, row: Record<string, unknown>): ProjectField {
  const { projectId, name, kind, options, iterations, createdAt, updatedAt } = row
  invariant(
    row.id === id &&
      typeof projectId === 'string' &&
      typeof name === 'string' &&
      typeof kind === 'string' &&
      Array.isArray(options) &&
      Array.isArray(iterations) &&
      typeof createdAt === 'number' &&
      typeof updatedAt === 'number',
  )
  const resolvedKind = fieldKind(kind)
  const restoredOptions: Array<SelectOption> = options.map((entry) => {
    invariant(entry && typeof entry === 'object')
    const o = entry as Record<string, unknown>
    invariant(typeof o.id === 'string' && typeof o.name === 'string')
    return { id: uuidV4(o.id), name: cleanOptionName(o.name) }
  })
  const restoredIterations: Array<IterationCycle> = iterations.map((entry) => {
    invariant(entry && typeof entry === 'object')
    const c = entry as Record<string, unknown>
    invariant(
      typeof c.id === 'string' &&
        typeof c.title === 'string' &&
        typeof c.startDate === 'number' &&
        typeof c.durationDays === 'number',
    )
    return {
      id: uuidV4(c.id),
      title: cleanOptionName(c.title),
      startDate: cleanDateMs(c.startDate),
      durationDays: cleanDurationDays(c.durationDays),
    }
  })
  return {
    id: uuidV4(id),
    projectId: uuidV4(projectId),
    name: cleanFieldName(name),
    kind: resolvedKind,
    options: restoredOptions,
    iterations: restoredIterations,
    createdAt: timestamp(createdAt),
    updatedAt: timestamp(updatedAt),
  }
}
