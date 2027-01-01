import { expect, test } from '@playwright/test'

test('organization role preview can be cancelled without granting access', async ({ page }) => {
  let grant: unknown
  let revision = 0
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
    if (operation?.action === 'grantView')
      return route.fulfill({
        json: {
          revision,
          items: grant ? [grant] : [],
          users: [{ key: 'm@1', label: '@lucy' }],
          teams: [{ key: 'eng@1', label: 'eng' }],
          uncovered: [],
        },
      })
    if (operation?.action === 'changeGrant') {
      expect(operation.revision).toBe(revision)
      expect(operation.grant).toEqual({
        kind: 'user',
        subject: 'm@1',
        scope: 'eng@1',
        permission: 'leave.approve',
      })
      grant = operation.operation === 'grant' ? operation.grant : undefined
      return route.fulfill({ json: { revision: ++revision } })
    }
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
  await page.getByRole('dialog').getByRole('button', { name: '關閉', exact: true }).click()
  await click('業務權限')
  await page.getByLabel('授權對象', { exact: true }).selectOption('m@1')
  await page.getByLabel('適用範圍', { exact: true }).selectOption('eng@1')
  await click('新增授權')
  await expect(page.getByText(/使用者 · @lucy · eng/)).toBeVisible()
  await click('撤銷')
  await expect(page.getByText('目前僅組織擁有者可處理業務。')).toBeVisible()
  expect(revision).toBe(2)
})
