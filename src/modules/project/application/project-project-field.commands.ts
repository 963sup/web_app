import type { OrganizationAccess } from '../../organization/application/organization-access.ports'
import { projectNumber } from '../domain/project-project.aggregates'
import type { ProjectOwnerKind } from '../domain/project-project.aggregates'
import {
  addFieldIteration,
  addFieldSelectOption,
  cleanDateMs,
  cleanDurationDays,
  cleanFieldName,
  createProjectField,
} from '../domain/project-project-field.aggregates'
import {
  assertIterationNonOverlapping,
  assertOptionLimit,
  assertProjectFieldCreatable,
  canProjectField,
} from '../domain/project-project-field.policies'
import type { ProjectStore } from '../domain/project-project.repositories'

export type ProjectFieldInput = {
  action?: string
  ownerKind?: string
  ownerId?: string
  number?: number | string
  fieldId?: string
  name?: string
  kind?: string
  options?: ReadonlyArray<string>
  optionName?: string
  iterationTitle?: string
  startDate?: number | string
  durationDays?: number | string
}

async function authorizeProjectOwner(
  access: OrganizationAccess,
  kind: ProjectOwnerKind,
  ownerId: string,
  actor: string,
) {
  if (kind === 'personal') {
    if (ownerId !== actor) throw Error('Denied')
    return { canWrite: true, ownerScope: actor }
  }
  const org = access.scope(ownerId)
  const role = await access.role(org, actor)
  if (!role) throw Error('Denied')
  return { canWrite: true, ownerScope: org }
}

export async function projectField(
  store: ProjectStore,
  access: OrganizationAccess,
  actor: string,
  input: ProjectFieldInput,
  now: number,
) {
  const kind: ProjectOwnerKind = input.ownerKind === 'organization' ? 'organization' : 'personal'
  const rights = await authorizeProjectOwner(access, kind, input.ownerId ?? '', actor)
  const num = projectNumber(input.number)
  const current = await store.byNumber(kind, rights.ownerScope, num)
  if (!current) throw Error('Not found')

  const { action } = input
  if (action === 'list') {
    const rows = await store.fields(current.id)
    rows.sort((a, b) => a.createdAt - b.createdAt)
    return { fields: rows, canWrite: canProjectField(rights.canWrite) }
  }

  if (!canProjectField(rights.canWrite)) throw Error('Denied')

  if (action === 'create') {
    const existing = await store.fields(current.id)
    const name = cleanFieldName(input.name)
    assertProjectFieldCreatable(existing, name)
    const created = createProjectField(
      crypto.randomUUID(),
      current.id,
      name,
      input.kind,
      now,
      input.options,
    )
    store.saveField(created)
    return { field: created }
  }

  const existingField = input.fieldId ? await store.field(input.fieldId) : undefined
  if (!existingField || existingField.projectId !== current.id) throw Error('Not found')

  if (action === 'addOption') {
    assertOptionLimit(existingField)
    const updated = addFieldSelectOption(existingField, crypto.randomUUID(), input.optionName, now)
    store.saveField(updated)
    return { field: updated }
  }

  if (action === 'addIteration') {
    const start = cleanDateMs(input.startDate)
    const duration = cleanDurationDays(input.durationDays)
    assertIterationNonOverlapping(existingField.iterations, start, duration)
    const updated = addFieldIteration(
      existingField,
      crypto.randomUUID(),
      input.iterationTitle,
      start,
      duration,
      now,
    )
    store.saveField(updated)
    return { field: updated }
  }

  if (action === 'delete') {
    store.deleteField(existingField.id)
    return { deleted: true, fieldId: existingField.id }
  }

  throw Error('Unknown operation')
}
