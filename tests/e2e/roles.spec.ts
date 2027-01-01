import { controls, signedIn, studio } from './fixtures'
import { expect, test } from '@playwright/test'

test('organization role preview can be cancelled without granting access', async ({ page }) => {
  const ui = controls(page)

  let grant: unknown
  let revision = 0
  const writes: Array<string> = []
  await signedIn(page, async ({ action, operation }, send) => {
    if (action === 'workspace') return send(studio())
    if (operation?.action === 'grantView')
      return send({
        revision,
        items: grant ? [grant] : [],
        users: [{ key: 'm@1', label: '@lucy' }],
        teams: [{ key: 'eng@1', label: 'eng' }],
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
      return send({ revision: ++revision })
    }
    if (operation?.op === 'roleSettings')
      return send({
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
      })
    if (action === 'manage') writes.push(operation.op)
    return send({})
  })
  await page.goto('/studio?section=settings')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).first().click()
  await click('預設權限')
  const preview = ui.button('預覽變更')
  await expect(preview).toBeDisabled()
  await page.getByRole('checkbox', { name: '移轉儲存庫' }).click()
  await preview.click()
  await expect(page.getByText(/移轉儲存庫 開放管理者/)).toBeVisible()
  await click('取消')
  await page.keyboard.press('Escape')
  await click('分配角色')
  await click('新增分配')
  await page.getByLabel('角色', { exact: true }).selectOption('moderate')
  await page.getByLabel('分配對象').selectOption('team:quality')
  await click('預覽分配')
  await expect(ui.button('確認變更')).toBeVisible()
  await click('取消')
  await expect(ui.button('確認變更')).toHaveCount(0)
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
