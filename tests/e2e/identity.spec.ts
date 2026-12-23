import { expect, test } from '@playwright/test'

test('anonymous entry never trusts client identity or loads platform SDKs', async ({ page }) => {
  const sdk: Array<string> = []
  page.on('request', (r) => {
    if (/telegram.org|line-scdn|googleapis/.test(r.url())) sdk.push(r.url())
  })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Google 登入' })).toBeVisible()
  expect(sdk).toEqual([])
  const response = await page.request.post('/api/identity', {
    data: { userId: 'forged', action: 'login' },
  })
  expect(response.status()).toBe(403)
  expect(response.headers()['set-cookie']).toBeUndefined()
})
