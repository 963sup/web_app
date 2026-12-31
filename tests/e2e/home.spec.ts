import { expect, test } from '@playwright/test'

test('anonymous login has no authenticated navigation', async ({ page }) => {
  await page.route('**/api/identity', (route) => route.fulfill({ json: null }))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '歡迎使用工作區' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: '行動主導航' })).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: '桌面主導航' })).toHaveCount(0)
})

test('My Work keeps a failed page retryable and isolates the next filter', async ({ page }) => {
  let unavailable = true
  await page.route('**/api/identity', (route) => {
    const { action, operation: o } = route.request().postDataJSON()
    const send = (json: unknown) => route.fulfill({ json })
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (o?.op === 'pins') return send({ pins: [] })
    if (o?.op !== 'myWork')
      return send({
        organizations: [],
        personalProjects: [],
        personalRepos: [],
        sharedRepos: [],
        enterprises: [],
      })
    if (o.cursor && unavailable) {
      unavailable = false
      return route.fulfill({ status: 503, json: { error: 'offline' } })
    }
    const number = o.state === 'closed' ? 3 : o.cursor ? 2 : 1
    return send({
      kind: 'issues',
      items: [
        {
          id: String(number),
          owner: 'dev',
          repo: 'app',
          number,
          title: 'Work item ' + number,
          state: o.state,
          authorLabel: 'Demo',
          labels: [],
          assigneeLabels: [],
          commentCount: 0,
          updatedAt: 1,
        },
      ],
      nextCursor: number === 1 ? 'next' : null,
      facets: { repositories: [], authors: [], assignees: [], labels: [] },
    })
  })
  await page.goto('/?section=issues')
  const more = page.getByRole('button', { name: '載入更多' })
  await more.click()
  await expect(page.getByText('無法載入更多項目，請稍後重試。')).toBeVisible()
  await expect(page.getByText('Work item 1')).toBeVisible()
  await more.click()
  await expect(page.getByText('Work item 2')).toBeVisible()
  await page.getByRole('button', { name: '重新整理', exact: true }).click()
  await expect(page.getByText('Work item 2')).toBeVisible()
  await page.getByLabel('議題狀態').selectOption('closed')
  await expect(page.getByText('Work item 3')).toBeVisible()
  await expect(page.getByText('Work item 2')).toHaveCount(0)
})
