import { useState } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { tenancyRequest, type ActiveOrganization } from '../../api/tenancy'
import { ApiClientError } from '../../api/errors'
import type { MatchSelection } from '../../api/matches'
import { MatchParticipants } from './MatchReferences'

vi.mock('../../api/tenancy', () => ({ tenancyRequest: vi.fn() }))
const request = vi.mocked(tenancyRequest), invalid = vi.fn(), changed = vi.fn()
const active: ActiveOrganization = { context: { organization_id: 'alpha', name: 'Alpha', slug: 'alpha', timezone: 'UTC', language: 'fr', roles: ['member'], permissions: ['sports.read', 'sports.write'], actor_user_id: 42, is_owner: false, membership_id: 'member' }, revision: 'revision', confirmed: true }
const root = 'tenants/alpha/matches'
function Example({ game = 'mlbb', initial = [], disabled = false }: { game?: string; initial?: MatchSelection[]; disabled?: boolean }) {
  const [selected, setSelected] = useState(initial)
  return <MatchParticipants {...{ active, root, game, disabled, selected }} onInvalid={invalid} onChange={next => { changed(next); setSelected(next) }} />
}

beforeEach(() => {
  vi.resetAllMocks()
  request.mockImplementation(async path => {
    const url = new URL(path, 'http://example.test'), current = Number(url.searchParams.get('page') ?? 1)
    const type = url.pathname.split('/').at(-1)
    const data = type === 'team' ? [{ id: 'team-' + current, label: current === 1 ? 'UCG MLBB' : 'UCG Académie' }]
      : type === 'opponent_snapshot' ? [{ id: 'opponent', label: 'Team X' }] : [{ id: 'player', label: 'Joueur MLBB 1' }]
    return { data, meta: { current_page: current, last_page: type === 'team' ? 2 : 1, total: type === 'team' ? 2 : 1 } }
  })
})

describe('choix explicite des participants du match', () => {
  it('affiche les choix désactivés et explique le jeu requis sans charger de références', () => {
    render(<Example game="" />)
    expect(screen.getByRole('status')).toHaveTextContent('Choisissez le jeu du match juste au-dessus')
    for (const label of ['Choisir notre équipe', 'Choisir un adversaire', 'Choisir un joueur']) expect(screen.getByLabelText(label)).toBeDisabled()
    expect(screen.queryByLabelText('Nature du participant')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ajouter notre équipe' })).toBeDisabled()
    expect(request).not.toHaveBeenCalled()
  })

  it('ajoute notre équipe et un adversaire dans la même liste sans changer de type', async () => {
    const user = userEvent.setup()
    render(<Example />)
    await screen.findByRole('option', { name: 'UCG MLBB' })
    await user.selectOptions(screen.getByLabelText('Choisir notre équipe'), 'team-1')
    await user.click(screen.getByRole('button', { name: 'Ajouter notre équipe' }))
    await user.selectOptions(screen.getByLabelText('Choisir un adversaire'), 'opponent')
    await user.click(screen.getByRole('button', { name: 'Ajouter l’adversaire' }))
    expect(changed).toHaveBeenLastCalledWith([{ kind: 'team', source_id: 'team-1', label: 'UCG MLBB' }, { kind: 'opponent_snapshot', source_id: 'opponent', label: 'Team X' }])
    const added = within(screen.getByRole('region', { name: 'Participants ajoutés au match' }))
    expect(added.getAllByRole('listitem')).toHaveLength(2)
    expect(added.getByText('1. UCG MLBB')).toBeVisible()
    expect(added.getByText('2. Team X')).toBeVisible()
    await user.click(added.getByRole('button', { name: 'Retirer le participant UCG MLBB' }))
    expect(changed).toHaveBeenLastCalledWith([{ kind: 'opponent_snapshot', source_id: 'opponent', label: 'Team X' }])
    expect(request).toHaveBeenCalledWith(expect.stringContaining('/references/team?page=1&per_page=10&game_id=mlbb'), expect.objectContaining({ revision: active.revision }))
  })

  it('charge les autres pages et empêche un ajout en double', async () => {
    const user = userEvent.setup()
    render(<Example initial={[{ kind: 'team', source_id: 'team-1', label: 'UCG MLBB' }]} />)
    const teams = within(screen.getByRole('region', { name: 'Nos équipes' }))
    await teams.findByRole('option', { name: 'UCG MLBB' })
    await user.selectOptions(teams.getByLabelText('Choisir notre équipe'), 'team-1')
    expect(teams.getByRole('button', { name: 'Ajouter notre équipe' })).toBeDisabled()
    await user.click(teams.getByRole('button', { name: 'Page 2' }))
    await teams.findByRole('option', { name: 'UCG Académie' })
    await user.selectOptions(teams.getByLabelText('Choisir notre équipe'), 'team-2')
    await user.click(teams.getByRole('button', { name: 'Ajouter notre équipe' }))
    expect(changed.mock.lastCall?.[0]).toHaveLength(2)
  })

  it('explique séparément les listes vides, dont les adversaires non disponibles', async () => {
    request.mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, total: 0 } })
    render(<Example />)
    expect(await screen.findByText(/Aucune équipe disponible pour ce jeu/)).toBeVisible()
    expect(screen.getByText(/Aucun adversaire autorisé disponible pour ce jeu/)).toBeVisible()
    expect(screen.getByText('Aucun joueur disponible dans votre organisation.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Ajouter l’adversaire' })).toBeDisabled()
  })

  it('conserve les erreurs de lecture et l’invalidation du contexte sans afficher un faux état vide', async () => {
    request.mockRejectedValue(new ApiClientError('Accès refusé.', { status: 403 }))
    render(<Example />)
    await waitFor(() => expect(invalid).toHaveBeenCalled())
    expect(screen.getAllByText('Accès refusé.')).toHaveLength(3)
    expect(screen.queryByText(/Aucun adversaire autorisé disponible/)).not.toBeInTheDocument()
  })

  it.each([true, false])('verrouille les ajouts si le formulaire est bloqué ou atteint 100 participants (désactivé : %s)', async disabled => {
    const user = userEvent.setup()
    render(<Example disabled={disabled} initial={disabled ? [] : Array.from({ length: 100 }, (_, i) => ({ kind: 'person', source_id: 'person-' + i, label: 'Joueur ' + i }))} />)
    await screen.findByRole('option', { name: 'UCG MLBB' })
    if (!disabled) await user.selectOptions(screen.getByLabelText('Choisir notre équipe'), 'team-1')
    expect(screen.getByRole('button', { name: 'Ajouter notre équipe' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Ajouter l’adversaire' })).toBeDisabled()
    expect(changed).not.toHaveBeenCalled()
  })
})
