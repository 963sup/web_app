import { expect, test } from '@playwright/test'

test('responsive shell exposes only the appropriate navigation and preserves active route', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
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
  let pins: Array<string> = []
  await page.route('**/api/identity', (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (operation?.op === 'pins') {
      if (operation.action === 'add') pins = [operation.target]
      if (operation.action === 'remove') pins = []
      return route.fulfill({ json: { pins } })
    }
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
    if (operation?.op === 'directorySearch')
      return route.fulfill({
        json: { people: ['studio-dev'], teams: [{ org: 'ac', team: 'studio' }] },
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
  await expect(page.getByRole('link', { name: '@studio-dev' })).toHaveAttribute(
    'href',
    '/studio-dev',
  )
  await expect(page.getByRole('link', { name: 'ac/studio' })).toHaveAttribute(
    'href',
    '/orgs/ac/teams/studio',
  )
  await page.getByRole('button', { name: '儲存搜尋條件' }).click()
  await expect(page.getByRole('button', { name: '取消收藏' })).toBeVisible()
  await expect(nav.getByRole('link', { name: '探索' })).toHaveAttribute('aria-current', 'page')
  await page.getByRole('link', { name: 'AI 助手' }).click()
  await expect(page.getByLabel('你的問題')).toHaveValue(/搜尋工作資源/)
  await page.goBack()
  await expect(page.getByRole('searchbox')).toHaveValue('studio')
  await expect(page.getByRole('link', { name: '@dev/studio', exact: true })).toBeVisible()
  await nav.getByRole('link', { name: '首頁' }).click()
  await expect(page.getByRole('heading', { name: '最近瀏覽' })).toBeVisible()
  await page.getByRole('button', { name: '清除紀錄' }).click()
  await expect(page.getByRole('heading', { name: '最近瀏覽' })).toHaveCount(0)
  await page.reload()
  await page.getByRole('link', { name: '探索 · studio' }).click()
  await expect(page.getByRole('searchbox')).toHaveValue('studio')
  await page.getByRole('button', { name: '取消收藏' }).click()
  await expect(page.getByRole('button', { name: '儲存搜尋條件' })).toBeVisible()
})

test('inbox saves a thread, filters it and prevents actions on completed work', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  let saved = false
  let done = false
  await page.route('**/api/identity', (route) => {
    const { action, operation: o } = route.request().postDataJSON()
    if (o?.op === 'pins') return route.fulfill({ json: { pins: [] } })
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

test('swipe, undo, batch rollback and pull refresh use the same inbox', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  const saved = new Set<string>()
  let fail = true
  let refreshed = false
  await page.route('**/api/identity', (route) => {
    const { action, operation: o } = route.request().postDataJSON()
    if (o?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (o?.op !== 'notification' || o.action === 'getPreferences')
      return route.fulfill({ json: null })
    if (o.action === 'list')
      return route.fulfill({
        json: {
          unreadCount: 2,
          items: ['a', 'b'].map((id) => ({
            id,
            ownerHandle: 'dev',
            repoName: 'studio',
            threadNumber: 1,
            threadKind: 'issue',
            title: refreshed ? 'Updated ' + id : 'Thread ' + id,
            unread: true,
            saved: saved.has(id),
            done: false,
          })),
        },
      })
    if (o.action === 'save' && o.ids && fail) {
      fail = false
      return route.fulfill({ status: 403, json: {} })
    }
    for (const id of o.ids ?? [o.id]) {
      if (o.action === 'save') saved.add(id)
      else saved.delete(id)
    }
    return route.fulfill({ json: {} })
  })
  await page.goto('/notifications')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const link = page.getByRole('link', { name: 'Thread a' })
  await expect(link).toBeVisible()
  async function gesture(x: number, y: number) {
    await link.dispatchEvent('touchstart', {
      touches: [{ identifier: 1, clientX: 70, clientY: 100 }],
    })
    await link.dispatchEvent('touchend', {
      changedTouches: [{ identifier: 1, clientX: x, clientY: y }],
    })
  }
  await gesture(180, 101)
  await expect(button('復原')).toBeVisible()
  await expect(button('取消稍後處理')).toHaveCount(1)
  await button('復原').click()
  await expect(button('全選本頁')).toBeEnabled()
  await expect(button('取消稍後處理')).toHaveCount(0)
  await button('全選本頁').click()
  await button('批次稍後處理').click()
  await expect(page.getByRole('alert')).toContainText('失敗')
  await expect(button('取消稍後處理')).toHaveCount(0)
  await button('批次稍後處理').click()
  await expect(button('復原')).toBeVisible()
  await expect(button('取消稍後處理')).toHaveCount(2)
  refreshed = true
  await page.evaluate(() => window.scrollTo(0, 0))
  await gesture(71, 212)
  await expect(page.getByRole('link', { name: 'Updated a' })).toBeVisible()
})

test('offline navigation serves the public guide without caching private responses', async ({
  page,
  context,
}) => {
  await page.route('**/api/identity', (route) => route.fulfill({ json: null }))
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js')
    await navigator.serviceWorker.ready
  })
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true)
  const paths = await page.evaluate(async () => {
    const result = []
    for (const key of await caches.keys())
      for (const req of await (await caches.open(key)).keys())
        result.push(new URL(req.url).pathname)
    return result.sort()
  })
  expect(paths).toEqual([
    '/manifest.webmanifest',
    '/offline.html',
    '/workspace-192.png',
    '/workspace-512.png',
  ])
  await context.setOffline(true)
  await page.goto('/notifications')
  await expect(page.getByRole('heading', { name: '目前離線' })).toBeVisible()
})

test('mobile quick creation opens the matching form and cancel clears the URL', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.route('**/api/identity', (route) =>
    route.fulfill({
      json:
        route.request().postDataJSON().operation?.op === 'pins'
          ? { pins: [] }
          : { userId: 'demo', providers: ['line'], organizations: [], enterprises: [] },
    }),
  )
  for (const label of ['組織', '企業']) {
    await page.goto('/')
    await page.getByRole('button', { name: '快速建立' }).click()
    await page.getByRole('link', { name: new RegExp('^建立' + label) }).click()
    const form = page.getByRole('button', { name: '建立' + label, exact: true })
    await expect(form).toBeVisible()
    await expect(page).toHaveURL(/create=true/)
    await page.getByRole('button', { name: '取消', exact: true }).click()
    await expect(form).toHaveCount(0)
    await expect(page).not.toHaveURL(/create=true/)
  }
})

test('account favorites reorder, roll back and refresh without local persistence', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 })
  let pins = ['/explore?q=first', '/explore?q=second']
  let fail = true
  let release = () => {}
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/identity', async (route) => {
    const { action, operation: o } = route.request().postDataJSON()
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (o?.op !== 'pins')
      return route.fulfill({
        json: {
          organizations: [],
          personalRepos: [],
          sharedRepos: [],
          enterprises: [],
          personalProjects: [],
        },
      })
    expect(o.expectedUser).toBe('demo')
    if (o.action === 'up') {
      expect(o.target).toBe('/explore?q=second')
      pins.reverse()
    }
    if (o.action === 'remove') {
      if (fail) {
        await hold
        fail = false
        return route.fulfill({ status: 409, json: {} })
      }
      pins = pins.filter((v) => v !== o.target)
    }
    return route.fulfill({ json: { pins } })
  })
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('workspace:pins:demo', JSON.stringify(['/explore?q=private']))
      sessionStorage.setItem('seeded', '1')
    }
  })
  await page.goto('/')
  await expect(page.getByText('跨裝置同步收藏')).toHaveCount(0)
  await page.getByRole('button', { name: '編輯收藏' }).click()
  await expect(page.getByRole('link', { name: /探索 · private/ })).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('workspace:pins:demo'))).toBe(
    JSON.stringify(['/explore?q=private']),
  )
  await page.evaluate(() => localStorage.removeItem('workspace:pins:demo'))
  await page.getByRole('button', { name: /上移 .*second/ }).click()
  const links = page.getByRole('link', { name: /探索 · / })
  await expect(links.first()).toContainText('second')
  const remove = page.getByRole('button', { name: /移除收藏 .*second/ })
  await remove.click()
  await expect(links).toHaveCount(1)
  release()
  await expect(page.getByRole('alert')).toContainText('已還原')
  await expect(links.first()).toContainText('second')
  await remove.click()
  await expect(links).toHaveCount(1)
  await expect.poll(() => pins.length).toBe(1)
  await page.reload()
  await expect(links.first()).toContainText('first')
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((k) => k.startsWith('workspace:pins:')),
    ),
  ).toEqual([])
  pins = [
    '/explore?q=other',
    '/enterprises/acme?section=policies',
    '/orgs/studio/teams/design',
    '/studio/web/issues/12',
  ]
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true })),
  )
  await expect(links.first()).toContainText('other')
  await expect(page.getByRole('link', { name: '企業 · acme · 治理政策' })).toHaveAttribute(
    'href',
    '/enterprises/acme?section=policies',
  )
  await expect(page.getByRole('link', { name: 'studio · 團隊 design' })).toHaveAttribute(
    'href',
    '/orgs/studio/teams/design',
  )
  await expect(page.getByRole('link', { name: 'studio/web · 議題 #12' })).toHaveAttribute(
    'href',
    '/studio/web/issues/12',
  )
})
