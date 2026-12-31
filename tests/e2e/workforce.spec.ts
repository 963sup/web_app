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
  let owner = true,
    submitted = false
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation?.op === 'positions')
      return route.fulfill({
        json: { owner, families: [], grades: [], teams: [], people: [], rows: [] },
      })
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
          members: [
            {
              id: 'member',
              label: '小明',
              job: { title: '技師', familyId: 'engineering', jobGradeId: 'grade-1' },
            },
          ],
          families: [{ id: 'engineering', code: 'ENG', name: '工程' }],
          familyMode: false,
          salaryRequests: [],
          compensationRequests: [],
          bands: owner ? [{ jobGradeId: 'grade-1', minimum: 10, midpoint: 20, maximum: 30 }] : [],
          grades: owner ? [{ id: 'grade-1', code: 'L1', name: '初級' }] : [],
        },
      })
    if (operation.action === 'proposeCompensation') {
      expect(operation).toEqual({
        action: 'proposeCompensation',
        organizationId: 'studio',
        accountId: 'member',
        rate: 21,
        effectiveFrom: expect.any(Number),
      })
      submitted = true
      return route.fulfill({ json: { id: 'pay' } })
    }
    expect(operation).toEqual({
      action: 'proposeSalaryBand',
      familyId: 'engineering',
      activate: true,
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
  await expect(page.getByRole('link', { name: /^薪資帶/ })).toHaveCount(0)
  await page.getByRole('link', { name: /^人力編制/ }).click()
  await page.getByRole('button', { name: '薪資矩陣' }).click()
  await expect(page.getByText('200.0%', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '職系 × 職等', exact: true }).click()
  await page.getByRole('button', { name: '編輯 L1 工程 薪資帶' }).click()
  await page.getByRole('checkbox').check()
  await page.getByLabel('下限').fill('10')
  await page.getByLabel('中點').fill('20')
  await page.getByLabel('上限').fill('30')
  await page.getByRole('button', { name: '確認申請薪資帶', exact: true }).click()
  await expect(page.getByText('申請薪資帶完成')).toBeVisible()
  await page.getByRole('link', { name: '返回空間總覽' }).click()
  await page.getByRole('link', { name: /^薪酬/ }).click()
  await page.getByLabel('成員', { exact: true }).selectOption('member')
  await expect(page.getByText('技師 · 工程 · L1')).toBeVisible()
  await expect(page.getByLabel('職等', { exact: true })).toHaveCount(0)
  await page.getByLabel(/每小時費率/).fill('21')
  await page.getByLabel('生效時間').fill('2035-05-10T08:00')
  await page.getByRole('button', { name: '確認申請個人薪酬' }).click()
  await expect(page.getByText(/個人薪酬已送審/)).toBeVisible()
  expect(submitted).toBe(true)
  owner = false
  await page.goto('/studio?section=positions')
  await page.reload()
  await expect(page.getByRole('button', { name: '薪資矩陣' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '人力編制', level: 1 })).toBeVisible()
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
  let familyName = '工程',
    familyRevision = 1,
    gradeRank = 4,
    gradeRevision = 1,
    title = '平台工程師'
  let team = '',
    offline = true
  let conflict = true
  let family = false,
    grade = false
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    const reply = (json: object) => route.fulfill({ json })
    if (action === 'current') return reply({ userId: 'demo', providers: ['line'] })
    if (operation?.op === 'pins') return reply({ pins: [] })
    if (operation?.op === 'positions') {
      if (operation.action === 'updateFamily') {
        expect(operation.revision).toBe(familyRevision)
        if (conflict) {
          conflict = false
          familyName = '工程處'
          familyRevision++
          return route.fulfill({ status: 409, json: {} })
        }
        familyName = operation.name
        return reply({ revision: ++familyRevision })
      }
      if (operation.action === 'updateGrade') {
        expect(operation.revision).toBe(gradeRevision)
        gradeRank = operation.rank
        return reply({ revision: ++gradeRevision })
      }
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
          families: family
            ? [{ id: 'f', code: 'ENG', name: familyName, revision: familyRevision }]
            : [],
          grades: grade
            ? [{ id: 'g', code: 'G4', name: '資深', rank: gradeRank, revision: gradeRevision }]
            : [],
          bands: grade ? [{ jobGradeId: 'g', minimum: 10, midpoint: 20, maximum: 30 }] : [],
          rows: revision
            ? [
                {
                  code: 'ENG',
                  familyId: 'f',
                  jobGradeId: 'g',
                  title,
                  team,
                  teamValid: true,
                  state: 'active',
                  revision,
                  holder: revision === 4 ? 'person' : '',
                  label: revision === 4 ? '小明' : '',
                  occupied: revision === 4,
                },
              ]
            : [],
          people: [{ id: 'person', label: '小明' }],
          teams: ['platform'],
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
      else if (operation.action === 'update') {
        expect(operation.title).toBe('軟體工程師')
        if (operation.team === 'platform' && offline) {
          offline = false
          return route.abort()
        }
        team = operation.team
        title = operation.title
      } else expect(operation).toMatchObject({ action: 'assign', user: 'person' })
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
    await page.getByRole('button', { name: '新增' + tab }).click()
    await page.getByLabel(tab + '代碼').fill(code)
    await page.getByLabel(tab + '名稱').fill(name)
    if (tab === '職等') await page.getByLabel('排序').fill('4')
    await page.getByLabel(tab === '職等' ? '排序' : tab + '名稱', { exact: true }).press('Enter')
    const cell = page.getByLabel(code + ' ' + tab + '名稱', { exact: true })
    await expect(cell).toHaveValue(name)
    if (tab === '職系') {
      await cell.fill('研發')
      await cell.press('Enter')
      await expect(page.getByRole('alert')).toContainText('版本衝突')
      await expect(cell).toHaveValue('研發')
      await page.getByRole('button', { name: '確認套用草稿' }).click()
      await expect(page.getByText('已儲存', { exact: true })).toBeVisible()
      expect(familyName).toBe('研發')
    } else {
      const rank = page.getByLabel('G4 排序')
      await rank.fill('5')
      await rank.press('Tab')
      await expect(page.getByText('已儲存', { exact: true })).toBeVisible()
      expect(gradeRank).toBe(5)
    }
  }
  await page.getByRole('button', { name: '職位', exact: true }).click()
  await page.getByRole('button', { name: '新增職位' }).click()
  await page.getByLabel('職系', { exact: true }).selectOption('f')
  await page.getByLabel('職等', { exact: true }).selectOption('g')
  await page.getByLabel('職位代碼').fill('ENG')
  await page.getByLabel('職稱', { exact: true }).fill('平台工程師')
  await page.getByLabel('職稱', { exact: true }).press('Enter')
  const titleCell = page.getByLabel('ENG 職稱')
  await expect(titleCell).toHaveValue('平台工程師')
  await titleCell.fill('取消')
  await titleCell.press('Escape')
  await expect(titleCell).toHaveValue('平台工程師')
  await titleCell.dispatchEvent('compositionstart')
  await titleCell.fill('軟體工程師')
  await titleCell.press('Enter')
  await expect(titleCell).toBeFocused()
  expect(revision).toBe(1)
  await titleCell.dispatchEvent('compositionend')
  await titleCell.press('Enter')
  await expect(page.getByText('已儲存', { exact: true })).toBeVisible()
  expect(title).toBe('軟體工程師')
  await expect(page.getByText(/10 \/ 20 \/ 30/)).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  const teamCell = page.getByLabel('ENG 所屬團隊')
  await teamCell.selectOption('platform')
  await expect(page.getByRole('alert')).toContainText('儲存未確認')
  await expect(teamCell).toHaveValue('platform')
  await page.getByRole('button', { name: '重試儲存' }).click()
  await expect(page.getByText('已儲存', { exact: true })).toBeVisible()
  expect(team).toBe('platform')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await page.getByRole('button', { name: '指派主職' }).click()
  await page.getByLabel('任職成員').selectOption('person')
  await page.getByRole('button', { name: '確認', exact: true }).click()
  await expect(page.getByText('已補實', { exact: true })).toBeVisible()
  await expect(page.getByText('小明', { exact: true })).toBeVisible()
  await expect(page.getByLabel('ENG 職等')).toHaveCount(0)
  await expect(page.getByLabel('ENG 職系')).toHaveCount(0)
})
