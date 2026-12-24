import type { ResourceCommand, ResourceInput } from '../ports/operations-resources-input.ports'
import { uuid } from '../domain/operations-resource.value-objects'

export function resourceCommand(raw: ResourceInput): ResourceCommand {
  const {
    action,
    id,
    requestId,
    target,
    amount,
    currency,
    body,
    seats,
    name,
    version,
    destination,
    start,
    end,
  } = raw
  function text(value?: string) {
    if (typeof value !== 'string' || !value.trim()) throw Error('Missing field')
    return value
  }
  function integer(n?: number) {
    if (typeof n !== 'number' || !Number.isSafeInteger(n)) throw Error('Expected integer')
    return n
  }
  const ref = () => ({ id: uuid(text(id)) })
  const write = () => ({ requestId: uuid(text(requestId)) })
  const term = () => ({ start: integer(start), end: integer(end), name: text(name) })
  const value = () => ({ amount: integer(amount), currency: text(currency) })
  const page = { cursor: raw.cursor === undefined || raw.cursor === '' ? '' : uuid(raw.cursor) }
  if (
    (seats !== undefined && action !== 'license') ||
    ((currency !== undefined || amount !== undefined) &&
      action !== 'budget' &&
      action !== 'fund') ||
    (body !== undefined && action !== 'publish' && action !== 'document') ||
    (version !== undefined && action !== 'publish' && action !== 'version')
  )
    throw Error('Mixed resource fields')
  switch (action) {
    case 'budget':
      return { action, ...write(), ...term(), ...value() }
    case 'fund':
      return { action, ...write(), ...ref(), ...value(), destination: text(destination) }
    case 'unfund':
    case 'seat':
    case 'unseat':
      return { action, ...write(), ...ref(), target: uuid(text(target)) }
    case 'closeBudget':
    case 'terminateLicense':
      return { action, ...write(), ...ref() }
    case 'balance':
    case 'entitlement':
    case 'availability':
    case 'funds':
      return { action, ...ref(), ...page }
    case 'license':
      return { action, ...term(), ...write(), seats: integer(seats) }
    case 'publish':
      return {
        action,
        ...ref(),
        ...write(),
        destination: text(destination),
        version: integer(version),
        body: text(body),
      }
    case 'document':
      return {
        action,
        ...write(),
        destination: text(destination),
        name: text(name),
        body: text(body),
      }
    case 'archive':
      return { action, ...write(), ...ref(), destination: text(destination) }
    case 'version':
      return {
        action,
        ...ref(),
        destination: text(destination),
        version: version === undefined ? undefined : integer(version),
      }
    case 'documents':
      return { action, destination: text(destination), ...page }
    case 'budgets':
    case 'licenses':
      return { action, ...page }
    default:
      throw Error('Unknown operation')
  }
}
