import { controls, home, identity, signedIn, studio } from './fixtures'
import { expect, test } from '@playwright/test'

test('responsive shell exposes only the appropriate navigation and preserves active route', async ({
  page,
}) => {
  const ui = controls(page)

  await page.setViewportSize({ width: 390, height: 844 })
  await identity(page, async ({ action, operation }, send) => {
    if (operation?.op === 'pins') return send({ pins: [] })
    if (operation?.op === 'notification')
      return send(operation.action === 'list' ? { items: [], unreadCount: 0 } : null)
    return send(action === 'current' ? { userId: 'demo', providers: ['line'] } : [])
  })
  await page.goto('/')
  const mobile = ui.navigation('行動主導航')
  const desktop = ui.navigation('桌面主導航')
  await expect(mobile).toBeVisible()
  await expect(desktop).toBeHidden()
  await page.keyboard.press('Tab')
  await expect(ui.link('跳至主要內容')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  const edit = ui.button('編輯我的工作')
  const toggle = page.getByRole('checkbox', { name: '討論' })
  const discussions = ui.link('討論', true)
  await expect(discussions).toBeVisible()
  await edit.click()
  await toggle.uncheck()
  await ui.button('完成', true).click()
  await expect(discussions).toHaveCount(0)
  await page.reload()
  await expect(edit).toBeVisible()
  await expect(discussions).toHaveCount(0)
  await edit.click()
  await toggle.check()
  await ui.button('完成', true).click()
  await expect(discussions).toBeVisible()
  await expect(mobile.getByRole('link', { name: '首頁' })).toHaveAttribute('aria-current', 'page')
  await mobile.getByRole('link', { name: '收件匣' }).click()
  await expect(page).toHaveURL(/\/notifications$/)
  await expect(mobile.getByRole('link', { name: '收件匣' })).toHaveAttribute('aria-current', 'page')
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(mobile).toBeHidden()
  await expect(desktop).toBeVisible()
  await expect(desktop.getByRole('link', { name: '我的' })).toBeVisible()
  await desktop.getByRole('link', { name: '首頁' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '首頁', exact: true })).toBeVisible()
})

test('mobile search keeps authorised resources, filters and context across navigation', async ({
  page,
}) => {
  const ui = controls(page)

  await page.setViewportSize({ width: 360, height: 800 })
  let pins: Array<string> = []
  await identity(page, ({ action, operation }, send, route) => {
    if (operation?.op === 'pins') {
      if (operation.action === 'add') pins = [operation.target]
      if (operation.action === 'remove') pins = []
      return send({ pins })
    }
    if (action === 'current') return send({ userId: 'demo', handle: 'dev', providers: ['line'] })
    if (operation?.op === 'home')
      return send(
        home({
          personalRepos: [
            { owner: 'dev', name: 'studio' },
            { owner: 'dev', name: 'other' },
          ],
        }),
      )
    if (operation?.op === 'directorySearch')
      return send({ people: ['studio-dev'], teams: [{ org: 'ac', team: 'studio' }] })
    if (operation?.op === 'myWork' && operation.search === 'studio')
      return send({
        items:
          operation.kind === 'issues'
            ? [{ id: 'i', owner: 'dev', repo: 'studio', number: 2, title: 'Studio launch' }]
            : [],
      })
    return route.abort()
  })
  await page.goto('/')
  const nav = ui.navigation('行動主導航')
  await expect(nav.getByRole('link')).toHaveCount(3)
  await expect(nav.getByRole('link', { name: '我的' })).toHaveCount(0)
  await expect(nav.getByRole('button')).toHaveCount(0)
  const profile = ui.button('我的帳號與切換工作空間')
  await profile.click()
  const sheet = ui.dialog('我的帳號與工作空間')
  await expect(sheet.getByRole('link', { name: '我的', exact: true })).toHaveAttribute(
    'href',
    '/profile',
  )
  await expect(sheet.getByRole('link', { name: '@dev · 個人空間' })).toHaveAttribute('href', '/dev')
  await expect(sheet.getByRole('link', { name: '組織目錄' })).toHaveAttribute(
    'href',
    '/organizations',
  )
  await expect(sheet.getByRole('link', { name: '企業目錄' })).toHaveAttribute(
    'href',
    '/enterprises',
  )
  await page.keyboard.press('Escape')
  await expect(profile).toBeFocused()
  await expect(ui.heading('我的工作')).toBeVisible()
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 800 })
    await expect(profile).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await nav.getByRole('link', { name: '探索' }).click()
  await expect(ui.link('dev/other')).toBeVisible()
  await page.getByRole('searchbox').fill('studio')
  await ui.button('搜尋', true).click()
  await expect(ui.link(/Studio launch/)).toHaveAttribute('href', '/dev/studio/issues/2')
  await expect(ui.link('dev/other')).toHaveCount(0)
  await expect(ui.link('@studio-dev')).toHaveAttribute('href', '/studio-dev')
  await expect(ui.link('ac/studio')).toHaveAttribute('href', '/orgs/ac/teams/studio')
  await expect(ui.button('儲存搜尋條件')).toHaveCount(0)
  await page.setViewportSize({ width: 1280, height: 800 })
  await ui.button('儲存搜尋條件').click()
  await expect(ui.button('取消收藏')).toBeVisible()
  await page.setViewportSize({ width: 360, height: 800 })
  await expect(nav.getByRole('link', { name: '探索' })).toHaveAttribute('aria-current', 'page')
  await ui.link('AI 助手').click()
  await expect(page.getByLabel('你的問題')).toHaveValue(/搜尋工作資源/)
  await page.goBack()
  await expect(page.getByRole('searchbox')).toHaveValue('studio')
  await expect(ui.link('@dev/studio', true)).toBeVisible()
  await nav.getByRole('link', { name: '首頁' }).click()
  const history = ui.heading('最近瀏覽')
  await expect(ui.heading('捷徑')).toHaveCount(0)
  await expect(history).toHaveCount(0)
  await ui.link('全域搜尋').click()
  await expect(history).toBeVisible()
  const box = page.getByRole('searchbox')
  await box.fill('dev')
  await expect(history).toHaveCount(0)
  await box.fill('   ')
  await expect(history).toBeVisible()
  await ui.link('探索 · studio').click()
  await expect(box).toHaveValue('studio')
  await expect(history).toHaveCount(0)
  await page.setViewportSize({ width: 1280, height: 800 })
  await box.fill('')
  await expect(history).toBeVisible()
  await ui.button('清除紀錄').click()
  await expect(history).toHaveCount(0)
  await page.setViewportSize({ width: 360, height: 800 })
  await nav.getByRole('link', { name: '首頁' }).click()
  await expect(ui.heading('捷徑')).toHaveCount(0)
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(ui.heading('捷徑')).toBeVisible()
  await page.reload()
  await ui.link('探索 · studio').click()
  await expect(page.getByRole('searchbox')).toHaveValue('studio')
  await ui.button('取消收藏').click()
  await expect(ui.button('儲存搜尋條件')).toBeVisible()
})

test('inbox saves a thread, filters it and prevents actions on completed work', async ({
  page,
}) => {
  const ui = controls(page)

  await page.setViewportSize({ width: 360, height: 800 })
  let saved = false
  let done = false
  await identity(page, ({ action, operation: o }, send, route) => {
    if (o?.op === 'pins') return send({ pins: [] })
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (o?.op === 'home') return send({})
    if (o?.op !== 'notification') return route.abort()
    if (o.action === 'save') saved = true
    if (o.action === 'markDone') {
      saved = false
      done = true
    }
    const visible =
      (o.view === 'done' ? done : o.view === 'saved' ? saved : !done) &&
      (!o.term || o.term === 'studio')
    return send(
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
    )
  })
  await page.goto('/notifications')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('焦點').click()
  await expect(page).toHaveURL(/filter=focused/)
  await expect(page.getByText('近 30 天我建立、被指派、被提及或主動訂閱的討論串')).toBeVisible()
  await expect(ui.link('Launch')).toBeVisible()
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
  await expect(ui.link('Launch')).toBeVisible()
  await expect(button('標為未讀')).toHaveCount(0)
  await expect(button('完成')).toHaveCount(0)
})

test('swipe, undo, batch rollback and pull refresh use the same inbox', async ({ page }) => {
  const ui = controls(page)

  await page.setViewportSize({ width: 360, height: 800 })
  const saved = new Set<string>()
  let fail = true
  let refreshed = false
  await identity(page, ({ action, operation: o }, send, route) => {
    if (o?.op === 'pins') return send({ pins: [] })
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (o?.op !== 'notification' || o.action === 'getPreferences') return send(null)
    if (o.action === 'list')
      return send({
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
      })
    if (o.action === 'save' && o.ids && fail) {
      fail = false
      return route.fulfill({ status: 403, json: {} })
    }
    for (const id of o.ids ?? [o.id]) {
      if (o.action === 'save') saved.add(id)
      else saved.delete(id)
    }
    return send({})
  })
  await page.goto('/notifications')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const link = ui.link('Thread a')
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
  await gesture(180, 101)
  await expect(button('取消稍後處理')).toHaveCount(0)
  await expect(button('批次稍後處理')).toBeEnabled()
  await button('批次稍後處理').click()
  await expect(page.getByRole('alert')).toContainText('失敗')
  await expect(button('取消稍後處理')).toHaveCount(0)
  await button('批次稍後處理').click()
  await expect(button('復原')).toBeVisible()
  await expect(button('取消稍後處理')).toHaveCount(2)
  refreshed = true
  await page.evaluate(() => window.scrollTo(0, 0))
  await gesture(71, 212)
  await expect(ui.link('Updated a')).toBeVisible()
})

test('offline navigation serves the public guide without caching private responses', async ({
  page,
  context,
}) => {
  const ui = controls(page)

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
  // Chromium can still serve the worker's network fetch when only the page goes offline.
  // Fail that network leg too. The real worker must supply the cached guide.
  await context.route('**/notifications', (route) =>
    route.request().serviceWorker() ? route.abort('internetdisconnected') : route.continue(),
  )
  await context.setOffline(true)
  await page.goto('/notifications')
  await expect(ui.heading('目前離線')).toBeVisible()
})

test('mobile quick creation opens the matching form and cancel clears the URL', async ({
  page,
}) => {
  const ui = controls(page)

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
    await ui.button('快速建立').click()
    await page.getByRole('link', { name: new RegExp('^建立' + label) }).click()
    const form = page.getByRole('button', { name: '建立' + label, exact: true })
    await expect(form).toBeVisible()
    await expect(page).toHaveURL(/create=true/)
    await ui.button('取消', true).click()
    await expect(form).toHaveCount(0)
    await expect(page).not.toHaveURL(/create=true/)
  }
})

test('account favorites reorder, roll back and refresh without local persistence', async ({
  page,
}) => {
  const ui = controls(page)

  await page.setViewportSize({ width: 320, height: 740 })
  let pins = ['/explore?q=first', '/explore?q=second']
  let fail = true
  let release = () => {}
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  await identity(page, async ({ action, operation: o }, send, route) => {
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (o?.op !== 'pins') return send(home())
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
    return send({ pins })
  })
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('workspace:pins:demo', JSON.stringify(['/explore?q=private']))
      sessionStorage.setItem('seeded', '1')
    }
  })
  await page.goto('/')
  await expect(page.getByText('跨裝置同步收藏')).toHaveCount(0)
  await expect(ui.button('編輯捷徑')).toHaveCount(0)
  await page.setViewportSize({ width: 1280, height: 800 })
  await ui.button('編輯捷徑').click()
  await expect(ui.link(/探索 · private/)).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('workspace:pins:demo'))).toBe(
    JSON.stringify(['/explore?q=private']),
  )
  await page.evaluate(() => localStorage.removeItem('workspace:pins:demo'))
  await ui.button(/上移 .*second/).click()
  const links = ui.link(/探索 · /)
  await expect(links.first()).toContainText('second')
  const remove = ui.button(/移除收藏 .*second/)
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
  await expect(ui.region('捷徑').getByRole('link')).toHaveCount(1)
  await expect(ui.region('我的收藏').getByRole('link')).toHaveCount(3)
  await expect(ui.link('企業 · acme · 治理政策')).toHaveAttribute(
    'href',
    '/enterprises/acme?section=policies',
  )
  await expect(ui.link('studio · 團隊 design')).toHaveAttribute('href', '/orgs/studio/teams/design')
  await expect(ui.link('studio/web · 議題 #12')).toHaveAttribute('href', '/studio/web/issues/12')
})

test('home shortcut restores the assigned closed issue filters after reload', async ({ page }) => {
  const ui = controls(page)

  await page.setViewportSize({ width: 360, height: 800 })
  let pins: Array<string> = []
  await identity(page, ({ action, operation: o }, send) => {
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (o?.op === 'pins') {
      if (o.action === 'add') pins = [o.target]
      return send({ pins })
    }
    if (o?.op === 'myWork')
      return send({
        kind: 'issues',
        items: [],
        nextCursor: null,
        facets: { repositories: [], authors: [], assignees: [], labels: [] },
      })
    return send(home())
  })
  await page.goto('/')
  await page
    .getByRole('region', { name: '我的工作' })
    .getByRole('link', { name: '議題', exact: true })
    .click()
  const scope = page.getByLabel('個人範圍'),
    state = page.getByLabel('議題狀態')
  await scope.selectOption('assigned')
  await expect(scope).toHaveValue('assigned')
  await state.selectOption('closed')
  await expect(state).toHaveValue('closed')
  await ui.button('儲存搜尋條件').click()
  await expect(ui.button('取消收藏')).toBeEnabled()
  await page.goto('/')
  await page
    .getByRole('region', { name: '捷徑' })
    .getByRole('link', { name: /議題.*指派給我.*已關閉/ })
    .click()
  await expect(scope).toHaveValue('assigned')
  await expect(state).toHaveValue('closed')
  await state.selectOption('open')
  await expect(page).not.toHaveURL(/[?&]state=/)
  await expect(scope).toHaveValue('assigned')
  await scope.selectOption('all')
  await expect(page).not.toHaveURL(/[?&]scope=/)
  await page.reload()
  await expect(state).toHaveValue('open')
  await expect(scope).toHaveValue('all')
})

test('mobile search opens only local repository, issue and discussion links', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await identity(page, ({ action, operation: o }, send, route) => {
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (o?.op === 'repo' || o?.op === 'issue' || o?.op === 'discussion')
      return route.fulfill({ status: 403, json: { error: 'Denied' } })
    return send(home({ pins: [], items: [] }))
  })
  const submit = async (value: string) => {
    const box = page.getByRole('searchbox')
    await box.fill(value)
    await box.press('Enter')
  }
  await page.goto('/explore')
  for (const bad of [
    'https://example.org/dev/app',
    '//example.org/dev/app',
    'javascript:alert(1)',
    '/api/identity',
    '/dev/app/issues/0',
    '/dev/../profile',
  ]) {
    await submit(bad)
    await expect(page.getByText('僅支援本站儲存庫、議題或討論網址。')).toBeVisible()
    await expect(page).toHaveURL(/\/explore$/)
  }
  await submit('/dev/app/discussions/3')
  await expect(page).toHaveURL(/discussions\/3$/)
  await page.goBack()
  await submit('/dev/app')
  await expect(page).toHaveURL(/\/dev\/app\/?$/)
  await page.goBack()
  await submit(baseURL + '/dev/app/issues/12')
  await expect(page).toHaveURL(/\/dev\/app\/issues\/12$/)
  await expect(page.getByRole('alert')).toBeVisible()
})

test('discussion notification, reply, accepted answer and return preserve context', async ({
  page,
}) => {
  const ui = controls(page)

  await page.setViewportSize({ width: 360, height: 800 })
  let denied = true,
    unread = true,
    reply = '',
    answer: string | null = null,
    locked = false
  const item = {
    id: 'd',
    author: 'demo',
    authorLabel: 'Demo',
    title: 'Launch Q&A',
    body: 'Details',
    number: 3,
    category: 'qna',
    createdAt: 2,
  }
  await signedIn(page, ({ operation: o }, send, route) => {
    if (o?.op === 'notification') {
      if (o.action === 'markRead' && o.id === 'n' && o.expectedEvent === 'v1') unread = false
      return send({
        unreadCount: Number(unread),
        items: [
          {
            id: 'n',
            sourceEventId: 'v1',
            threadKind: 'discussion',
            ownerHandle: 'dev',
            repoName: 'app',
            threadNumber: 3,
            title: item.title,
            reason: 'mention',
            unread,
            saved: false,
            done: false,
          },
        ],
      })
    }
    if (o?.op === 'home') return send(home())
    if (o?.op === 'myWork')
      return send({
        kind: 'discussions',
        items: answer
          ? []
          : [{ ...item, owner: 'dev', repo: 'app', updatedAt: 2, locked, answered: false }],
        nextCursor: null,
        facets: {
          authors: [],
          repositories: [{ key: 'dev/app', owner: 'dev', repo: 'app', archived: false }],
          categories: ['qna'],
        },
      })
    if (o?.op !== 'discussion') return send({})
    if (o.action === 'list')
      return send({
        repositoryId: 'r',
        canCreate: true,
        nextLocked: null,
        canModerate: false,
        items: [{ ...item, locked, answered: !!answer }],
      })
    if (denied) return route.fulfill({ status: 403, json: { error: 'Denied' } })
    if (o.action === 'comment') reply = o.body
    if (o.action === 'answer') answer = o.commentId
    return send({
      discussion: { ...item, locked, answerCommentId: answer },
      canEdit: !locked,
      nextLocked: null,
      canModerate: false,
      canComment: !locked,
      comments: reply
        ? [
            {
              id: 'c',
              answerAction: locked ? null : { commentId: answer ? null : 'c' },
              body: reply,
              authorLabel: 'Demo',
              author: 'demo',
              createdAt: 3,
            },
          ]
        : [],
    })
  })
  const open = () => ui.link(/Launch Q&A/).click()
  await page.goto('/notifications?filter=focused&term=Launch')
  await open()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.goBack()
  await expect(ui.button('未讀 1')).toBeVisible()
  denied = false
  await open()
  await page.getByPlaceholder('輸入回覆…').fill('Ready')
  await ui.button('送出回覆').click()
  await expect(page.getByText('Ready', { exact: true })).toBeVisible()
  await page.goBack()
  await expect(ui.button('未讀 0')).toBeVisible()
  await expect(page.getByRole('searchbox')).toHaveValue('Launch')
  await expect(ui.button('焦點')).toHaveAttribute('aria-pressed', 'true')
  await page.goto('/dev/app/discussions')
  for (const label of ['標記為解答', '取消採納']) {
    await open()
    await ui.button(label).click()
    await expect(
      page.getByRole('button', { name: label === '取消採納' ? '標記為解答' : '取消採納' }),
    ).toBeVisible()
    await page.goBack()
    await expect(ui.link(/Launch Q&A/)).toBeVisible()
    await expect(page.getByText('已採納解答')).toHaveCount(label === '取消採納' ? 0 : 1)
  }
  await page.goto('/?section=discussions&answered=unanswered')
  await open()
  await ui.button('標記為解答').click()
  await expect(ui.button('取消採納')).toBeVisible()
  await page.goBack()
  await expect(page.getByLabel('解答狀態')).toHaveValue('unanswered')
  await expect(page.getByText('目前沒有符合條件的討論。')).toBeVisible()
  locked = true
  await page.goto('/dev/app/discussions/3')
  await expect(page.getByText(/此討論已鎖定/)).toBeVisible()
  await expect(ui.button('送出回覆')).toHaveCount(0)
  await expect(ui.button('標記為解答')).toHaveCount(0)
})

test('My Work ignores obsolete preferences, preserves order and isolates accounts', async ({
  page,
}) => {
  const ui = controls(page)

  await page.setViewportSize({ width: 360, height: 800 })
  let userId = 'demo'
  await identity(page, ({ action, operation }, send) => {
    return send(
      action === 'current'
        ? { userId, providers: ['line'] }
        : operation?.op === 'pins'
          ? { pins: [] }
          : home(),
    )
  })
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('workspace:hidden-work:demo', 'discussions')
      localStorage.setItem(
        'workspace:my-work:other',
        JSON.stringify({ order: ['projects', 'retired', 'projects'], hidden: [] }),
      )
      sessionStorage.setItem('seeded', '1')
    }
  })
  await page.goto('/')
  const work = ui.region('我的工作')
  const button = (name: string) => work.getByRole('button', { name, exact: true })
  const links = work.getByRole('link')
  await expect(button('編輯我的工作')).toBeVisible()
  await expect(work.getByRole('link', { name: '討論' })).toBeVisible()
  await button('編輯我的工作').click()
  await work.getByRole('checkbox', { name: '討論' }).uncheck()
  await expect(button('上移 議題')).toBeDisabled()
  await expect(button('下移 企業')).toBeDisabled()
  await button('上移 討論').click()
  await expect(button('上移 討論')).toBeDisabled()
  await button('下移 討論').click()
  await button('下移 議題').click()
  await button('完成').click()
  await page.reload()
  await button('編輯我的工作').click()
  const discussions = work.getByRole('checkbox', { name: '討論' })
  await expect(discussions).not.toBeChecked()
  await discussions.check()
  await button('完成').click()
  await expect(links.first()).toHaveText('討論')
  userId = 'other'
  await page.reload()
  await expect(links.first()).toContainText('專案')
  await expect(work.getByRole('link', { name: /^專案/ })).toHaveCount(1)
  await expect(work.getByRole('link', { name: /^企業/ })).toBeVisible()
  userId = 'demo'
  await page.reload()
  await expect(links.first()).toHaveText('討論')
})

test('mobile favorites reorder visible repositories without moving desktop-only pins', async ({
  page,
}) => {
  const ui = controls(page)

  await page.setViewportSize({ width: 360, height: 800 })
  const pins = [
    '/dev/one',
    '/enterprises/acme',
    '/dev/two',
    '/explore?q=demo',
    '/?section=discussions&category=qna',
    '/notifications?filter=saved',
  ]
  await identity(page, ({ action, operation: o }, send) => {
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (o?.op === 'pins') {
      if (o.action === 'up') {
        expect(o).toMatchObject({ target: '/dev/two', adjacent: '/dev/one' })
        ;[pins[0], pins[2]] = [pins[2], pins[0]]
      }
      return send({ pins })
    }
    return send(home())
  })
  await page.goto('/')
  const favorites = ui.region('我的收藏')
  await expect(favorites.getByRole('link')).toHaveCount(2)
  await expect(ui.region('捷徑').getByRole('link')).toHaveAttribute(
    'href',
    '/?section=discussions&category=qna',
  )
  await favorites.getByRole('button', { name: '編輯收藏' }).click()
  await favorites.getByRole('button', { name: '上移 dev/two' }).click()
  await expect(favorites.getByRole('link').first()).toHaveText('dev/two')
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(favorites.getByRole('link').nth(1)).toHaveAttribute('href', '/enterprises/acme')
})

test('workspace switcher searches memberships and opens the selected organization on mobile and desktop', async ({
  page,
}) => {
  const ui = controls(page)

  let reads = 0
  await signedIn(page, async ({ operation }, send) => {
    if (operation?.op === 'home') {
      reads++
      return send({
        organizations: [
          { org: 'studio', role: 'owner' },
          { org: 'design-lab', role: 'member' },
        ],
        enterprises: ['northwind'],
        personalRepos: [],
        sharedRepos: [],
        personalProjects: [],
      })
    }
    if (operation?.op === 'owner')
      return send(
        studio({
          org: operation.owner,
          name: operation.owner,
          role: 'member',
          canAdmin: false,
          salaries: false,
          payroll: false,
        }),
      )
    return send(null)
  })
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('/studio')
  await expect(ui.heading('出勤與排班')).toBeVisible()
  expect(reads).toBe(0)
  const switcher = ui.button('切換工作空間')
  await switcher.focus()
  await page.keyboard.press('Enter')
  const panel = ui.dialog('切換工作空間')
  await expect(panel.getByText('目前所在')).toBeVisible()
  await expect(panel.getByRole('link', { name: 'studio' })).toHaveAccessibleDescription('擁有者')
  await expect(panel.getByRole('link', { name: 'design-lab' })).toHaveAccessibleDescription('成員')
  await expect(panel.getByRole('link', { name: 'northwind' })).toHaveAttribute(
    'href',
    '/enterprises/northwind',
  )
  const search = panel.getByRole('searchbox')
  await expect(search).toBeFocused()
  await search.fill('no-match')
  await expect(panel.getByRole('status')).toHaveText('找不到相符的空間。')
  await search.fill('DESIGN')
  await panel.getByRole('link', { name: 'design-lab' }).click()
  await expect(panel).toBeHidden()
  await expect(page).toHaveURL(/\/design-lab\/?$/)
  await expect(ui.link(/^組織設定/)).toHaveCount(0)
  await expect(ui.heading('薪資與付款')).toHaveCount(0)
  for (const name of ['出勤與工時', '排班', '請假'])
    await expect(page.getByRole('link', { name, exact: true })).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.setViewportSize({ width: 1280, height: 800 })
  await switcher.click()
  await expect(search).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(switcher).toBeFocused()
})
