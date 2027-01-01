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
  const catalog = [
    ['ENG', '工程部'],
    ['HSE', '工安部'],
  ].flatMap(([code, name]) => [
    { code, name, active: true, revision: 1, maxGrade: 0 },
    ...Array.from({ length: 9 }, (_, i) => ({
      code: code + (i + 1),
      name: '技師',
      active: true,
      revision: 0,
      maxGrade: 9,
    })),
  ])
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation?.op === 'positions')
      return route.fulfill({
        json: {
          canManage: owner,
          catalog,
          teams: [],

          assignments: [],
          departments: [],
        },
      })
    if (action === 'workspace')
      return route.fulfill({
        json: {
          kind: 'organization',
          org: 'studio',
          name: 'Studio',
          role: owner ? 'owner' : 'member',
          canAdmin: owner,
          payroll: owner,
          salaries: owner,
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
          approvedTimesheets: [],
          members: [
            {
              id: 'member',
              label: '小明',
              job: { title: '技師', jobCode: 'ENG11' },
            },
          ],
          catalog,
          policy: {
            id: 'p',
            requestedBy: 'boss',
            previous: '',
            bases: [
              { family: 'ENG', positionBps: 2500, gradeBps: 500, base: 20 },
              { family: 'HSE', positionBps: 2500, gradeBps: 500, base: 30 },
            ],
            rates: [{ jobCode: 'ENG11', rate: 20 }],
          },
          pay: [{ accountId: 'member', assignmentId: 'job', rate: 20, jobCode: 'ENG11' }],
          pendingPolicies: [
            {
              id: 'pending',
              requestedBy: 'second',
              previous: 'p',
              bases: [
                { family: 'ENG', positionBps: 2500, gradeBps: 500, base: 18 },
                { family: 'HSE', positionBps: 2500, gradeBps: 500, base: 30 },
              ],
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
      bases: [
        { family: 'ENG', positionBps: 2500, gradeBps: 500, base: 21 },
        { family: 'HSE', positionBps: 3500, gradeBps: 500, base: 30 },
      ],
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
  await expect(page.getByRole('button', { name: /^ENG[1-9]{2} ·/ })).toHaveCount(81)
  await page.getByRole('button', { name: /^ENG32 ·/ }).click()
  const fx = page.getByLabel('ENG32 公式')
  await page.getByRole('button', { name: /^ENG32 ·/ }).click()
  const inline = page.getByLabel('ENG32 行內公式')
  await inline.fill('68000')
  await inline.press('Enter')
  await expect(fx).toHaveValue('68000')
  await page.getByRole('tab', { name: /工安部/ }).click()
  await expect(page.getByRole('button', { name: /^HSE[1-9]{2} ·/ })).toHaveCount(81)
  await expect(page.getByLabel('HSE 基薪')).toHaveValue('30')
  await page.getByLabel('職位增幅 (%)').fill('35')
  await page.getByRole('tab', { name: /工程部/ }).click()
  await page.getByRole('button', { name: /^ENG32 ·/ }).click()
  await expect(page.getByLabel('職位增幅 (%)')).toHaveValue('25')
  await expect(fx).toHaveValue('68000')
  await page.getByRole('button', { name: /^ENG32 ·/ }).click()
  await inline.fill('70000')
  await inline.press('Escape')
  await expect(fx).toHaveValue('68000')
  await fx.fill('=ENG32')
  await expect(page.getByRole('alert')).toContainText('循環引用')
  await expect(page.getByRole('button', { name: '提出薪資政策' })).toBeDisabled()
  await fx.fill('=ENG11 * 2')
  await expect(page.getByRole('button', { name: /^ENG32 ·/ })).toContainText('40')
  await page.getByRole('button', { name: '還原', exact: true }).click()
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
  await page.getByRole('link', { name: '返回空間總覽' }).click()
  await page.getByRole('link', { name: /^薪酬/ }).click()
  await page.getByLabel('成員', { exact: true }).selectOption('member')
  await expect(page.getByText('技師 · ENG11')).toBeVisible()
  await expect(page.getByLabel('職等', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel(/每小時費率/)).toHaveCount(0)
  expect(submitted).toBe(true)
  owner = false
  await page.goto('/studio?section=compensation')
  await expect(page.getByRole('alert')).toContainText('沒有查看薪酬的權限')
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

test('settlement uses selected approved timesheet and never asks for an internal ID', async ({
  page,
}) => {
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
          payroll: true,
          salaries: true,
          repos: [],
          teams: [],
          projects: [],
        },
      })
    if (operation.action === 'payrollView')
      return route.fulfill({
        json: {
          activeLocationPolicy: null,
          attendance: null,
          members: [],
          catalog: [],
          settlementRows: [],
          approvedTimesheets: [{ id: 'sheet-1', label: '@member', startAt: 1000, endAt: 2000 }],
        },
      })
    expect(operation).toEqual({
      action: 'proposeSettlement',
      organizationId: 'studio',
      timesheetId: 'sheet-1',
    })
    return route.fulfill({ json: { id: 'sheet-1' } })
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
      payroll: owner,
      salaries: owner,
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

test('team members own assignments and the grid derives active headcount', async ({ page }) => {
  const familyRevision = 1,
    gradeRank = 9
  let revision = 0
  let familyName = '工程',
    gradeRevision = 0,
    title = '平台工程師'
  const team = 'platform'
  let offline = true
  let family = false

  const catalog = () =>
    family
      ? [
          { code: 'ENG', name: familyName, revision: familyRevision, maxGrade: 0, active: true },
          ...Array.from({ length: 9 }, (_, i) => ({
            code: 'ENG' + (i + 1),
            name: i === 2 ? title : 'ENG' + (i + 1),
            maxGrade: gradeRank,
            revision: gradeRevision,
            active: true,
          })),
        ]
      : []
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    const reply = (json: object) => route.fulfill({ json })
    if (action === 'current') return reply({ userId: 'demo', providers: ['line'] })
    if (operation?.op === 'pins') return reply({ pins: [] })
    if (operation?.op === 'team')
      return reply({
        canDelete: false,
        canManage: true,
        candidates: [],
        roster: [
          {
            team,
            userId: 'person',
            role: 'member',
            label: '小明',
            roleAction: 'promote',
            canDrop: true,
          },
        ],
      })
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
      if (operation.action === 'saveEntry' || operation.action === 'configureTeam') {
        if (operation.code === 'ENG') {
          expect(operation).toMatchObject({
            code: 'ENG',
            name: '研發',
            team: 'platform',
            action: 'configureTeam',
          })
          familyName = operation.name
          family = true
          return reply({ revision: familyRevision })
        }
        expect(operation).toMatchObject({ code: 'ENG3', revision: gradeRevision, maxGrade: 9 })
        title = operation.name
        return reply({ revision: ++gradeRevision })
      }
      if (operation.action === 'list')
        return reply({
          canManage: true,
          catalog: catalog(),
          policyId: 'policy',
          quotes: [
            { jobCode: 'ENG32', rate: 65625 },
            { jobCode: 'ENG31', rate: 62500 },
          ],
          departments: family ? [{ team, code: 'ENG' }] : [],
          assignments:
            revision === 1 || revision === 2
              ? [
                  {
                    user: 'person',
                    team,
                    id: 'job' + revision,
                    jobCode: revision === 1 ? 'ENG32' : 'ENG31',
                    title,
                    label: '小明',
                  },
                ]
              : [],
          previousRates: [{ user: 'person', rate: revision === 1 ? 65625 : 0 }],
          teams: family ? [] : ['platform'],
        })
      expect(operation).toMatchObject({ user: 'person', team })
      if (operation.action === 'assign') {
        expect(operation).toMatchObject({
          jobCode: 'ENG32',
          quote: { previousRate: 0, rate: 65625 },
        })
        if (offline) {
          offline = false
          return route.abort()
        }
      } else if (operation.action === 'transfer')
        expect(operation).toMatchObject({
          assignmentId: 'job1',
          jobCode: 'ENG31',
          quote: { previousRate: 65625, rate: 62500, consent: 'HR-01' },
        })
      else expect(operation).toMatchObject({ action: 'end', assignmentId: 'job2', reason: '離任' })
      return reply({ revision: ++revision })
    }
    if (action === 'workforce')
      return reply({
        activeLocationPolicy: null,
        attendance: null,
        settlementRows: [],
        approvedTimesheets: [],
        members: [],
        catalog: catalog(),
        policy: {
          id: 'policy',
          requestedBy: 'boss',
          previous: '',
          bases: [{ family: 'ENG', positionBps: 2500, gradeBps: 500, base: 40000 }],
          rates: [{ jobCode: 'ENG32', rate: 65625 }],
        },
      })
    return reply({
      kind: 'organization',
      org: 'studio',
      name: 'Studio',
      role: 'owner',
      canAdmin: true,
      payroll: true,
      salaries: true,
      repos: [],
      teams: [
        {
          team: 'platform',
          parent: '',
          role: null,
          owner: true,
          ...(family ? { code: 'ENG', name: familyName } : {}),
        },
      ],
      projects: [],
    })
  })
  await page.goto('/studio?section=teams')
  await page.getByRole('link', { name: /啟用編制/ }).click()

  await expect(page.getByLabel('組織團隊', { exact: true })).toHaveValue('platform')
  await page.getByLabel('團隊名稱').fill('研發')
  await page.getByLabel('團隊代碼').fill('eng')
  await page.getByRole('button', { name: '建立 9 × 9 矩陣' }).click()
  await page.getByRole('button', { name: '編輯 ENG3 職稱' }).click()
  await page.getByRole('textbox', { name: 'ENG3' }).fill('軟體工程師')
  await page.getByRole('button', { name: '儲存職稱' }).click()
  await expect(page.getByRole('button', { name: '編輯 ENG3 職稱' })).toContainText('軟體工程師')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: /^ENG32 ·/ }).click()
  await expect(page.getByRole('button', { name: /^ENG32 ·/ })).toContainText('65,625')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(button('新增名額')).toHaveCount(0)
  await page.getByRole('link', { name: /團隊成員與任職/ }).click()
  await button('任職管理').click()
  await button('指派主職').click()
  await expect(page.getByLabel('任職成員')).toHaveCount(0)
  await page.getByLabel('目標職位').selectOption('ENG3')
  await page.getByLabel('目標職等').selectOption('ENG32')
  await button('確認').click()
  await expect(page.getByRole('alert')).toContainText('操作未確認')
  await expect(page.getByLabel('目標職等')).toHaveValue('ENG32')
  await button('確認').click()
  await expect(page.getByText('軟體工程師 · ENG32', { exact: true })).toBeVisible()
  await expect(button('移出')).toBeDisabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await page.goto('/studio?section=positions')
  await page.getByRole('button', { name: 'ENG32 · 1 人' }).click()
  await expect(page.getByText('小明', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: /團隊成員與任職/ }).click()
  await button('任職管理').click()
  await button('歷任紀錄').click()
  await expect(page.getByText(/未結案 首次指派/)).toBeVisible()
  await page.keyboard.press('Escape')
  await button('任職管理').click()
  await button('調職調等').click()
  await page.getByLabel('目標職等').selectOption('ENG31')
  await page.getByLabel('降薪同意紀錄編號').fill('discarded')
  await page.getByLabel('目標職等').selectOption('ENG32')
  await expect(page.getByLabel('降薪同意紀錄編號')).toHaveCount(0)
  await page.getByLabel('目標職等').selectOption('ENG31')
  await expect(page.getByLabel('降薪同意紀錄編號')).toHaveValue('')
  await expect(page.getByText(/差額 -3125/)).toBeVisible()
  await page.getByLabel('異動原因').fill('調等')
  await button('確認').click()
  expect(revision).toBe(1)
  await page.getByLabel('降薪同意紀錄編號').fill('HR-01')
  await button('確認').click()
  await expect(page.getByText('軟體工程師 · ENG31', { exact: true })).toBeVisible()
  await button('任職管理').click()
  await button('結束任職').click()
  await page.getByLabel('結束原因').fill('離任')
  await button('確認').click()
  await expect(button('移出')).toBeEnabled()
  await page.goto('/studio?section=positions')
  await expect(button('ENG31 · 0 人')).toBeVisible()
  await expect(button('ENG32 · 0 人')).toBeVisible()
})

test('members can see colleagues sharing a grade but cannot appoint or see pay', async ({
  page,
}) => {
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    const reply = (json: object) => route.fulfill({ json })
    if (action === 'current') return reply({ userId: 'member', providers: ['line'] })
    if (operation?.op === 'pins') return reply({ pins: [] })
    if (operation?.op === 'team')
      return reply({
        canDelete: false,
        canManage: false,
        candidates: [],
        roster: [
          {
            team: 'eng',
            role: 'member',
            label: '小明',
            roleAction: null,
            userId: 'a',
            canDrop: false,
          },
        ],
      })
    if (operation?.op === 'positions')
      return reply({
        canManage: false,

        teams: [],
        departments: [{ team: 'eng', code: 'ENG' }],
        catalog: [
          { code: 'ENG', name: '工程', maxGrade: 0, revision: 1, active: true },
          { code: 'ENG3', name: '工程師', maxGrade: 9, revision: 1, active: true },
        ],
        assignments: ['小明', '小華'].map((label, i) => ({
          label,
          id: String(i),
          team: 'eng',
          user: i ? 'b' : 'a',
          jobCode: 'ENG32',
          title: '工程師',
        })),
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
  await page.getByRole('button', { name: 'ENG32 · 2 人' }).click()
  await expect(page.getByText('小華', { exact: true })).toBeVisible()
  await expect(page.getByLabel('ENG32 公式')).toHaveCount(0)
  await page.getByRole('link', { name: /團隊成員與任職/ }).click()
  await expect(page.getByText('工程師 · ENG32')).toBeVisible()
  await expect(page.getByRole('button', { name: '任職管理' })).toHaveCount(0)
})

test('team schedule, leave review and automatic mobile time records', async ({ page }) => {
  const calls: Array<Record<string, unknown>> = []
  const window = { startAt: 1719907200123, endAt: 1719910800123 }
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (action === 'workspace')
      return route.fulfill({
        json: {
          kind: 'organization',
          org: 'studio',
          name: 'Studio',
          role: 'owner',
          canAdmin: true,
          payroll: true,
          salaries: true,
          repos: [],
          teams: [],
          projects: [],
        },
      })
    if (operation?.action === 'timeView')
      return route.fulfill({
        json: {
          members:
            operation.section === 'scheduling'
              ? [{ accountId: 'staff', team: 'eng', label: '@member' }]
              : [],
          rows:
            operation.section === 'leave'
              ? [
                  {
                    ...window,
                    id: 'l',
                    label: '@member',
                    detail: '特休 · 有薪',
                    status: 'pending',
                    canCancel: false,
                    canCorrect: false,
                    canDecide: true,
                  },
                ]
              : operation.section === 'timesheet'
                ? [
                    {
                      ...window,
                      id: 'work',
                      label: '本人',
                      detail: '出勤',
                      status: 'approved',
                      canCancel: false,
                      canCorrect: false,
                      canDecide: false,
                    },
                    {
                      ...window,
                      id: 'miss',
                      label: '本人',
                      detail: '缺少打卡',
                      status: 'missing',
                      canCancel: false,
                      canCorrect: true,
                      canDecide: false,
                    },
                  ]
                : [],
        },
      })
    calls.push(operation)
    return route.fulfill({ json: { id: 'ok' } })
  })
  await page.goto('/studio?section=scheduling')
  await page.getByLabel('團隊與成員').selectOption({ label: 'eng · @member' })
  await page.getByLabel('開始', { exact: true }).fill('2035-07-01T09:00')
  await page.getByLabel('結束', { exact: true }).fill('2035-07-01T18:00')
  await page.getByRole('button', { name: '新增排班' }).click()
  await expect(page.getByText('已更新', { exact: true })).toBeVisible()
  expect(calls.pop()).toMatchObject({ action: 'planShift', accountId: 'staff', team: 'eng' })
  await page.goto('/studio?section=leave')
  await page.getByLabel('審核理由').fill('確認')
  await page.getByRole('button', { name: '核准', exact: true }).click()
  await expect(page.getByText('已更新', { exact: true })).toBeVisible()
  expect(calls.pop()).toMatchObject({ action: 'decideLeave', status: 'approved', id: 'l' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/studio?section=timesheet')
  await expect(page.getByText('本人 · 出勤')).toBeVisible()
  await expect(page.getByText('已核准', { exact: true })).toBeVisible()
  await expect(page.locator('input[type=datetime-local]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '送出工時' })).toHaveCount(0)
  await page.getByLabel('補登理由').fill('忘記打卡')
  await page.getByRole('button', { name: '申請補登整班' }).press('Enter')
  await expect(page.getByText('已更新', { exact: true })).toBeVisible()
  expect(calls.pop()).toEqual({
    action: 'requestCorrection',
    id: 'miss',
    reason: '忘記打卡',
    organizationId: 'studio',
  })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
