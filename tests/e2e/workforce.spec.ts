import { expect, test } from '@playwright/test'

test('organization workforce uses existing transport and hides owner actions from members', async ({
  page,
}) => {
  let owner = true
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (action === 'workspace')
      return route.fulfill({
        json: {
          kind: 'organization',
          org: 'studio',
          name: 'Studio',
          role: owner ? 'owner' : 'member',
          canAdmin: owner,
          repos: [],
          teams: [],
          projects: [],
        },
      })
    expect(action).toBe('workforce')
    expect(operation).toEqual({
      action: 'proposeSalaryBand',
      organizationId: 'studio',
      jobGradeId: 'grade-1',
      minimum: 10,
      midpoint: 20,
      maximum: 30,
    })
    return route.fulfill({ json: { id: 'proposal-1' } })
  })
  await page.goto('/studio')
  await page.getByLabel('操作').selectOption('proposeSalaryBand')
  await page.getByLabel('職級 ID').fill('grade-1')
  await page.getByLabel('下限').fill('10')
  await page.getByLabel('中點').fill('20')
  await page.getByLabel('上限').fill('30')
  await page.getByRole('button', { name: '執行', exact: true }).click()
  await expect(page.getByText('proposal-1')).toBeVisible()
  owner = false
  await page.reload()
  await expect(page.getByLabel('操作')).toBeVisible()
  await expect(page.locator('option[value="proposeSalaryBand"]')).toHaveCount(0)
})
