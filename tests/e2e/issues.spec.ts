import { expect, test } from '@playwright/test'

test('issue creation is progressive and reuses existing labels', async ({ page }) => {
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation.op === 'issue' && operation.action === 'list')
      return route.fulfill({
        json: {
          repositoryId: 'repo',
          labelCatalog: { bug: { name: 'bug', color: '#000000', description: 'Fix me' } },
          canManageLabels: true,
          canWrite: true,
          canTriage: true,
          items: [
            {
              id: 'issue-1',
              number: 1,
              title: 'Existing issue',
              state: 'open',
              labels: ['bug'],
              authorLabel: 'demo',
              assigneeEntries: [{ id: 'u', label: 'Mina' }],
              commentCount: 2,
              updatedAt: 12,
              milestoneNumber: null,
              milestoneTitle: null,
              createdAt: 1,
            },
          ],
        },
      })
    if (operation.op === 'issue' && operation.action === 'create') {
      expect(operation.labels).toBe('bug')
      expect(operation.title).toBe('New issue')
      return route.fulfill({ json: { number: 2 } })
    }
    return route.fulfill({ json: { canWrite: true, canTriage: true, milestones: [] } })
  })
  await page.goto('/studio/plan/issues')
  await page.getByLabel('指派篩選').selectOption('Mina')
  await page.getByRole('button', { name: '搜尋議題' }).click()
  await page.getByRole('searchbox', { name: '搜尋議題' }).fill('Existing')
  await expect(page).toHaveURL(/q=Existing/)
  await page.reload()
  await expect(page.getByLabel('指派篩選')).toHaveValue('Mina')
  await expect(page.getByRole('searchbox', { name: '搜尋議題' })).toHaveValue('Existing')
  await expect(page.getByRole('link', { name: /Existing issue/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Existing issue/ })).toContainText(
    '留言 2 · 指派 Mina',
  )
  await expect(page.getByTitle('Fix me')).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await expect(page.getByTitle('Fix me')).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(page.getByPlaceholder(/新增議題標題/)).toHaveCount(0)
  await page.getByRole('button', { name: '新增議題', exact: true }).click()
  await page.getByPlaceholder(/新增議題標題/).fill('New issue')
  await page.getByRole('button', { name: 'bug', exact: true }).click()
  await page.getByRole('button', { name: '建立議題', exact: true }).click()
  await expect(page.getByPlaceholder(/新增議題標題/)).toHaveCount(0)
})

test('focused inbox opens the issue, replies and returns to the same filter', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  const reactions = [
    { kind: 'thumbsUp', count: 0, active: false },
    { kind: 'heart', count: 1, active: false },
  ]
  let unread = true,
    reply = '',
    denied = true
  const issue = {
    id: 'i',
    number: 4,
    title: 'Fix release',
    body: 'Details',
    state: 'open',
    labels: ['bug'],
    assignees: [],
    assigneeEntries: [],
    author: 'dev',
    authorLabel: 'dev',
    createdAt: 1,
    milestoneNumber: null,
  }
  await page.route('**/api/identity', (route) => {
    const { action, operation: o } = route.request().postDataJSON()
    const send = (json: unknown) => route.fulfill({ json })
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (o?.op === 'pins') return send({ pins: [] })
    if (o?.op === 'notification') {
      if (o.action === 'markRead' && o.id === 'n' && o.expectedEvent === 'current') {
        unread = false
        return send({ unread })
      }
      if (o.action === 'list')
        return send({
          unreadCount: Number(unread),
          items: [
            {
              id: 'n',
              sourceEventId: 'current',
              threadKind: 'issue',
              threadNumber: 4,
              ownerHandle: 'dev',
              repoName: 'studio',
              title: issue.title,
              reason: 'mention',
              unread,
              done: false,
              saved: false,
            },
          ],
        })
    }
    if (o?.op === 'issue' && o.action === 'react') {
      const vote = reactions.find((v) => v.kind === o.reaction)
      if (!vote) return route.abort()
      if (vote.active !== o.active) vote.count += o.active ? 1 : -1
      vote.active = o.active
      return send({})
    }
    if (o?.op === 'issue' && o.action === 'comment') {
      reply = o.body
      return send({})
    }
    if (o?.op === 'issue' && o.action === 'view' && denied)
      return route.fulfill({ status: 403, json: { error: 'Denied' } })
    if (o?.op === 'issue' && o.action === 'view')
      return send({
        issue,
        reactions,
        canComment: true,
        canWrite: false,
        milestone: null,
        comments: reply
          ? [{ id: 'c', author: 'demo', authorLabel: 'demo', body: reply, createdAt: 2 }]
          : [],
      })
    if (o?.op === 'issue' && o.action === 'list')
      return send({
        repositoryId: 'repo',
        labelCatalog: { bug: { name: 'bug', color: '#ffffff', description: 'Fix me' } },
        canManageLabels: false,
        canWrite: false,
        items: [{ ...issue, commentCount: reply ? 1 : 0, updatedAt: 2, milestoneTitle: null }],
      })
    if (o?.op === 'issueRelation')
      return send({ canWrite: false, parent: null, blockedBy: [], blocking: [], subIssues: [] })
    return send({ items: [], milestones: [] })
  })
  await page.goto('/notifications?filter=focused&term=release')
  await page.getByRole('link', { name: issue.title }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('button', { name: '未讀 1' })).toBeVisible()
  denied = false
  await page.getByRole('link', { name: issue.title }).click()
  await expect(page.getByTitle('Fix me')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(page.getByTitle('Fix me')).toHaveCSS('color', 'rgb(0, 0, 0)')
  const vote = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(vote('讚 0')).toHaveCount(0)
  await page.setViewportSize({ width: 1280, height: 800 })
  await vote('讚 0').click()
  await expect(vote('讚 1')).toHaveAttribute('aria-pressed', 'true')
  await vote('愛心 1').click()
  await expect(vote('愛心 2')).toHaveAttribute('aria-pressed', 'true')
  await vote('讚 1').click()
  await expect(vote('讚 0')).toHaveAttribute('aria-pressed', 'false')
  await page.setViewportSize({ width: 360, height: 800 })
  await expect(vote('愛心 2')).toHaveCount(0)
  await page.getByPlaceholder(/新增留言/).fill('Ready for review')
  await page.getByRole('button', { name: '送出留言' }).click()
  await expect(page.getByText('Ready for review', { exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('button', { name: '焦點' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('searchbox')).toHaveValue('release')
  await expect(page.getByRole('button', { name: '標為未讀' })).toBeVisible()
  await expect(page.getByRole('button', { name: '未讀 0' })).toBeVisible()
  await page.getByRole('link', { name: issue.title }).click()
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(vote('愛心 2')).toHaveAttribute('aria-pressed', 'true')
  await page.setViewportSize({ width: 360, height: 800 })
  await page.getByRole('link', { name: /返回議題列表/ }).click()
  await expect(page.getByRole('link', { name: /Fix release/ })).toContainText('留言 1')
})

test('issue comment links locate authorized replies across navigation', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 })
  const path = '/dev/studio/issues/4'
  const comments = Array.from({ length: 40 }, (_, i) => ({
    id: 'c' + i,
    author: 'dev',
    authorLabel: 'dev',
    body: i === 30 ? '[First reply](#issuecomment-c0)' : 'Reply ' + i,
    createdAt: 1000 + i,
  }))
  await page.route('**/api/identity', (route) => {
    const { action, operation: o } = route.request().postDataJSON()
    const send = (json: unknown) => route.fulfill({ json })
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (o?.op === 'issue' && o.action === 'view') {
      if (Number(o.number) !== 4) return route.fulfill({ status: 403, json: { error: 'Denied' } })
      return send({
        issue: {
          id: 'i',
          number: 4,
          title: 'Release thread',
          body: 'Details',
          state: 'open',
          labels: [],
          assignees: [],
          assigneeEntries: [],
          author: 'dev',
          authorLabel: 'dev',
          createdAt: 1,
          milestoneNumber: null,
        },
        comments,
        reactions: [],
        canComment: false,
        canWrite: false,
        milestone: null,
      })
    }
    if (o?.op === 'issueRelation')
      return send({ canWrite: false, parent: null, blockedBy: [], blocking: [], subIssues: [] })
    return send({ items: [], milestones: [], pins: [] })
  })
  await page.goto(path + '#issuecomment-c30')
  const target = page.getByRole('link', { name: 'First reply' })
  await expect(target).toBeInViewport({ ratio: 1 })
  await expect(page.locator('a[href="#issuecomment-c30"]')).toBeInViewport()
  await target.click()
  await expect(page.getByText('Reply 0', { exact: true })).toBeInViewport()
  await expect(target).not.toBeInViewport()
  await page.goBack()
  await expect(target).toBeInViewport()
  await page.goto(path + '#issuecomment-missing')
  await expect(page.getByRole('heading', { name: '#4 Release thread', exact: true })).toBeVisible()
  await page.goto('/dev/studio/issues/5#issuecomment-c30')
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(target).toHaveCount(0)
})

for (const [path, title] of [
  ['labels', '標籤'],
  ['milestones', '里程碑'],
] as const) {
  test('manage ' + path + ' from Issues', async ({ page }) => {
    if (path === 'labels') await page.setViewportSize({ width: 360, height: 800 })
    let color = '',
      description = '',
      label = '',
      milestone = ''
    await page.route('**/api/identity', (route) => {
      const { action, operation: o } = route.request().postDataJSON()
      const send = (json: unknown) => route.fulfill({ json })
      if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
      if (o?.op === 'issue') {
        if (o.action === 'createLabel' || (o.action === 'editLabel' && o.labels === label)) {
          label = o.title
          color = o.color
          description = o.description
        }
        if (o.action === 'deleteLabel' && o.labels === label) label = ''
        return send({
          items: [],
          canManageLabels: true,
          labelCatalog: label ? { [label]: { name: label, color, description } } : {},
        })
      }
      if (o?.op === 'milestone') {
        if (o.action === 'create' || (o.action === 'edit' && o.number === 1)) milestone = o.title
        if (o.action === 'delete' && o.number === 1) milestone = ''
        return send({
          canWrite: true,
          assignable: [],
          milestones: milestone
            ? [
                {
                  number: 1,
                  title: milestone,
                  canDelete: true,
                  nextState: 'closed',
                  state: 'open',
                  openIssues: 0,
                  closedIssues: 0,
                  dueOn: null,
                  description: '',
                },
              ]
            : [],
        })
      }
      return send({ pins: [], flows: [] })
    })
    await page.goto('/studio/plan/issues')
    await page.getByRole('link', { name: new RegExp('^' + title) }).click()
    await expect(page).toHaveURL(new RegExp('/' + path + '$'))
    const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
    for (const [action, value] of [
      ['新增' + title, 'alpha'],
      ['編輯', 'beta'],
    ] as const) {
      await click(action)
      await page.getByLabel(title + '名稱').fill(value)
      if (path === 'labels') {
        if (value === 'beta') await expect(page.getByLabel('標籤色碼')).toHaveValue('#123456')
        await page.getByLabel('標籤色碼').fill(value === 'alpha' ? '#123456' : '#abcdef')
        await page.getByLabel('描述（選填）').fill('Note ' + value)
      }
      await click('儲存')
      if (path === 'labels') await expect(page.getByText('Note ' + value)).toBeVisible()
      await expect(page.getByText(value, { exact: true })).toBeVisible()
    }
    page.once('dialog', (dialog) => void dialog.accept())
    await click('刪除')
    await expect(page.getByText('尚無' + title)).toBeVisible()
  })
}
