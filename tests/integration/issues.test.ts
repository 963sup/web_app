import { expect, test } from 'vitest'
import { clearBotGroup, executeBotMessage } from '../../src/interfaces/messaging/bot.server'
import { workspace } from '../../src/interfaces/web/workspace.server'
import { exchange } from '../../src/interfaces/web/identity.server'
import { manage } from '../../src/interfaces/web/governance.server'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('Web, LINE and Telegram share repository authorization, replay isolation and project redaction', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.WEB_APP_FIREBASE_PROJECT).toBe('demo-web-app')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:18080')
  const db = connectFirebase('demo-web-app').firestore
  const register = () =>
    exchange(
      'register',
      {
        provider: 'firebase',
        issuer: 'demo',
        subject: crypto.randomUUID(),
        proof: crypto.randomUUID(),
      },
      null,
    )
  const a = await register(),
    b = await register()
  const owner = a.userId,
    repo = 'roadmap'
  const admin = async (action: string, level = 'read') =>
    manage(a.token, {
      op: 'repository',
      ...(['grant', 'team', 'enterpriseTeam', 'unenterprise', 'unteam', 'revoke'].includes(action)
        ? await (async () => {
            const v = (await manage(a.token, {
              op: 'repository',
              action: 'view',
              kind: 'personal',
              ownerId: owner,
              name: repo,
            })) as { repositoryId: string; revision: number }
            return { repositoryId: v.repositoryId, revision: v.revision }
          })()
        : {}),
      kind: 'personal',
      ownerId: owner,
      name: repo,
      action,
      description: 'Ready',
      target: b.userId,
      level,
    })
  const call = (op: string, action: string, args: Record<string, unknown> = {}, token = a.token) =>
    workspace(token, { op, action, owner, repo, ...args })
  const group = crypto.randomUUID()
  const ref = owner + '/' + repo
  let repositoryId = ''
  try {
    await admin('create')
    await admin('grant')

    const list = () => call('issue', 'list')
    repositoryId = ((await list()) as { repositoryId: string }).repositoryId
    await expect(call('issue', 'createLabel', { title: 'bug' }, b.token)).rejects.toThrow()
    await expect(call('issue', 'createLabel', { title: 'bad', color: 'red' })).rejects.toThrow(
      'Invalid label color',
    )
    await expect(
      call('issue', 'createLabel', { title: 'bad', description: 'x'.repeat(101) }),
    ).rejects.toThrow('Invalid label description')
    await call('issue', 'createLabel', { title: 'bug', color: 'D73A4A', description: 'Fix me' })
    await expect(list()).resolves.toMatchObject({
      labelCatalog: { bug: { name: 'bug', color: '#d73a4a', description: 'Fix me' } },
      items: [],
    })
    await expect(call('issue', 'createLabel', { title: 'BUG' })).rejects.toThrow()
    await call('milestone', 'create', { title: 'Alpha' })
    await call('milestone', 'edit', {
      number: 1,
      title: 'Release',
      description: 'Ship',
      dueOn: '2027-05-01',
    })
    await call('issue', 'create', { title: 'Fix', labels: 'bug', milestoneNumber: 1 })
    await expect(call('milestone', 'delete', { number: 1 })).rejects.toThrow()
    await expect(call('milestone', 'list')).resolves.toMatchObject({
      milestones: [
        {
          title: 'Release',
          description: 'Ship',
          openIssues: 1,
          canDelete: false,
          nextState: 'closed',
        },
      ],
    })
    const before = (await list()) as { items: Array<{ updatedAt: number }> }
    await call('issue', 'editLabel', {
      labels: 'bug',
      title: 'bug',
      color: '#ffee00',
      description: 'Needs review',
    })
    await expect(list()).resolves.toMatchObject({
      items: [{ updatedAt: before.items[0].updatedAt }],
    })
    await call('issue', 'editLabel', { labels: 'bug', title: 'defect' })
    await expect(list()).resolves.toMatchObject({
      labelCatalog: { defect: { name: 'defect', color: '#ffee00', description: 'Needs review' } },
      items: [{ labels: ['defect'] }],
    })
    await expect(call('issue', 'deleteLabel', { labels: 'defect' }, b.token)).rejects.toThrow()
    await call('issue', 'deleteLabel', { labels: 'defect' })
    await expect(list()).resolves.toMatchObject({ items: [{ labels: [] }] })
    await expect(list()).resolves.toHaveProperty('labelCatalog', {})
    await expect(call('issue', 'edit', { number: 1, labels: 'defect' })).rejects.toThrow(
      'Unknown label',
    )
    await call('milestone', 'create', { title: 'Beta' })
    await call('milestone', 'delete', { number: 2 })
    await expect(call('milestone', 'list')).resolves.toMatchObject({ milestones: [{ number: 1 }] })
    const line = { provider: 'line' as const, issuer: 'demo-line', subject: crypto.randomUUID() }
    const telegram = { provider: 'telegram' as const, issuer: '42', subject: crypto.randomUUID() }
    const linked = await exchange('bind', { ...line, proof: crypto.randomUUID() }, b.token)
    const web = await exchange('bind', { ...telegram, proof: crypto.randomUUID() }, linked.token)
    const send = (
      who: typeof line | typeof telegram,
      text: string,
      messageId: string = crypto.randomUUID(),
      chatType: 'direct' | 'group' = 'direct',
    ) =>
      executeBotMessage({
        ...who,
        text,
        messageId,
        chatType,
        chatId: chatType === 'group' ? group : who.subject,
      })
    const create = '開單 ' + ref + ' Shared'
    await expect(call('issue', 'create', { title: 'Shared' }, web.token)).rejects.toThrow('Denied')
    for (const channel of [line, telegram])
      await expect(send(channel, create)).resolves.toContain('無法執行')
    await admin('grant', 'write')
    await expect(send(line, '綁定 ' + ref, crypto.randomUUID(), 'group')).resolves.toContain(
      '管理員',
    )
    const messageId = crypto.randomUUID()
    const accepted = await send(telegram, create, messageId)
    expect(accepted).toContain(ref + '#2')
    await expect(send(telegram, create, messageId)).resolves.toBe(accepted)
    await expect(
      send({ ...telegram, subject: crypto.randomUUID() }, create, messageId),
    ).resolves.toContain('尚未註冊')
    await expect(send(line, create, messageId)).resolves.toContain(ref + '#3')
    await expect(send(line, create, '')).resolves.toContain('缺少訊息識別碼')
    await expect(call('issue', 'list', {}, web.token)).resolves.toMatchObject({
      items: [{ number: 3, title: 'Shared' }, { number: 2, title: 'Shared' }, { number: 1 }],
    })
    const restricted = await send(line, ref + '#2', crypto.randomUUID(), 'group')
    expect(restricted).toContain('非公開議題')
    expect(restricted).not.toContain('Shared')
    await expect(send(line, '發起討論 ' + ref + ' Topic\nBody')).resolves.toContain('已發起討論')
    await expect(call('discussion', 'view', { number: 1 }, web.token)).resolves.toMatchObject({
      discussion: { title: 'Topic', body: 'Body' },
    })
    const overview = (token: string) => workspace(token, { op: 'repo', owner, repo })
    const live = await db.collection('issues').where('repositoryId', '==', repositoryId).get()
    const open = live.docs.filter((row) => row.get('state') === 'open').length
    await expect(overview(a.token)).resolves.toMatchObject({
      counts: { issues: open, discussions: 1, projects: 0 },
    })
    const guest = await overview(web.token)
    expect(guest).toMatchObject({ counts: { issues: open, discussions: 1 } })
    expect(guest).not.toHaveProperty('counts.projects')
    const personal = b.userId
    const projectView = () =>
      workspace(web.token, { op: 'project', action: 'view', owner: personal, number: 1 })
    await workspace(web.token, {
      op: 'project',
      action: 'create',
      owner: personal,
      title: 'Personal',
    })
    await expect(
      send(line, '綁定 ' + personal + '#1', crypto.randomUUID(), 'group'),
    ).resolves.toContain('已綁定 Project')
    await expect(send(line, '專案 草稿 Draft', crypto.randomUUID(), 'group')).resolves.toContain(
      '已新增草稿',
    )
    await expect(send(telegram, '專案 ' + personal + '#1 加入 ' + ref + '#2')).resolves.toContain(
      '加入專案',
    )
    await expect(projectView()).resolves.toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ kind: 'draft', title: 'Draft' }),
        expect.objectContaining({ kind: 'issue', title: 'Shared', redacted: false }),
      ]),
    })
    await expect(
      send(line, '綁定 ' + owner + '#1', crypto.randomUUID(), 'group'),
    ).resolves.toContain('管理員')
    await admin('revoke')
    await expect(overview(web.token)).rejects.toThrow()
    await expect(projectView()).resolves.toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ kind: 'issue', issueRef: null, redacted: true }),
      ]),
    })
    await expect(call('issue', 'view', { number: 2 }, web.token)).rejects.toThrow('Denied')
    for (const channel of [line, telegram])
      await expect(send(channel, ref + '#2')).resolves.toContain('無法執行')
  } finally {
    await clearBotGroup('line', group)
    for (const row of (await db.collection('botReceipts').get()).docs) {
      if ([ref, b.userId].some((id) => String(row.get('reply')).includes(id)))
        await row.ref.delete()
    }
    for (const row of (await db.collection('projects').where('ownerId', '==', b.userId).get())
      .docs) {
      for (const item of (
        await db.collection('projectItems').where('projectId', '==', row.get('id')).get()
      ).docs)
        await item.ref.delete()
      await row.ref.delete()
    }
    if (repositoryId) {
      await db.collection('issueLabels').doc(repositoryId).delete()
      for (const col of ['issues', 'milestones', 'discussions']) {
        const rows = await db.collection(col).where('repositoryId', '==', repositoryId).get()
        await Promise.all(rows.docs.map((row) => row.ref.delete()))
      }
    }
    for (const col of ['repositories', 'repositoryGrants'])
      for (const d of (
        await db
          .collection(col)
          .where('owner', '==', 'personal:' + owner)
          .get()
      ).docs)
        await d.ref.delete()
    for (const uid of [owner, b.userId]) {
      for (const col of ['sessions', 'identities', 'proofs'])
        for (const d of (await db.collection(col).where('userId', '==', uid).get()).docs)
          await d.ref.delete()
      await db.collection('accounts').doc(uid).delete()
    }
  }
}, 60000)
