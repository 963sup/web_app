import { readLocationPolicy, readWorkforceView } from './operations-workspace.dtos'
import type { Check, Commands } from '../../../shared/primitives/schema'
import {
  endpoint,
  numeric,
  object,
  one,
  optional,
  shape,
  text,
} from '../../../shared/primitives/schema'

const org = { organizationId: text }
const decision = {
  organizationId: optional(text),
  status: one('approved', 'rejected'),
  reason: text,
}
const settlement = { organizationId: optional(text), attendanceId: text }
const repository = { ...org, repositoryName: text }
const location = optional(
  shape({ latitude: numeric, longitude: numeric, accuracy: numeric, capturedAt: numeric }, true),
)
const change = shape({ id: text })
const workforce = {
  view: endpoint(org, readWorkforceView),
  locationPolicy: endpoint(repository, readLocationPolicy),
  configureLocationPolicy: endpoint(
    { ...repository, policy: readLocationPolicy },
    readLocationPolicy,
  ),
  clockIn: endpoint({ ...repository, location }, change),
  transferAttendance: endpoint({ ...repository, location }, change),
  clockOut: endpoint({ ...org, location }, change),
  createGrade: endpoint(
    { ...org, code: text, name: text, rank: numeric, description: optional(text) },
    change,
  ),
  proposeSalaryBand: endpoint(
    { ...org, jobGradeId: text, minimum: numeric, midpoint: numeric, maximum: numeric },
    change,
  ),
  decideSalaryBand: endpoint({ ...decision, id: text }, change),
  proposeCompensation: endpoint(
    {
      ...org,
      accountId: text,
      jobGradeId: text,
      rate: numeric,
      effectiveFrom: numeric,
      code: optional(text),
    },
    change,
  ),
  decideCompensation: endpoint({ ...decision, id: text }, change),
  proposeSettlement: endpoint(settlement, change),
  decideSettlement: endpoint({ ...settlement, ...decision }, change),
  paySettlement: endpoint(settlement, change),
}
export type WorkforceCommand = Commands<typeof workforce, never>
export type WorkforceResult<TCommand extends WorkforceCommand> =
  (typeof workforce)[TCommand['action']]['response'] extends Check<infer TResult> ? TResult : never
export function parseWorkforce(input: unknown): WorkforceCommand {
  if (!object(input) || !text(input.action) || !Object.hasOwn(workforce, input.action))
    throw Error('Invalid operation')
  const { action, ...body } = input
  if (!workforce[action as keyof typeof workforce].request(body))
    throw Error('Invalid workforce request')
  return input as WorkforceCommand
}
export function validateWorkforceResult(input: WorkforceCommand, value: unknown) {
  if (!workforce[input.action].response(value)) throw Error('Invalid workforce response')
  return value
}
