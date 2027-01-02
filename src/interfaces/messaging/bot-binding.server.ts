import {
  canAccessProjectOwner,
  projectStore,
  requireManagedProject,
} from '../../modules/project/server'
import {
  canManageEnterprise,
  canReadEnterprise,
  requireManagedEnterprise,
} from '../../modules/enterprise/server'
import { hasRepositoryAccess, requireManagedRepository } from '../../modules/collaboration/server'
import { canManageOrganization, organizationAuthority } from '../../modules/authorization/server'
import { requireManagedOrganization, teamAuthority } from '../../modules/organization/server'
import type { BotGroupContext } from '../../platform/execution/bot.port'
import { groupContext, makeUrl } from './bot-context.server'
import type { BotContext, Command } from './bot-context.server'

export function bindingReplies(context: BotContext) {
  const {
    transaction: [db, tx],
    repositories,
    actor,
    now,
    origin,
    bots,
    groupKey,
    remember,
  } = context
  const {
    organizations,
    enterprises,
    access,
    repoAccess,
    directory: { resolveOwner },
  } = repositories
  const projects = projectStore(db, tx)
  async function canUnbindSlot(
    slot: 'enterprise' | 'organization' | 'team' | 'project' | 'repository',
    ctx: BotGroupContext,
  ) {
    if (ctx[slot]?.boundBy === actor) return true
    if (slot === 'enterprise' && ctx.enterprise) {
      return canManageEnterprise(enterprises, actor, ctx.enterprise.slug)
    }
    if (slot === 'organization' && ctx.organization) {
      return canManageOrganization(access, ctx.organization.org, actor)
    }
    if (slot === 'team' && ctx.team) {
      if (ctx.team.kind === 'enterprise') {
        return canManageEnterprise(enterprises, actor, ctx.team.enterprise)
      }
      return (await teamAuthority(organizations, access, ctx.team.org, ctx.team.team, actor))
        .canManage
    }
    if (slot === 'project' && ctx.project) {
      return canAccessProjectOwner(access, ctx.project.ownerKind, ctx.project.ownerId, actor, true)
    }
    if (slot === 'repository' && ctx.repository) {
      return hasRepositoryAccess(
        repoAccess,
        ctx.repository.ownerKind,
        ctx.repository.ownerId,
        ctx.repository.repo,
        true,
      )
    }
    return false
  }

  async function bindingSummary() {
    const ctx = await groupContext(context)
    const lines: Array<string> = []
    let hidden = 0
    if (ctx.enterprise) {
      if (await canReadEnterprise(enterprises, access, actor, ctx.enterprise.slug)) {
        lines.push(
          '• Enterprise：enterprises/' +
            ctx.enterprise.slug +
            ' (' +
            makeUrl(origin, '/enterprises/' + ctx.enterprise.slug) +
            ')',
        )
      } else hidden++
    }
    if (ctx.organization) {
      if ((await organizationAuthority(access, ctx.organization.org, actor)).canRead) {
        lines.push(
          '• Organization：orgs/' +
            ctx.organization.org +
            ' (' +
            makeUrl(origin, '/' + ctx.organization.org) +
            ')',
        )
      } else hidden++
    }
    if (ctx.team) {
      if (ctx.team.kind === 'org') {
        if ((await organizationAuthority(access, ctx.team.org, actor)).canRead) {
          lines.push(
            '• Team (Org)：orgs/' +
              ctx.team.org +
              '/teams/' +
              ctx.team.team +
              ' (' +
              makeUrl(origin, '/orgs/' + ctx.team.org + '/teams/' + ctx.team.team) +
              ')',
          )
        } else hidden++
      } else if (await canReadEnterprise(enterprises, access, actor, ctx.team.enterprise)) {
        lines.push(
          '• Team (Enterprise)：enterprises/' +
            ctx.team.enterprise +
            '/teams/' +
            ctx.team.team +
            ' (' +
            makeUrl(origin, '/enterprises/' + ctx.team.enterprise) +
            ')',
        )
      } else hidden++
    }
    if (ctx.project) {
      const canSee = await canAccessProjectOwner(
        access,
        ctx.project.ownerKind,
        ctx.project.ownerId,
        actor,
      )
      if (canSee) {
        const path =
          (ctx.project.ownerKind === 'organization' ? '/orgs/' : '/users/') +
          ctx.project.ownerSlug +
          '/projects/' +
          ctx.project.number
        lines.push(
          '• Project：' +
            ctx.project.ownerSlug +
            '#' +
            ctx.project.number +
            ' (' +
            makeUrl(origin, path) +
            ')',
        )
      } else hidden++
    }
    if (ctx.repository) {
      const canSee = await hasRepositoryAccess(
        repoAccess,
        ctx.repository.ownerKind,
        ctx.repository.ownerId,
        ctx.repository.repo,
      )
      if (canSee) {
        lines.push(
          '• Repository：' +
            ctx.repository.ownerSlug +
            '/' +
            ctx.repository.repo +
            ' (' +
            makeUrl(origin, '/' + ctx.repository.ownerSlug + '/' + ctx.repository.repo) +
            ')',
        )
      } else hidden++
    }
    if (!lines.length && !hidden) {
      return '此群組目前未綁定任何資源槽位。'
    }
    if (!lines.length) {
      return '此群組已綁定資源，但你目前無權限檢視綁定內容。'
    }
    if (hidden > 0) lines.push('（另有 ' + hidden + ' 個槽位因權限隱藏）')
    return ['目前群組已綁定槽位：', ...lines].join('\n')
  }
  async function bind(command: Extract<Command, { kind: 'bindSlot' }>) {
    if (!groupKey) throw Error('Denied')
    const ctx = { ...(await groupContext(context)) }
    const binding = { boundBy: actor, updatedAt: now }
    const saveBinding = (reply: string) => {
      bots.saveGroupContext(groupKey, ctx)
      return remember(reply)
    }
    if (command.slot === 'repository') {
      const resolved = await resolveOwner(command.owner)
      const detail = await requireManagedRepository(
        repoAccess,
        resolved.kind,
        resolved.targetId,
        command.repo,
      )
      ctx.repository = {
        ownerKind: resolved.kind,
        ownerId: resolved.targetId,
        ownerSlug: resolved.slug,
        repo: detail.name,
        ...binding,
      }
      return saveBinding(
        '已綁定 Repository 槽位：' +
          resolved.slug +
          '/' +
          detail.name +
          '\n之後可直接用 @Bot 開單 標題、@Bot #編號、@Bot 發起討論 標題',
      )
    }
    if (command.slot === 'project') {
      const resolved = await resolveOwner(command.owner)
      const existing = await requireManagedProject(
        projects,
        access,
        resolved.kind,
        resolved.targetId,
        actor,
        command.number,
      )
      ctx.project = {
        ownerKind: resolved.kind,
        ownerId: resolved.targetId,
        ownerSlug: resolved.slug,
        number: existing.number,
        ...binding,
      }
      return saveBinding(
        '已綁定 Project 槽位：' +
          resolved.slug +
          '#' +
          existing.number +
          '\n之後可直接用 @Bot 專案 草稿 標題、@Bot 專案 加入 owner/repo#編號',
      )
    }
    if (command.slot === 'organization') {
      const { org: orgScope } = await requireManagedOrganization(
        organizations,
        access,
        actor,
        command.org,
      )
      ctx.organization = { org: orgScope, ...binding }
      return saveBinding('已綁定 Organization 槽位：orgs/' + orgScope)
    }
    if (command.slot === 'enterprise') {
      const { key: entKey } = await requireManagedEnterprise(enterprises, actor, command.enterprise)
      ctx.enterprise = { slug: entKey, ...binding }
      return saveBinding('已綁定 Enterprise 槽位：enterprises/' + entKey)
    }
    if (command.teamKind === 'org') {
      const { org: orgScope, team: tSlug } = await requireManagedOrganization(
        organizations,
        access,
        actor,
        command.scope,
        command.team,
      )
      if (!tSlug) throw Error('Not found')
      ctx.team = { kind: 'org', org: orgScope, team: tSlug, ...binding }
      return saveBinding('已綁定 Organization Team 槽位：orgs/' + orgScope + '/teams/' + tSlug)
    }
    const { key: entKey, team: eTeam } = await requireManagedEnterprise(
      enterprises,
      actor,
      command.scope,
      command.team,
    )
    if (eTeam === undefined) throw Error('Not found')
    ctx.team = {
      kind: 'enterprise',
      enterprise: entKey,
      team: eTeam,
      ...binding,
    }
    return saveBinding('已綁定 Enterprise Team 槽位：enterprises/' + entKey + '/teams/' + eTeam)
  }
  async function unbind(command: Extract<Command, { kind: 'unbindSlot' }>) {
    if (!groupKey) throw Error('Denied')
    const ctx = { ...(await groupContext(context)) }
    const targets: Array<'enterprise' | 'organization' | 'team' | 'project' | 'repository'> =
      command.slot === 'all'
        ? ['enterprise', 'organization', 'team', 'project', 'repository']
        : [command.slot]
    const present = targets.filter((slot) => Boolean(ctx[slot]))
    if (!present.length) {
      return command.slot === 'all'
        ? '此群組目前未綁定任何資源槽位。'
        : '此群組目前未綁定 ' + command.slot + ' 槽位。'
    }
    const removed: Array<string> = []
    const denied: Array<string> = []
    for (const slot of present) {
      if (await canUnbindSlot(slot, ctx)) {
        delete ctx[slot]
        removed.push(slot)
      } else {
        denied.push(slot)
      }
    }
    if (!removed.length) throw Error('UNBIND_DENIED')
    bots.saveGroupContext(groupKey, ctx)
    const suffix = denied.length ? '\n（另有 ' + denied.join(', ') + ' 因權限不足未移除）' : ''
    return remember('已解除綁定槽位：' + removed.join(', ') + suffix)
  }
  return { bindingSummary, bind, unbind }
}
