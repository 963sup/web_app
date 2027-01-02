import { makeUrl } from './bot-context.server'
import {
  externalIdentity,
  loadActiveBoundAccount,
  registerBotAccount,
} from '../../modules/identity/server'
import { directoryAccess, repositoryAccess } from '../web/workspace-access.server'
import { transactionActivity } from '../web/activity.server'
import { withOutboxTransaction } from '../web/notifications.server'
import { digest } from '../../platform/session/session.server'
import { botHelpText, parseBotCommand } from './bot-command.server'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { botStore } from '../../infrastructure/firebase/bot.server'
import { bindingReplies } from './bot-binding.server'
import { resourceReplies } from './bot-resources.server'

async function withBotGroupStore<T>(run: (bots: ReturnType<typeof botStore>) => Promise<T>) {
  return firebaseTransaction((db, tx) => run(botStore(db, tx)))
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

const mutationKinds = new Set<ReturnType<typeof parseBotCommand>['kind']>([
  'register',
  'createIssue',
  'commentIssue',
  'closeIssue',
  'reopenIssue',
  'createDiscussion',
  'commentDiscussion',
  'projectAddIssue',
  'projectAddDraft',
  'bindSlot',
  'unbindSlot',
])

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

  const isMutation = mutationKinds.has(parsed.kind)
  if (isMutation && !receiptKey) return '缺少訊息識別碼，無法執行指令。'
  const now = Date.now()

  try {
    return await withOutboxTransaction(now, async (db, tx, outbox) => {
      const bots = botStore(db, tx)
      const transaction: Parameters<typeof directoryAccess>[0] = [db, tx]
      const { accounts, lookupOrg } = directoryAccess(transaction)
      const activity = transactionActivity(outbox, now)
      function remember(reply: string) {
        if (receiptKey) bots.recordReceipt(receiptKey, reply, now + receiptTtlMs)
        activity.commitActivity()
        return reply
      }

      if (isMutation && receiptKey) {
        const prior = await bots.receipt(receiptKey, now)
        if (prior !== null) return prior
      }

      if (parsed.kind === 'register') {
        const result = await registerBotAccount(
          accounts,
          lookupOrg,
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

      const context = {
        transaction,
        repositories: repositoryAccess(transaction, actor),
        actor,
        now,
        origin,
        bots,
        groupKey,
        remember,
      }
      if (
        parsed.kind === 'groupBinding' ||
        parsed.kind === 'bindSlot' ||
        parsed.kind === 'unbindSlot'
      ) {
        const replies = bindingReplies(context)
        if (parsed.kind === 'groupBinding') return replies.bindingSummary()
        return parsed.kind === 'bindSlot' ? replies.bind(parsed) : replies.unbind(parsed)
      }
      const { issueReply, discussionReply, projectReply } = resourceReplies(
        context,
        input.chatType,
        activity,
      )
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
    })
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
