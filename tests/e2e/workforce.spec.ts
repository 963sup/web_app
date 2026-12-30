import { expect, test } from '@playwright/test'

test('organization workforce uses existing transport and hides owner actions from members', async ({
  page,
}) => {
  let owner = true
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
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
  await page.getByRole('link', { name: /^組織設定/ }).click()
  await expect(page.getByLabel('成員預設儲存庫權限')).toBeVisible()
  await page.getByRole('link', { name: '返回空間總覽' }).click()
  await page.getByRole('link', { name: /^薪資帶/ }).click()
  await expect(page.getByText('薪資帶', { exact: true })).toHaveCount(1)
  await page.getByRole('button', { name: '申請薪資帶', exact: true }).click()
  await page.getByLabel('職級').selectOption('grade-1')
  await page.getByLabel('下限').fill('10')
  await page.getByLabel('中點').fill('20')
  await page.getByLabel('上限').fill('30')
  await page.getByRole('button', { name: '確認申請薪資帶', exact: true }).click()
  await expect(page.getByText('申請薪資帶完成')).toBeVisible()
  owner = false
  await page.reload()
  await expect(page.getByRole('heading', { name: '薪資帶', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: /申請薪資帶|審核薪資帶|建立職級/ })).toHaveCount(0)
  await page.getByRole('link', { name: '返回空間總覽' }).click()
  await expect(page.getByRole('heading', { name: 'Studio', level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: /^薪資帶/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /^組織設定/ })).toHaveCount(0)
  await page.goto('/studio?section=settings')
  await expect(page.getByRole('alert')).toContainText('僅組織管理員')
  await expect(page.getByLabel('成員預設儲存庫權限')).toHaveCount(0)
  await page.getByRole('link', { name: '返回空間總覽' }).click()
  await page.getByRole('link', { name: /^出勤/ }).click()
  await expect(page.getByRole('button', { name: '上班打卡' })).toBeVisible()
})

test('settlement uses selected attendance and never asks for an internal ID', async ({ page }) => {
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (action === 'workspace')
      return route.fulfill({
        json: {
          kind: 'organization',
          org: 'studio',
          name: 'Studio',
          role: 'owner',
          canAdmin: true,
          repos: [],
          teams: [],
          projects: [],
        },
      })
    if (operation.action === 'view')
      return route.fulfill({
        json: {
          attendance: null,
          members: [],
          grades: [],
          salaryRequests: [],
          compensationRequests: [],
          settlementRows: [],
          completedAttendances: [
            { id: 'attendance-1', label: '@member', clockInAt: 1000, clockOutAt: 2000 },
          ],
        },
      })
    expect(operation).toEqual({
      action: 'proposeSettlement',
      organizationId: 'studio',
      attendanceId: 'attendance-1',
    })
    return route.fulfill({ json: {} })
  })
  await page.goto('/studio')
  await page.getByRole('link', { name: /^結算/ }).click()
  await page.getByRole('button', { name: '建立結算', exact: true }).click()
  await page.getByLabel('出勤紀錄').selectOption('attendance-1')
  await page.getByRole('button', { name: '確認建立結算' }).click()
  await expect(page.getByText('建立結算完成')).toBeVisible()
})
