import type { Value } from '../../../shared/primitives/schema'
import { flag, list, numeric, one, optional, shape, text } from '../../../shared/primitives/schema'

export const accountGovernance = shape(
  {
    op: one('methods', 'unlink', 'sessions', 'logoutAll', 'end'),
    id: optional(text),
    org: optional(text),
    target: optional(text),
    name: optional(text),
  },
  true,
)

const method = shape({ id: text, provider: text, boundAt: numeric })
const session = shape({ id: text, current: flag, issued: numeric, expires: numeric })
export const readMethods = list(method)
export const readSessions = list(session)
export const readSignOut = shape({ signedOut: flag })
export type SecurityRow = Value<typeof method> | Value<typeof session>
