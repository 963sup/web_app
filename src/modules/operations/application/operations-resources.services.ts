import { resourceCommand } from './operations-resource-input.validators'
import { resourcePage } from './operations-resources.queries'
import type { ResourceInput } from '../ports/operations-resources-input.ports'
import type { Resources } from '../ports/operations-resources.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import type { RepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import { budget } from './operations-budget.commands'
import { document } from './operations-document.commands'
import { license } from './operations-license.commands'
import { uuid } from '../domain/operations-resource.value-objects'

export async function resources(
  store: Resources,
  access: OrganizationAccess,
  resolve: RepositoryAccess,
  eligible: (id: string) => Promise<boolean>,
  org: string,
  actor: string,
  raw: ResourceInput,
  now: number,
) {
  const input = resourceCommand(raw)
  const {
    action,
    id = '',
    name = '',
    target = '',
    start,
    end,
    amount,
    currency,
    seats,
    version,
    body,
  } = input
  if (['budgets', 'funds', 'licenses', 'documents'].includes(action)) {
    const cursor = input.cursor ? uuid(input.cursor) : ''
    if (action === 'documents')
      return resourcePage(
        store,
        action,
        cursor,
        (await resolve(org, input.destination)).repositoryId,
      )
    if ((await access.role(org, actor)) !== 'owner') throw Error('Denied')
    return resourcePage(store, action, cursor, action === 'funds' ? uuid(id) : '')
  }
  const finance = ['budget', 'fund', 'unfund', 'closeBudget', 'balance'].includes(action)
  const info = ['document', 'publish', 'archive', 'version'].includes(action)
  if (
    !finance &&
    !info &&
    !['license', 'seat', 'unseat', 'availability', 'entitlement', 'terminateLicense'].includes(
      action,
    )
  )
    throw Error('Unknown action')
  if (!info && action !== 'entitlement' && (await access.role(org, actor)) !== 'owner')
    throw Error('Denied')
  let repositoryId = ''
  if (info || action === 'fund') {
    const ref = await resolve(org, input.destination ?? '')
    if (
      (action !== 'version' && ref.permission === 'read') ||
      (action === 'archive' && ref.permission !== 'admin')
    )
      throw Error('Denied')
    repositoryId = ref.repositoryId
  }
  const execute = () =>
    finance
      ? budget(store, input, actor, now, repositoryId)
      : info
        ? document(store, input, actor, now, repositoryId)
        : license(store, input, actor, now, (user) => access.membership(org, user), eligible)
  if (['balance', 'version', 'availability', 'entitlement'].includes(action)) return execute()
  if (
    typeof id !== 'string' ||
    typeof target !== 'string' ||
    target.length > 100 ||
    id.length > 100
  )
    throw Error('Identifier')
  const key = actor + ':' + uuid(input.requestId!)
  const bytes = new TextEncoder().encode(
    JSON.stringify([
      action,
      id,
      name,
      target,
      start,
      end,
      amount,
      currency,
      seats,
      version,
      body,
      repositoryId,
    ]),
  )
  const intent = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).join('.')
  const old = await store.replay(key)
  if (old) {
    if (old.intent !== intent) throw Error('Conflicting replay')
    return { id: old.id }
  }
  const result = await execute()
  store.record(key, intent, result.id, actor, action, id || result.id, target, now)
  return { id: result.id }
}
