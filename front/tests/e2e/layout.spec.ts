import { openWorkspaceRecord } from './navigation'
import { expect, test, type Page } from '@playwright/test'

type Profile = 'manager' | 'coach' | 'player' | 'superadmin'
async function mockWorkspace(page: Page, profile: Profile = 'manager') {
  const org = '11111111-1111-4111-8111-111111111111', revision = '22222222-2222-4222-8222-222222222222'
  const permissions = profile === 'player' ? ['organization.view', 'sports.read', 'calendar.read', 'calendar.invitations.respond', 'availability.self']
    : profile === 'coach' ? ['organization.view', 'sports.read', 'calendar.read', 'calendar.write', 'availability.read', 'availability.manage']
      : ['organization.view', 'sports.read', 'games.manage', 'teams.manage', 'calendar.read', 'calendar.write', 'roles.assign', 'roles.manage', 'memberships.manage', 'invitations.manage']
  const roles = ['Manager esports', 'Coach', 'Joueur', 'Analyste performance', 'Responsable académie', 'Responsable administratif et financier', 'Responsable communication et partenariats', 'Direction / Validation']
  const errors: string[] = [], reads: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const headers = { 'Access-Control-Allow-Origin': 'http://localhost:5173', 'Access-Control-Allow-Credentials': 'true' }
  await page.route('**/api/v1/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace('/api/v1/', '')
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    expect(request.method()).toBe('GET')
    reads.push(path)
    let data: unknown = [], extra = {}
    if (path === 'auth/me') data = { id: 42, name: profile === 'superadmin' ? 'Superadmin' : 'Membre UCG', email: 'account@example.test', email_verified: true, can_provision_clients: profile === 'superadmin', mfa: { required: true, enabled: true, verified: true } }
    if (path === 'system/status') data = { name: 'UCG', status: 'operational', api_version: 'v1' }
    if (path === 'active-organization') data = { context: profile === 'superadmin' ? null : { organization_id: org, actor_user_id: 42, name: 'Ultra Cyber Game', slug: 'ucg', timezone: 'UTC', language: 'fr', roles: ['member'], permissions, is_owner: false, membership_id: revision }, revision, confirmed: true }
    if (path === 'accessible-organizations') data = [{ id: org, name: 'Ultra Cyber Game', slug: 'ucg', roles: ['member'], is_owner: false, membership_id: revision }]
    if (path.endsWith('/permission-catalogue')) data = { can_manage: true, scope_types: ['organization'], permissions: [{ key: 'sports.read', privileged: false, organization_only: false }] }
    if (path.endsWith('/roles')) data = roles.map((name, i) => ({ id: 'role-' + i, key: 'role-' + i, name, active: true, privileged: true, permissions: ['sports.read'], version: revision }))
    if (path.endsWith('/games')) data = [{ id: org, name: 'Mobile Legends', enabled: true, available: true }]
    if (path.endsWith('/teams') && !path.includes('/calendar/')) data = [0, 1, 2].map(i => ({ id: 'team-' + i, name: 'MLBB ' + (i + 1), game_id: org, game_name: 'Mobile Legends', kind: 'first', status: 'active', season: '2027', slug: 'mlbb-' + i, version: revision }))
    if (path.endsWith('/calendar/activities')) extra = { calendar: { display_timezone: 'UTC', viewer_timezone: 'UTC' } }
    await route.fulfill({ headers, json: { data, meta: { current_page: 1, last_page: 1, total: Array.isArray(data) ? data.length : 1, request_id: 'layout-review' }, ...extra } })
  })
  return { errors, reads }
}

test('navigation globale : pages directes, recherche, retour arrière et fiche équipe', async ({ page }) => {
  const { errors, reads } = await mockWorkspace(page)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/?rubrique=equipes&outil=jeux')
  await expect(page.getByRole('heading', { name: 'Mobile Legends' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Jeux', exact: true, level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Jeux de l’organisation' })).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Navigation principale', exact: true })).toHaveCount(1)
  await expect(page.getByRole('navigation', { name: 'Outils de l’organisation' })).toHaveCount(0)
  await page.screenshot({ path: 'reports/layout/jeux-bureau.png', fullPage: true })
  await page.getByRole('link', { name: 'Équipes', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'MLBB 1', exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Mobile Legends' })).toBeVisible()
  const search = page.getByRole('searchbox', { name: 'Rechercher une page…' })
  await search.fill('equipe')
  await page.getByRole('navigation', { name: 'Pages accessibles' }).getByRole('link', { name: 'Équipes', exact: true }).click()
  await expect(search).toHaveValue('')
  await openWorkspaceRecord(page, page.locator('main'), 'MLBB 1')
  await page.getByRole('button', { name: 'Effectif et historique', exact: true }).click()
  const tabs = page.getByRole('group', { name: 'Rubriques de l’équipe' })
  await expect(tabs.getByRole('button', { name: 'Effectif', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await tabs.getByRole('button', { name: 'Compositions', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Compositions et instantanés MLBB 1' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('link', { name: 'Mes convocations', exact: true }).click()
  await expect(page.getByText('Aucune convocation accessible.')).toBeVisible()
  expect(reads.some(path => path.includes('/calendar/activities'))).toBe(false)
  expect(errors).toEqual([])
})

test('layout responsive : une navigation mobile, aucun débordement et mêmes pages', async ({ page }) => {
  const { errors } = await mockWorkspace(page)
  await page.goto('/?rubrique=acces&outil=roles')
  await expect(page.getByRole('link', { name: /Coach.*Ouvrir la fiche/ })).toBeVisible()
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (width < 1024) {
      await expect(page.getByRole('navigation', { name: 'Navigation principale', exact: true })).toBeHidden()
      await page.getByRole('button', { name: 'Menu', exact: true }).click()
      const dialog = page.getByRole('dialog', { name: 'Menu', exact: true })
      await expect(dialog).toBeVisible()
      await expect(dialog.getByRole('link', { name: 'Jeux', exact: true })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
    } else await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeHidden()
    if ([1440, 390].includes(width)) await page.screenshot({ path: 'reports/layout/roles-' + width + '.png', fullPage: true })
  }
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('dialog', { name: 'Menu', exact: true }).getByRole('link', { name: 'Jeux', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Mobile Legends' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Menu' })).toHaveCount(0)
  expect(errors).toEqual([])
})

for (const profile of ['coach', 'player', 'superadmin'] as const) {
  test('même layout et permissions respectées pour ' + profile, async ({ page }) => {
    const { errors, reads } = await mockWorkspace(page, profile)
    await page.goto(profile === 'superadmin' ? '/?espace=clients' : '/?rubrique=calendrier')
    const navigation = page.getByRole('navigation', { name: 'Navigation principale', exact: true })
    await expect(navigation).toBeVisible()
    if (profile === 'superadmin') {
      await expect(page.getByRole('button', { name: 'Ajouter un client et son organisation' })).toBeVisible()
      await expect(navigation.getByRole('link', { name: 'Clients', exact: true })).toBeVisible()
      await expect(navigation.getByRole('link', { name: 'Calendrier', exact: true })).toHaveCount(0)
    } else {
      await expect(page.getByText('Aucune activité accessible dans cette période.')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Ouvrir le calendrier' })).toHaveCount(0)
      await expect(navigation.getByRole('link', { name: 'Rôles', exact: true })).toHaveCount(0)
      await expect(navigation.getByRole('link', { name: 'Clients', exact: true })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Nouvelle activité', exact: true })).toHaveCount(profile === 'coach' ? 1 : 0)
      expect(reads.some(path => path.includes('/roles'))).toBe(false)
    }
    expect(errors).toEqual([])
  })
}
