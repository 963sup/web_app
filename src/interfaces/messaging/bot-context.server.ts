import type { repositoryAccess } from '../web/workspace-access.server'
import type { BotGroupContext } from '../../platform/execution/bot.port'
import type { parseBotCommand } from './bot-command.server'
import type { botStore } from '../../infrastructure/firebase/bot.server'

export type Command = ReturnType<typeof parseBotCommand>
export type BotContext = {
  transaction: Parameters<typeof repositoryAccess>[0]
  repositories: ReturnType<typeof repositoryAccess>
  bots: ReturnType<typeof botStore>
  actor: string
  now: number
  origin: string
  groupKey: string | null
  remember: (reply: string) => string
}
export function makeUrl(origin: string, path: string) {
  return origin ? origin + path : path
}

export async function groupContext({ bots, groupKey }: BotContext): Promise<BotGroupContext> {
  return groupKey ? bots.groupContext(groupKey) : {}
}
