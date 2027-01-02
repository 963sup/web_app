import { project, projectStore } from '../../modules/project/server'
import { discussion, discussionStore } from '../../modules/discussions/server'
import { issue, issueLookup, issueStore } from '../../modules/issues/server'
import type { transactionActivity } from '../web/activity.server'
import type { BotGroupContext } from '../../platform/execution/bot.port'
import { sequences as sequenceStore } from '../../infrastructure/firebase/sequence.server'
import { groupContext, makeUrl } from './bot-context.server'
import type { BotContext, Command } from './bot-context.server'

function clip(value: string, max: number) {
  const trimmed = value.trim()
  if (trimmed.length <= max) return trimmed
  return trimmed.slice(0, max - 3) + '...'
}

function listReply<T>(
  chatType: 'group' | 'direct',
  slug: string,
  title: '議題' | '討論',
  url: string,
  items: ReadonlyArray<T>,
  format: (item: T) => string,
) {
  if (chatType === 'group')
    return '非公開' + title + '清單（' + slug + '），請點連結查看或於 1:1 對話查詢\n' + url
  if (!items.length) return '目前沒有' + title + '（' + slug + '）\n' + url
  return [
    slug + ' ' + title + '（共 ' + items.length + ' 筆）：',
    ...items.slice(0, 8).map(format),
    url,
  ].join('\n')
}
export function resourceReplies(
  context: BotContext,
  chatType: 'group' | 'direct',
  activity: ReturnType<typeof transactionActivity>,
) {
  const {
    transaction: [db, tx],
    repositories,
    actor,
    now,
    origin,
    remember,
  } = context
  const { access, repoAccess, directory } = repositories
  const { emitIssue, emitDiscussion } = activity
  const { resolveOwner, displayUser, resolveMentions } = directory
  const projects = projectStore(db, tx)
  const sequence = sequenceStore(db, tx)
  const runIssue = (command: Parameters<typeof issue>[4]) =>
    issue(issueStore(db, tx), sequence, repoAccess, actor, command, now, {
      resolveMentions,
      emitActivity: emitIssue,
    })
  const runDiscussion = (command: Parameters<typeof discussion>[4]) =>
    discussion(discussionStore(db, tx), sequence, repoAccess, actor, command, now, {
      resolveMentions,
      emitActivity: emitDiscussion,
    })
  const runProject = (command: Parameters<typeof project>[5]) =>
    project(
      projects,
      sequence,
      access,
      issueLookup(issueStore(db, tx), repoAccess),
      actor,
      command,
      now,
    )
  let cachedCtx: BotGroupContext | null = null
  async function getContext(): Promise<BotGroupContext> {
    if (cachedCtx) return cachedCtx
    cachedCtx = await groupContext(context)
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
  async function issueReply(
    command: Extract<
      Command,
      {
        kind:
          | 'viewIssue'
          | 'listIssues'
          | 'createIssue'
          | 'commentIssue'
          | 'closeIssue'
          | 'reopenIssue'
      }
    >,
  ) {
    const target = await resolveRepo(command.owner, command.repo)
    const slug = target.ownerHandle + '/' + target.name
    if (command.kind === 'viewIssue') {
      const res = await runIssue({ ...target, action: 'view', number: command.number })
      if (!('issue' in res)) throw Error('Not found')
      const ref = slug + '#' + res.issue.number
      const url = makeUrl(origin, '/' + slug + '/issues/' + res.issue.number)
      if (chatType === 'group') {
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

    if (command.kind === 'listIssues') {
      const res = await runIssue({ ...target, action: 'list' })
      if (!('items' in res)) throw Error('Not found')
      const url = makeUrl(origin, '/' + slug + '/issues')
      return listReply(
        chatType,
        slug,
        '議題',
        url,
        res.items,
        (item) =>
          '#' + item.number + ' [' + (item.state === 'open' ? '開' : '結') + '] ' + item.title,
      )
    }

    if (command.kind === 'createIssue') {
      const created = await runIssue({
        ...target,
        action: 'create',
        title: command.title,
        body: command.body,
      })
      if (!('number' in created) || typeof created.number !== 'number') throw Error('Failed')
      const ref = slug + '#' + created.number
      const url = makeUrl(origin, '/' + slug + '/issues/' + created.number)
      return remember('已建立議題 ' + ref + '\n' + url)
    }

    const closing = command.kind === 'closeIssue'
    if (command.kind === 'commentIssue') {
      await runIssue({
        ...target,
        action: 'comment',
        number: command.number,
        body: command.body,
      })
    } else {
      await runIssue({
        ...target,
        action: 'state',
        number: command.number,
        state: closing ? 'closed' : 'open',
        reason: closing ? command.reason : undefined,
      })
    }
    const prefix = {
      commentIssue: '已留言於議題 ',
      closeIssue: '已結案 ',
      reopenIssue: '已重開 ',
    }[command.kind]
    const ref = slug + '#' + command.number
    const url = makeUrl(origin, '/' + slug + '/issues/' + command.number)
    return remember(prefix + ref + '\n' + url)
  }
  async function discussionReply(
    command: Extract<
      Command,
      { kind: 'viewDiscussion' | 'listDiscussions' | 'createDiscussion' | 'commentDiscussion' }
    >,
  ) {
    const target = await resolveRepo(command.owner, command.repo)
    const slug = target.ownerHandle + '/' + target.name
    if (command.kind === 'viewDiscussion') {
      const res = await runDiscussion({
        action: 'view',
        ...target,
        number: command.number,
      })
      if (!('discussion' in res)) throw Error('Not found')
      const ref = slug + ' 討論 #' + res.discussion.number
      const url = makeUrl(origin, '/' + slug + '/discussions/' + res.discussion.number)
      if (chatType === 'group') {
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

    if (command.kind === 'listDiscussions') {
      const res = await runDiscussion({
        action: 'list',
        ...target,
      })
      if (!('items' in res)) throw Error('Not found')
      const url = makeUrl(origin, '/' + slug + '/discussions')
      return listReply(
        chatType,
        slug,
        '討論',
        url,
        res.items,
        (item) =>
          '#' +
          item.number +
          ' [' +
          item.category +
          '] ' +
          item.title +
          (item.answered ? ' ✓' : ''),
      )
    }

    if (command.kind === 'createDiscussion') {
      const created = await runDiscussion({
        action: 'create',
        ...target,
        title: command.title,
        body: command.body,
      })
      if (!('number' in created) || typeof created.number !== 'number') throw Error('Failed')
      const url = makeUrl(origin, '/' + slug + '/discussions/' + created.number)
      return remember('已發起討論 ' + slug + ' #' + created.number + '\n' + url)
    }

    await runDiscussion({
      action: 'comment',
      ...target,
      number: command.number,
      body: command.body,
    })
    const url = makeUrl(origin, '/' + slug + '/discussions/' + command.number)
    return remember('已回覆討論 ' + slug + ' #' + command.number + '\n' + url)
  }
  async function projectReply(
    command: Extract<Command, { kind: 'projectAddIssue' | 'projectAddDraft' }>,
  ) {
    const { kind, targetId, slug, number } = await resolveProjectTarget(
      command.projectOwner,
      command.projectNumber,
    )
    const target = { ownerKind: kind, ownerId: targetId, number }
    const path = (kind === 'organization' ? '/orgs/' : '/users/') + slug + '/projects/' + number
    const link = slug + '#' + number + '\n' + makeUrl(origin, path)
    if (command.kind === 'projectAddDraft') {
      await runProject({ ...target, action: 'addDraft', title: command.title })
      return remember('已新增草稿至專案 ' + link)
    }
    const repo = await resolveRepo(command.issueOwner, command.issueRepo)
    await runProject({
      ...target,
      action: 'addIssue',
      issueOwnerKind: repo.kind,
      issueOwnerId: repo.ownerId,
      issueOwnerHandle: repo.ownerHandle,
      issueRepo: repo.name,
      issueNumber: command.issueNumber,
    })
    const ref = repo.ownerHandle + '/' + repo.name + '#' + command.issueNumber
    return remember('已將 ' + ref + ' 加入專案 ' + link)
  }
  type ResourceCommand =
    | Parameters<typeof issueReply>[0]
    | Parameters<typeof discussionReply>[0]
    | Parameters<typeof projectReply>[0]
  return (parsed: ResourceCommand) => {
    switch (parsed.kind) {
      case 'viewIssue':
      case 'listIssues':
      case 'createIssue':
      case 'commentIssue':
      case 'closeIssue':
      case 'reopenIssue':
        return issueReply(parsed)
      case 'viewDiscussion':
      case 'listDiscussions':
      case 'createDiscussion':
      case 'commentDiscussion':
        return discussionReply(parsed)
      case 'projectAddIssue':
      case 'projectAddDraft':
        return projectReply(parsed)
    }
  }
}
