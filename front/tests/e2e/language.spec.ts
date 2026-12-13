import { expect, test } from '@playwright/test'

test('switches the interface and API language while keeping the current page and organization', async ({ page }) => {
  const organizationId = '11111111-1111-4111-8111-111111111111'
  const revision = '22222222-2222-4222-8222-222222222222'
  const account = { id: 42, name: 'Alex', email: 'alex@example.test', email_verified: true,
    mfa: { required: false, enabled: false, verified: false } }
  const organization = { id: organizationId, slug: 'ucg', name: 'Ultra Cyber Game', roles: ['member'], is_owner: false, membership_id: revision }
  let signedIn = false

  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.split('/api/v1/')[1]
    if (path === 'auth/me' && !signedIn) return route.fulfill({ status: 401, json: {} })
    const data = path === 'auth/me' ? account : path === 'system/status'
      ? { name: 'UCG', api_version: 'v1', status: 'operational' }
      : path === 'active-organization'
        ? { context: { ...organization, organization_id: organizationId, timezone: 'UTC', language: 'fr', actor_user_id: 42, permissions: ['organization.view'] }, revision, confirmed: true }
        : path === 'accessible-organizations' ? [organization] : []
    await route.fulfill({ json: { data, meta: { request_id: 'language-test', current_page: 1, last_page: 1, total: 0 } } })
  })

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible()

  const englishRequest = page.waitForRequest((request) => request.url().endsWith('/auth/me') && request.headers()['accept-language'] === 'en')
  await page.getByLabel('Langue de l’interface').selectOption('en')
  await englishRequest
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  signedIn = true
  const profileUrl = '/?espace=compte&vue=profil'
  await page.goto(profileUrl)
  await expect(page.getByRole('group', { name: 'Organizational context' })).toHaveText('Ultra Cyber Game')
  await expect(page.getByLabel('Interface language')).toHaveValue('en')
  await page.getByLabel('Interface language').selectOption('fr')
  await expect(page.getByLabel('Langue de l’interface')).toHaveValue('fr')
  await expect(page).toHaveURL(profileUrl)
  await expect(page.getByRole('group', { name: 'Contexte d’organisation' })).toHaveText('Ultra Cyber Game')
})
