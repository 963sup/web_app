import { expect, test } from '@playwright/test'

test('a worker sees personal assignments without owner controls', async ({ page }) => {
  await page.route('**/api/identity', (route) => {
    const { action, operation } = route.request().postDataJSON()
    return route.fulfill({
      json:
        action === 'current'
          ? { userId: 'demo', providers: ['line'] }
          : operation.op === 'operations' &&
              operation.org === 'studio' &&
              operation.action === 'mine'
            ? { rows: [{ id: 'one', destination: 'roadwork', status: 'scheduled' }] }
            : [],
    })
  })
  await page.goto('/')
  await page.getByText('營運資源', { exact: true }).click()
  await page.getByLabel('組織代號', { exact: true }).first().fill('studio')
  await page.getByRole('button', { name: '我的工作指派' }).click()
  await expect(page.getByText(/roadwork/)).toBeVisible()
  await expect(page.locator('option[value=allocate]')).toHaveCount(0)
})

test('owner retries the same allocation without a second command ID', async ({ page }) => {
  const ids: Array<string> = []
  await page.route('**/api/identity', (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation.op === 'mine' || operation.op === 'members')
      return route.fulfill({ json: [{ org: 'studio', role: 'owner', userId: 'demo' }] })
    if (operation.action === 'allocate') {
      ids.push(operation.id)
      return route.fulfill({ json: { id: 'accepted' } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'studio · owner' }).first().click()
  await page.getByText('營運資源', { exact: true }).click()
  await page.getByLabel('資源操作').selectOption('allocate')
  const form = page.locator('details').filter({ hasText: '營運資源' }).last()
  await form.getByLabel('儲存庫名稱').fill('site')
  await form.getByLabel('設備編號').fill('A1')
  await form.getByLabel('開始時間').fill('2030-01-01T10:00')
  await form.getByLabel('結束時間').fill('2030-01-01T11:00')
  for (let i = 0; i < 2; i++) {
    await form.getByRole('button', { name: '配置設備' }).click()
    await expect(form.getByText('已完成 · accepted')).toBeVisible()
  }
  expect(ids).toHaveLength(2)
  expect(ids[0]).toBeTruthy()
  expect(ids[0]).toBe(ids[1])
})

test('document reader selects a historical revision without management rights', async ({
  page,
}) => {
  await page.route('**/api/identity', (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (
      operation.op === 'resource' &&
      operation.action === 'version' &&
      operation.version === 2 &&
      operation.destination === 'site' &&
      operation.org === 'studio'
    )
      return route.fulfill({ json: { id: 'doc', version: 2, body: '歷史文字' } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.getByText('營運資源', { exact: true }).click()
  await page.getByLabel('資源操作').selectOption('version')
  const form = page.locator('details').filter({ hasText: '營運資源' }).last()
  await form.getByLabel('組織代號').fill('studio')
  await form.getByLabel('儲存庫名稱').fill('site')
  await form.getByLabel('文件 ID').fill('doc')
  await form.getByLabel('版本號').fill('2')
  await form.getByRole('button', { name: '讀取文件版本' }).click()
  await expect(form.getByText('歷史文字')).toBeVisible()
  await expect(form.locator('option[value=budget]')).toHaveCount(0)
})
