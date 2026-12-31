import { positions } from '../application/workforce-position.commands'
import type { Staffing } from '../application/workforce-position.commands'
import type { PositionInput } from '../application/workforce-api.dtos'

export function handlePositions(deps: Staffing, actor: string, input: PositionInput, now: number) {
  return positions(deps, actor, input, now)
}
