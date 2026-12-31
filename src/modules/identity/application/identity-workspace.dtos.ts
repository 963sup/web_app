import type { Value } from '../../../shared/primitives/schema'
import { optional, shape, text } from '../../../shared/primitives/schema'

export const readPublicProfile = shape({
  displayName: text,
  statusEmoji: optional(text),
  statusMessage: optional(text),
  bio: text,
  avatar: text,
  company: text,
  location: text,
  website: text,
})

export type PublicProfile = Value<typeof readPublicProfile>
