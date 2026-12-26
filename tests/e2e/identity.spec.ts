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

test('signed-in member opens an invitation and accepts only the displayed revision', async ({
  page,
}) => {
  let accepted = false
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation.op === 'accept')
      accepted = operation.id === 'revision' && operation.org === 'team'
    return route.fulfill({
      json:
        operation.op === 'inbox'
          ? [
              {
                id: 'revision',
                org: 'team',
                status: accepted ? 'accepted' : 'pending',
                expires: Date.now() + 60000,
              },
            ]
          : [],
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: /^組織/ }).click()
  await page.getByRole('button', { name: '收到的邀請' }).click()
  await page.getByRole('button', { name: '接受' }).click()
  await expect(page.getByText(/team · accepted/)).toBeVisible()
})

test('child maintainer sees direct controls only on the child', async ({ page }) => {
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation.op === 'mine')
      return route.fulfill({ json: [{ org: 'studio', role: 'member', userId: 'demo' }] })
    if (operation.action === 'candidates')
      return route.fulfill({ json: [{ userId: 'candidate', label: '@candidate' }] })
    if (operation.action === 'list')
      return route.fulfill({
        json: [
          { team: 'design', parent: '', role: 'inherited', owner: false },
          { team: 'mobile', parent: 'design', role: 'maintainer', owner: false },
        ],
      })
    return route.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.getByRole('button', { name: /^組織/ }).click()
  const button = (name: string) => page.getByRole('button', { name })
  await button('studio · member').click()
  await button('組織團隊').click()
  await button('design · 繼承成員').click()
  await expect(page.getByText('design · 直接成員')).toBeVisible()
  await expect(button('加入團隊')).toHaveCount(0)
  await button('design → mobile').click()
  await expect(button('加入團隊')).toBeVisible()
  await page.getByLabel('選擇成員').selectOption('candidate')
  await expect(button('加入團隊')).toBeEnabled()
  await expect(button('刪除空團隊')).toHaveCount(0)
})
