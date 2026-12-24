import { project } from '../../contexts/project/application/project.command'
import { discussion } from '../../contexts/discussions/application/discussion.command'
import { issueLookup } from '../../contexts/issues/application/issue-access.query'
import { issue } from '../../contexts/issues/application/issue.command'
import { enterprise } from '../../contexts/enterprise/application/enterprise.command'
import { scopeQuery } from '../../contexts/enterprise/application/scope.query'
import { repository } from '../../contexts/collaboration/application/repository.command'
import { anyRepositoryAccess } from '../../contexts/collaboration/application/repository.query'
import { accessQuery } from '../../contexts/organization/application/access.query'
import { govern } from '../../contexts/organization/application/govern.command'
import { login, teamSlug } from '../../contexts/organization/domain/login.vo'
import { currentAccount } from '../../contexts/identity/application/current-account.query'
import { claimHandle } from '../../contexts/identity/domain/account.aggregate'
import { accountId } from '../../contexts/identity/domain/account-id.vo'
import { handle } from '../../shared/primitives/handle'
import { uuidV4 } from '../../shared/primitives/values'
import { digest } from '../../platform/session/session.server'
import { authorizeRequest } from './request.server'
import { withIdentity } from './root.server'

type WorkspaceInput = {
  op?: unknown
  owner?: string
  repo?: string
  org?: string
  team?: string
  enterprise?: string
  action?: string
  handle?: string
  name?: string
  title?: string
  body?: string
  description?: string
  labels?: string
  state?: string
  reason?: string
  number?: number | string
  target?: string
  level?: string
  parent?: string
  itemId?: string
  status?: string
  id?: string
  issueOwner?: string
  issueRepo?: string
  issueNumber?: number | string
  category?: string
  locked?: boolean
  commentId?: string | null
}

export async function workspace(token: string, payload: unknown) {
  if (!payload || typeof payload !== 'object') throw Error('Invalid operation')
  const input = payload as WorkspaceInput
  if (typeof input.op !== 'string') throw Error('Invalid operation')
  const key = await digest(token)
  const now = Date.now()
  return withIdentity(
    async (
      accounts,
      store,
      organizations,
      repositories,
      enterprises,
      _schedules,
      issues,
      projects,
      sequence,
      _bots,
      discussions,
    ) => {
      const snapshot = await store.read(key)
      const eligible = async (id: string) =>
        Boolean(currentAccount(await accounts.load(accountId(id)), id))
      const request = await authorizeRequest(crypto.randomUUID(), snapshot, now, (p) =>
        eligible(p.userId),
      )
      if (!request?.principal) throw Error('Denied')
      const actor = request.principal.userId
      const access = accessQuery(organizations)
      const enterpriseScope = scopeQuery(enterprises, access)
      const repoAccess = anyRepositoryAccess(repositories, access, actor, enterpriseScope)
      const lookupIssue = issueLookup(issues, repoAccess)
      const labelCache = new Map<string, string>()

      async function displayUser(uid: string) {
        const cached = labelCache.get(uid)
        if (cached) return cached
        const acc = await accounts.load(accountId(uid))
        const label = acc?.handle ? '@' + acc.handle : uid
        labelCache.set(uid, label)
        return label
      }

      async function resolveOwner(raw: unknown) {
        if (typeof raw !== 'string') throw Error('Not found')
        const trimmed = raw.trim()
        if (!trimmed) throw Error('Not found')
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(trimmed)) {
          const found = await accounts.load(accountId(trimmed))
          if (!found || found.status !== 'active') throw Error('Not found')
          return {
            kind: 'personal' as const,
            targetId: found.id,
            slug: found.handle ?? found.id,
          }
        }
        const normalized = handle(trimmed)
        const entry = await accounts.resolveHandle(normalized)
        if (entry) {
          if (entry.kind === 'user') {
            const found = await accounts.load(accountId(entry.targetId))
            if (!found || found.status !== 'active') throw Error('Not found')
          }
          return {
            kind: entry.kind === 'organization' ? ('organization' as const) : ('personal' as const),
            targetId: entry.targetId,
            slug: normalized,
          }
        }
        const legacyOrg = await organizations.load(login(normalized))
        if (legacyOrg) {
          return {
            kind: 'organization' as const,
            targetId: legacyOrg.org,
            slug: legacyOrg.org,
          }
        }
        throw Error('Not found')
      }

      async function resolveUserTarget(raw?: unknown) {
        if (typeof raw !== 'string') return ''
        const value = raw.trim()
        if (!value) return ''
        try {
          return uuidV4(value)
        } catch {
          const entry = await accounts.resolveHandle(handle(value))
          if (!entry || entry.kind !== 'user') throw Error('Unknown user')
          return entry.targetId
        }
      }

      const op = input.op

      if (op === 'claimHandle') {
        const account = await accounts.load(accountId(actor))
        if (!account || typeof input.handle !== 'string') throw Error('Denied')
        const nextHandle = handle(input.handle)
        if (account.handle === nextHandle) return { handle: nextHandle }
        const taken =
          (await accounts.resolveHandle(nextHandle)) ||
          Boolean(await organizations.load(login(nextHandle)))
        if (taken) throw Error('Handle already taken')
        if (account.handle) accounts.releaseHandle(account.handle)
        accounts.claimHandle(nextHandle, 'user', actor)
        accounts.save(claimHandle(account, accountId(actor), nextHandle))
        return { handle: nextHandle }
      }

      if (op === 'home') {
        const account = await accounts.load(accountId(actor))
        const orgs = (await govern(organizations, actor, { op: 'mine' }, eligible)) as Array<{
          org: string
          role: string
        }>
        const personalRepos = (await repository(
          repositories,
          access,
          actor,
          { action: 'list', kind: 'personal', ownerId: actor },
          eligible,
          enterpriseScope,
        )) as Array<{ owner: string; name: string; permission: string }>
        const sharedRepos = (await repository(
          repositories,
          access,
          actor,
          { action: 'shared' },
          eligible,
          enterpriseScope,
        )) as Array<{ owner: string; name: string; permission: string }>
        const personalProjects = (await project(
          projects,
          sequence,
          access,
          lookupIssue,
          actor,
          { action: 'list', ownerKind: 'personal', ownerId: actor },
          now,
        )) as { projects: Array<{ number: number; title: string; closed: boolean }> }
        const enterpriseList = (await enterprise(
          enterprises,
          access,
          actor,
          { action: 'mine' },
          eligible,
        )) as Array<string>
        return {
          userId: actor,
          handle: account?.handle ?? null,
          organizations: orgs,
          personalRepos: personalRepos.map((r) => ({
            owner: account?.handle ?? actor,
            name: r.name,
            permission: r.permission,
          })),
          sharedRepos: await Promise.all(
            sharedRepos.map(async (r) => {
              const [k, id] = r.owner.split(':')
              if (k === 'personal') {
                const ownerAcc = await accounts.load(accountId(id))
                return { owner: ownerAcc?.handle ?? id, name: r.name, permission: r.permission }
              }
              return { owner: id, name: r.name, permission: r.permission }
            }),
          ),
          personalProjects: personalProjects.projects,
          enterprises: enterpriseList,
        }
      }

      if (op === 'owner') {
        const resolved = await resolveOwner(input.owner)
        if (resolved.kind === 'personal') {
          const isSelf = resolved.targetId === actor
          const repos = (await repository(
            repositories,
            access,
            actor,
            { action: 'list', kind: 'personal', ownerId: resolved.targetId },
            eligible,
            enterpriseScope,
          )) as Array<{ owner: string; name: string; permission: string }>
          const proj = isSelf
            ? ((await project(
                projects,
                sequence,
                access,
                lookupIssue,
                actor,
                { action: 'list', ownerKind: 'personal', ownerId: resolved.targetId },
                now,
              )) as {
                projects: Array<{
                  number: number
                  title: string
                  description: string
                  closed: boolean
                }>
              })
            : { projects: [] }
          return {
            kind: 'user' as const,
            handle: resolved.slug,
            isSelf,
            repos: repos.map((r) => ({ name: r.name, permission: r.permission })),
            projects: proj.projects,
          }
        }
        const orgRecord = await organizations.load(login(resolved.targetId))
        const role = await access.role(resolved.targetId, actor)
        if (!orgRecord || !role) throw Error('Denied')
        const repos = (await repository(
          repositories,
          access,
          actor,
          { action: 'list', kind: 'organization', ownerId: resolved.targetId },
          eligible,
          enterpriseScope,
        )) as Array<{ owner: string; name: string; permission: string }>
        const teams = (await govern(
          organizations,
          actor,
          { op: 'team', org: resolved.targetId, action: 'list' },
          eligible,
        )) as Array<{ team: string; parent: string; role: string | null; owner: boolean }>
        const proj = (await project(
          projects,
          sequence,
          access,
          lookupIssue,
          actor,
          { action: 'list', ownerKind: 'organization', ownerId: resolved.targetId },
          now,
        )) as {
          projects: Array<{ number: number; title: string; description: string; closed: boolean }>
        }
        return {
          kind: 'organization' as const,
          org: orgRecord.org,
          name: orgRecord.name,
          role,
          canAdmin: role === 'owner',
          repos: repos.map((r) => ({ name: r.name, permission: r.permission })),
          teams,
          projects: proj.projects,
        }
      }

      if (op === 'repo') {
        const resolved = await resolveOwner(input.owner)
        const detail = (await repository(
          repositories,
          access,
          actor,
          { action: 'view', kind: resolved.kind, ownerId: resolved.targetId, name: input.repo },
          eligible,
          enterpriseScope,
        )) as {
          owner: string
          name: string
          description: string
          repositoryId: string
          permission: 'read' | 'write' | 'admin'
          relationship: string
          affiliated: boolean
          visibility: 'internal' | 'private'
        }
        const rawGrants =
          detail.permission === 'admin'
            ? ((await repository(
                repositories,
                access,
                actor,
                {
                  action: 'access',
                  kind: resolved.kind,
                  ownerId: resolved.targetId,
                  name: input.repo,
                },
                eligible,
                enterpriseScope,
              )) as Array<{ type: string; target: string; level: string }>)
            : []
        const grants = await Promise.all(
          rawGrants.map(async (g) => ({
            ...g,
            label:
              g.type === 'user' || g.type === 'outside' ? await displayUser(g.target) : g.target,
          })),
        )
        return {
          ownerHandle: resolved.slug,
          ownerKind: resolved.kind,
          name: detail.name,
          description: detail.description,
          permission: detail.permission,
          affiliated: detail.affiliated,
          visibility: detail.visibility,
          grants,
          canWrite: detail.permission === 'write' || detail.permission === 'admin',
          canAdmin: detail.permission === 'admin',
        }
      }

      if (op === 'repoAction') {
        const resolved = await resolveOwner(input.owner)
        const action = typeof input.action === 'string' ? input.action : ''
        const target =
          action === 'grant' || action === 'revoke'
            ? await resolveUserTarget(input.target)
            : input.target
        return repository(
          repositories,
          access,
          actor,
          {
            action,
            kind: resolved.kind,
            ownerId: resolved.targetId,
            name: input.repo,
            target,
            level: input.level,
            description: input.description,
          },
          eligible,
          enterpriseScope,
        )
      }

      if (op === 'issue') {
        const resolved = await resolveOwner(input.owner)
        const result = await issue(
          issues,
          sequence,
          repoAccess,
          actor,
          {
            action: input.action,
            kind: resolved.kind,
            ownerId: resolved.targetId,
            name: input.repo,
            number: input.number,
            title: input.title,
            body: input.body,
            labels: input.labels,
            state: input.state,
            reason: input.reason,
          },
          now,
        )
        if (input.action === 'view' && 'comments' in result) {
          const view = result as {
            issue: { author: string } & Record<string, unknown>
            comments: Array<{ id: string; author: string; body: string; createdAt: number }>
            canWrite: boolean
            canComment: boolean
          }
          return {
            ...view,
            issue: { ...view.issue, authorLabel: await displayUser(view.issue.author) },
            comments: await Promise.all(
              view.comments.map(async (c) => ({
                ...c,
                authorLabel: await displayUser(c.author),
              })),
            ),
          }
        }
        return result
      }

      if (op === 'discussion') {
        const resolved = await resolveOwner(input.owner)
        const result = await discussion(
          discussions,
          sequence,
          repoAccess,
          actor,
          {
            action: input.action,
            kind: resolved.kind,
            ownerId: resolved.targetId,
            name: input.repo,
            number: input.number,
            category: input.category,
            title: input.title,
            body: input.body,
            locked: input.locked,
            commentId: input.commentId,
          },
          now,
        )
        if (input.action === 'view' && 'comments' in result && result.comments) {
          return {
            ...result,
            discussion: {
              ...result.discussion,
              authorLabel: await displayUser(result.discussion.author),
            },
            comments: await Promise.all(
              result.comments.map(async (c) => ({
                ...c,
                authorLabel: await displayUser(c.author),
              })),
            ),
          }
        }
        return result
      }

      if (op === 'repoProjects') {
        const resolved = await resolveOwner(input.owner)
        const detail = await repoAccess(resolved.kind, resolved.targetId, input.repo ?? '')
        const canAccessOwnerProjects =
          resolved.kind === 'personal'
            ? resolved.targetId === actor
            : Boolean(await access.role(resolved.targetId, actor))
        if (!canAccessOwnerProjects) {
          return {
            ownerKind: resolved.kind,
            ownerSlug: resolved.slug,
            canViewOwnerProjects: false,
            projects: [],
          }
        }
        const list = (await project(
          projects,
          sequence,
          access,
          lookupIssue,
          actor,
          { action: 'list', ownerKind: resolved.kind, ownerId: resolved.targetId },
          now,
        )) as {
          projects: Array<{
            id: string
            number: number
            title: string
            description: string
            closed: boolean
          }>
        }
        const enriched = await Promise.all(
          list.projects.map(async (p) => {
            const items = await projects.items(p.id)
            const linkedCount = items.filter(
              (item) =>
                item.kind === 'issue' &&
                item.issueRef &&
                item.issueRef.ownerKind === resolved.kind &&
                item.issueRef.ownerId === resolved.targetId &&
                item.issueRef.repo === detail.name,
            ).length
            return {
              number: p.number,
              title: p.title,
              description: p.description,
              closed: p.closed,
              linkedCount,
            }
          }),
        )
        return {
          ownerKind: resolved.kind,
          ownerSlug: resolved.slug,
          canViewOwnerProjects: true,
          projects: enriched,
        }
      }

      if (op === 'project') {
        const resolved = await resolveOwner(input.owner)
        let issueOwnerKind: string | undefined
        let issueOwnerId: string | undefined
        let issueOwnerHandle: string | undefined
        if (input.action === 'addIssue' && input.issueOwner) {
          const issueOwner = await resolveOwner(input.issueOwner)
          issueOwnerKind = issueOwner.kind
          issueOwnerId = issueOwner.targetId
          issueOwnerHandle = issueOwner.slug
        }
        return project(
          projects,
          sequence,
          access,
          lookupIssue,
          actor,
          {
            action: input.action,
            ownerKind: resolved.kind,
            ownerId: resolved.targetId,
            number: input.number,
            title: input.title,
            description: input.description,
            state: input.state,
            itemId: input.itemId,
            status: input.status,
            issueOwnerKind,
            issueOwnerId,
            issueOwnerHandle,
            issueRepo: input.issueRepo,
            issueNumber: input.issueNumber,
          },
          now,
        )
      }

      if (op === 'team') {
        const action = typeof input.action === 'string' ? input.action : ''
        if (action === 'view') {
          const roster = (await govern(
            organizations,
            actor,
            { op: 'team', org: input.org, team: input.team, action: 'roster' },
            eligible,
          )) as Array<{ team: string; userId: string; role: 'member' | 'maintainer' }>
          const orgScope = login(input.org ?? '')
          const orgRole = await access.role(orgScope, actor)
          const direct = await organizations
            .teams(orgScope)
            .direct(teamSlug(input.team ?? ''), actor)
          const isOwner = orgRole === 'owner'
          const canManage = isOwner || direct?.role === 'maintainer'
          return {
            isOwner,
            canManage,
            roster: await Promise.all(
              roster.map(async (m) => ({
                ...m,
                label: await displayUser(m.userId),
              })),
            ),
          }
        }
        const target =
          action === 'add' || action === 'drop' || action === 'promote' || action === 'demote'
            ? await resolveUserTarget(input.target)
            : input.target
        return govern(
          organizations,
          actor,
          {
            op: 'team',
            org: input.org,
            team: input.team,
            action,
            parent: input.parent,
            target,
          },
          eligible,
        )
      }

      if (op === 'enterprise') {
        const action = typeof input.action === 'string' ? input.action : ''
        const target =
          action === 'add' || action === 'drop'
            ? await resolveUserTarget(input.target)
            : input.target
        return enterprise(
          enterprises,
          access,
          actor,
          {
            enterprise: input.enterprise,
            action,
            name: input.name,
            org: input.org,
            team: input.team,
            target,
            id: input.id,
          },
          eligible,
        )
      }

      throw Error('Unknown workspace operation')
    },
  )
}
