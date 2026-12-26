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
  await page.getByRole('button', { name: /^儲存庫/ }).click()
  await page.getByRole('button', { name: '直接分享給我' }).click()
  await page.getByRole('button', { name: /studio.*roadmap/ }).click()
  await expect(page.getByText('外部協作者 · 讀取')).toBeVisible()
  await expect(page.getByText('Milestones')).toBeVisible()
  await expect(page.getByRole('button', { name: '儲存說明' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '新增或更新授權' })).toHaveCount(0)
})

test('enterprise member reads across organizations without admin controls', async ({ page }) => {
  const record = {
    owner: 'organization:studio',
    name: 'brief',
    permission: 'read',
    relationship: 'internal',
    visibility: 'internal',
    description: 'Quarterly brief',
  }
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation.op === 'enterprise' && operation.action === 'affiliationCandidates')
      return route.fulfill({ json: [] })
    if (operation.op === 'enterprise')
      return route.fulfill({
        json:
          operation.action === 'mine'
            ? ['acme']
            : {
                name: 'Acme',
                admin: false,
                teams: [],
                links: [{ org: 'studio', active: true, id: null }],
              },
      })
    if (operation.op === 'repository' && operation.ownerId === 'studio')
      return route.fulfill({ json: operation.action === 'list' ? [record] : record })
    return route.fulfill({ json: [] })
  })
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await page.goto('/')
  await page.getByRole('button', { name: /^企業/ }).click()
  await click('我的企業')
  await click('acme')
  await click('studio')
  await click('studio 的儲存庫')
  await click('studio / brief · 讀取')
  await expect(page.getByText('Quarterly brief')).toBeVisible()
  await expect(
    page.getByRole('button', { name: /解除歸屬|儲存說明|改為私人|建立企業團隊/ }),
  ).toHaveCount(0)
})
