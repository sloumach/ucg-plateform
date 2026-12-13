import { expect, test } from '@playwright/test'

test('activité : sept joueurs sélectionnés sans doublon, grille compacte et mobile', async ({ page }) => {
  const org = '11111111-1111-4111-8111-111111111111', revision = '22222222-2222-4222-8222-222222222222'
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const headers = { 'Access-Control-Allow-Origin': 'http://localhost:5173', 'Access-Control-Allow-Credentials': 'true' }
  await page.route('**/api/v1/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace('/api/v1/', '')
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    expect(request.method()).toBe('GET')
    let data: unknown = []
    if (path === 'auth/me') data = { id: 42, name: 'Manager esports', email: 'manager@example.test', email_verified: true, mfa: { required: true, enabled: true, verified: true } }
    if (path === 'system/status') data = { name: 'UCG', status: 'operational', api_version: 'v1' }
    if (path === 'active-organization') data = { context: { organization_id: org, actor_user_id: 42, name: 'Ultra Cyber Game', slug: 'ucg', timezone: 'UTC', language: 'fr', roles: ['member'], permissions: ['organization.view', 'calendar.read', 'calendar.write'], is_owner: false, membership_id: revision }, revision, confirmed: true }
    if (path === 'accessible-organizations') data = [{ id: org, name: 'Ultra Cyber Game', slug: 'ucg', roles: ['member'], is_owner: false, membership_id: revision }]
    if (path.endsWith('/calendar/people')) data = Array.from({ length: 7 }, (_, i) => ({ id: 'player-' + i, label: 'Joueur MLBB ' + (i + 1) }))
    if (path.endsWith('/calendar/resources')) data = Array.from({ length: 3 }, (_, i) => ({ id: 'room-' + i, key: 'room-' + i, label: 'Salle ' + (i + 1), kind: 'room', status: 'active', version: revision }))
    await route.fulfill({ headers, json: { data, meta: { current_page: 1, last_page: 1, total: Array.isArray(data) ? data.length : 1 }, calendar: { viewer_timezone: 'UTC', display_timezone: 'UTC' } } })
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/?rubrique=calendrier&outil=activites')
  await page.getByRole('button', { name: 'Nouvelle activité', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Nouvelle activité', exact: true })
  const participants = dialog.getByRole('group', { name: /^Participants/ })
  await expect(participants.getByRole('checkbox')).toHaveCount(7)
  for (let i = 1; i <= 7; i++) await participants.getByRole('checkbox', { name: 'Joueur MLBB ' + i, exact: true }).check()
  await expect(participants).toHaveAccessibleName('Participants (7/50)')
  for (let i = 1; i <= 7; i++) {
    await expect(participants.getByText('Joueur MLBB ' + i, { exact: true })).toHaveCount(1)
    await expect(participants.getByRole('checkbox', { name: 'Joueur MLBB ' + i, exact: true })).toBeChecked()
  }
  await expect(participants.getByRole('button', { name: /Retirer/ })).toHaveCount(0)
  expect((await participants.boundingBox())!.height).toBeLessThan(360)
  const resources = dialog.getByRole('group', { name: /^Ressources réservées/ })
  await resources.getByRole('checkbox', { name: 'Salle 1', exact: true }).check()
  await resources.getByRole('checkbox', { name: 'Salle 2', exact: true }).check()
  await expect(resources.getByText('Salle 1', { exact: true })).toHaveCount(1)
  await expect(resources.getByRole('checkbox')).toHaveCount(3)
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    await participants.scrollIntoViewIfNeeded()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    if ([1440, 390].includes(width)) await page.screenshot({ path: 'reports/calendar-pickers/participants-' + width + '.png' })
  }
  const first = participants.getByRole('checkbox', { name: 'Joueur MLBB 1', exact: true })
  await first.focus()
  await page.keyboard.press('Space')
  await expect(first).not.toBeChecked()
  await expect(first).toBeFocused()
  await expect(participants).toHaveAccessibleName('Participants (6/50)')
  await dialog.getByRole('button', { name: 'Fermer la fenêtre', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(errors).toEqual([])
})
