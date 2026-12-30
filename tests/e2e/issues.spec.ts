import { expect, test } from '@playwright/test'

test('issue creation is progressive and reuses existing labels', async ({ page }) => {
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation.op === 'issue' && operation.action === 'list')
      return route.fulfill({
        json: {
          repositoryId: 'repo',
          canWrite: true,
          items: [
            {
              id: 'issue-1',
              number: 1,
              title: 'Existing issue',
              state: 'open',
              labels: ['bug'],
              authorLabel: 'demo',
              assigneeEntries: [],
              milestoneNumber: null,
              milestoneTitle: null,
              createdAt: 1,
            },
          ],
        },
      })
    if (operation.op === 'issue' && operation.action === 'create') {
      expect(operation.labels).toBe('bug')
      expect(operation.title).toBe('New issue')
      return route.fulfill({ json: { number: 2 } })
    }
    return route.fulfill({ json: { canWrite: true, milestones: [] } })
  })
  await page.goto('/studio/plan/issues')
  await expect(page.getByRole('link', { name: /Existing issue/ })).toBeVisible()
  await expect(page.getByPlaceholder(/新增議題標題/)).toHaveCount(0)
  await page.getByRole('button', { name: '新增議題', exact: true }).click()
  await page.getByPlaceholder(/新增議題標題/).fill('New issue')
  await page.getByRole('button', { name: 'bug', exact: true }).click()
  await page.getByRole('button', { name: '建立議題', exact: true }).click()
  await expect(page.getByPlaceholder(/新增議題標題/)).toHaveCount(0)
})
