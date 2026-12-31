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
        json: { owner, catalog: [], teams: [], people: [], rows: [] },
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
              job: { title: '技師', jobCode: 'ENG11' },
            },
          ],
          catalog: [
            { code: 'ENG', name: '工程', maxGrade: 0, active: true, revision: 1 },
            { code: 'ENG1', name: '技師', maxGrade: 1, active: true, revision: 1 },
          ],
          policy: {
            id: 'p',
            requestedBy: 'boss',
            previous: '',
            bases: [{ family: 'ENG', base: 20 }],
            positionBps: 2500,
            gradeBps: 500,
            rates: [{ jobCode: 'ENG11', rate: 20 }],
          },
          pay: [{ accountId: 'member', assignmentId: 'job', rate: 20, jobCode: 'ENG11' }],
          pendingPolicies: [
            {
              id: 'pending',
              requestedBy: 'second',
              previous: 'p',
              bases: [{ family: 'ENG', base: 18 }],
              positionBps: 2500,
              gradeBps: 500,
              rates: [{ jobCode: 'ENG11', rate: 18 }],
            },
          ],
        },
      })
    if (operation.action === 'decidePolicy') {
      expect(operation).toMatchObject({
        id: 'pending',
        status: 'approved',
        consent: 'A12',
        reason: 'confirmed',
        review: [{ accountId: 'member', rate: 20, assignmentId: 'job' }],
      })
      return route.fulfill({ json: { id: 'pending' } })
    }
    expect(operation).toEqual({
      action: 'proposePolicy',
      previous: 'p',
      organizationId: 'studio',
      bases: [{ family: 'ENG', base: 21 }],
      positionBps: 2500,
      gradeBps: 500,
    })
    submitted = true
    return route.fulfill({ json: { id: 'proposal-1' } })
  })
  await page.goto('/studio')
  await page.getByRole('link', { name: /^組織設定/ }).click()
  await page.getByRole('button', { name: 'Member privileges' }).click()
  await expect(page.getByLabel('Base permissions')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: '關閉', exact: true }).click()
  await page.getByRole('link', { name: '返回空間總覽' }).click()
  await expect(page.getByRole('link', { name: /^薪資帶/ })).toHaveCount(0)
  await page.getByRole('link', { name: /^編制/ }).click()
  await page.getByRole('button', { name: '薪資矩陣' }).click()
  await page.getByLabel('篩選職系').selectOption('ENG')
  await expect(page.getByText('20', { exact: true })).toBeVisible()
  await page.getByLabel('ENG 基薪').fill('21')
  await page.getByRole('button', { name: '提出薪資政策' }).click()
  await expect(page.getByText(/薪資政策已送審/)).toBeVisible()
  await expect(page.getByText(/差額 -2/)).toBeVisible()
  await page.getByLabel('審核理由').fill('confirmed')
  await page.getByRole('button', { name: '確認並立即生效' }).click()
  await expect(page.getByText('請填寫降薪同意紀錄編號。')).toBeVisible()
  await page.getByPlaceholder('同意紀錄編號').fill('A12')
  await page.getByRole('button', { name: '確認並立即生效' }).click()
  await expect(page.getByText('審核完成。')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: '關閉', exact: true }).click()
  await page.getByRole('link', { name: '返回空間總覽' }).click()
  await page.getByRole('link', { name: /^薪酬/ }).click()
  await page.getByLabel('成員', { exact: true }).selectOption('member')
  await expect(page.getByText('技師 · ENG11')).toBeVisible()
  await expect(page.getByLabel('職等', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel(/每小時費率/)).toHaveCount(0)
  expect(submitted).toBe(true)
  owner = false
  await page.goto('/studio?section=compensation')
  await expect(page.getByRole('alert')).toContainText('僅組織管理員可查看薪酬')
  await expect(page.getByLabel('成員', { exact: true })).toHaveCount(0)
  await page.goto('/studio?section=positions')
  await page.reload()
  await expect(page.getByRole('button', { name: '薪資矩陣' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '編制', level: 1 })).toBeVisible()
  await expect(
    page.getByRole('button', { name: /提出薪資政策|確認並立即生效|建立職等/ }),
  ).toHaveCount(0)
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
          catalog: [],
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
  await expect(page.getByRole('dialog')).toContainText('@member')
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
    if (operation?.op === 'members')
      return reply([
        {
          org: 'studio',
          userId: 'person',
          role: 'member',
          label: '小明',
          roleAction: null,
          canRemove: false,
        },
      ])
    if (operation?.op === 'positions') {
      if (operation.action === 'history')
        return reply([
          {
            label: '小明',
            title,
            team,
            familyName,
            jobCode: 'ENG32',
            start: 1000,
            end: 0,
            reason: '首次指派',
          },
        ])
      if (operation.action === 'saveEntry' && operation.revision && operation.code === 'ENG') {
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
      if (operation.action === 'saveEntry' && operation.revision) {
        title = operation.name
        expect(operation.revision).toBe(gradeRevision)
        gradeRank = operation.maxGrade
        return reply({ revision: ++gradeRevision })
      }
      if (operation.action === 'saveEntry' && operation.code === 'ENG') {
        expect(operation.code).toBe('ENG')
        family = true
        return reply({ revision: 1 })
      }
      if (operation.action === 'saveEntry') {
        title = operation.name
        expect(operation.maxGrade).toBe(4)
        grade = true
        return reply({ revision: 1 })
      }
      if (operation.action === 'list')
        return reply({
          owner: true,
          catalog: [
            ...(family
              ? [
                  {
                    code: 'ENG',
                    name: familyName,
                    revision: familyRevision,
                    maxGrade: 0,
                    active: true,
                  },
                ]
              : []),
            ...(grade
              ? [
                  {
                    code: 'ENG3',
                    name: title,
                    maxGrade: gradeRank,
                    revision: gradeRevision,
                    active: true,
                  },
                ]
              : []),
          ],
          policyId: 'policy',
          quotes: [
            { jobCode: 'ENG32', rate: 65625 },
            { jobCode: 'ENG31', rate: 62500 },
          ],
          rows: revision
            ? [
                {
                  code: 'ENG',
                  jobCode: 'ENG32',
                  familyName,
                  title,
                  team,
                  teamValid: true,
                  state: 'active',
                  revision,
                  holder: revision === 3 ? 'person' : '',
                  label: revision === 3 ? '小明' : '',
                  occupied: revision === 3,
                },
              ]
            : [],
          people: [{ id: 'person', label: '小明', previousRate: revision >= 3 ? 65625 : 0 }],
          teams: ['platform'],
        })
      expect(operation.revision).toBe(revision)
      if (revision === 0)
        expect(operation).toMatchObject({
          action: 'create',
          jobCode: 'ENG32',
          code: 'ENG',
        })
      else if (operation.action === 'update') {
        expect(operation.jobCode).toBe('ENG32')
        if (operation.team === 'platform' && offline) {
          offline = false
          return route.abort()
        }
        team = operation.team
      } else if (operation.action === 'transfer')
        expect(operation).toMatchObject({
          jobCode: 'ENG31',
          quote: { previousRate: 65625, rate: 62500, consent: 'HR-01' },
        })
      else
        expect(operation).toMatchObject({
          action: 'assign',
          user: 'person',
          quote: { previousRate: 0, rate: 65625 },
        })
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
  await page.getByRole('link', { name: /^編制/ }).click()
  await expect(page.getByText('尚無編制', { exact: true })).toBeVisible()
  await expect(page.getByRole('tab')).toHaveCount(0)
  await page.getByRole('button', { name: '職務目錄' }).click()
  for (const [kind, code, name] of [
    ['職系', 'ENG', '工程'],
    ['職位', 'ENG3', '平台工程師'],
  ] as const) {
    await page.getByRole('button', { name: '新增' + kind }).click()
    await page.getByLabel(kind + '代碼').fill(code)
    await page.getByLabel(kind + '名稱').fill(name)
    if (kind === '職位') await page.getByLabel('最高職等').fill('4')
    await page
      .getByLabel(kind === '職位' ? '最高職等' : kind + '名稱', { exact: true })
      .press('Enter')
    const cell = page.getByLabel(code + ' ' + kind + '名稱', { exact: true })
    await expect(cell).toHaveValue(name)
    if (kind === '職系') {
      await cell.fill('研發')
      await cell.press('Enter')
      await expect(page.getByRole('alert')).toContainText('版本衝突')
      await expect(cell).toHaveValue('研發')
      await page.getByRole('button', { name: '確認套用草稿' }).click()
      await expect(page.getByRole('row').filter({ has: cell }).getByRole('status')).toHaveText(
        '已儲存',
      )
      expect(familyName).toBe('研發')
    } else {
      const rank = page.getByLabel('ENG3 最高職等')
      await rank.fill('5')
      await rank.press('Tab')
      await expect(page.getByRole('row').filter({ has: cell }).getByRole('status')).toHaveText(
        '已儲存',
      )
      expect(gradeRank).toBe(5)
    }
  }
  const titleCell = page.getByLabel('ENG3 職位名稱')
  await expect(titleCell).toHaveValue('平台工程師')
  await titleCell.fill('取消')
  await titleCell.press('Escape')
  await expect(titleCell).toHaveValue('平台工程師')
  await titleCell.dispatchEvent('compositionstart')
  await titleCell.fill('軟體工程師')
  await titleCell.press('Enter')
  await expect(titleCell).toBeFocused()
  expect(revision).toBe(0)
  await titleCell.dispatchEvent('compositionend')
  await titleCell.press('Enter')
  await expect(
    page.getByRole('row').filter({ has: titleCell }).getByText('已儲存', { exact: true }),
  ).toBeVisible()
  expect(title).toBe('軟體工程師')
  await page.getByRole('dialog').getByRole('button', { name: '關閉', exact: true }).click()
  await page.getByRole('button', { name: '新增編制' }).click()
  await page.getByLabel('搜尋完整職務代碼').fill('eng32')
  await expect(page.getByLabel('職務代碼', { exact: true })).toHaveValue('ENG32')
  await page.getByLabel('職系', { exact: true }).selectOption('ENG')
  await page.getByLabel('職位', { exact: true }).selectOption('ENG3')
  await page.getByLabel('職務代碼', { exact: true }).selectOption('ENG32')
  await page.getByLabel('編制代碼').fill('ENG')
  await page.getByLabel('編制代碼').press('Enter')
  await expect(page.getByText('65625', { exact: true })).toBeVisible()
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
  const actionButton = (name: string) => page.getByRole('button', { name, exact: true })
  await actionButton('管理').click()
  await actionButton('指派主職').click()
  await page.getByLabel('任職成員').selectOption('person')
  await page.getByRole('button', { name: '確認', exact: true }).click()
  await expect(page.getByRole('cell', { name: '已補實', exact: true })).toBeVisible()
  await expect(page.getByText('小明', { exact: true })).toBeVisible()
  await expect(page.getByLabel('ENG 職務代碼')).toHaveCount(0)
  await page.goto('/studio?section=members')
  await expect(page.getByText(/小明 · 軟體工程師/)).toBeVisible()
  await expect(page.getByRole('navigation', { name: '編制' })).toHaveCount(0)
  await page.goto('/studio?section=positions')
  await actionButton('歷任紀錄').click()
  await expect(page.getByText(/未結案 首次指派/)).toBeVisible()
  await actionButton('歷任紀錄').click()
  await expect(page.getByText(/未結案 首次指派/)).toHaveCount(0)
  await page.getByLabel('依狀態篩選').selectOption('已任職')
  await page.getByLabel('依團隊篩選').selectOption('platform')
  await page.getByLabel('依職系篩選').selectOption('研發')
  const search = page.getByLabel('搜尋編制', { exact: true })
  await search.fill('missing')
  await expect(actionButton('管理')).toHaveCount(0)
  await search.fill('eng32')
  await page.getByText('欄位', { exact: true }).click()
  const toggle = page.getByRole('checkbox', { name: '團隊' })
  await toggle.click()
  await expect(page.getByRole('columnheader', { name: /團隊/ })).toHaveCount(0)
  await toggle.click()
  await page.getByText('欄位', { exact: true }).click()
  await actionButton('管理').click()
  await actionButton('調職調等').click()
  await page.getByLabel('目標職等').selectOption('ENG31')
  await page.getByLabel('降薪同意紀錄編號').fill('discarded')
  await page.getByLabel('目標職等').selectOption('ENG32')
  await expect(page.getByLabel('降薪同意紀錄編號')).toHaveCount(0)
  await page.getByLabel('目標職等').selectOption('ENG31')
  await expect(page.getByLabel('降薪同意紀錄編號')).toHaveValue('')
  await actionButton('取消').click()
  await actionButton('管理').click()
  await actionButton('調職調等').click()
  await expect(page.getByLabel('目標職等')).toHaveValue('ENG32')
  await actionButton('取消').click()
  await actionButton('管理').click()
  await page.getByRole('button', { name: '調職調等' }).click()
  await page.getByLabel('目標職等').selectOption('ENG31')
  await expect(page.getByText(/差額 -3125/)).toBeVisible()
  await page.getByLabel('異動原因').fill('調等')
  await page.getByRole('button', { name: '確認', exact: true }).click()
  expect(revision).toBe(3)
  await page.getByLabel('降薪同意紀錄編號').fill('HR-01')
  await page.getByRole('button', { name: '確認', exact: true }).click()
  await expect.poll(() => revision).toBe(4)
})

test('members sort seats, filter occupied seats including frozen ones and read the catalog', async ({
  page,
}) => {
  const seat = {
    familyName: '工程',
    jobCode: 'ENG32',
    title: '工程師',
    team: '平台',
    teamValid: true,
    revision: 1,
    holder: '',
    label: '',
    occupied: false,
    state: 'active',
  }
  await page.route('**/api/identity', (route) => {
    const { action, operation } = route.request().postDataJSON()
    const reply = (json: object) => route.fulfill({ json })
    if (action === 'current') return reply({ userId: 'demo', providers: ['line'] })
    if (operation?.op === 'pins') return reply({ pins: [] })
    if (operation?.op === 'positions')
      return reply({
        owner: false,
        teams: [],
        people: [],
        catalog: [{ code: 'ENG', name: '工程', active: true, maxGrade: 0, revision: 1 }],
        rows: [
          { ...seat, code: 'B2' },
          { ...seat, code: 'A1', occupied: true, state: 'frozen', holder: 'holder', label: '小明' },
          { ...seat, code: 'C3', occupied: true },
        ],
      })
    return reply({
      kind: 'organization',
      org: 'studio',
      name: 'Studio',
      role: 'member',
      canAdmin: false,
      repos: [],
      teams: [],
      projects: [],
    })
  })
  await page.goto('/studio?section=positions')
  const codes = page.getByRole('cell', { name: /^[ABC][123]$/ })
  await expect(codes).toHaveText(['B2', 'A1', 'C3'])
  await page.getByRole('button', { name: /排序依據.*編制代碼/ }).click()
  await expect(codes).toHaveText(['A1', 'B2', 'C3'])
  await page.getByLabel('依狀態篩選').selectOption('已任職')
  await expect(codes).toHaveText(['A1', 'C3'])
  await expect(page.getByRole('button', { name: /管理|歷任紀錄|新增編制|薪資矩陣/ })).toHaveCount(0)
  await expect(page.getByRole('columnheader', { name: /標準時薪/ })).toHaveCount(0)
  await page.getByRole('button', { name: '職務目錄' }).click()
  await expect(
    page.getByRole('dialog').getByRole('cell', { name: 'ENG', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: /新增職系|新增職位/ })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(codes).toHaveText(['A1', 'C3'])
  await page.getByLabel('依狀態篩選').selectOption('')
  await expect(codes).toHaveText(['A1', 'B2', 'C3'])
})
