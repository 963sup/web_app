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
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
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
                canRespond: !accepted,
                expired: false,
                canRevoke: false,
              },
            ]
          : [],
    })
  })
  await page.goto('/')
  await page.getByRole('link', { name: /^組織/ }).click()
  await page.getByRole('button', { name: '收到的邀請' }).click()
  await page.getByRole('button', { name: '接受' }).click()
  await expect(page.getByText(/team · 已接受/)).toBeVisible()
})

test('child maintainer sees direct controls only on the child', async ({ page }) => {
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation?.op === 'owner' && operation.owner === 'studio')
      return route.fulfill({
        json: {
          kind: 'organization',
          org: 'studio',
          name: 'Studio',
          role: 'member',
          canAdmin: false,
          repos: [],
          projects: [],
          teams: [
            { team: 'design', parent: '', role: 'inherited', owner: false },
            { team: 'mobile', parent: 'design', role: 'maintainer', owner: false },
          ],
        },
      })
    if (operation?.op === 'team' && operation.action === 'view')
      return route.fulfill({
        json:
          operation.team === 'mobile'
            ? {
                isOwner: false,
                canManage: true,
                candidates: [{ userId: 'candidate', label: '@candidate' }],
                roster: [],
              }
            : { isOwner: false, canManage: false, candidates: [], roster: [] },
      })
    return route.fulfill({ json: [] })
  })
  await page.goto('/studio')
  await page.getByRole('link', { name: /^團隊/ }).click()
  await page.getByRole('link', { name: 'design 繼承成員', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'design', exact: true })).toBeVisible()
  await expect(
    page.getByRole('navigation', { name: '頁面路徑' }).getByRole('link', { name: 'studio' }),
  ).toHaveAttribute('href', '/studio')
  await expect(page.getByRole('link', { name: '團隊', exact: true })).toHaveAttribute(
    'href',
    '/studio?section=teams',
  )
  await expect(page.getByRole('button', { name: '加入團隊' })).toHaveCount(0)
  await page.goto('/orgs/studio/teams/mobile')
  await expect(page.getByRole('button', { name: '加入團隊' })).toBeVisible()
  await page.getByLabel('選擇成員').selectOption('candidate')
  await expect(page.getByRole('button', { name: '加入團隊' })).toBeEnabled()
  await expect(page.getByRole('button', { name: '刪除空團隊' })).toHaveCount(0)
})
