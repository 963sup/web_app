import { expect, test } from '@playwright/test'

test('outside collaborator opens a direct share with read-only controls', async ({ page }) => {
  const entry = { owner: 'organization:studio', name: 'roadmap', permission: 'read' }
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation.action === 'shared') return route.fulfill({ json: [entry] })
    if (
      operation.action === 'view' &&
      operation.ownerId === 'studio' &&
      operation.kind === 'organization' &&
      operation.name === 'roadmap'
    )
      return route.fulfill({
        json: { ...entry, description: 'Milestones', relationship: 'outside' },
      })
    return route.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.getByRole('button', { name: '直接分享給我' }).click()
  await page.getByRole('button', { name: /studio.*roadmap/ }).click()
  await expect(page.getByText('外部協作者 · 讀取')).toBeVisible()
  await expect(page.getByText('Milestones')).toBeVisible()
  await expect(page.getByRole('button', { name: '儲存說明' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '新增或更新授權' })).toHaveCount(0)
})
