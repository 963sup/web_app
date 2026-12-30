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
  await mobile.getByRole('link', { name: '通知' }).click()
  await expect(page).toHaveURL(/\/notifications$/)
  await expect(mobile.getByRole('link', { name: '通知' })).toHaveAttribute('aria-current', 'page')
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(mobile).toBeHidden()
  await expect(desktop).toBeVisible()
  await desktop.getByRole('link', { name: '首頁' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '首頁', exact: true })).toBeVisible()
})
