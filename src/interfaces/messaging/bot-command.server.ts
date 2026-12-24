type ChatType = 'direct' | 'group'

type RepoRef = { owner: string; repo: string }
type NumberedRef = { owner: string | null; repo: string | null; number: number }
type ProjectRef = { owner: string; number: number }
type SlotKind = 'enterprise' | 'organization' | 'team' | 'project' | 'repository'

const slugPattern = '[a-zA-Z0-9][a-zA-Z0-9-]{0,38}'
const ownerPattern = '@?' + slugPattern
const repoPattern = '[-a-zA-Z0-9_.]{1,100}'
const repoRegex = new RegExp('^(' + ownerPattern + ')/(' + repoPattern + ')$')
const fullNumberedRegex = new RegExp(
  '^(' + ownerPattern + ')/(' + repoPattern + ')#([1-9]\\d{0,9})$',
)
const shortNumberedRegex = /^#([1-9]\d{0,9})$/
const projectRegex = new RegExp('^(' + ownerPattern + ')#([1-9]\\d{0,9})$')
const orgPathRegex = new RegExp('^/?orgs/(' + slugPattern + ')$', 'i')
const orgTeamPathRegex = new RegExp(
  '^/?orgs/(' + slugPattern + ')/teams/(' + slugPattern + ')$',
  'i',
)
const entPathRegex = new RegExp('^/?enterprises/(' + slugPattern + ')$', 'i')
const entTeamPathRegex = new RegExp(
  '^/?enterprises/(' + slugPattern + ')/teams/(' + slugPattern + ')$',
  'i',
)

const attendanceVerbs = new Map([
  ['目前狀態', 'status'],
  ['出勤', 'history'],
  ['休息', 'pause'],
  ['結束休息', 'resume'],
  ['取消移動', 'abort'],
])

const attendanceGpsVerbs = new Set(['簽到', '簽退', '移動', '抵達'])

const unbindAliases = new Map<string, SlotKind | 'all'>([
  ['all', 'all'],
  ['全部', 'all'],
  ['repo', 'repository'],
  ['repository', 'repository'],
  ['儲存庫', 'repository'],
  ['project', 'project'],
  ['proj', 'project'],
  ['專案', 'project'],
  ['team', 'team'],
  ['團隊', 'team'],
  ['org', 'organization'],
  ['organization', 'organization'],
  ['組織', 'organization'],
  ['enterprise', 'enterprise'],
  ['ent', 'enterprise'],
  ['企業', 'enterprise'],
])

function parseRepoRef(token: string): RepoRef | null {
  const match = repoRegex.exec(token)
  if (!match) return null
  const [, owner, repo] = match
  if (repo === '.' || repo === '..') return null
  return { owner, repo }
}

function parseNumberedRef(token: string): NumberedRef | null {
  const short = shortNumberedRegex.exec(token)
  if (short) {
    const num = Number(short[1])
    if (!Number.isSafeInteger(num)) return null
    return { owner: null, repo: null, number: num }
  }
  const full = fullNumberedRegex.exec(token)
  if (!full) return null
  const [, owner, repo, rawNum] = full
  if (repo === '.' || repo === '..') return null
  const num = Number(rawNum)
  if (!Number.isSafeInteger(num)) return null
  return { owner, repo, number: num }
}

function parseProjectRef(token: string): ProjectRef | null {
  const match = projectRegex.exec(token)
  if (!match) return null
  const num = Number(match[2])
  if (!Number.isSafeInteger(num)) return null
  return { owner: match[1], number: num }
}

function parseBindTarget(token: string) {
  const clean = token.trim()
  const orgTeam = orgTeamPathRegex.exec(clean)
  if (orgTeam) {
    return {
      kind: 'bindSlot',
      slot: 'team',
      teamKind: 'org',
      scope: orgTeam[1],
      team: orgTeam[2],
    } as const
  }
  const entTeam = entTeamPathRegex.exec(clean)
  if (entTeam) {
    return {
      kind: 'bindSlot',
      slot: 'team',
      teamKind: 'enterprise',
      scope: entTeam[1],
      team: entTeam[2],
    } as const
  }
  const ent = entPathRegex.exec(clean)
  if (ent) {
    return { kind: 'bindSlot', slot: 'enterprise', enterprise: ent[1] } as const
  }
  const org = orgPathRegex.exec(clean)
  if (org) {
    return { kind: 'bindSlot', slot: 'organization', org: org[1] } as const
  }
  const proj = parseProjectRef(clean)
  if (proj) {
    return { kind: 'bindSlot', slot: 'project', owner: proj.owner, number: proj.number } as const
  }
  const repo = parseRepoRef(clean)
  if (repo) {
    return { kind: 'bindSlot', slot: 'repository', owner: repo.owner, repo: repo.repo } as const
  }
  return null
}

function afterNthToken(line: string, count: number) {
  let rest = line.trimStart()
  for (let i = 0; i < count; i++) {
    const space = /[ \t]+/.exec(rest)
    if (!space) return ''
    rest = rest.slice(space.index + space[0].length)
  }
  return rest.trim()
}

export function parseBotCommand(rawText: string, chatType: ChatType) {
  const text = rawText.replace(/\r\n?/g, '\n').trim()
  if (!text) {
    return chatType === 'group' ? ({ kind: 'help' } as const) : ({ kind: 'ignore' } as const)
  }

  const newline = text.indexOf('\n')
  const firstLine = (newline === -1 ? text : text.slice(0, newline)).trim()
  const restLines = newline === -1 ? '' : text.slice(newline + 1).trim()
  const tokens = firstLine.split(/[ \t]+/).filter(Boolean)
  const head = tokens[0] ?? ''
  const headLower = head.toLowerCase()

  if (['help', '/help', '?', '？', '幫助', '說明', '指令'].includes(headLower)) {
    return { kind: 'help' } as const
  }

  if (['註冊', 'register', '/register'].includes(headLower)) {
    if (tokens.length === 1 && !restLines) return { kind: 'register', handle: null } as const
    if (tokens.length === 2 && !restLines) {
      return { kind: 'register', handle: tokens[1] ?? null } as const
    }
    return {
      kind: 'usage',
      hint: '格式：註冊（或：註冊 你的代號，例如 註冊 alice）',
    } as const
  }

  if (['/me', 'me', '我的帳號'].includes(headLower) && tokens.length === 1 && !restLines) {
    return { kind: 'me' } as const
  }

  if (attendanceGpsVerbs.has(head)) {
    return { kind: 'attendanceGps' } as const
  }

  const attendanceAction = attendanceVerbs.get(head)
  if (attendanceAction) {
    return {
      kind: 'attendance',
      action: attendanceAction,
      org: tokens[1] ?? '',
    } as const
  }

  if (['綁定', 'bind', '/bind'].includes(headLower)) {
    if (tokens.length === 1) return { kind: 'groupBinding' } as const
    const target = parseBindTarget(tokens[1] ?? '')
    if (!target) {
      return {
        kind: 'usage',
        hint: '格式：綁定 owner/repo｜owner#專案編號｜orgs/組織｜orgs/組織/teams/團隊｜enterprises/企業｜enterprises/企業/teams/團隊',
      } as const
    }
    return target
  }

  if (['解除綁定', 'unbind', '/unbind'].includes(headLower)) {
    if (tokens.length === 1) return { kind: 'unbindSlot', slot: 'all' } as const
    const slot = unbindAliases.get((tokens[1] ?? '').toLowerCase())
    if (!slot) {
      return {
        kind: 'usage',
        hint: '格式：解除綁定 [repo|project|team|org|enterprise|全部]',
      } as const
    }
    return { kind: 'unbindSlot', slot } as const
  }

  return (
    parseIssueCommand(firstLine, restLines, tokens, headLower) ??
    parseDiscussionCommand(firstLine, restLines, tokens, headLower) ??
    parseProjectCommand(firstLine, restLines, tokens, headLower) ??
    (chatType === 'group' ? ({ kind: 'unknown' } as const) : ({ kind: 'ignore' } as const))
  )
}

function parseIssueCommand(
  firstLine: string,
  restLines: string,
  tokens: Array<string>,
  headLower: string,
) {
  if (tokens.length === 1 && !restLines) {
    const directIssue = parseNumberedRef(firstLine)
    if (directIssue) {
      return {
        kind: 'viewIssue',
        owner: directIssue.owner,
        repo: directIssue.repo,
        number: directIssue.number,
      } as const
    }
  }

  if (['issues', '/issues', '議題'].includes(headLower)) {
    if (tokens.length === 1) return { kind: 'listIssues', owner: null, repo: null } as const
    const ref = parseRepoRef(tokens[1] ?? '')
    if (!ref) {
      return {
        kind: 'usage',
        hint: '格式：issues owner/repo（群組綁定儲存庫後可直接輸入 issues）',
      } as const
    }
    return { kind: 'listIssues', owner: ref.owner, repo: ref.repo } as const
  }

  if (['issue', '/issue', '開單'].includes(headLower)) {
    const secondRef = tokens[1] ? parseRepoRef(tokens[1]) : null
    const title = secondRef ? afterNthToken(firstLine, 2) : afterNthToken(firstLine, 1)
    if (!title) {
      return {
        kind: 'usage',
        hint: '格式：開單 owner/repo 標題（換行可附內容；群組綁定儲存庫後可直接：開單 標題）',
      } as const
    }
    return {
      kind: 'createIssue',
      owner: secondRef ? secondRef.owner : null,
      repo: secondRef ? secondRef.repo : null,
      title,
      body: restLines,
    } as const
  }

  if (['comment', '/comment', '留言'].includes(headLower)) {
    const ref = parseNumberedRef(tokens[1] ?? '')
    if (!ref) {
      return {
        kind: 'usage',
        hint: '格式：留言 owner/repo#編號 內容（群組綁定儲存庫後可直接：留言 #編號 內容）',
      } as const
    }
    const inlineBody = afterNthToken(firstLine, 2)
    const body = [inlineBody, restLines].filter(Boolean).join('\n').trim()
    if (!body) {
      return { kind: 'usage', hint: '請輸入留言內容，例如：留言 #1 已處理' } as const
    }
    return {
      kind: 'commentIssue',
      owner: ref.owner,
      repo: ref.repo,
      number: ref.number,
      body,
    } as const
  }

  if (['close', '/close', '結案', '關閉'].includes(headLower)) {
    const ref = parseNumberedRef(tokens[1] ?? '')
    if (!ref) {
      return {
        kind: 'usage',
        hint: '格式：結案 owner/repo#編號（群組綁定儲存庫後可直接：結案 #編號）',
      } as const
    }
    const reason = tokens[2] === 'not_planned' ? ('not_planned' as const) : ('completed' as const)
    return {
      kind: 'closeIssue',
      owner: ref.owner,
      repo: ref.repo,
      number: ref.number,
      reason,
    } as const
  }

  if (['reopen', '/reopen', '重開'].includes(headLower)) {
    const ref = parseNumberedRef(tokens[1] ?? '')
    if (!ref) {
      return {
        kind: 'usage',
        hint: '格式：重開 owner/repo#編號（群組綁定儲存庫後可直接：重開 #編號）',
      } as const
    }
    return {
      kind: 'reopenIssue',
      owner: ref.owner,
      repo: ref.repo,
      number: ref.number,
    } as const
  }

  return undefined
}

function parseDiscussionCommand(
  firstLine: string,
  restLines: string,
  tokens: Array<string>,
  headLower: string,
) {
  if (['discussions', '/discussions', '討論清單'].includes(headLower)) {
    if (tokens.length === 1) return { kind: 'listDiscussions', owner: null, repo: null } as const
    const ref = parseRepoRef(tokens[1] ?? '')
    if (!ref) {
      return {
        kind: 'usage',
        hint: '格式：討論清單 owner/repo（群組綁定儲存庫後可直接輸入 討論清單）',
      } as const
    }
    return { kind: 'listDiscussions', owner: ref.owner, repo: ref.repo } as const
  }

  if (['討論', 'discussion', '/discussion'].includes(headLower)) {
    if (tokens.length === 1 && !restLines) {
      return { kind: 'listDiscussions', owner: null, repo: null } as const
    }
    if (tokens.length === 2 && !restLines) {
      const ref = parseNumberedRef(tokens[1] ?? '')
      if (ref) {
        return {
          kind: 'viewDiscussion',
          owner: ref.owner,
          repo: ref.repo,
          number: ref.number,
        } as const
      }
      const repoRef = parseRepoRef(tokens[1] ?? '')
      if (repoRef) {
        return { kind: 'listDiscussions', owner: repoRef.owner, repo: repoRef.repo } as const
      }
    }
    const secondRef = tokens[1] ? parseRepoRef(tokens[1]) : null
    const title = secondRef ? afterNthToken(firstLine, 2) : afterNthToken(firstLine, 1)
    if (!title) {
      return {
        kind: 'usage',
        hint: '格式：討論 owner/repo 標題｜討論 owner/repo#編號｜討論清單 owner/repo',
      } as const
    }
    return {
      kind: 'createDiscussion',
      owner: secondRef ? secondRef.owner : null,
      repo: secondRef ? secondRef.repo : null,
      title,
      body: restLines,
    } as const
  }

  if (['發起討論'].includes(headLower)) {
    const secondRef = tokens[1] ? parseRepoRef(tokens[1]) : null
    const title = secondRef ? afterNthToken(firstLine, 2) : afterNthToken(firstLine, 1)
    if (!title) {
      return {
        kind: 'usage',
        hint: '格式：發起討論 owner/repo 標題（群組綁定儲存庫後可直接：發起討論 標題）',
      } as const
    }
    return {
      kind: 'createDiscussion',
      owner: secondRef ? secondRef.owner : null,
      repo: secondRef ? secondRef.repo : null,
      title,
      body: restLines,
    } as const
  }

  if (['回覆', 'reply', '/reply'].includes(headLower)) {
    const ref = parseNumberedRef(tokens[1] ?? '')
    if (!ref) {
      return {
        kind: 'usage',
        hint: '格式：回覆 owner/repo#編號 內容（群組綁定儲存庫後可直接：回覆 #編號 內容）',
      } as const
    }
    const inlineBody = afterNthToken(firstLine, 2)
    const body = [inlineBody, restLines].filter(Boolean).join('\n').trim()
    if (!body) {
      return { kind: 'usage', hint: '請輸入回覆內容，例如：回覆 #1 同意此方案' } as const
    }
    return {
      kind: 'commentDiscussion',
      owner: ref.owner,
      repo: ref.repo,
      number: ref.number,
      body,
    } as const
  }

  return undefined
}

function parseProjectCommand(
  firstLine: string,
  restLines: string,
  tokens: Array<string>,
  headLower: string,
) {
  if (['proj', 'project', '/proj', '專案'].includes(headLower)) {
    const explicitProj = parseProjectRef(tokens[1] ?? '')
    const subIdx = explicitProj ? 2 : 1
    const sub = (tokens[subIdx] ?? '').toLowerCase()
    if (['add', '加入'].includes(sub)) {
      const issueRef = parseNumberedRef(tokens[subIdx + 1] ?? '')
      if (!issueRef) {
        return {
          kind: 'usage',
          hint: '格式：專案 [owner#編號] 加入 owner/repo#編號（群組綁定專案/儲存庫後可省略前綴）',
        } as const
      }
      return {
        kind: 'projectAddIssue',
        projectOwner: explicitProj ? explicitProj.owner : null,
        projectNumber: explicitProj ? explicitProj.number : null,
        issueOwner: issueRef.owner,
        issueRepo: issueRef.repo,
        issueNumber: issueRef.number,
      } as const
    }
    if (['draft', '草稿'].includes(sub)) {
      const title = afterNthToken(firstLine, subIdx + 1)
      if (!title) {
        return {
          kind: 'usage',
          hint: '格式：專案 [owner#編號] 草稿 標題（群組綁定專案後可省略 owner#編號）',
        } as const
      }
      return {
        kind: 'projectAddDraft',
        projectOwner: explicitProj ? explicitProj.owner : null,
        projectNumber: explicitProj ? explicitProj.number : null,
        title,
      } as const
    }
    return {
      kind: 'usage',
      hint: '格式：專案 [owner#編號] 加入 owner/repo#編號｜專案 [owner#編號] 草稿 標題',
    } as const
  }

  return undefined
}

export function botHelpText(chatType: ChatType) {
  if (chatType === 'group') {
    return [
      '群組指令（需先 @Bot，權限依發言者個人帳號驗證）：',
      '• 指令（查看此指令列表）',
      '• 綁定 owner/repo｜owner#P｜orgs/組織｜orgs/組織/teams/團隊｜enterprises/企業｜enterprises/企業/teams/團隊',
      '• 綁定（查看已綁定槽位）｜解除綁定 [repo|project|team|org|enterprise|全部]',
      '• 議題：開單 [owner/repo] 標題｜留言 / 結案 / 重開 #編號',
      '• 討論：發起討論 [owner/repo] 標題｜回覆 #編號 內容',
      '• 專案：專案 [owner#P] 加入 owner/repo#編號｜專案 [owner#P] 草稿 標題',
      '• 註冊、個人狀態與非公開詳情請於 1:1 聊天室操作。',
    ].join('\n')
  }
  return [
    '可用指令（輸入「指令」可隨時查看）：',
    '• 註冊 [你的代號]（建立帳號或設定 @handle）｜/me',
    '• 議題：owner/repo#編號｜issues owner/repo｜開單 owner/repo 標題｜留言 / 結案 / 重開 owner/repo#編號',
    '• 討論：討論清單 owner/repo｜討論 owner/repo#編號｜發起討論 owner/repo 標題｜回覆 owner/repo#編號 內容',
    '• 專案：專案 owner#編號 加入 owner/repo#編號｜專案 owner#編號 草稿 標題',
    '• 出勤：目前狀態 / 出勤 / 休息 / 結束休息 / 取消移動 <組織>',
  ].join('\n')
}
