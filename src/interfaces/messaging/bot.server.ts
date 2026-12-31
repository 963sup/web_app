import { enqueueCommittedActivity } from '../web/activity.server'
import { drainOutboxAfterCommit } from '../web/notifications.server'
import type { IssueActivityEvent } from '../../modules/issues/domain/issues-issue-activity.events'
import type { DiscussionActivityEvent } from '../../modules/discussions/domain/discussions-discussion-activity.events'
import {
  canAccessProjectOwner,
  project,
  requireManagedProject,
} from '../../modules/project/application/project-project.commands'
import { discussion } from '../../modules/discussions/application/discussions-discussion.commands'
import { issueLookup } from '../../modules/issues/application/issues-issue-access.queries'
import { issue } from '../../modules/issues/application/issues-issue.commands'
import {
  canManageEnterprise,
  canReadEnterprise,
  requireManagedEnterprise,
  scopeQuery,
} from '../../modules/enterprise/application/enterprise-scope.queries'
import {
  anyRepositoryAccess,
  hasRepositoryAccess,
  requireManagedRepository,
} from '../../modules/collaboration/application/collaboration-repository.queries'
import {
  accessQuery,
  canManageOrganization,
  organizationAuthority,
  requireManagedOrganization,
  teamAuthority,
} from '../../modules/organization/application/organization-access.queries'
import { login } from '../../modules/organization/domain/organization-login.value-objects'
import {
  loadActiveBoundAccount,
  registerBotAccount,
} from '../../modules/identity/application/identity-account.services'
import { createUserDirectory } from '../../modules/identity/application/identity-directory.services'
import { externalIdentity } from '../../modules/identity/domain/identity-external-identity.value-objects'
import { digest } from '../../platform/session/session.server'
import type { BotGroupContext } from '../../platform/execution/bot.port'
import { botHelpText, parseBotCommand } from './bot-command.server'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { projectStore } from '../../modules/project/adapters/project-project.outbound'
import { discussionStore } from '../../modules/discussions/adapters/discussions-discussion.outbound'
import { issueStore } from '../../modules/issues/adapters/issues-issue.outbound'
import { groups } from '../../modules/enterprise/adapters/enterprise-enterprise.outbound'
import { catalog } from '../../modules/collaboration/adapters/collaboration-catalog.outbound'
import { registry } from '../../modules/organization/adapters/organization-organization.outbound'
import { accounts as accountStore } from '../../modules/identity/adapters/identity-account.outbound'
import { botStore } from '../../infrastructure/firebase/bot.server'
import { outboxWriter } from '../../infrastructure/firebase/outbox.server'
import { sequences as sequenceStore } from '../../infrastructure/firebase/sequence.server'

async function withBotGroupStore<T>(run: (bots: ReturnType<typeof botStore>) => Promise<T>) {
  return firebaseTransaction((db, tx) => run(botStore(db, tx)))
}

async function withBotExecutionStores<T>(
  run: (
    repository: ReturnType<typeof accountStore>,
    organizations: ReturnType<typeof registry>,
    repositories: ReturnType<typeof catalog>,
    enterprises: ReturnType<typeof groups>,
    issues: ReturnType<typeof issueStore>,
    projects: ReturnType<typeof projectStore>,
    sequence: ReturnType<typeof sequenceStore>,
    bots: ReturnType<typeof botStore>,
    discussions: ReturnType<typeof discussionStore>,
    outbox: ReturnType<typeof outboxWriter>,
  ) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(
      accountStore(db, tx),
      registry(db, tx),
      catalog(db, tx),
      groups(db, tx),
      issueStore(db, tx),
      projectStore(db, tx),
      sequenceStore(db, tx),
      botStore(db, tx),
      discussionStore(db, tx),
      outboxWriter(db, tx),
    ),
  )
}

const receiptTtlMs = 24 * 60 * 60 * 1000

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
  await withBotGroupStore((bots) => {
    bots.clearGroupContext(groupKey)
    return Promise.resolve()
  })
}

export async function executeBotMessage(input: BotMessageInput): Promise<string> {
  const parsed = parseBotCommand(input.text, input.chatType)
  if (parsed.kind === 'ignore') return ''
  if (parsed.kind === 'help' || parsed.kind === 'unknown') return botHelpText(input.chatType)
  if (parsed.kind === 'usage') return parsed.hint

  if (input.chatType === 'group' && parsed.kind === 'register') {
    return '帳號註冊請於 1:1 聊天室私訊「註冊」完成。'
  }

  if (input.chatType === 'group' && parsed.kind === 'me') {
    return '個人狀態指令請於 1:1 聊天室使用。'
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

  const origin = normalizeOrigin(input.origin)
  const identity = externalIdentity(input.provider, input.issuer, input.subject)
  const bindingKey = await digest(identity.key)
  const receiptKey =
    typeof input.messageId === 'string' &&
    input.messageId.trim() &&
    input.messageId !== 'undefined' &&
    input.messageId !== 'null'
      ? await digest(JSON.stringify([identity.key, input.chatType, input.chatId, input.messageId]))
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

  if (isMutation && !receiptKey) return '缺少訊息識別碼，無法執行指令。'
  const now = Date.now()

  let enqueuedCount = 0
  try {
    const committedReply = await withBotExecutionStores(
      async (
        accounts,
        organizations,
        repositories,
        enterprises,
        issues,
        projects,
        sequence,
        bots,
        discussions,
        outbox,
      ) => {
        const issueEvents: Array<IssueActivityEvent> = []
        const discussionEvents: Array<DiscussionActivityEvent> = []
        enqueuedCount = 0
        function remember(reply: string) {
          if (receiptKey) bots.recordReceipt(receiptKey, reply, now + receiptTtlMs)
          enqueuedCount = enqueueCommittedActivity(outbox, issueEvents, discussionEvents, now)
          return reply
        }

        if (isMutation && receiptKey) {
          const prior = await bots.receipt(receiptKey, now)
          if (prior !== null) return prior
        }

        if (parsed.kind === 'register') {
          const result = await registerBotAccount(
            accounts,
            async (slug) => (await organizations.load(login(slug))) ?? null,
            identity,
            bindingKey,
            parsed.handle,
            now,
          )
          switch (result.kind) {
            case 'invalid':
              return '代號格式無效或為保留字，請使用英數字與連字號（例如：註冊 alice）。'
            case 'inactive':
              return '此帳號目前無法使用，請聯絡管理員。'
            case 'existing':
              return result.handle
                ? '你已完成註冊（@' + result.handle + '）。\n輸入「指令」查看可用功能。'
                : '你已完成註冊。\n若要設定個人代號，請輸入：註冊 你的代號（例如：註冊 alice）'
            case 'taken':
              return (
                '代號 @' +
                result.handle +
                (result.existing
                  ? ' 已被使用，請換一個代號再試。'
                  : ' 已被使用，請換一個代號再試（或先輸入「註冊」建立帳號）。')
              )
            case 'updated':
              return remember(
                '已更新個人代號為 @' +
                  result.handle +
                  '\n個人首頁：' +
                  makeUrl(origin, '/' + result.handle) +
                  '\n輸入「指令」查看可用功能。',
              )
            case 'created':
              return remember(
                result.handle
                  ? '註冊完成！已建立帳號並設定個人代號 @' +
                      result.handle +
                      '\n個人首頁：' +
                      makeUrl(origin, '/' + result.handle) +
                      '\n輸入「指令」查看可用功能。'
                  : '註冊完成！已建立並啟用你的帳號。\n可接著輸入「註冊 你的代號」（例如：註冊 alice）設定個人網址代號，或輸入「指令」查看可用功能。',
              )
          }
        }

        const account = await loadActiveBoundAccount(accounts, identity, bindingKey)
        if (!account) {
          return input.chatType === 'group'
            ? '請先於 1:1 聊天室輸入「註冊」或完成帳號綁定。'
            : '尚未註冊帳號，請先輸入「註冊」（或「註冊 你的代號」），或透過網頁登入。'
        }
        const actor: string = account.id

        if (parsed.kind === 'me') {
          return account.handle ? '帳號已啟用（@' + account.handle + '）' : '帳號已啟用'
        }

        const access = accessQuery(organizations)
        const enterpriseScope = scopeQuery(enterprises, access)
        const repoAccess = anyRepositoryAccess(repositories, access, actor, enterpriseScope)
        const lookupIssue = issueLookup(issues, repoAccess)

        const { resolveOwner, displayUser, resolveMentions } = createUserDirectory(
          accounts,
          async (slug) => (await organizations.load(login(slug))) ?? null,
        )

        const runIssue = (command: Parameters<typeof issue>[4]) =>
          issue(issues, sequence, repoAccess, actor, command, now, {
            resolveMentions,
            emitActivity: (event) => issueEvents.push(event),
          })
        const runDiscussion = (command: Parameters<typeof discussion>[4]) =>
          discussion(discussions, sequence, repoAccess, actor, command, now, {
            resolveMentions,
            emitActivity: (event) => discussionEvents.push(event),
          })

        let cachedCtx: BotGroupContext | null = null
        async function getContext(): Promise<BotGroupContext> {
          if (cachedCtx) return cachedCtx
          cachedCtx = groupKey ? await bots.groupContext(groupKey) : {}
          return cachedCtx
        }

        async function resolveRepo(owner: string | null, repo: string | null) {
          if (owner && repo) {
            const resolved = await resolveOwner(owner)
            return {
              kind: resolved.kind,
              ownerId: resolved.targetId,
              ownerHandle: resolved.slug,
              name: repo.toLowerCase(),
            }
          }
          const ctx = await getContext()
          if (!ctx.repository) throw Error('NO_REPO_BINDING')
          return {
            kind: ctx.repository.ownerKind,
            ownerId: ctx.repository.ownerId,
            ownerHandle: ctx.repository.ownerSlug,
            name: ctx.repository.repo,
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
            return canAccessProjectOwner(
              access,
              ctx.project.ownerKind,
              ctx.project.ownerId,
              actor,
              true,
            )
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

        if (parsed.kind === 'groupBinding') {
          const ctx = await getContext()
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

        if (parsed.kind === 'bindSlot') {
          if (!groupKey) throw Error('Denied')
          const ctx = { ...(await getContext()) }
          const binding = { boundBy: actor, updatedAt: now }
          const saveBinding = (reply: string) => {
            bots.saveGroupContext(groupKey, ctx)
            return remember(reply)
          }
          if (parsed.slot === 'repository') {
            const resolved = await resolveOwner(parsed.owner)
            const detail = await requireManagedRepository(
              repoAccess,
              resolved.kind,
              resolved.targetId,
              parsed.repo,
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
          if (parsed.slot === 'project') {
            const resolved = await resolveOwner(parsed.owner)
            const existing = await requireManagedProject(
              projects,
              access,
              resolved.kind,
              resolved.targetId,
              actor,
              parsed.number,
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
          if (parsed.slot === 'organization') {
            const { org: orgScope } = await requireManagedOrganization(
              organizations,
              access,
              actor,
              parsed.org,
            )
            ctx.organization = { org: orgScope, ...binding }
            return saveBinding('已綁定 Organization 槽位：orgs/' + orgScope)
          }
          if (parsed.slot === 'enterprise') {
            const { key: entKey } = await requireManagedEnterprise(
              enterprises,
              actor,
              parsed.enterprise,
            )
            ctx.enterprise = { slug: entKey, ...binding }
            return saveBinding('已綁定 Enterprise 槽位：enterprises/' + entKey)
          }
          if (parsed.teamKind === 'org') {
            const { org: orgScope, team: tSlug } = await requireManagedOrganization(
              organizations,
              access,
              actor,
              parsed.scope,
              parsed.team,
            )
            if (!tSlug) throw Error('Not found')
            ctx.team = { kind: 'org', org: orgScope, team: tSlug, ...binding }
            return saveBinding(
              '已綁定 Organization Team 槽位：orgs/' + orgScope + '/teams/' + tSlug,
            )
          }
          const { key: entKey, team: eTeam } = await requireManagedEnterprise(
            enterprises,
            actor,
            parsed.scope,
            parsed.team,
          )
          if (eTeam === undefined) throw Error('Not found')
          ctx.team = {
            kind: 'enterprise',
            enterprise: entKey,
            team: eTeam,
            ...binding,
          }
          return saveBinding(
            '已綁定 Enterprise Team 槽位：enterprises/' + entKey + '/teams/' + eTeam,
          )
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
          const res = await runIssue({ ...target, action: 'view', number: parsed.number })
          if (!('issue' in res) || !res.issue) throw Error('Not found')
          const ref = target.ownerHandle + '/' + target.name + '#' + res.issue.number
          const url = makeUrl(
            origin,
            '/' + target.ownerHandle + '/' + target.name + '/issues/' + res.issue.number,
          )
          if (input.chatType === 'group') {
            return '非公開議題 ' + ref + '，請點連結查看或於 1:1 對話查詢\n' + url
          }
          const authorLabel = await displayUser(res.issue.author)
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
          const res = await runIssue({ ...target, action: 'list' })
          if (!('items' in res) || !res.items) throw Error('Not found')
          const url = makeUrl(origin, '/' + target.ownerHandle + '/' + target.name + '/issues')
          if (input.chatType === 'group') {
            return (
              '非公開議題清單（' +
              target.ownerHandle +
              '/' +
              target.name +
              '），請點連結查看或於 1:1 對話查詢\n' +
              url
            )
          }
          if (!res.items.length) {
            return '目前沒有議題（' + target.ownerHandle + '/' + target.name + '）\n' + url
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
            target.ownerHandle + '/' + target.name + ' 議題（共 ' + res.items.length + ' 筆）：',
            ...top,
            url,
          ].join('\n')
        }

        if (parsed.kind === 'createIssue') {
          const target = await resolveRepo(parsed.owner, parsed.repo)
          const created = await runIssue({
            ...target,
            action: 'create',
            title: parsed.title,
            body: parsed.body,
          })
          if (!('number' in created) || typeof created.number !== 'number') throw Error('Failed')
          const ref = target.ownerHandle + '/' + target.name + '#' + created.number
          const url = makeUrl(
            origin,
            '/' + target.ownerHandle + '/' + target.name + '/issues/' + created.number,
          )
          return remember('已建立議題 ' + ref + '\n' + url)
        }

        if (parsed.kind === 'commentIssue') {
          const target = await resolveRepo(parsed.owner, parsed.repo)
          await runIssue({ ...target, action: 'comment', number: parsed.number, body: parsed.body })
          const ref = target.ownerHandle + '/' + target.name + '#' + parsed.number
          const url = makeUrl(
            origin,
            '/' + target.ownerHandle + '/' + target.name + '/issues/' + parsed.number,
          )
          return remember('已留言於議題 ' + ref + '\n' + url)
        }

        if (parsed.kind === 'closeIssue' || parsed.kind === 'reopenIssue') {
          const target = await resolveRepo(parsed.owner, parsed.repo)
          await runIssue({
            ...target,
            action: 'state',
            number: parsed.number,
            state: parsed.kind === 'closeIssue' ? 'closed' : 'open',
            reason: parsed.kind === 'closeIssue' ? parsed.reason : undefined,
          })
          const ref = target.ownerHandle + '/' + target.name + '#' + parsed.number
          const url = makeUrl(
            origin,
            '/' + target.ownerHandle + '/' + target.name + '/issues/' + parsed.number,
          )
          return remember((parsed.kind === 'closeIssue' ? '已結案 ' : '已重開 ') + ref + '\n' + url)
        }

        if (parsed.kind === 'viewDiscussion') {
          const target = await resolveRepo(parsed.owner, parsed.repo)
          const res = await runDiscussion({
            action: 'view',
            ...target,
            number: parsed.number,
          })
          if (!('discussion' in res) || !res.discussion) throw Error('Not found')
          const ref = target.ownerHandle + '/' + target.name + ' 討論 #' + res.discussion.number
          const url = makeUrl(
            origin,
            '/' + target.ownerHandle + '/' + target.name + '/discussions/' + res.discussion.number,
          )
          if (input.chatType === 'group') {
            return '非公開討論 ' + ref + '，請點連結查看或於 1:1 對話查詢\n' + url
          }
          const authorLabel = await displayUser(res.discussion.author)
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
          const res = await runDiscussion({
            action: 'list',
            ...target,
          })
          if (!('items' in res) || !res.items) throw Error('Not found')
          const url = makeUrl(origin, '/' + target.ownerHandle + '/' + target.name + '/discussions')
          if (input.chatType === 'group') {
            return (
              '非公開討論清單（' +
              target.ownerHandle +
              '/' +
              target.name +
              '），請點連結查看或於 1:1 對話查詢\n' +
              url
            )
          }
          if (!res.items.length) {
            return '目前沒有討論（' + target.ownerHandle + '/' + target.name + '）\n' + url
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
            target.ownerHandle + '/' + target.name + ' 討論（共 ' + res.items.length + ' 筆）：',
            ...top,
            url,
          ].join('\n')
        }

        if (parsed.kind === 'createDiscussion') {
          const target = await resolveRepo(parsed.owner, parsed.repo)
          const created = await runDiscussion({
            action: 'create',
            ...target,
            title: parsed.title,
            body: parsed.body,
          })
          if (!('number' in created) || typeof created.number !== 'number') throw Error('Failed')
          const url = makeUrl(
            origin,
            '/' + target.ownerHandle + '/' + target.name + '/discussions/' + created.number,
          )
          return remember(
            '已發起討論 ' +
              target.ownerHandle +
              '/' +
              target.name +
              ' #' +
              created.number +
              '\n' +
              url,
          )
        }

        if (parsed.kind === 'commentDiscussion') {
          const target = await resolveRepo(parsed.owner, parsed.repo)
          await runDiscussion({
            action: 'comment',
            ...target,
            number: parsed.number,
            body: parsed.body,
          })
          const url = makeUrl(
            origin,
            '/' + target.ownerHandle + '/' + target.name + '/discussions/' + parsed.number,
          )
          return remember(
            '已回覆討論 ' +
              target.ownerHandle +
              '/' +
              target.name +
              ' #' +
              parsed.number +
              '\n' +
              url,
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
              issueOwnerId: issueTarget.ownerId,
              issueOwnerHandle: issueTarget.ownerHandle,
              issueRepo: issueTarget.name,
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
              issueTarget.ownerHandle +
              '/' +
              issueTarget.name +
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
    if (enqueuedCount > 0) await drainOutboxAfterCommit(now)
    return committedReply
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
