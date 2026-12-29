import { uuidV4 } from '../../../shared/primitives/values'

/** Ensures an account cannot follow itself and both identifiers are valid UUID v4 values. */
export function assertCanFollow(actorId: string, targetId: string): void {
  const from = uuidV4(actorId)
  const to = uuidV4(targetId)
  if (from === to) throw Error('Cannot follow self')
}
