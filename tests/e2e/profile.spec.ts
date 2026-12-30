import { expect, test } from '@playwright/test'

test('profile separates account management from workspace', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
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
    if (operation?.op === 'home')
      return route.fulfill({
        json: {
          userId: 'demo',
          handle: 'ac',
          organizations: [],
          personalRepos: [],
          sharedRepos: [],
          personalProjects: [],
          enterprises: [],
        },
      })
    return route.fulfill({
      json: action === 'current' ? { userId: 'demo', handle: 'ac', providers: ['line'] } : [],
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
  await expect(page.getByText('LINE 已綁定')).toBeVisible()
  await page.getByRole('link', { name: /帳號安全/ }).click()
  await expect(page.getByRole('button', { name: '綁定 Google' })).toBeVisible()
  await expect(page.getByRole('button', { name: '登入紀錄' })).toBeVisible()
})
