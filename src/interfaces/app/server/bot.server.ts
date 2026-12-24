import { project } from '../../../modules/project/application/project-project.commands'
import { discussion } from '../../../modules/discussions/application/discussions-discussion.commands'
import { issueLookup } from '../../../modules/issues/application/issues-issue-access.queries'
import { issue } from '../../../modules/issues/application/issues-issue.commands'
import {
  slug as enterpriseSlug,
  teamId as enterpriseTeamId,
} from '../../../modules/enterprise/domain/enterprise-enterprise.aggregates'
import { scopeQuery } from '../../../modules/enterprise/application/enterprise-scope.queries'
import { anyRepositoryAccess } from '../../../modules/collaboration/application/collaboration-repository.queries'
import { accessQuery } from '../../../modules/organization/application/organization-access.queries'
import {
  login,
  teamSlug,
} from '../../../modules/organization/domain/organization-login.value-objects'
import { exchangeAccount } from '../../../modules/identity/application/identity-exchange.commands'
import { currentAccount } from '../../../modules/identity/application/identity-current-account.queries'
import { claimHandle, register } from '../../../modules/identity/domain/identity-account.aggregates'
import { accountId } from '../../../modules/identity/domain/identity-account-id.value-objects'
import { externalIdentity } from '../../../modules/identity/domain/identity-external-identity.value-objects'
import { handle } from '../../../shared/primitives/handle'
import { digest } from '../../../platform/session/session.server'
import type { BotGroupContext } from '../../../platform/execution/bot.port'
import { botHelpText, parseBotCommand } from './bot-command.server'
import { botAccount } from './identity.server'
import { withIdentity } from './root.server'

const receiptTtlMs = 24 * 60 * 60 * 1000
const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

type BotMessageInput = {
  provider: 'line' | 'telegram'
  issuer: string
  subject: string | null
  chatType: 'direct' | 'group'
  chatId: string
  messageId: string
  text: string
  origin?: string
}

function normalizeOrigin(raw?: string) {
  if (!raw) return ''
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return ''
    return url.origin
  } catch {
    return ''
  }
}

function makeUrl(origin: string, path: string) {
  return origin ? origin + path : path
}

function clip(value: string, max: number) {
  const trimmed = value.trim()
  if (trimmed.length <= max) return trimmed
  return trimmed.slice(0, max - 3) + '...'
}

export async function clearBotGroup(provider: 'line' | 'telegram', chatId: string) {
  if (!chatId) return
  const groupKey = await digest(provider + ':grp:' + chatId)
  await withIdentity(
    (_accounts, _store, _orgs, _repos, _ents, _sched, _issues, _projects, _seq, bots) => {
      bots.clearGroupContext(groupKey)
      return Promise.resolve()
    },
  )
}

export async function executeBotMessage(input: BotMessageInput): Promise<string> {
  const parsed = parseBotCommand(input.text, input.chatType)
  if (parsed.kind === 'ignore') return ''
  if (parsed.kind === 'help' || parsed.kind === 'unknown') return botHelpText(input.chatType)
  if (parsed.kind === 'usage') return parsed.hint

  if (parsed.kind === 'attendanceGps') {
    return input.chatType === 'group'
      ? '個人狀態與出勤指令請於 1:1 聊天室使用。'
      : '請開啟 Mini App 的「出勤與地點」完成定位。'
  }

  if (input.chatType === 'group' && parsed.kind === 'register') {
    return '帳號註冊請於 1:1 聊天室私訊「註冊」完成。'
  }

  if (input.chatType === 'group' && (parsed.kind === 'me' || parsed.kind === 'attendance')) {
    return '個人狀態與出勤指令請於 1:1 聊天室使用。'
  }

  if (
    input.chatType === 'direct' &&
    (parsed.kind === 'groupBinding' || parsed.kind === 'bindSlot' || parsed.kind === 'unbindSlot')
  ) {
    return '群組槽位綁定僅適用於群組聊天室（請於群組內 @Bot 綁定 <資源位址>）。'
  }

  if (!input.subject) {
    return '請先加入好友並於 1:1 聊天室完成帳號綁定。'
  }

  if (parsed.kind === 'attendance') {
    if (!parsed.org || !input.messageId || input.messageId === 'undefined') {
      return '請輸入指令及組織代號'
    }
    try {
      const result = await botAccount(input.provider, input.issuer, input.subject, {
        action: parsed.action,
        org: parsed.org,
        id: input.provider + '-' + input.subject + '-' + input.messageId,
      })
      return typeof result === 'string' ? result : result ? '帳號已啟用' : '請先登入並綁定帳號'
    } catch {
      return '請確認組織、指派與出勤狀態'
    }
  }

  const origin = normalizeOrigin(input.origin)
  const identity = externalIdentity(input.provider, input.issuer, input.subject)
  const bindingKey = await digest(identity.key)
  const receiptKey =
    input.messageId && input.messageId !== 'undefined'
      ? await digest(input.provider + ':msg:' + input.messageId)
      : null
  const groupKey =
    input.chatType === 'group' ? await digest(input.provider + ':grp:' + input.chatId) : null

  const isMutation =
    parsed.kind === 'register' ||
    parsed.kind === 'createIssue' ||
    parsed.kind === 'commentIssue' ||
    parsed.kind === 'closeIssue' ||
    parsed.kind === 'reopenIssue' ||
    parsed.kind === 'createDiscussion' ||
    parsed.kind === 'commentDiscussion' ||
    parsed.kind === 'projectAddIssue' ||
    parsed.kind === 'projectAddDraft' ||
    parsed.kind === 'bindSlot' ||
    parsed.kind === 'unbindSlot'

  const now = Date.now()

  try {
    return await withIdentity(
      async (
        accounts,
        _store,
        organizations,
        repositories,
        enterprises,
        _schedules,
        issues,
        projects,
        sequence,
        bots,
        discussions,
      ) => {
        function remember(reply: string) {
          if (receiptKey) bots.recordReceipt(receiptKey, reply, now + receiptTtlMs)
          return reply
        }

        if (isMutation && receiptKey) {
          const prior = await bots.receipt(receiptKey, now)
          if (prior !== null) return prior
        }

        if (parsed.kind === 'register') {
          let nextHandle: ReturnType<typeof handle> | null = null
          if (parsed.handle) {
            try {
              nextHandle = handle(parsed.handle)
            } catch {
              return '代號格式無效或為保留字，請使用英數字與連字號（例如：註冊 alice）。'
            }
          }
          const repo = await accounts.claim(bindingKey)
          if (repo.owner) {
            const existing = await accounts.load(accountId(repo.owner))
            if (!existing || !currentAccount(existing, repo.owner)) {
              return '此帳號目前無法使用，請聯絡管理員。'
            }
            if (!nextHandle) {
              return existing.handle
                ? '你已完成註冊（@' + existing.handle + '）。\n輸入「指令」查看可用功能。'
                : '你已完成註冊。\n若要設定個人代號，請輸入：註冊 你的代號（例如：註冊 alice）'
            }
            if (existing.handle === nextHandle) {
              return '你已完成註冊（@' + nextHandle + '）。\n輸入「指令」查看可用功能。'
            }
            const taken =
              Boolean(await accounts.resolveHandle(nextHandle)) ||
              Boolean(await organizations.load(login(nextHandle)))
            if (taken) {
              return '代號 @' + nextHandle + ' 已被使用，請換一個代號再試。'
            }
            if (existing.handle) accounts.releaseHandle(existing.handle)
            accounts.claimHandle(nextHandle, 'user', existing.id)
            accounts.save(claimHandle(existing, accountId(existing.id), nextHandle))
            return remember(
              '已更新個人代號為 @' +
                nextHandle +
                '\n個人首頁：' +
                makeUrl(origin, '/' + nextHandle) +
                '\n輸入「指令」查看可用功能。',
            )
          }
          if (nextHandle) {
            const taken =
              Boolean(await accounts.resolveHandle(nextHandle)) ||
              Boolean(await organizations.load(login(nextHandle)))
            if (taken) {
              return (
                '代號 @' + nextHandle + ' 已被使用，請換一個代號再試（或先輸入「註冊」建立帳號）。'
              )
            }
          }
          const createdId = await exchangeAccount(repo, 'register', identity, null, now)
          if (nextHandle) {
            const id = accountId(createdId)
            accounts.claimHandle(nextHandle, 'user', createdId)
            accounts.save(claimHandle(register(id, identity, now), id, nextHandle))
            return remember(
              '註冊完成！已建立帳號並設定個人代號 @' +
                nextHandle +
                '\n個人首頁：' +
                makeUrl(origin, '/' + nextHandle) +
                '\n輸入「指令」查看可用功能。',
            )
          }
          return remember(
            '註冊完成！已建立並啟用你的帳號。\n可接著輸入「註冊 你的代號」（例如：註冊 alice）設定個人網址代號，或輸入「指令」查看可用功能。',
          )
        }

        const resolvedActor = await accounts.ownerOf(bindingKey)
        if (!resolvedActor) {
          return input.chatType === 'group'
            ? '請先於 1:1 聊天室輸入「註冊」或完成帳號綁定。'
            : '尚未註冊帳號，請先輸入「註冊」（或「註冊 你的代號」），或透過網頁登入。'
        }
        const actor: string = resolvedActor
        const account = await accounts.load(accountId(actor))
        const active = Boolean(
          currentAccount(account, actor) &&
          account?.bindings.some((b) => b.identity.key === identity.key),
        )
        if (!active) {
          return input.chatType === 'group'
            ? '請先於 1:1 聊天室輸入「註冊」或完成帳號綁定。'
            : '尚未註冊帳號，請先輸入「註冊」（或「註冊 你的代號」），或透過網頁登入。'
        }

        if (parsed.kind === 'me') {
          return account?.handle ? '帳號已啟用（@' + account.handle + '）' : '帳號已啟用'
        }

        const access = accessQuery(organizations)
        const enterpriseScope = scopeQuery(enterprises, access)
        const repoAccess = anyRepositoryAccess(repositories, access, actor, enterpriseScope)
        const lookupIssue = issueLookup(issues, repoAccess)

        async function resolveOwner(raw: string) {
          const trimmed = raw.trim()
          if (!trimmed) throw Error('Not found')
          if (uuidRegex.test(trimmed)) {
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
              kind:
                entry.kind === 'organization' ? ('organization' as const) : ('personal' as const),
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

        let cachedCtx: BotGroupContext | null = null
        async function getContext(): Promise<BotGroupContext> {
          if (cachedCtx) return cachedCtx
          cachedCtx = groupKey ? await bots.groupContext(groupKey) : {}
          return cachedCtx
        }

        async function resolveRepo(owner: string | null, repo: string | null) {
          if (owner && repo) {
            const resolved = await resolveOwner(owner)
            return { ...resolved, repo: repo.toLowerCase() }
          }
          const ctx = await getContext()
          if (!ctx.repository) throw Error('NO_REPO_BINDING')
          return {
            kind: ctx.repository.ownerKind,
            targetId: ctx.repository.ownerId,
            slug: ctx.repository.ownerSlug,
            repo: ctx.repository.repo,
          }
        }

        async function resolveProjectTarget(owner: string | null, number: number | null) {
          if (owner && number) {
            const resolved = await resolveOwner(owner)
            return { ...resolved, number }
          }
          const ctx = await getContext()
          if (!ctx.project) throw Error('NO_PROJECT_BINDING')
          return {
            kind: ctx.project.ownerKind,
            targetId: ctx.project.ownerId,
            slug: ctx.project.ownerSlug,
            number: ctx.project.number,
          }
        }

        async function canReadEnterprise(entSlug: string) {
          const group = await enterprises.get(entSlug)
          if (!group) return false
          if (group.owner === actor) return true
          const mine = await access.organizations(actor)
          if (!mine.length) return false
          const links = await enterprises.links(entSlug)
          return links.some((l) => l.active && mine.includes(l.org))
        }

        async function canUnbindSlot(
          slot: 'enterprise' | 'organization' | 'team' | 'project' | 'repository',
          ctx: BotGroupContext,
        ) {
          if (slot === 'enterprise' && ctx.enterprise) {
            if (ctx.enterprise.boundBy === actor) return true
            const group = await enterprises.get(ctx.enterprise.slug)
            return group?.owner === actor
          }
          if (slot === 'organization' && ctx.organization) {
            if (ctx.organization.boundBy === actor) return true
            return (await access.role(ctx.organization.org, actor)) === 'owner'
          }
          if (slot === 'team' && ctx.team) {
            if (ctx.team.boundBy === actor) return true
            if (ctx.team.kind === 'enterprise') {
              const group = await enterprises.get(ctx.team.enterprise)
              return group?.owner === actor
            }
            const orgRole = await access.role(ctx.team.org, actor)
            if (orgRole === 'owner') return true
            const direct = await organizations.teams(ctx.team.org).direct(ctx.team.team, actor)
            return direct?.role === 'maintainer'
          }
          if (slot === 'project' && ctx.project) {
            if (ctx.project.boundBy === actor) return true
            if (ctx.project.ownerKind === 'personal') return ctx.project.ownerId === actor
            return (await access.role(ctx.project.ownerId, actor)) === 'owner'
          }
          if (slot === 'repository' && ctx.repository) {
            if (ctx.repository.boundBy === actor) return true
            try {
              const detail = await repoAccess(
                ctx.repository.ownerKind,
                ctx.repository.ownerId,
                ctx.repository.repo,
              )
              return detail.permission === 'admin'
            } catch {
              return false
            }
          }
          return false
        }

        if (parsed.kind === 'groupBinding') {
          const ctx = await getContext()
          const lines: Array<string> = []
          let hidden = 0
          if (ctx.enterprise) {
            if (await canReadEnterprise(ctx.enterprise.slug)) {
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
            if (await access.role(ctx.organization.org, actor)) {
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
              if (await access.role(ctx.team.org, actor)) {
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
            } else if (await canReadEnterprise(ctx.team.enterprise)) {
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
            const canSee =
              ctx.project.ownerKind === 'personal'
                ? ctx.project.ownerId === actor
                : Boolean(await access.role(ctx.project.ownerId, actor))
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
            let canSee = false
            try {
              await repoAccess(
                ctx.repository.ownerKind,
                ctx.repository.ownerId,
                ctx.repository.repo,
              )
              canSee = true
            } catch {
              canSee = false
            }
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

        if (parsed.kind === 'bindSlot') {
          if (!groupKey) throw Error('Denied')
          const ctx = { ...(await getContext()) }
          if (parsed.slot === 'repository') {
            const resolved = await resolveOwner(parsed.owner)
            const detail = await repoAccess(resolved.kind, resolved.targetId, parsed.repo)
            if (detail.permission !== 'admin') throw Error('ADMIN_REQUIRED')
            ctx.repository = {
              ownerKind: resolved.kind,
              ownerId: resolved.targetId,
              ownerSlug: resolved.slug,
              repo: detail.name,
              boundBy: actor,
              updatedAt: now,
            }
            bots.saveGroupContext(groupKey, ctx)
            return remember(
              '已綁定 Repository 槽位：' +
                resolved.slug +
                '/' +
                detail.name +
                '\n之後可直接用 @Bot 開單 標題、@Bot #編號、@Bot 發起討論 標題',
            )
          }
          if (parsed.slot === 'project') {
            const resolved = await resolveOwner(parsed.owner)
            const isAdmin =
              resolved.kind === 'personal'
                ? resolved.targetId === actor
                : (await access.role(resolved.targetId, actor)) === 'owner'
            if (!isAdmin) throw Error('ADMIN_REQUIRED')
            const existing = await projects.byNumber(
              resolved.kind,
              resolved.targetId,
              parsed.number,
            )
            if (!existing) throw Error('Not found')
            ctx.project = {
              ownerKind: resolved.kind,
              ownerId: resolved.targetId,
              ownerSlug: resolved.slug,
              number: existing.number,
              boundBy: actor,
              updatedAt: now,
            }
            bots.saveGroupContext(groupKey, ctx)
            return remember(
              '已綁定 Project 槽位：' +
                resolved.slug +
                '#' +
                existing.number +
                '\n之後可直接用 @Bot 專案 草稿 標題、@Bot 專案 加入 owner/repo#編號',
            )
          }
          if (parsed.slot === 'organization') {
            const orgScope = login(parsed.org)
            const orgRecord = await organizations.load(orgScope)
            if (!orgRecord) throw Error('Not found')
            if ((await access.role(orgScope, actor)) !== 'owner') throw Error('ADMIN_REQUIRED')
            ctx.organization = { org: orgScope, boundBy: actor, updatedAt: now }
            bots.saveGroupContext(groupKey, ctx)
            return remember('已綁定 Organization 槽位：orgs/' + orgScope)
          }
          if (parsed.slot === 'enterprise') {
            const entKey = enterpriseSlug(parsed.enterprise)
            const group = await enterprises.get(entKey)
            if (!group) throw Error('Not found')
            if (group.owner !== actor) throw Error('ADMIN_REQUIRED')
            ctx.enterprise = { slug: entKey, boundBy: actor, updatedAt: now }
            bots.saveGroupContext(groupKey, ctx)
            return remember('已綁定 Enterprise 槽位：enterprises/' + entKey)
          }
          if (parsed.teamKind === 'org') {
            const orgScope = login(parsed.scope)
            const tSlug = teamSlug(parsed.team)
            const found = await organizations.teams(orgScope).find(tSlug)
            if (!found) throw Error('Not found')
            const orgRole = await access.role(orgScope, actor)
            const direct = await organizations.teams(orgScope).direct(tSlug, actor)
            if (orgRole !== 'owner' && direct?.role !== 'maintainer') throw Error('ADMIN_REQUIRED')
            ctx.team = { kind: 'org', org: orgScope, team: tSlug, boundBy: actor, updatedAt: now }
            bots.saveGroupContext(groupKey, ctx)
            return remember('已綁定 Organization Team 槽位：orgs/' + orgScope + '/teams/' + tSlug)
          }
          const entKey = enterpriseSlug(parsed.scope)
          const eTeam = enterpriseTeamId(parsed.team)
          const group = await enterprises.get(entKey)
          if (!group) throw Error('Not found')
          if (group.owner !== actor) throw Error('ADMIN_REQUIRED')
          if (!(await enterprises.team(entKey, eTeam))) throw Error('Not found')
          ctx.team = {
            kind: 'enterprise',
            enterprise: entKey,
            team: eTeam,
            boundBy: actor,
            updatedAt: now,
          }
          bots.saveGroupContext(groupKey, ctx)
          return remember('已綁定 Enterprise Team 槽位：enterprises/' + entKey + '/teams/' + eTeam)
        }

        if (parsed.kind === 'unbindSlot') {
          if (!groupKey) throw Error('Denied')
          const ctx = { ...(await getContext()) }
          const targets: Array<'enterprise' | 'organization' | 'team' | 'project' | 'repository'> =
            parsed.slot === 'all'
              ? ['enterprise', 'organization', 'team', 'project', 'repository']
              : [parsed.slot]
          const present = targets.filter((slot) => Boolean(ctx[slot]))
          if (!present.length) {
            return parsed.slot === 'all'
              ? '此群組目前未綁定任何資源槽位。'
              : '此群組目前未綁定 ' + parsed.slot + ' 槽位。'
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
          const suffix = denied.length
            ? '\n（另有 ' + denied.join(', ') + ' 因權限不足未移除）'
            : ''
          return remember('已解除綁定槽位：' + removed.join(', ') + suffix)
        }

        if (parsed.kind === 'viewIssue') {
          const target = await resolveRepo(parsed.owner, parsed.repo)
          const res = await issue(
            issues,
            sequence,
            repoAccess,
            actor,
            {
              action: 'view',
              kind: target.kind,
              ownerId: target.targetId,
              name: target.repo,
              number: parsed.number,
            },
            now,
          )
          if (!('issue' in res) || !res.issue) throw Error('Not found')
          const ref = target.slug + '/' + target.repo + '#' + res.issue.number
          const url = makeUrl(
            origin,
            '/' + target.slug + '/' + target.repo + '/issues/' + res.issue.number,
          )
          if (input.chatType === 'group') {
            return '非公開議題 ' + ref + '，請點連結查看或於 1:1 對話查詢\n' + url
          }
          const authorAcc = await accounts.load(accountId(res.issue.author))
          const authorLabel = authorAcc?.handle ? '@' + authorAcc.handle : res.issue.author
          const lines = [
            ref + ' [' + (res.issue.state === 'open' ? '開啟' : '已結案') + ']',
            '標題：' + res.issue.title,
            '建立者：' + authorLabel + '｜留言：' + res.comments.length,
          ]
          if (res.issue.labels.length) lines.push('標籤：' + res.issue.labels.join(', '))
          if (res.issue.body.trim()) lines.push('', clip(res.issue.body, 300))
          lines.push(url)
          return lines.join('\n')
        }

        if (parsed.kind === 'listIssues') {
          const target = await resolveRepo(parsed.owner, parsed.repo)
          const res = await issue(
            issues,
            sequence,
            repoAccess,
            actor,
            {
              action: 'list',
              kind: target.kind,
              ownerId: target.targetId,
              name: target.repo,
            },
            now,
          )
          if (!('items' in res) || !res.items) throw Error('Not found')
          const url = makeUrl(origin, '/' + target.slug + '/' + target.repo + '/issues')
          if (input.chatType === 'group') {
            return (
              '非公開議題清單（' +
              target.slug +
              '/' +
              target.repo +
              '），請點連結查看或於 1:1 對話查詢\n' +
              url
            )
          }
          if (!res.items.length) {
            return '目前沒有議題（' + target.slug + '/' + target.repo + '）\n' + url
          }
          const top = res.items
            .slice(0, 8)
            .map(
              (item) =>
                '#' +
                item.number +
                ' [' +
                (item.state === 'open' ? '開' : '結') +
                '] ' +
                item.title,
            )
          return [
            target.slug + '/' + target.repo + ' 議題（共 ' + res.items.length + ' 筆）：',
            ...top,
            url,
          ].join('\n')
        }

        if (parsed.kind === 'createIssue') {
          const target = await resolveRepo(parsed.owner, parsed.repo)
          const created = await issue(
            issues,
            sequence,
            repoAccess,
            actor,
            {
              action: 'create',
              kind: target.kind,
              ownerId: target.targetId,
              name: target.repo,
              title: parsed.title,
              body: parsed.body,
            },
            now,
          )
          if (!('number' in created) || typeof created.number !== 'number') throw Error('Failed')
          const ref = target.slug + '/' + target.repo + '#' + created.number
          const url = makeUrl(
            origin,
            '/' + target.slug + '/' + target.repo + '/issues/' + created.number,
          )
          return remember('已建立議題 ' + ref + '\n' + url)
        }

        if (parsed.kind === 'commentIssue') {
          const target = await resolveRepo(parsed.owner, parsed.repo)
          await issue(
            issues,
            sequence,
            repoAccess,
            actor,
            {
              action: 'comment',
              kind: target.kind,
              ownerId: target.targetId,
              name: target.repo,
              number: parsed.number,
              body: parsed.body,
            },
            now,
          )
          const ref = target.slug + '/' + target.repo + '#' + parsed.number
          const url = makeUrl(
            origin,
            '/' + target.slug + '/' + target.repo + '/issues/' + parsed.number,
          )
          return remember('已留言於議題 ' + ref + '\n' + url)
        }

        if (parsed.kind === 'closeIssue' || parsed.kind === 'reopenIssue') {
          const target = await resolveRepo(parsed.owner, parsed.repo)
          await issue(
            issues,
            sequence,
            repoAccess,
            actor,
            {
              action: 'state',
              kind: target.kind,
              ownerId: target.targetId,
              name: target.repo,
              number: parsed.number,
              state: parsed.kind === 'closeIssue' ? 'closed' : 'open',
              reason: parsed.kind === 'closeIssue' ? parsed.reason : undefined,
            },
            now,
          )
          const ref = target.slug + '/' + target.repo + '#' + parsed.number
          const url = makeUrl(
            origin,
            '/' + target.slug + '/' + target.repo + '/issues/' + parsed.number,
          )
          return remember((parsed.kind === 'closeIssue' ? '已結案 ' : '已重開 ') + ref + '\n' + url)
        }

        if (parsed.kind === 'viewDiscussion') {
          const target = await resolveRepo(parsed.owner, parsed.repo)
          const res = await discussion(
            discussions,
            sequence,
            repoAccess,
            actor,
            {
              action: 'view',
              kind: target.kind,
              ownerId: target.targetId,
              name: target.repo,
              number: parsed.number,
            },
            now,
          )
          if (!('discussion' in res) || !res.discussion) throw Error('Not found')
          const ref = target.slug + '/' + target.repo + ' 討論 #' + res.discussion.number
          const url = makeUrl(
            origin,
            '/' + target.slug + '/' + target.repo + '/discussions/' + res.discussion.number,
          )
          if (input.chatType === 'group') {
            return '非公開討論 ' + ref + '，請點連結查看或於 1:1 對話查詢\n' + url
          }
          const authorAcc = await accounts.load(accountId(res.discussion.author))
          const authorLabel = authorAcc?.handle ? '@' + authorAcc.handle : res.discussion.author
          const lines = [
            ref + ' [' + res.discussion.category + ']' + (res.discussion.locked ? ' [已鎖定]' : ''),
            '標題：' + res.discussion.title,
            '發起者：' + authorLabel + '｜回覆：' + res.comments.length,
          ]
          if (res.discussion.body.trim()) lines.push('', clip(res.discussion.body, 300))
          lines.push(url)
          return lines.join('\n')
        }

        if (parsed.kind === 'listDiscussions') {
          const target = await resolveRepo(parsed.owner, parsed.repo)
          const res = await discussion(
            discussions,
            sequence,
            repoAccess,
            actor,
            {
              action: 'list',
              kind: target.kind,
              ownerId: target.targetId,
              name: target.repo,
            },
            now,
          )
          if (!('items' in res) || !res.items) throw Error('Not found')
          const url = makeUrl(origin, '/' + target.slug + '/' + target.repo + '/discussions')
          if (input.chatType === 'group') {
            return (
              '非公開討論清單（' +
              target.slug +
              '/' +
              target.repo +
              '），請點連結查看或於 1:1 對話查詢\n' +
              url
            )
          }
          if (!res.items.length) {
            return '目前沒有討論（' + target.slug + '/' + target.repo + '）\n' + url
          }
          const top = res.items
            .slice(0, 8)
            .map(
              (item) =>
                '#' +
                item.number +
                ' [' +
                item.category +
                '] ' +
                item.title +
                (item.answered ? ' ✓' : ''),
            )
          return [
            target.slug + '/' + target.repo + ' 討論（共 ' + res.items.length + ' 筆）：',
            ...top,
            url,
          ].join('\n')
        }

        if (parsed.kind === 'createDiscussion') {
          const target = await resolveRepo(parsed.owner, parsed.repo)
          const created = await discussion(
            discussions,
            sequence,
            repoAccess,
            actor,
            {
              action: 'create',
              kind: target.kind,
              ownerId: target.targetId,
              name: target.repo,
              title: parsed.title,
              body: parsed.body,
            },
            now,
          )
          if (!('number' in created) || typeof created.number !== 'number') throw Error('Failed')
          const url = makeUrl(
            origin,
            '/' + target.slug + '/' + target.repo + '/discussions/' + created.number,
          )
          return remember(
            '已發起討論 ' + target.slug + '/' + target.repo + ' #' + created.number + '\n' + url,
          )
        }

        if (parsed.kind === 'commentDiscussion') {
          const target = await resolveRepo(parsed.owner, parsed.repo)
          await discussion(
            discussions,
            sequence,
            repoAccess,
            actor,
            {
              action: 'comment',
              kind: target.kind,
              ownerId: target.targetId,
              name: target.repo,
              number: parsed.number,
              body: parsed.body,
            },
            now,
          )
          const url = makeUrl(
            origin,
            '/' + target.slug + '/' + target.repo + '/discussions/' + parsed.number,
          )
          return remember(
            '已回覆討論 ' + target.slug + '/' + target.repo + ' #' + parsed.number + '\n' + url,
          )
        }

        if (parsed.kind === 'projectAddIssue') {
          const projTarget = await resolveProjectTarget(parsed.projectOwner, parsed.projectNumber)
          const issueTarget = await resolveRepo(parsed.issueOwner, parsed.issueRepo)
          await project(
            projects,
            sequence,
            access,
            lookupIssue,
            actor,
            {
              action: 'addIssue',
              ownerKind: projTarget.kind,
              ownerId: projTarget.targetId,
              number: projTarget.number,
              issueOwnerKind: issueTarget.kind,
              issueOwnerId: issueTarget.targetId,
              issueOwnerHandle: issueTarget.slug,
              issueRepo: issueTarget.repo,
              issueNumber: parsed.issueNumber,
            },
            now,
          )
          const projPath =
            (projTarget.kind === 'organization' ? '/orgs/' : '/users/') +
            projTarget.slug +
            '/projects/' +
            projTarget.number
          return remember(
            '已將 ' +
              issueTarget.slug +
              '/' +
              issueTarget.repo +
              '#' +
              parsed.issueNumber +
              ' 加入專案 ' +
              projTarget.slug +
              '#' +
              projTarget.number +
              '\n' +
              makeUrl(origin, projPath),
          )
        }

        const projTarget = await resolveProjectTarget(parsed.projectOwner, parsed.projectNumber)
        await project(
          projects,
          sequence,
          access,
          lookupIssue,
          actor,
          {
            action: 'addDraft',
            ownerKind: projTarget.kind,
            ownerId: projTarget.targetId,
            number: projTarget.number,
            title: parsed.title,
          },
          now,
        )
        const projPath =
          (projTarget.kind === 'organization' ? '/orgs/' : '/users/') +
          projTarget.slug +
          '/projects/' +
          projTarget.number
        return remember(
          '已新增草稿至專案 ' +
            projTarget.slug +
            '#' +
            projTarget.number +
            '\n' +
            makeUrl(origin, projPath),
        )
      },
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message === 'NO_REPO_BINDING') {
      return input.chatType === 'group'
        ? '此群組尚未綁定 Repository 槽位，請由管理員輸入：@Bot 綁定 owner/repo，或直接指定 owner/repo。'
        : '請指定儲存庫，例如：owner/repo#1 或 開單 owner/repo 標題'
    }
    if (message === 'NO_PROJECT_BINDING') {
      return input.chatType === 'group'
        ? '此群組尚未綁定 Project 槽位，請由管理員輸入：@Bot 綁定 owner#編號，或直接指定 owner#編號。'
        : '請指定專案，例如：專案 owner#1 草稿 標題'
    }
    if (message === 'ADMIN_REQUIRED') {
      return '只有該資源的管理員可以綁定此槽位。'
    }
    if (message === 'UNBIND_DENIED') {
      return '只有該資源管理員或原綁定者可以解除綁定。'
    }
    if (message === 'Already linked') {
      return '此議題已經在該專案中。'
    }
    if (message === 'Locked') {
      return '此討論已鎖定，無法回覆。'
    }
    return '無法執行指令，請確認目標是否存在且具備存取權限。'
  }
}
