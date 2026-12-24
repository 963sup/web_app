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
    if (operation.action === 'view')
      return route.fulfill({
        json: {
          attendance: null,
          members: [],
          salaryRequests: [],
          compensationRequests: [],
          grades: owner ? [{ id: 'grade-1', code: 'L1', name: '初級' }] : [],
        },
      })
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
  await page.getByRole('button', { name: '申請薪資帶', exact: true }).click()
  await page.getByLabel('職級').selectOption('grade-1')
  await page.getByLabel('下限').fill('10')
  await page.getByLabel('中點').fill('20')
  await page.getByLabel('上限').fill('30')
  await page.getByRole('button', { name: '確認申請薪資帶', exact: true }).click()
  await expect(page.getByText('申請薪資帶完成')).toBeVisible()
  owner = false
  await page.reload()
  await expect(page.getByRole('button', { name: '上班打卡' })).toBeVisible()
  await expect(page.getByRole('button', { name: '申請薪資帶', exact: true })).toHaveCount(0)
})
