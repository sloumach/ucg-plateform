import { openWorkspaceRecord } from './navigation'
import { expect, test, type Page } from '@playwright/test'

const org = '11111111-1111-4111-8111-111111111111'
const revision = '22222222-2222-4222-8222-222222222222'
const people = Array.from({ length: 8 }, (_, i) => ({ id: 'player-' + i, pseudonym: 'Joueur MLBB ' + (i + 1), status: 'active', version: revision, language: 'fr', timezone: 'UTC', game_profiles_count: 0 }))

async function fixture(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const headers = { 'Access-Control-Allow-Origin': 'http://localhost:5173', 'Access-Control-Allow-Credentials': 'true' }
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request(), path = new URL(request.url()).pathname.replace('/api/v1/', '')
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    expect(request.method()).toBe('GET')
    let data: unknown = []
    if (path === 'auth/me') data = { id: 42, name: 'Manager esports', email: 'manager@example.test', email_verified: true, mfa: { required: true, enabled: true, verified: true } }
    if (path === 'system/status') data = { name: 'UCG', status: 'operational', api_version: 'v1' }
    if (path === 'active-organization') data = { context: { organization_id: org, actor_user_id: 42, name: 'Ultra Cyber Game', slug: 'ucg', timezone: 'UTC', language: 'fr', roles: ['member'], permissions: ['organization.view', 'sports.read', 'sports.write', 'teams.manage'], is_owner: false, membership_id: revision }, revision, confirmed: true }
    if (path === 'accessible-organizations') data = [{ id: org, name: 'Ultra Cyber Game', slug: 'ucg', roles: ['member'], is_owner: false, membership_id: revision }]
    if (path.endsWith('/people')) data = people
    if (path.includes('/people/player-')) data = people.find((person) => path.endsWith('/' + person.id)) ?? []
    if (path.endsWith('/departure')) data = { departed: false, person_version: revision }
    if (path.endsWith('/game-profile-catalogue')) data = { games: [] }
    if (path.endsWith('/games')) data = [{ id: 'game', name: 'MLBB', enabled: true, available: true }]
    if (path.endsWith('/teams')) data = [{ id: 'team', name: 'MLBB', game_id: 'game', game_name: 'MLBB', status: 'active', kind: 'first', season: '2027', slug: 'mlbb', version: revision }]
    await route.fulfill({ headers, json: { data, meta: { current_page: 1, last_page: 1, total: Array.isArray(data) ? data.length : 1 } } })
  })
  return errors
}

test('fiche joueur : fenêtre dédiée, fermeture clavier et retour à la même position', async ({ page }) => {
  const errors = await fixture(page)
  await page.setViewportSize({ width: 1440, height: 720 })
  await page.goto('/?rubrique=personnes&outil=fiches')
  const trigger = page.getByRole('button', { name: 'Ouvrir la fiche Joueur MLBB 8', exact: true })
  await trigger.scrollIntoViewIfNeeded()
  const position = await page.evaluate(() => scrollY)
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Joueur MLBB 8', exact: true })
  await expect(dialog).toBeVisible()
  expect(await dialog.evaluate(element => element.matches(':modal'))).toBe(true)
  await expect(dialog.getByRole('heading', { name: 'Joueur MLBB 8', exact: true })).toBeFocused()
  await page.screenshot({ path: 'reports/editor-windows/fiche-joueur-bureau.png' })
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  expect(await page.evaluate(() => scrollY)).toBe(position)
  expect(errors).toEqual([])
})

test('effectif : actions compactes, formulaire distinct et confirmation dans la bonne fenêtre', async ({ page }) => {
  const errors = await fixture(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/?rubrique=equipes&outil=liste')
  await openWorkspaceRecord(page, page.locator('main'))
  await page.getByRole('button', { name: 'Effectif et historique', exact: true }).click()
  const roster = page.getByRole('dialog', { name: 'MLBB', exact: true })
  await expect(roster).toBeVisible()
  const close = roster.getByRole('button', { name: 'Fermer l’effectif', exact: true })
  const add = roster.getByRole('button', { name: 'Ajouter une appartenance', exact: true })
  await expect(close).toHaveCount(1)
  for (const button of [close, add]) {
    expect((await button.boundingBox())!.width).toBeLessThan((await roster.boundingBox())!.width / 2)
  }
  await add.click()
  const editor = page.getByRole('dialog', { name: 'Ajouter une appartenance', exact: true })
  await expect(editor).toBeVisible()
  const form = editor.getByRole('form', { name: 'Enregistrer l’appartenance', exact: true })
  await form.getByLabel('Personne de l’organisation').selectOption('player-0')
  await form.getByLabel('Début de la période').fill('2027-01-01T12:00')
  await form.getByRole('button', { name: 'Enregistrer l’appartenance' }).click()
  const confirmation = editor.getByRole('region', { name: 'Confirmer l’action', exact: true })
  await expect(confirmation).toBeFocused()
  await expect(editor.getByRole('button', { name: 'Fermer la fenêtre', exact: true })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(editor).toBeVisible()
  await confirmation.getByRole('button', { name: 'Annuler', exact: true }).click()
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await editor.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if ([1440, 390].includes(width)) await page.screenshot({ path: 'reports/editor-windows/appartenance-' + width + '.png' })
  }
  await page.keyboard.press('Escape')
  await expect(editor).toHaveCount(0)
  await expect(roster).toBeVisible()
  await roster.getByRole('button', { name: 'Fermer l’effectif', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('')
  expect(errors).toEqual([])
})
