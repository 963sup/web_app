import { expect, test } from '@playwright/test'

test('profile separates account management from workspace', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  let prefs = {
    webEnabled: true,
    lineEnabled: false,
    telegramEnabled: false,
    participatingOnly: false,
    muteSelf: true,
    quietHoursStart: null,
    quietHoursEnd: null,
  }
  let profile: Record<string, string> | undefined
  let handle = 'ac'
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (operation?.op === 'updatePublicProfile') {
      profile = operation.profile
      expect(profile).not.toHaveProperty('handle')
      return route.fulfill({ json: profile })
    }
    if (operation?.op === 'notification') {
      if (operation.action === 'updatePreferences') {
        expect(operation.preferences).toEqual({ lineEnabled: true })
        prefs = { ...prefs, ...operation.preferences }
      } else expect(operation.action).toBe('getPreferences')
      return route.fulfill({ json: prefs })
    }
    if (operation?.op === 'achievements')
      return route.fulfill({ json: { handle: 'ac', badges: [] } })
    if (operation?.op === 'social')
      return route.fulfill({
        json: {
          targetHandle: 'ac',
          followerCount: 0,
          followingCount: 0,
          isFollowing: false,
          isSelf: true,
        },
      })
    if (operation?.op === 'claimHandle') {
      handle = operation.handle
      return route.fulfill({ json: { handle } })
    }
    if (operation?.op === 'home')
      return route.fulfill({
        json: {
          userId: 'demo',
          handle,
          profile,
          organizations: [],
          personalRepos: [{ owner: handle, name: '01', permission: 'admin' }],
          sharedRepos: [],
          personalProjects: [],
          enterprises: [],
        },
      })
    return route.fulfill({
      json: action === 'current' ? { userId: 'demo', handle, providers: ['line'] } : [],
    })
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: '首頁' })).toBeVisible()
  await expect(page.getByRole('button', { name: '綁定 Google' })).toHaveCount(0)
  await page
    .getByRole('navigation', { name: '行動主導航' })
    .getByRole('link', { name: '我的' })
    .click()
  await expect(page.getByText('@ac', { exact: true })).toBeVisible()
  await expect(page.getByText('/ac', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /^個人儲存庫/ })).toHaveAttribute(
    'href',
    '/ac?section=repos',
  )
  await expect(page.getByRole('link', { name: /^個人專案/ })).toHaveAttribute(
    'href',
    '/ac?section=projects',
  )
  await expect(page.getByRole('link', { name: /01/ })).toHaveAttribute('href', '/ac/01')
  await expect(page.getByText('LINE 已綁定')).toBeVisible()
  await expect(page.locator('input[name="handle"]')).toHaveCount(0)
  await page.getByRole('button', { name: '編輯個人檔案' }).click()
  const editor = page.getByRole('dialog', { name: '編輯個人檔案' })
  await expect(editor.locator('input[name=handle]')).toHaveCount(0)
  await editor.getByRole('button', { name: '葉子' }).click()
  await editor.getByLabel('顯示名稱').fill('Alice')
  await editor.getByLabel('狀態表情').selectOption('🎯')
  await editor.getByLabel('狀態訊息').fill('專注中')
  await editor.getByLabel('個人簡介').fill('工作室')
  await editor.getByLabel('公司').fill('Lab')
  await editor.getByLabel('所在地').fill('Taipei')
  await editor.getByLabel('網站').fill('https://example.org')
  await editor.getByRole('button', { name: '儲存公開資料' }).click()
  await expect(editor.getByRole('status')).toHaveText('已儲存公開資料')
  await page.keyboard.press('Escape')
  await expect(page.getByText('Alice', { exact: true })).toBeVisible()
  await expect(page.getByText('🎯 專注中')).toBeVisible()
  await expect(page.getByText('Lab · Taipei')).toBeVisible()
  await expect(page.getByRole('link', { name: 'https://example.org' })).toBeVisible()
  const settings = page.getByRole('link', { name: '設定', exact: true })
  await settings.click()
  const menu = page.getByRole('navigation', { name: '個人設定' })
  await expect(menu.getByRole('link')).toHaveCount(4)
  await menu.getByRole('link', { name: /^帳號 設定/ }).click()
  await expect(page.getByText(/舊代號將開放/)).toBeVisible()
  await expect(page.getByLabel('個人代號')).toHaveValue('ac')
  await page.getByLabel('個人代號').fill('alice')
  page.once('dialog', (d) => d.dismiss())
  await page.getByRole('button', { name: '更新', exact: true }).click()
  expect(handle).toBe('ac')
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: '更新', exact: true }).click()
  await expect(page.getByText('已設定個人代號 @alice')).toBeVisible()
  await page
    .getByRole('navigation', { name: '行動主導航' })
    .getByRole('link', { name: '我的' })
    .click()
  await expect(page.getByRole('button', { name: '@alice' })).toBeVisible()
  await page.getByRole('button', { name: '@alice' }).click()
  await expect(page.getByRole('dialog', { name: '切換空間' })).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('link', { name: /安全/ })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await settings.click()
  await expect(page.locator('a[href="/profile/settings/security"]')).toHaveCount(1)
  await menu.getByRole('link', { name: /外觀與偏好/ }).click()
  await page.getByRole('combobox', { name: '顯示模式' }).selectOption('light')
  await page.getByRole('checkbox', { name: '減少動態效果' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'true')
  await expect(page.locator('html')).not.toHaveClass(/dark/)
  await settings.click()
  await page.getByRole('link', { name: /通知設定/ }).click()
  await expect(page).toHaveURL(/profile\/settings\/notifications$/)
  const line = page.getByRole('checkbox', { name: 'LINE 推播' })
  await line.click()
  await expect(line).toBeChecked()
  await page.reload()
  await expect(line).toBeChecked()
  await page
    .getByRole('navigation', { name: '行動主導航' })
    .getByRole('link', { name: '我的' })
    .click()
  await settings.click()
  await page.getByRole('link', { name: /帳號安全/ }).click()
  await expect(page.getByRole('button', { name: '綁定 Google' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '管理登入方式' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '登入紀錄' })).toBeVisible()
  await expect(page.getByRole('button', { name: '登出所有裝置' })).toBeVisible()
})

test('profile feedback opens the designated discussion composer and follows the created thread', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  let enabled = false,
    denied = true
  const feedback = { owner: 'studio', repo: 'app' }
  const post = { title: 'Better navigation', body: 'Please keep my place', category: 'general' }
  await page.route('**/api/identity', (route) => {
    const { action, operation: o } = route.request().postDataJSON()
    const send = (json: unknown) => route.fulfill({ json })
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (o?.op === 'home')
      return send({
        userId: 'demo',
        handle: 'demo',
        organizations: [],
        personalProjects: [],
        personalRepos: [],
        sharedRepos: [],
        enterprises: [],
        feedback: enabled ? feedback : undefined,
      })
    if (o?.op === 'achievements') return send({ badges: [] })
    if (o?.op !== 'discussion') return send({ pins: [] })
    if (o.action === 'list')
      return send({
        repositoryId: 'r',
        items: [],
        archived: false,
        canCreate: true,
        nextLocked: null,
        canModerate: false,
      })
    if (o.action === 'create') {
      expect(o).toMatchObject({ ...feedback, ...post })
      if (denied) return route.fulfill({ status: 403, json: { error: 'Denied' } })
      return send({ number: 7 })
    }
    return send({
      discussion: {
        ...post,
        id: 'd',
        number: 7,
        author: 'demo',
        authorLabel: 'Demo',
        createdAt: 1,
        locked: false,
      },
      comments: [],
      canComment: true,
    })
  })
  await page.goto('/profile')
  await expect(page.getByText('我的 Stars')).toBeVisible()
  await expect(page.getByText('意見回饋')).toHaveCount(0)
  enabled = true
  await page.reload()
  await page.getByRole('link', { name: '意見回饋' }).click()
  await expect(page.getByRole('heading', { name: '討論', exact: true })).toBeVisible()
  await expect(page.getByPlaceholder(/發起新討論標題/)).toHaveCount(0)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/profile')
  await page.getByRole('link', { name: '意見回饋' }).click()
  await expect(page.getByText(/將發佈至 studio\/app/)).toBeVisible()
  await page.getByPlaceholder(/發起新討論標題/).fill(post.title)
  await page.getByPlaceholder(/討論內容/).fill(post.body)
  const submit = page.getByRole('button', { name: '送出討論' })
  await submit.click()
  await expect(page.getByText(/發起討論失敗/)).toBeVisible()
  denied = false
  await submit.click()
  await expect(page).toHaveURL(/\/studio\/app\/discussions\/7$/)
  await expect(page.getByText(post.body)).toBeVisible()
})
