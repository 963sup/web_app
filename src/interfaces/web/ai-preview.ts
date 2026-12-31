import { callWorkspace } from './workspace-api'

export type Task = 'inbox' | 'issues' | 'tasks' | 'risk' | 'approval' | 'search'
export async function prepare(task: Task, query: string) {
  const q = query.trim()
  const work = (kind: 'issues' | 'discussions') =>
    callWorkspace({
      op: 'myWork',
      kind,
      state: 'open',
      scope: 'all',
      search: q,
      limit: 6,
    })
  switch (task) {
    case 'inbox': {
      const data = await callWorkspace({
        op: 'notification',
        action: 'list',
        unreadOnly: true,
        limit: 6,
      })
      return [
        '未讀共 ' + data.unreadCount + ' 則，最近 ' + data.items.length + ' 則',
        ...data.items.map((x) => x.reason + ' · ' + x.title.slice(0, 75)),
        '依急迫程度摘要，標出需本人回覆的事項。',
      ]
    }
    case 'issues': {
      const data = await work('issues')
      if (data.kind !== 'issues') throw Error('Projection')
      return [
        '未結議題（最多六筆）',
        ...data.items.map(
          (x) =>
            (x.assigneeLabels.length ? '已指派' : '待分派') +
            ' · ' +
            x.repo +
            ' #' +
            x.number +
            ' ' +
            x.title.slice(0, 64),
        ),
        '按依賴與優先順序整理，不推測負責人。',
      ]
    }
    case 'tasks': {
      if (!q) throw Error('Missing goal')
      return [
        '目標：' + q,
        '1. 確認完成條件與限制。',
        '2. 實作最小可驗證成果。',
        '3. 驗證結果並記錄例外。',
        '依目標細分可執行任務，列出依賴與驗收條件。',
      ]
    }
    case 'risk': {
      const match = /^([a-z0-9-]+)#([1-9]\d*)$/i.exec(q)
      if (!match) throw Error('Missing project')
      const board = await callWorkspace({
        op: 'project',
        action: 'view',
        owner: match[1],
        number: match[2],
      })
      const { risk } = board
      return [
        board.project.title.slice(0, 80),
        '可見項目 ' +
          risk.visible +
          '，未完成 ' +
          risk.open +
          '，議題與看板狀態不符 ' +
          risk.conflicts,
        ...(risk.closedWithOpen ? ['風險：專案已關閉但仍有未完成項目。'] : []),
        ...risk.samples.map((x) => x.status + ' · ' + x.title.slice(0, 65)),
        '依可見資料提出風險及緩解建議，勿臆測期限。',
      ]
    }
    case 'approval': {
      if (!q) throw Error('Missing enterprise')
      const data = await callWorkspace({
        op: 'enterprise',
        action: 'details',
        enterprise: q,
      })
      if (!data.admin) throw Error('Denied')
      const pending = data.links.filter((x) => x.canApprove)
      return [
        '待核准的組織歸屬 ' + pending.length + ' 筆',
        ...pending.slice(0, 6).map((x) => x.org),
        '核對申請來源、授權範圍與政策衝突。僅提供檢核清單，由管理員決定。',
      ]
    }
    case 'search': {
      if (!q) throw Error('Missing query')
      const [issues, discussions, home] = await Promise.all([
        work('issues'),
        work('discussions'),
        callWorkspace({ op: 'home' }),
      ])
      const resources = [...home.personalRepos, ...home.sharedRepos]
        .map((x) => x.name)
        .concat(
          home.personalProjects.map((x) => x.title),
          home.enterprises,
          home.organizations.map((x) => x.org),
        )
        .filter((x) => x.toLowerCase().includes(q.toLowerCase()))
      return [
        '查詢：' + q,
        ...resources.slice(0, 3).map((x) => '資源 · ' + x.slice(0, 50)),
        ...[...issues.items.slice(0, 3), ...discussions.items.slice(0, 3)].map(
          (x) => x.repo + ' #' + x.number + ' ' + x.title.slice(0, 52),
        ),
        '整理相關性，列出需進一步確認的資料。',
      ]
    }
  }
}
