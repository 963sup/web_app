import { controls, identity, studio } from './fixtures'
import { expect, test } from '@playwright/test'

test('anonymous entry never trusts client identity or loads platform SDKs', async ({ page }) => {
  const ui = controls(page)

  const sdk: Array<string> = []
  page.on('request', (r) => {
    if (/telegram.org|line-scdn|googleapis/.test(r.url())) sdk.push(r.url())
  })
  await page.goto('/')
  await expect(ui.button('Google 登入')).toBeVisible()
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
  const ui = controls(page)

  let accepted = false
  await identity(page, async ({ action, operation }, send) => {
    if (operation?.op === 'pins') return send({ pins: [] })
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (operation.op === 'accept')
      accepted = operation.id === 'revision' && operation.org === 'team'
    return send(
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
    )
  })
  await page.goto('/')
  await ui.link(/^組織/).click()
  await ui.button('收到的邀請').click()
  await ui.button('接受').click()
  await expect(page.getByText(/team · 已接受/)).toBeVisible()
})

test('child maintainer sees direct controls only on the child', async ({ page }) => {
  const ui = controls(page)

  await identity(page, async ({ action, operation }, send) => {
    if (operation?.op === 'pins') return send({ pins: [] })
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (operation?.op === 'owner' && operation.owner === 'studio')
      return send(
        studio({
          role: 'member',
          canAdmin: false,
          teams: [
            { team: 'design', parent: '', role: 'inherited', owner: false },
            { team: 'mobile', parent: 'design', role: 'maintainer', owner: false },
          ],
        }),
      )
    if (operation?.op === 'team' && operation.action === 'view')
      return send(
        operation.team === 'mobile'
          ? {
              isOwner: false,
              canManage: true,
              candidates: [{ userId: 'candidate', label: '@candidate' }],
              roster: [],
            }
          : { isOwner: false, canManage: false, candidates: [], roster: [] },
      )
    return send([])
  })
  await page.goto('/studio')
  await ui.link(/^團隊/).click()
  await ui.link('design 繼承成員', true).click()
  await expect(ui.heading('design', true)).toBeVisible()
  await expect(ui.navigation('頁面路徑').getByRole('link', { name: 'studio' })).toHaveAttribute(
    'href',
    '/studio',
  )
  await expect(ui.link('團隊', true)).toHaveAttribute('href', '/studio?section=teams')
  await expect(ui.button('加入團隊')).toHaveCount(0)
  await page.goto('/orgs/studio/teams/mobile')
  await expect(ui.button('加入團隊')).toBeVisible()
  await page.getByLabel('選擇成員').selectOption('candidate')
  await expect(ui.button('加入團隊')).toBeEnabled()
  await expect(ui.button('刪除空團隊')).toHaveCount(0)
})
