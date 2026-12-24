import { iterationEndDate } from './project-project-field.aggregates'
import type { IterationCycle, ProjectField } from './project-project-field.aggregates'

const maxFieldsPerProject = 20
const maxOptionsPerField = 30
const maxIterationsPerField = 50
const dayMs = 86_400_000

export function canProjectField(canWrite: boolean): boolean {
  return canWrite
}

export function assertProjectFieldCreatable(
  existingFields: ReadonlyArray<ProjectField>,
  name: string,
): void {
  if (existingFields.length >= maxFieldsPerProject) throw Error('Project field limit exceeded')
  const lower = name.trim().toLowerCase()
  if (existingFields.some((f) => f.name.toLowerCase() === lower)) {
    throw Error('Duplicate field name')
  }
}

export function assertOptionLimit(field: ProjectField): void {
  if (field.options.length >= maxOptionsPerField) throw Error('Field option limit exceeded')
}

export function assertIterationNonOverlapping(
  existingIterations: ReadonlyArray<IterationCycle>,
  startDate: number,
  durationDays: number,
): void {
  if (existingIterations.length >= maxIterationsPerField) {
    throw Error('Field iteration limit exceeded')
  }
  const endDate = startDate + durationDays * dayMs
  for (const cycle of existingIterations) {
    const cycleEnd = iterationEndDate(cycle)
    if (startDate < cycleEnd && cycle.startDate < endDate) {
      throw Error('Iteration overlaps existing cycle')
    }
  }
}
