import { expect, test } from '@playwright/test'

test('organization role preview can be cancelled without granting access', async ({ page }) => {
  const writes: Array<string> = []
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (action === 'workspace')
      return route.fulfill({
        json: {
          kind: 'organization',
          org: 'studio',
          name: 'Studio',
          role: 'owner',
          canAdmin: true,
          repos: [],
          teams: [],
          projects: [],
        },
      })
    if (operation?.op === 'roleSettings')
      return route.fulfill({
        json: {
          revision: 0,
          base: 'none',
          max: 'write',
          effective: 'none',
          limits: [],
          readIssues: true,
          review: [],
          grants: [],
          members: [],
          teams: ['quality'],
        },
      })
    if (action === 'manage') writes.push(operation.op)
    return route.fulfill({ json: {} })
  })
  await page.goto('/studio?section=settings')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).first().click()
  await click('Role assignments')
  await click('Assign role')
  await page.getByLabel('角色', { exact: true }).selectOption('moderate')
  await page.getByLabel('分配對象').selectOption('team:quality')
  await click('預覽分配')
  await expect(page.getByRole('button', { name: '確認變更' })).toBeVisible()
  await click('取消')
  await expect(page.getByRole('button', { name: '確認變更' })).toHaveCount(0)
  expect(writes).toEqual([])
})
