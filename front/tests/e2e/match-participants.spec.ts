import { expect, test } from '@playwright/test'

test('match : jeu requis visible, notre équipe et adversaire dans des choix distincts', async ({ page }) => {
  const org = '11111111-1111-4111-8111-111111111111', revision = '22222222-2222-4222-8222-222222222222'
  const errors: string[] = [], participantReads: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const headers = { 'Access-Control-Allow-Origin': 'http://localhost:5173', 'Access-Control-Allow-Credentials': 'true' }
  await page.route('**/api/v1/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace('/api/v1/', '')
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    expect(request.method()).toBe('GET')
    let data: unknown = []
    if (path === 'auth/me') data = { id: 42, name: 'Manager esports', email: 'manager@example.test', email_verified: true, mfa: { required: true, enabled: true, verified: true } }
    if (path === 'system/status') data = { name: 'UCG', status: 'operational', api_version: 'v1' }
    if (path === 'active-organization') data = { context: { organization_id: org, actor_user_id: 42, name: 'Ultra Cyber Game', slug: 'ucg', timezone: 'UTC', language: 'fr', roles: ['member'], permissions: ['organization.view', 'sports.read', 'sports.write'], is_owner: false, membership_id: revision }, revision, confirmed: true }
    if (path === 'accessible-organizations') data = [{ id: org, name: 'Ultra Cyber Game', slug: 'ucg', roles: ['member'], is_owner: false, membership_id: revision }]
    if (path.endsWith('/matches/references/game')) data = [{ id: 'mlbb', label: 'MLBB' }, { id: 'valorant', label: 'VALORANT' }]
    if (path.endsWith('/matches/references/person')) data = [{ id: 'player', label: 'Joueur MLBB 1' }]
    if (url.searchParams.has('game_id')) {
      participantReads.push(path)
      if (url.searchParams.get('game_id') === 'mlbb') {
        if (path.endsWith('/references/team')) data = [{ id: 'our-team', label: 'UCG MLBB' }]
        if (path.endsWith('/references/opponent_snapshot')) data = [{ id: 'opponent', label: 'Team X' }]
      }
    }
    await route.fulfill({ headers, json: { data, meta: { current_page: 1, last_page: 1, total: Array.isArray(data) ? data.length : 1 } } })
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/?rubrique=matchs&outil=matchs')
  await page.getByRole('button', { name: 'Nouveau match', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Nouveau match', exact: true })
  const participants = dialog.getByRole('group', { name: 'Participants du match', exact: true })
  await expect(dialog.getByLabel('Nature du participant', { exact: true })).toHaveCount(0)
  await expect(participants.getByText(/Choisissez le jeu du match juste au-dessus/)).toBeVisible()
  for (const label of ['Choisir notre équipe', 'Choisir un adversaire', 'Choisir un joueur']) await expect(dialog.getByLabel(label, { exact: true })).toBeDisabled()
  expect(participantReads).toHaveLength(0)
  const game = dialog.getByLabel('Jeu du match', { exact: true })
  await game.selectOption('mlbb')
  await dialog.getByLabel('Choisir notre équipe', { exact: true }).selectOption('our-team')
  await dialog.getByRole('button', { name: 'Ajouter notre équipe', exact: true }).click()
  await dialog.getByLabel('Choisir un adversaire', { exact: true }).selectOption('opponent')
  await dialog.getByRole('button', { name: 'Ajouter l’adversaire', exact: true }).click()
  const added = dialog.getByRole('region', { name: 'Participants ajoutés au match', exact: true })
  await expect(added.getByRole('listitem')).toHaveCount(2)
  await expect(added.getByText('1. UCG MLBB', { exact: true })).toBeVisible()
  await expect(added.getByText('2. Team X', { exact: true })).toBeVisible()
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    await game.scrollIntoViewIfNeeded()
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if ([1440, 390].includes(width)) await page.screenshot({ path: 'reports/match-participants/choices-' + width + '.png' })
  }
  await game.selectOption('valorant')
  await expect(added.getByRole('listitem')).toHaveCount(0)
  await expect(dialog.getByText(/Aucune équipe disponible pour ce jeu/)).toBeVisible()
  await expect(dialog.getByText(/Aucun adversaire autorisé disponible pour ce jeu/)).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Ajouter notre équipe', exact: true })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Fermer la fenêtre', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(errors).toEqual([])
})
