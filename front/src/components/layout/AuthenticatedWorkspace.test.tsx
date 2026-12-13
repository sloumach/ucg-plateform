import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthenticatedUser } from '../../api/auth'
import { tenancyRequest, type ActiveOrganization } from '../../api/tenancy'
import { NotificationProvider } from '../feedback/NotificationProvider'
import { AuthenticatedWorkspace } from './AuthenticatedWorkspace'

vi.mock('../../api/tenancy', () => ({ tenancyRequest: vi.fn() }))
const org = '11111111-1111-4111-8111-111111111111'
const revision = '22222222-2222-4222-8222-222222222222'
const user: AuthenticatedUser = { id: 42, name: 'Manager UCG', email: 'manager@example.test', email_verified: true, mfa: { required: true, enabled: true, verified: true } }
const basePermissions = ['organization.view', 'sports.read', 'teams.manage', 'games.manage', 'calendar.read', 'calendar.write', 'calendar.invitations.respond']
let permissions: string[]
const page = (data: unknown[]) => ({ data, meta: { current_page: 1, last_page: 1, total: data.length } })

function mount(account = user) {
  function Workspace() {
    const [context, setContext] = useState<ActiveOrganization['context']>(null)
    return <NotificationProvider><AuthenticatedWorkspace user={account} activeTenant={context} onContextChange={setContext} onAccountChanged={vi.fn()} onLogout={vi.fn()} loggingOut={false} /></NotificationProvider>
  }
  return render(<Workspace />)
}

describe('navigation commune de la plateforme', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/?rubrique=equipes&outil=jeux')
    permissions = [...basePermissions]
    vi.mocked(tenancyRequest).mockReset().mockImplementation(async (path) => {
      if (path === 'active-organization') return { data: { context: { organization_id: org, actor_user_id: 42, name: 'Ultra Cyber Game', slug: 'ucg', timezone: 'UTC', language: 'fr', roles: ['member'], permissions, is_owner: false, membership_id: 'membership' }, revision, confirmed: false } }
      if (path.startsWith('accessible-organizations')) return page([{ id: org, name: 'Ultra Cyber Game', slug: 'ucg', roles: ['member'], is_owner: false, membership_id: 'membership' }])
      if (path.includes('/games?')) return page([{ id: 'game', name: 'Mobile Legends', available: true, enabled: true }])
      if (path.includes('/teams?')) return page([{ id: 'team', name: 'MLBB', game_name: 'Mobile Legends', season: '2027', status: 'active', kind: 'first', version: revision }])
      return page([])
    })
  })

  it('ouvre les jeux directement et propose une seule navigation principale', async () => {
    mount()
    expect(await screen.findByRole('heading', { name: 'Jeux', level: 1 })).toBeVisible()
    expect(await screen.findByRole('heading', { name: 'Mobile Legends' })).toBeVisible()
    const navigation = screen.getByRole('navigation', { name: 'Navigation principale' })
    expect(within(navigation).getByRole('link', { name: 'Jeux' })).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('navigation', { name: 'Outils de l’organisation' })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Outils' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Jeux de l’organisation' })).not.toBeInTheDocument()
  })

  it('navigue directement et respecte le retour arrière sans bouton d’ouverture intermédiaire', async () => {
    const interaction = userEvent.setup()
    mount()
    await screen.findByRole('heading', { name: 'Mobile Legends' })
    await interaction.click(screen.getByRole('link', { name: 'Équipes' }))
    expect(await screen.findByRole('heading', { name: 'MLBB' })).toBeVisible()
    expect(window.location.search).toBe('?rubrique=equipes&outil=liste')
    expect(screen.queryByRole('button', { name: 'Équipes de l’organisation' })).not.toBeInTheDocument()
    await act(async () => { window.history.replaceState(null, '', '/?rubrique=equipes&outil=jeux'); window.dispatchEvent(new PopStateEvent('popstate')) })
    expect(await screen.findByRole('heading', { name: 'Mobile Legends' })).toBeVisible()
  })

  it('recherche uniquement parmi les pages accessibles puis ouvre le résultat', async () => {
    const interaction = userEvent.setup()
    mount()
    await screen.findByRole('heading', { name: 'Mobile Legends' })
    const search = screen.getByRole('searchbox', { name: 'Rechercher une page…' })
    await interaction.type(search, 'equipe')
    const results = screen.getByRole('navigation', { name: 'Pages accessibles' })
    await interaction.click(within(results).getByRole('link', { name: 'Équipes' }))
    expect(await screen.findByRole('heading', { name: 'MLBB' })).toBeVisible()
    expect(search).toHaveValue('')
    await interaction.type(search, 'contrat')
    expect(screen.getByText('Aucune page accessible ne correspond.')).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Contrats' })).not.toBeInTheDocument()
  })

  it('refuse une URL directe vers une page sans permission', async () => {
    permissions = ['organization.view']
    mount()
    await screen.findByRole('heading', { name: 'Mes organisations' })
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' })
    expect(within(nav).queryByRole('link', { name: 'Jeux' })).not.toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Calendrier' })).not.toBeInTheDocument()
    expect(vi.mocked(tenancyRequest).mock.calls.some(([path]) => path.includes('/games'))).toBe(false)
  })

  it('ouvre une page depuis la recherche au clavier', async () => {
    const interaction = userEvent.setup()
    mount()
    await screen.findByRole('heading', { name: 'Mobile Legends' })
    const search = screen.getByRole('searchbox', { name: 'Rechercher une page…' })
    await interaction.type(search, 'equipe{Enter}')
    expect(await screen.findByRole('heading', { name: 'MLBB' })).toBeVisible()
    expect(search).toHaveValue('')
  })

  it('retire les pages après la révocation des permissions', async () => {
    mount()
    await screen.findByRole('heading', { name: 'Mobile Legends' })
    permissions = ['organization.view']
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Jeux' })).not.toBeInTheDocument())
    expect(screen.queryByRole('heading', { name: 'Mobile Legends' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Mes équipes autorisées', level: 1 })).toBeVisible()
  })

  it('ne charge pas un module d’organisation masqué derrière la page du compte', async () => {
    window.history.replaceState(null, '', '/?espace=compte&rubrique=equipes&outil=jeux')
    mount()
    await screen.findByRole('heading', { name: 'Mon compte', level: 1 })
    await waitFor(() => expect(screen.getByRole('link', { name: 'Jeux' })).toBeInTheDocument())
    expect(vi.mocked(tenancyRequest).mock.calls.some(([path]) => path.includes('/games'))).toBe(false)
  })

  it('propose les convocations comme page directe sans charger les activités', async () => {
    window.history.replaceState(null, '', '/?rubrique=calendrier&outil=convocations')
    mount()
    expect(await screen.findByRole('heading', { name: 'Mes convocations', level: 1 })).toBeVisible()
    expect(await screen.findByText('Aucune convocation accessible.')).toBeVisible()
    expect(vi.mocked(tenancyRequest).mock.calls.some(([path]) => path.includes('/calendar/activities'))).toBe(false)
    expect(screen.queryByRole('button', { name: 'Consulter les convocations' })).not.toBeInTheDocument()
  })

  it('ouvre le menu mobile et le ferme après le choix d’une page', async () => {
    const interaction = userEvent.setup()
    mount()
    await screen.findByRole('heading', { name: 'Mobile Legends' })
    await interaction.click(screen.getByRole('button', { name: 'Menu' }))
    const menu = screen.getByRole('dialog', { name: 'Menu' })
    expect(menu).toBeVisible()
    await interaction.click(within(menu).getByRole('link', { name: 'Équipes' }))
    expect(await screen.findByRole('heading', { name: 'MLBB' })).toBeVisible()
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
    expect(document.body.style.overflow).toBe('')
  })

  it('garde la même structure avec les accès propres au superadmin', async () => {
    mount({ ...user, name: 'Superadmin', can_provision_clients: true })
    expect(await screen.findByRole('link', { name: 'Clients' })).toBeVisible()
    expect(screen.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible()
  })
})

