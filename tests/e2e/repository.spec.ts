import { expect, test } from '@playwright/test'

test('outside collaborator opens a direct share with read-only controls', async ({ page }) => {
  let starred = false
  let watch = 'participating',
    deny = false
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (operation?.op === 'myWork') return route.fulfill({ json: { items: [] } })
    if (operation?.op === 'starFeed')
      return route.fulfill({
        json: {
          items: [{ user: 'alex', owner: 'studio', name: 'roadmap', starredAt: Date.now() }],
        },
      })
    if (operation?.op === 'achievements')
      return route.fulfill({ json: { handle: 'demo', badges: [] } })
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation?.op === 'home')
      return route.fulfill({
        json: {
          userId: 'demo',
          handle: 'demo',
          organizations: [],
          personalRepos: [],
          sharedRepos: [{ owner: 'studio', name: 'roadmap', permission: 'read' }],
          personalProjects: [],
          enterprises: [],
        },
      })
    if (operation?.op === 'star') {
      starred = operation.active
      return route.fulfill({ json: { starred } })
    }
    if (operation?.op === 'stars')
      return route.fulfill({
        json: starred ? [{ owner: 'studio', name: 'roadmap', permission: 'read' }] : [],
      })
    if (operation?.op === 'subscription' && operation.action === 'setRepository') {
      if (deny) return route.fulfill({ status: 403, json: { error: 'Denied' } })
      watch = operation.state
      return route.fulfill({ json: { state: watch } })
    }
    if (operation?.op === 'repo' && operation.owner === 'studio' && operation.repo === 'roadmap')
      return route.fulfill({
        json: {
          ownerHandle: 'studio',
          ownerKind: 'organization',
          name: 'roadmap',
          description: 'Milestones',
          permission: 'read',
          visibility: 'private',
          affiliated: false,
          grantChoices: { teams: [], enterpriseTeams: [] },
          grants: [],
          canWrite: false,
          canAdmin: false,
          starred,
          starCount: Number(starred),
          subscription: watch,
          counts: { issues: 0, discussions: 0, watchers: 0 },
        },
      })
    return route.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.getByRole('link', { name: /^儲存庫/ }).click()
  await page.getByRole('link', { name: /studio\/roadmap/ }).click()
  await expect(page.getByText('私有')).toBeVisible()
  await expect(page.getByText('權限：讀取')).toBeVisible()
  await expect(page.getByText('Milestones')).toBeVisible()
  await page.goto('/explore')
  const feed = page.getByRole('heading', { name: '追蹤動態' }).locator('..')
  await expect(feed.getByRole('link', { name: '@alex' })).toHaveAttribute('href', '/alex')
  await feed.getByRole('link', { name: 'studio/roadmap' }).click()
  await page.getByRole('button', { name: /加星 0/ }).click()
  await expect(page.getByRole('button', { name: /取消加星 1/ })).toBeVisible()
  await page.goto('/profile')
  await page.getByRole('button', { name: '我的 Stars' }).click()
  await page.getByRole('link', { name: /studio\/roadmap/ }).click()
  await page.getByRole('button', { name: /取消加星 1/ }).click()
  await expect(page.getByRole('button', { name: /加星 0/ })).toBeVisible()
  const select = page.getByRole('combobox', { name: '儲存庫通知' })
  await expect(select).toHaveValue('participating')
  for (const state of ['watching', 'ignored', 'participating']) {
    await select.selectOption(state)
    await expect(select).toHaveValue(state)
    await page.reload()
    await expect(select).toHaveValue(state)
  }
  deny = true
  await select.selectOption('watching')
  await expect(page.getByRole('alert')).toContainText('無法更新儲存庫通知')
  await expect(select).toHaveValue('participating')
  await expect(page.getByRole('button', { name: '儲存' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '協作權限授權' })).toHaveCount(0)
})

test('enterprise member reads across organizations without admin controls', async ({ page }) => {
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation?.op === 'home')
      return route.fulfill({
        json: {
          userId: 'demo',
          handle: 'demo',
          organizations: [],
          personalRepos: [],
          sharedRepos: [],
          personalProjects: [],
          enterprises: ['acme'],
        },
      })
    if (operation?.op === 'enterprise' && operation.action === 'details')
      return route.fulfill({
        json: {
          name: 'Acme',
          admin: false,
          teams: [],
          links: [{ org: 'studio', active: true, id: null }],
        },
      })
    if (operation?.op === 'owner' && operation.owner === 'studio')
      return route.fulfill({
        json: {
          kind: 'organization',
          org: 'studio',
          name: 'Studio',
          role: 'member',
          canAdmin: false,
          repos: [{ name: 'brief', permission: 'read' }],
          teams: [],
          projects: [],
        },
      })
    if (operation?.op === 'repo' && operation.owner === 'studio' && operation.repo === 'brief')
      return route.fulfill({
        json: {
          ownerHandle: 'studio',
          ownerKind: 'organization',
          name: 'brief',
          description: 'Quarterly brief',
          permission: 'read',
          visibility: 'internal',
          affiliated: true,
          grantChoices: { teams: [], enterpriseTeams: [] },
          grants: [],
          canWrite: false,
          canAdmin: false,
          subscription: null,
          counts: { issues: 0, discussions: 0, projects: 0, watchers: 0 },
        },
      })
    return route.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.getByRole('link', { name: /^企業/ }).click()
  const company = page.getByRole('link', { name: 'acme', exact: true })
  await expect(company).toHaveAttribute('href', '/enterprises/acme')
  await company.click()
  await expect(page.getByText('/enterprises/acme', { exact: false })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Acme' })).toBeVisible()
  await expect(page).toHaveURL(/\/enterprises\/acme$/)
  await page.getByRole('link', { name: /^企業團隊/ }).click()
  await expect(page.getByRole('heading', { name: '企業團隊', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: '建立企業團隊' })).toHaveCount(0)
  await page.getByRole('link', { name: '返回企業總覽' }).click()
  await page.getByRole('link', { name: /^所屬組織/ }).click()
  await expect(page.getByRole('heading', { name: '所屬組織', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: /解除歸屬|建立企業團隊/ })).toHaveCount(0)
  const orgLink = page.getByRole('link', { name: /^studio.*已歸屬/ })
  await expect(orgLink).toHaveAttribute('href', '/studio')
  await orgLink.click()
  await page.getByRole('link', { name: /^儲存庫/ }).click()
  const repoLink = page.getByRole('link', { name: /^brief/ })
  await expect(repoLink).toHaveAttribute('href', '/studio/brief')
  await repoLink.click()
  await expect(page.getByText('Quarterly brief')).toBeVisible()
  await expect(page.getByRole('button', { name: /儲存|切換為/ })).toHaveCount(0)
})
