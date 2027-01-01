import { expect, test } from '@playwright/test'

test.use({ locale: 'zh-TW' })

test('AI assistant sends a question and shows an offline response', async ({ page }) => {
  await page.route('**/api/identity', (route) =>
    route.fulfill({
      json:
        route.request().postDataJSON().operation?.op === 'pins'
          ? { pins: [] }
          : { userId: 'demo', providers: [] },
    }),
  )
  await page.route('**/api/ai', (route) => {
    const last = route.request().postDataJSON().messages.at(-1)
    const prompt = last.parts?.[0]?.content ?? last.content
    if (prompt !== '測試問題') return route.abort()
    const chunks = [
      { type: 'RUN_STARTED', threadId: 'assistant', runId: 'demo' },
      { type: 'TEXT_MESSAGE_START', messageId: 'reply', role: 'assistant' },
      { type: 'TEXT_MESSAGE_CONTENT', messageId: 'reply', delta: '模擬回覆' },
      { type: 'TEXT_MESSAGE_END', messageId: 'reply' },
      { type: 'RUN_FINISHED', threadId: 'assistant', runId: 'demo', finishReason: 'stop' },
    ]
    return route.fulfill({
      contentType: 'text/event-stream',
      body: chunks.map((c) => 'data: ' + JSON.stringify(c) + '\n\n').join('') + 'data: [DONE]\n\n',
    })
  })
  await page.goto('/ai')
  await expect(page.getByRole('navigation', { name: '桌面主導航' })).toBeVisible()
  await page.getByLabel('你的問題').fill('測試問題')
  await page.getByRole('button', { name: '送出' }).click()
  await expect(page.getByText('模擬回覆')).toBeVisible()
})

test('six workspace drafts require review and never call the model automatically', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 })
  let calls = 0,
    admin = false
  await page.route('**/api/ai', (route) => {
    calls++
    return route.abort()
  })
  await page.route('**/api/identity', (route) => {
    const { action, operation: o } = route.request().postDataJSON()
    if (o?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (action === 'current')
      return route.fulfill({
        json:
          route.request().postDataJSON().operation?.op === 'pins'
            ? { pins: [] }
            : { userId: 'demo', providers: [] },
      })
    if (o.op === 'notification')
      return route.fulfill({
        json: { unreadCount: 1, items: [{ title: 'Review release', reason: 'mention' }] },
      })
    if (o.op === 'myWork')
      return route.fulfill({
        json: {
          kind: o.kind,
          items: [
            { repo: 'docs', number: 2, title: 'Release', assigneeLabels: [], commentCount: 0 },
          ],
        },
      })
    if (o.op === 'project')
      return route.fulfill({
        json: {
          risk: {
            visible: 1,
            open: 1,
            conflicts: 0,
            closedWithOpen: true,
            samples: [{ status: 'todo', title: 'Review' }],
          },
          project: { title: 'Q1', closed: true },
          items: [
            { status: 'todo', title: 'Secret', redacted: true },
            { status: 'todo', title: 'Review', redacted: false },
          ],
        },
      })
    if (o.op === 'enterprise')
      return route.fulfill({
        json: {
          admin,
          links: [{ org: 'studio', active: false, canApprove: admin, id: 'private-key' }],
        },
      })
    if (o.op === 'home')
      return route.fulfill({
        json: {
          personalRepos: [{ name: 'release-notes' }],
          sharedRepos: [],
          organizations: [],
          enterprises: [],
          personalProjects: [],
        },
      })
    return route.abort()
  })
  await page.goto('/ai')
  const prompt = page.getByLabel('你的問題')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  for (const [task, q, expected] of [
    ['通知摘要', '', 'Review release'],
    ['議題整理', 'release', '待分派'],
    ['任務拆解', 'launch', 'launch'],
    ['專案風險', 'dev#1', '未完成 1'],
    ['跨資源搜尋', 'release', 'release-notes'],
    ['審批輔助', 'ac', 'studio'],
  ]) {
    await button(task).click()
    if (q) await page.getByRole('textbox').first().fill(q)
    if (task === '審批輔助') {
      await button('產生草稿').click()
      await expect(page.getByRole('status')).toContainText('無法產生')
      await expect(prompt).not.toHaveValue(/studio/)
      admin = true
    }
    await button('產生草稿').click()
    await expect(prompt).toHaveValue(new RegExp(expected))
    await expect(prompt).not.toHaveValue(/Secret|private-key/)
  }
  admin = false
  await button('送出').click()
  await expect(page.getByRole('status')).toContainText('資料或權限已變更')
  await expect(prompt).toHaveValue('')
  expect(calls).toBe(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})
