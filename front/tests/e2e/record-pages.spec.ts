import { expect, test, type Page } from '@playwright/test'

const org = '11111111-1111-4111-8111-111111111111', revision = '22222222-2222-4222-8222-222222222222'
async function fixture(page: Page, writable = true) {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const headers = { 'Access-Control-Allow-Origin': 'http://localhost:5173', 'Access-Control-Allow-Credentials': 'true' }
  await page.route('**/api/v1/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace('/api/v1/', '')
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    expect(request.method()).toBe('GET')
    let data: unknown = [], meta = { current_page: 1, last_page: 1, total: 0 }
    if (path === 'auth/me') data = { id: 42, name: 'Manager esports', email: 'manager@example.test', email_verified: true, mfa: { required: true, enabled: true, verified: true } }
    if (path === 'system/status') data = { name: 'UCG', status: 'operational', api_version: 'v1' }
    if (path === 'active-organization') data = { context: { organization_id: org, actor_user_id: 42, name: 'Ultra Cyber Game', slug: 'ucg', timezone: 'UTC', language: 'fr', roles: ['member'], permissions: ['organization.view', 'sports.read', 'calendar.read', ...(writable ? ['teams.manage', 'games.manage', 'roles.assign', 'roles.manage'] : [])], is_owner: false, membership_id: revision }, revision, confirmed: true }
    if (path === 'accessible-organizations') data = [{ id: org, name: 'Ultra Cyber Game', slug: 'ucg', roles: ['member'], is_owner: false, membership_id: revision }]
    if (path.endsWith('/permission-catalogue')) data = { can_manage: writable, scope_types: ['organization'], permissions: [{ key: 'sports.read', privileged: false, organization_only: false }] }
    if (path.endsWith('/roles')) data = ['Manager esports', 'Coach', 'Joueur'].map((name, i) => ({ id: 'role-' + i, key: 'role-' + i, name, active: true, privileged: true, permissions: ['sports.read'], version: revision }))
    if (path.endsWith('/games')) data = [{ id: 'game', name: 'Mobile Legends', enabled: true, available: true }]
    if (path.endsWith('/teams')) {
      const current = Number(url.searchParams.get('page') ?? 1)
      data = [{ id: 'team-' + current, name: 'MLBB ' + current, game_id: 'game', game_name: 'Mobile Legends', kind: 'first', status: 'active', season: '2027', slug: 'mlbb-' + current, version: revision }]
      meta = { current_page: current, last_page: 2, total: 2 }
    }
    if (Array.isArray(data) && !path.endsWith('/teams')) meta.total = data.length
    await route.fulfill({ headers, json: { data, meta } })
  })
  return errors
}

test('équipe : carte simple, page dédiée, actions et formulaires en modale', async ({ page }) => {
  const errors = await fixture(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/?rubrique=equipes&outil=liste')
  await expect(page.getByRole('link', { name: /MLBB 1/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Effectif et historique', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Modifier l’équipe', exact: true })).toHaveCount(0)
  await page.screenshot({ path: 'reports/record-pages/equipes-liste.png' })
  await page.getByRole('link', { name: /MLBB 1/ }).click()
  await expect(page).toHaveURL(/fiche=equipes%2Fteam-1/)
  await expect(page.getByRole('heading', { name: 'MLBB 1', level: 2 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Créer une équipe', exact: true })).toHaveCount(0)
  await page.screenshot({ path: 'reports/record-pages/equipe-detail.png' })
  await page.getByRole('button', { name: 'Modifier l’équipe', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Modifier l’équipe · MLBB 1', exact: true })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: 'Effectif et historique', exact: true }).click()
  const roster = page.getByRole('dialog', { name: 'MLBB 1', exact: true })
  await expect(roster).toBeVisible()
  await roster.getByRole('button', { name: 'Fermer l’effectif', exact: true }).click()
  await page.getByRole('button', { name: 'Archiver l’équipe', exact: true }).click()
  const confirmation = page.getByRole('region', { name: 'Confirmer l’action', exact: true })
  await expect(confirmation).toContainText('Ultra Cyber Game')
  await confirmation.getByRole('button', { name: 'Annuler', exact: true }).click()
  await page.goBack()
  await expect(page.getByRole('link', { name: /MLBB 1/ })).toBeFocused()
  expect(errors).toEqual([])
})

test('pagination et lien direct : la fiche reste accessible après actualisation', async ({ page }) => {
  const errors = await fixture(page)
  await page.goto('/?rubrique=equipes&outil=liste')
  await page.getByRole('button', { name: 'Page suivante', exact: true }).click()
  await page.getByRole('link', { name: /MLBB 2/ }).click()
  await expect(page.getByRole('heading', { name: 'MLBB 2', level: 2 })).toBeVisible()
  const href = page.url()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'MLBB 2', level: 2 })).toBeVisible()
  await page.getByRole('button', { name: 'Retour à la liste', exact: true }).click()
  await expect(page.getByRole('link', { name: /MLBB 2/ })).toBeVisible()
  await page.goto(href)
  await expect(page.getByRole('heading', { name: 'MLBB 2', level: 2 })).toBeVisible()
  await page.getByRole('link', { name: 'Jeux', exact: true }).click()
  expect(new URL(page.url()).searchParams.has('fiche')).toBe(false)
  expect(new URL(page.url()).searchParams.has('vue-liste')).toBe(false)
  expect(errors).toEqual([])
})

test('rôles et mobile : mêmes cartes et page lisible de 320 à 1440 px', async ({ page }) => {
  const errors = await fixture(page)
  await page.goto('/?rubrique=acces&outil=roles')
  await expect(page.getByRole('button', { name: 'Modifier le rôle Coach', exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: /Coach/ }).click()
  await expect(page.getByRole('button', { name: 'Modifier le rôle Coach', exact: true })).toBeVisible()
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (width === 390) await page.screenshot({ path: 'reports/record-pages/role-mobile.png' })
  }
  expect(errors).toEqual([])
})

test('lecture seule : la fiche n’ajoute aucun droit de modification', async ({ page }) => {
  const errors = await fixture(page, false)
  await page.goto('/?rubrique=equipes&outil=liste')
  await page.getByRole('link', { name: /MLBB 1/ }).click()
  await expect(page.getByRole('heading', { name: 'MLBB 1', level: 2 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Modifier l’équipe', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Archiver l’équipe', exact: true })).toHaveCount(0)
  await page.goto('/?rubrique=equipes&outil=liste&fiche=equipes%2Finaccessible')
  await expect(page.getByText('Cette fiche n’est plus accessible dans cette liste.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Modifier l’équipe', exact: true })).toHaveCount(0)
  expect(errors).toEqual([])
})
