import { expect, test } from '@playwright/test'

test('responsive shell exposes only the appropriate navigation and preserves active route', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (operation?.op === 'notification')
      return route.fulfill({
        json: operation.action === 'list' ? { items: [], unreadCount: 0 } : null,
      })
    return route.fulfill({
      json: action === 'current' ? { userId: 'demo', providers: ['line'] } : [],
    })
  })
  await page.goto('/')
  const mobile = page.getByRole('navigation', { name: '行動主導航' })
  const desktop = page.getByRole('navigation', { name: '桌面主導航' })
  await expect(mobile).toBeVisible()
  await expect(desktop).toBeHidden()
  await expect(mobile.getByRole('link', { name: '首頁' })).toHaveAttribute('aria-current', 'page')
  await mobile.getByRole('link', { name: '收件匣' }).click()
  await expect(page).toHaveURL(/\/notifications$/)
  await expect(mobile.getByRole('link', { name: '收件匣' })).toHaveAttribute('aria-current', 'page')
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(mobile).toBeHidden()
  await expect(desktop).toBeVisible()
  await desktop.getByRole('link', { name: '首頁' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '首頁', exact: true })).toBeVisible()
})

test('mobile search keeps authorised resources, filters and context across navigation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.route('**/api/identity', (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', handle: 'dev', providers: ['line'] } })
    if (operation?.op === 'home')
      return route.fulfill({
        json: {
          organizations: [],
          personalProjects: [],
          enterprises: [],
          personalRepos: [
            { owner: 'dev', name: 'studio' },
            { owner: 'dev', name: 'other' },
          ],
          sharedRepos: [],
        },
      })
    if (operation?.op === 'myWork' && operation.search === 'studio')
      return route.fulfill({
        json: {
          items:
            operation.kind === 'issues'
              ? [{ id: 'i', owner: 'dev', repo: 'studio', number: 2, title: 'Studio launch' }]
              : [],
        },
      })
    return route.abort()
  })
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: '行動主導航' })
  await expect(nav.getByRole('link')).toHaveCount(4)
  await expect(page.getByRole('heading', { name: '我的工作' })).toBeVisible()
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await nav.getByRole('link', { name: '探索' }).click()
  await expect(page.getByRole('link', { name: 'dev/other' })).toBeVisible()
  await page.getByRole('searchbox').fill('studio')
  await page.getByRole('button', { name: '搜尋', exact: true }).click()
  await expect(page.getByRole('link', { name: /Studio launch/ })).toHaveAttribute(
    'href',
    '/dev/studio/issues/2',
  )
  await expect(page.getByRole('link', { name: 'dev/other' })).toHaveCount(0)
  await expect(nav.getByRole('link', { name: '探索' })).toHaveAttribute('aria-current', 'page')
  await page.getByRole('link', { name: 'AI 助手' }).click()
  await expect(page.getByLabel('你的問題')).toHaveValue(/搜尋工作資源/)
  await page.goBack()
  await expect(page.getByRole('searchbox')).toHaveValue('studio')
  await expect(page.getByRole('link', { name: '@dev/studio', exact: true })).toBeVisible()
})

test('inbox saves a thread, filters it and prevents actions on completed work', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  let saved = false
  let done = false
  await page.route('**/api/identity', (route) => {
    const { action, operation: o } = route.request().postDataJSON()
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (o?.op === 'home') return route.fulfill({ json: {} })
    if (o?.op !== 'notification') return route.abort()
    if (o.action === 'save') saved = true
    if (o.action === 'markDone') {
      saved = false
      done = true
    }
    const visible =
      (o.view === 'done' ? done : o.view === 'saved' ? saved : !done) &&
      (!o.term || o.term === 'studio')
    return route.fulfill({
      json:
        o.action === 'list'
          ? {
              unreadCount: done ? 0 : 1,
              items: visible
                ? [
                    {
                      id: '1',
                      ownerHandle: 'dev',
                      repoName: 'studio',
                      threadNumber: 2,
                      threadKind: 'issue',
                      title: 'Launch',
                      done,
                      saved,
                      unread: !done,
                    },
                  ]
                : [],
            }
          : null,
    })
  })
  await page.goto('/notifications')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page
    .locator('button:not([aria-pressed])')
    .filter({ hasText: /^稍後處理$/ })
    .click()
  await expect(button('取消稍後處理')).toBeVisible()
  await button('稍後處理').click()
  await page.getByRole('searchbox').fill('studio')
  await button('搜尋').click()
  await expect(page).toHaveURL(/term=studio/)
  await button('完成').click()
  await expect(page.getByText('目前沒有通知。')).toBeVisible()
  await button('已完成').click()
  await expect(page.getByRole('link', { name: 'Launch' })).toBeVisible()
  await expect(button('標為未讀')).toHaveCount(0)
  await expect(button('完成')).toHaveCount(0)
})
