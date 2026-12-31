import { expect, test } from '@playwright/test'

const roleSettings = {
  revision: 0,
  base: 'none',
  effective: 'none',
  max: 'write',
  limits: [],
  grants: [],
  members: [],
  teams: [],
  review: [],
  readIssues: true,
}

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
    if (action === 'manage' && operation?.op === 'roleSettings')
      return route.fulfill({ json: roleSettings })
    expect(action).toBe('workforce')
    if (operation.action === 'view')
      return route.fulfill({
        json: {
          activeLocationPolicy: null,
          attendance: null,
          settlementRows: [],
          completedAttendances: [],
          members: [],
          salaryRequests: [],
          compensationRequests: [],
          bands: owner ? [{ jobGradeId: 'grade-1', minimum: 10, midpoint: 20, maximum: 30 }] : [],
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
  await page.getByRole('button', { name: 'Member privileges' }).click()
  await expect(page.getByLabel('Base permissions')).toBeVisible()
  await page.getByRole('link', { name: '返回空間總覽' }).click()
  await page.getByRole('link', { name: /^薪資帶/ }).click()
  await expect(page.getByText('薪資帶', { exact: true })).toHaveCount(1)
  await expect(page.getByText('200.0%', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '申請薪資帶', exact: true }).click()
  await page.getByLabel('職等').selectOption('grade-1')
  await page.getByLabel('下限').fill('10')
  await page.getByLabel('中點').fill('20')
  await page.getByLabel('上限').fill('30')
  await page.getByRole('button', { name: '確認申請薪資帶', exact: true }).click()
  await expect(page.getByText('申請薪資帶完成')).toBeVisible()
  owner = false
  await page.reload()
  await expect(page.getByRole('heading', { name: '薪資帶', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: /申請薪資帶|審核薪資帶|建立職等/ })).toHaveCount(0)
  await page.getByRole('link', { name: '返回空間總覽' }).click()
  await expect(page.getByRole('heading', { name: 'Studio', level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: /^薪資帶/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /^組織設定/ })).toHaveCount(0)
  await page.goto('/studio?section=settings')
  await expect(page.getByRole('alert')).toContainText('僅組織管理員')
  await expect(page.getByRole('button', { name: 'Member privileges' })).toHaveCount(0)
  await expect(page.getByLabel('Base permissions')).toHaveCount(0)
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
          activeLocationPolicy: null,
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
    return route.fulfill({ json: { id: 'attendance-1' } })
  })
  await page.goto('/studio')
  await page.getByRole('link', { name: /^結算/ }).click()
  await page.getByRole('button', { name: '提出結算', exact: true }).click()
  await page.getByLabel('已完成出勤').selectOption('attendance-1')
  await page.getByRole('button', { name: '確認提出結算' }).click()
  await expect(page.getByText('提出結算完成')).toBeVisible()
})

test('owner selects one discussion source and a member opens its existing discussions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 })
  let source = '',
    owner = true
  await page.route('**/api/identity', (route) => {
    const { action, operation: o } = route.request().postDataJSON()
    const send = (json: unknown) => route.fulfill({ json })
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (o?.op === 'pins') return send({ pins: [] })
    if (action === 'manage' && o?.op === 'roleSettings') return send(roleSettings)
    if (action === 'manage') {
      expect(o).toEqual({ op: 'discussionSource', org: 'studio', target: 'app' })
      source = o.target
      return send({ org: 'studio' })
    }
    if (o?.op === 'discussion')
      return send({
        repositoryId: 'r',
        items: [],
        canCreate: true,
        nextLocked: null,
        canModerate: false,
        archived: false,
      })
    return send({
      kind: 'organization',
      org: 'studio',
      name: 'Studio',
      role: owner ? 'owner' : 'member',
      canAdmin: owner,
      repos: [{ name: 'app', permission: owner ? 'admin' : 'read' }],
      discussionSource: source,
      teams: [],
      projects: [],
    })
  })
  await page.goto('/studio')
  const link = page.getByRole('link', { name: '組織討論區' })
  await page.getByRole('link', { name: /^組織設定/ }).click()
  const select = page.getByLabel('組織討論來源')
  await expect(select).toHaveCount(0)
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(select).toHaveValue('')
  await select.selectOption('app')
  await expect(select).toHaveValue('app')
  await page.setViewportSize({ width: 360, height: 780 })
  await expect(select).toHaveCount(0)
  await page.getByRole('link', { name: '返回空間總覽' }).click()
  await expect(link).toHaveAttribute('href', '/studio/app/discussions')
  owner = false
  await page.reload()
  await link.click()
  await expect(page).toHaveURL(/\/studio\/app\/discussions$/)
  await expect(page.getByRole('heading', { name: '討論', exact: true })).toBeVisible()
})

test('member follows an organization, opens a new discussion in Explore and unfollows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 })
  let following = false
  await page.route('**/api/identity', (route) => {
    const { action, operation: o } = route.request().postDataJSON()
    const send = (json: unknown) => route.fulfill({ json })
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (o?.op === 'pins') return send({ pins: [] })
    if (o?.op === 'owner')
      return send({
        kind: 'organization',
        org: 'studio',
        name: 'Studio',
        role: 'member',
        canAdmin: false,
        following,
        discussionSource: 'app',
        repos: [{ name: 'app', permission: 'read' }],
        teams: [],
        projects: [],
      })
    if (o?.op === 'followOrganization') {
      expect(o.org).toBe('studio')
      following = o.active
      return send({ following })
    }
    if (o?.op === 'activityFeed')
      return send({
        items: following
          ? [
              {
                kind: 'discussion',
                owner: 'studio',
                name: 'app',
                title: 'Launch',
                number: 3,
                createdAt: 2,
              },
            ]
          : [],
      })
    if (o?.op === 'home')
      return send({
        organizations: [],
        personalProjects: [],
        personalRepos: [],
        sharedRepos: [],
        enterprises: [],
      })
    if (o?.op === 'discussion')
      return send({
        discussion: {
          id: 'd',
          author: 'demo',
          authorLabel: 'Demo',
          title: 'Launch',
          body: 'Topic body',
          number: 3,
          category: 'general',
          createdAt: 2,
          locked: false,
          answerCommentId: null,
        },
        canComment: true,
        comments: [],
      })
    return send({ items: [] })
  })
  const toggle = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/studio')
  await toggle('追蹤').click()
  await expect(toggle('追蹤中')).toBeVisible()
  await page.goto('/explore')
  await page.getByRole('link', { name: /Launch/ }).click()
  await expect(page).toHaveURL(/\/studio\/app\/discussions\/3$/)
  await expect(page.getByText('Topic body')).toBeVisible()
  await page.goto('/studio')
  await toggle('追蹤中').click()
  await expect(toggle('追蹤')).toBeVisible()
  await page.goto('/explore')
  await expect(page.getByText('尚無可見的追蹤動態')).toBeVisible()
})

test('positions create and appoint through the organization menu', async ({ page }) => {
  let revision = 0
  let family = false,
    grade = false
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    const reply = (json: object) => route.fulfill({ json })
    if (action === 'current') return reply({ userId: 'demo', providers: ['line'] })
    if (operation?.op === 'pins') return reply({ pins: [] })
    if (operation?.op === 'positions') {
      if (operation.action === 'createFamily') {
        expect(operation.code).toBe('ENG')
        family = true
        return reply({ id: 'f' })
      }
      if (operation.action === 'createGrade') {
        expect(operation.rank).toBe(4)
        grade = true
        return reply({ id: 'g' })
      }
      if (operation.action === 'list')
        return reply({
          owner: true,
          families: family ? [{ id: 'f', code: 'ENG', name: '工程' }] : [],
          grades: grade ? [{ id: 'g', code: 'G4', name: '資深', rank: 4 }] : [],
          bands: grade ? [{ jobGradeId: 'g', minimum: 10, midpoint: 20, maximum: 30 }] : [],
          rows: revision
            ? [
                {
                  code: 'ENG',
                  familyId: 'f',
                  jobGradeId: 'g',
                  title: '平台工程師',
                  team: '',
                  teamValid: true,
                  state: 'active',
                  revision,
                  holder: revision === 2 ? 'person' : '',
                  label: revision === 2 ? '小明' : '',
                  occupied: revision === 2,
                },
              ]
            : [],
          people: [{ id: 'person', label: '小明' }],
          teams: [],
        })
      expect(operation.revision).toBe(revision)
      if (revision === 0)
        expect(operation).toMatchObject({
          action: 'create',
          familyId: 'f',
          jobGradeId: 'g',
          title: '平台工程師',
          code: 'ENG',
        })
      else expect(operation).toMatchObject({ action: 'assign', user: 'person' })
      return reply({ revision: ++revision })
    }
    return reply({
      kind: 'organization',
      org: 'studio',
      name: 'Studio',
      role: 'owner',
      canAdmin: true,
      repos: [],
      teams: [],
      projects: [],
    })
  })
  await page.goto('/studio')
  await page.getByRole('link', { name: /^人力編制/ }).click()
  for (const [tab, code, name] of [
    ['職系', 'ENG', '工程'],
    ['職等', 'G4', '資深'],
  ] as const) {
    await page.getByRole('button', { name: tab, exact: true }).click()
    await page.getByLabel(tab + '代碼').fill(code)
    await page.getByLabel(tab + '名稱').fill(name)
    if (tab === '職等') await page.getByLabel('排序').fill('4')
    await page.getByRole('button', { name: '建立' + tab }).click()
    await expect(page.getByText(code + ' · ' + name)).toBeVisible()
  }
  await page.getByRole('button', { name: '職位', exact: true }).click()
  await page.getByRole('button', { name: '新增職位' }).click()
  await page.getByLabel('職系', { exact: true }).selectOption('f')
  await page.getByLabel('職等', { exact: true }).selectOption('g')
  await page.getByLabel('職位代碼').fill('ENG')
  await page.getByLabel('職稱', { exact: true }).fill('平台工程師')
  await page.getByRole('button', { name: '確認', exact: true }).click()
  await expect(page.getByText('工程 · G4')).toBeVisible()
  await expect(page.getByText(/10 \/ 20 \/ 30/)).toBeVisible()
  await page.getByRole('button', { name: '指派主職' }).click()
  await page.getByLabel('任職成員').selectOption('person')
  await page.getByRole('button', { name: '確認', exact: true }).click()
  await expect(page.getByText('已補實', { exact: true })).toBeVisible()
  await expect(page.getByText(/未配置團隊 · 小明/)).toBeVisible()
})
