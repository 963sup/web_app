import { describe, expect, it } from 'vitest'
import { executeBotMessage } from '../../src/interfaces/app/server/bot.server'
import { botHelpText, parseBotCommand } from '../../src/interfaces/app/server/bot-command.server'
import { extractLineEvents, verifyLineWebhook } from '../../src/infrastructure/line/identity.server'

const destination = 'Ubot123456'

describe('LINE webhook 1:1, group @Bot, and leave extraction', () => {
  it('rejects malformed payloads and mismatched destinations', () => {
    expect(() => extractLineEvents('not-json', destination)).toThrow('Invalid webhook')
    expect(() =>
      extractLineEvents(JSON.stringify({ destination: 'Uother', events: [] }), destination),
    ).toThrow('Invalid destination')
  })

  it('rejects invalid base64 signature without throwing', async () => {
    expect(await verifyLineWebhook('{}', '!!!not-base64!!!', 'secret')).toBe(false)
  })

  it('extracts 1:1 user text messages, leave events, and ignores non-text events', () => {
    const raw = JSON.stringify({
      destination,
      events: [
        {
          type: 'message',
          replyToken: 'r-1',
          source: { type: 'user', userId: 'Ualice' },
          message: { id: 'm-1', type: 'text', text: 'acme/app#42' },
        },
        {
          type: 'message',
          replyToken: 'r-2',
          source: { type: 'user', userId: 'Ualice' },
          message: { id: 'm-2', type: 'sticker', packageId: '1', stickerId: '1' },
        },
        {
          type: 'leave',
          source: { type: 'group', groupId: 'Cleave1' },
        },
      ],
    })
    expect(extractLineEvents(raw, destination)).toEqual([
      {
        eventType: 'text',
        chatType: 'direct',
        chatId: 'Ualice',
        userId: 'Ualice',
        messageId: 'm-1',
        replyToken: 'r-1',
        text: 'acme/app#42',
      },
      {
        eventType: 'leave',
        chatId: 'Cleave1',
      },
    ])
  })

  it('ignores group messages unless the bot is explicitly mentioned via mentionees', () => {
    const raw = JSON.stringify({
      destination,
      events: [
        {
          type: 'message',
          replyToken: 'r-1',
          source: { type: 'group', groupId: 'Cgroup1', userId: 'Ualice' },
          message: { id: 'm-1', type: 'text', text: '@MyBot 開單 沒有真正mention' },
        },
        {
          type: 'message',
          replyToken: 'r-2',
          source: { type: 'group', groupId: 'Cgroup1', userId: 'Ualice' },
          message: {
            id: 'm-2',
            type: 'text',
            text: '@Bob 你好',
            mention: {
              mentionees: [{ index: 0, length: 4, type: 'user', userId: 'Ubob', isSelf: false }],
            },
          },
        },
      ],
    })
    expect(extractLineEvents(raw, destination)).toEqual([])
  })

  it('strips only the bot mention in group chats while keeping other mentions and newlines', () => {
    const text = '@MyBot 留言 #12 請 @Alice 確認\n第二行說明'
    const raw = JSON.stringify({
      destination,
      events: [
        {
          type: 'message',
          replyToken: 'r-3',
          source: { type: 'group', groupId: 'Cgroup1', userId: 'Ubob' },
          message: {
            id: 'm-3',
            type: 'text',
            text,
            mention: {
              mentionees: [
                { index: 0, length: 6, type: 'user', userId: destination, isSelf: true },
                { index: 16, length: 6, type: 'user', userId: 'Ualice', isSelf: false },
              ],
            },
          },
        },
      ],
    })
    expect(extractLineEvents(raw, destination)).toEqual([
      {
        eventType: 'text',
        chatType: 'group',
        chatId: 'Cgroup1',
        userId: 'Ubob',
        messageId: 'm-3',
        replyToken: 'r-3',
        text: '留言 #12 請 @Alice 確認\n第二行說明',
      },
    ])
  })

  it('accepts trailing @Bot mention by destination userId and handles missing sender userId', () => {
    const raw = JSON.stringify({
      destination,
      events: [
        {
          type: 'message',
          replyToken: 'r-4',
          source: { type: 'group', groupId: 'Cgroup2' },
          message: {
            id: 'm-4',
            type: 'text',
            text: '開單 修正按鈕 @MyBot',
            mention: {
              mentionees: [{ index: 8, length: 6, type: 'user', userId: destination }],
            },
          },
        },
      ],
    })
    expect(extractLineEvents(raw, destination)).toEqual([
      {
        eventType: 'text',
        chatType: 'group',
        chatId: 'Cgroup2',
        userId: null,
        messageId: 'm-4',
        replyToken: 'r-4',
        text: '開單 修正按鈕',
      },
    ])
  })
})

describe('Bot command parser', () => {
  it('handles 1:1 silence vs group @Bot help fallback and 指令 in both chats', () => {
    expect(parseBotCommand('隨便聊個天', 'direct')).toEqual({ kind: 'ignore' })
    expect(parseBotCommand('', 'direct')).toEqual({ kind: 'ignore' })
    expect(parseBotCommand('', 'group')).toEqual({ kind: 'help' })
    expect(parseBotCommand('隨便聊個天', 'group')).toEqual({ kind: 'unknown' })
    expect(parseBotCommand('指令', 'direct')).toEqual({ kind: 'help' })
    expect(parseBotCommand('指令', 'group')).toEqual({ kind: 'help' })
    expect(parseBotCommand('幫助', 'direct')).toEqual({ kind: 'help' })
    expect(parseBotCommand('/me', 'direct')).toEqual({ kind: 'me' })
  })

  it('parses 註冊 command with optional handle', () => {
    expect(parseBotCommand('註冊', 'direct')).toEqual({ kind: 'register', handle: null })
    expect(parseBotCommand('註冊 alice', 'direct')).toEqual({ kind: 'register', handle: 'alice' })
    expect(parseBotCommand('註冊 @alice', 'direct')).toEqual({
      kind: 'register',
      handle: '@alice',
    })
    expect(parseBotCommand('register bob', 'direct')).toEqual({ kind: 'register', handle: 'bob' })
    expect(parseBotCommand('註冊 a b', 'direct').kind).toBe('usage')
  })

  it('parses all 5 group resource binding and unbinding slots', () => {
    expect(parseBotCommand('綁定', 'group')).toEqual({ kind: 'groupBinding' })
    expect(parseBotCommand('綁定 acme/app', 'group')).toEqual({
      kind: 'bindSlot',
      slot: 'repository',
      owner: 'acme',
      repo: 'app',
    })
    expect(parseBotCommand('綁定 acme#1', 'group')).toEqual({
      kind: 'bindSlot',
      slot: 'project',
      owner: 'acme',
      number: 1,
    })
    expect(parseBotCommand('綁定 orgs/acme', 'group')).toEqual({
      kind: 'bindSlot',
      slot: 'organization',
      org: 'acme',
    })
    expect(parseBotCommand('綁定 orgs/acme/teams/backend', 'group')).toEqual({
      kind: 'bindSlot',
      slot: 'team',
      teamKind: 'org',
      scope: 'acme',
      team: 'backend',
    })
    expect(parseBotCommand('綁定 enterprises/corp', 'group')).toEqual({
      kind: 'bindSlot',
      slot: 'enterprise',
      enterprise: 'corp',
    })
    expect(parseBotCommand('綁定 enterprises/corp/teams/sec', 'group')).toEqual({
      kind: 'bindSlot',
      slot: 'team',
      teamKind: 'enterprise',
      scope: 'corp',
      team: 'sec',
    })
    expect(parseBotCommand('解除綁定', 'group')).toEqual({ kind: 'unbindSlot', slot: 'all' })
    expect(parseBotCommand('解除綁定 project', 'group')).toEqual({
      kind: 'unbindSlot',
      slot: 'project',
    })
    expect(parseBotCommand('解除綁定 團隊', 'group')).toEqual({
      kind: 'unbindSlot',
      slot: 'team',
    })
    expect(parseBotCommand('綁定 bad', 'group').kind).toBe('usage')
  })

  it('parses issue, discussion, project shorthand, and attendance commands', () => {
    expect(parseBotCommand('acme/app#42', 'direct')).toEqual({
      kind: 'viewIssue',
      owner: 'acme',
      repo: 'app',
      number: 42,
    })
    expect(parseBotCommand('#7', 'group')).toEqual({
      kind: 'viewIssue',
      owner: null,
      repo: null,
      number: 7,
    })
    expect(parseBotCommand('開單 acme/app 登入失敗\n重現步驟 1', 'direct')).toEqual({
      kind: 'createIssue',
      owner: 'acme',
      repo: 'app',
      title: '登入失敗',
      body: '重現步驟 1',
    })
    expect(parseBotCommand('討論清單 acme/app', 'direct')).toEqual({
      kind: 'listDiscussions',
      owner: 'acme',
      repo: 'app',
    })
    expect(parseBotCommand('討論 acme/app#3', 'direct')).toEqual({
      kind: 'viewDiscussion',
      owner: 'acme',
      repo: 'app',
      number: 3,
    })
    expect(parseBotCommand('發起討論 新架構討論\n請大家回饋', 'group')).toEqual({
      kind: 'createDiscussion',
      owner: null,
      repo: null,
      title: '新架構討論',
      body: '請大家回饋',
    })
    expect(parseBotCommand('回覆 #3 同意方向', 'group')).toEqual({
      kind: 'commentDiscussion',
      owner: null,
      repo: null,
      number: 3,
      body: '同意方向',
    })
    expect(parseBotCommand('專案 acme#1 加入 acme/app#12', 'direct')).toEqual({
      kind: 'projectAddIssue',
      projectOwner: 'acme',
      projectNumber: 1,
      issueOwner: 'acme',
      issueRepo: 'app',
      issueNumber: 12,
    })
    expect(parseBotCommand('專案 加入 acme/api#8', 'group')).toEqual({
      kind: 'projectAddIssue',
      projectOwner: null,
      projectNumber: null,
      issueOwner: 'acme',
      issueRepo: 'api',
      issueNumber: 8,
    })
    expect(parseBotCommand('專案 草稿 準備上線清單', 'group')).toEqual({
      kind: 'projectAddDraft',
      projectOwner: null,
      projectNumber: null,
      title: '準備上線清單',
    })
    expect(parseBotCommand('目前狀態 acme', 'direct')).toEqual({
      kind: 'attendance',
      action: 'status',
      org: 'acme',
    })
    expect(parseBotCommand('簽到', 'direct')).toEqual({ kind: 'attendanceGps' })
  })
})

describe('Bot 1:1 vs group confidentiality guardrails', () => {
  const base = {
    provider: 'line' as const,
    issuer: 'channel-1',
    chatId: 'Cgroup1',
    messageId: 'msg-1',
  }

  it('responds to 指令 in both 1:1 and group chats', async () => {
    const directHelp = await executeBotMessage({
      ...base,
      subject: 'Ualice',
      chatType: 'direct',
      text: '指令',
    })
    const groupHelp = await executeBotMessage({
      ...base,
      subject: 'Ualice',
      chatType: 'group',
      text: '指令',
    })
    expect(directHelp).toBe(botHelpText('direct'))
    expect(directHelp).toContain('註冊')
    expect(directHelp).toContain('討論')
    expect(groupHelp).toBe(botHelpText('group'))
    expect(groupHelp).toContain('enterprises/')
  })

  it('blocks 註冊, personal status and attendance commands in group chats', async () => {
    expect(
      await executeBotMessage({ ...base, subject: 'Ualice', chatType: 'group', text: '註冊' }),
    ).toBe('帳號註冊請於 1:1 聊天室私訊「註冊」完成。')
    expect(
      await executeBotMessage({ ...base, subject: 'Ualice', chatType: 'group', text: '/me' }),
    ).toBe('個人狀態與出勤指令請於 1:1 聊天室使用。')
    expect(
      await executeBotMessage({ ...base, subject: 'Ualice', chatType: 'group', text: '出勤 acme' }),
    ).toBe('個人狀態與出勤指令請於 1:1 聊天室使用。')
    expect(
      await executeBotMessage({ ...base, subject: 'Ualice', chatType: 'group', text: '簽到' }),
    ).toBe('個人狀態與出勤指令請於 1:1 聊天室使用。')
  })

  it('restricts group binding commands to group chats and handles missing sender identity', async () => {
    expect(
      await executeBotMessage({
        ...base,
        subject: 'Ualice',
        chatType: 'direct',
        text: '綁定 acme/app',
      }),
    ).toContain('群組聊天室')
    expect(
      await executeBotMessage({
        ...base,
        subject: null,
        chatType: 'group',
        text: '開單 修正問題',
      }),
    ).toContain('1:1 聊天室完成帳號綁定')
    expect(
      await executeBotMessage({
        ...base,
        subject: 'Ualice',
        chatType: 'group',
        text: '',
      }),
    ).toBe(botHelpText('group'))
  })
})
