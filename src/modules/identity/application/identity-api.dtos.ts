import { readPublicProfile } from './identity-workspace.dtos'
import { endpoint, list, optional, shape, text } from '../../../shared/primitives/schema'

const optionalText = optional(text)
const stringList = list(text)
const pin = { expectedUser: text, target: optionalText, adjacent: optionalText }
const pins = shape({ pins: stringList })
export const identityApi = {
  updatePublicProfile: { '': endpoint({ profile: readPublicProfile }, readPublicProfile) },
  claimHandle: { '': endpoint({ handle: text }, shape({ handle: text })) },
  pins: {
    list: endpoint(pin, pins),
    add: endpoint(pin, pins),
    remove: endpoint(pin, pins),
    up: endpoint(pin, pins),
    down: endpoint(pin, pins),
  },
}
