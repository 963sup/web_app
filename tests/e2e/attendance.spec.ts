import { expect, test } from '@playwright/test'

test('attendance requests geolocation for check-in, not rest', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 23, longitude: 120, accuracy: 8 })
  const calls: Array<Record<string, unknown>> = []
  await page.route('**/api/identity', (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['telegram'] } })
    if (operation.op !== 'attendance') return route.fulfill({ json: [] })
    calls.push(operation)
    return route.fulfill({
      json: {
        state:
          operation.action === 'status'
            ? 'off'
            : operation.action === 'enter'
              ? 'working'
              : 'resting',
      },
    })
  })
  await page.goto('/')
  await page.getByText('出勤與地點', { exact: true }).click()
  await page.getByLabel('出勤組織').fill('studio')
  const click = async (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('目前狀態')
  await page.getByLabel('工作指派 ID').fill('job1')
  await page.getByLabel('地點 ID').fill('gate')
  await click('簽到')
  await click('開始休息')
  await expect(page.getByRole('button', { name: '結束休息' })).toBeVisible()
  expect(calls[1]).toMatchObject({ lat: 23, lng: 120, accuracy: 8, job: 'job1', site: 'gate' })
  expect(calls[2]).not.toHaveProperty('lat')
})
