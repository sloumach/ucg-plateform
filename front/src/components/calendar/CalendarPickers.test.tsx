import { useState } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { tenancyRequest, type ActiveOrganization } from '../../api/tenancy'
import type { CalendarReference } from '../../api/calendar'
import { CalendarParticipantPicker } from './CalendarReferences'
import { CalendarResourcePicker } from './CalendarResourcePicker'

vi.mock('../../api/tenancy', () => ({ tenancyRequest: vi.fn() }))
const request = vi.mocked(tenancyRequest), invalid = vi.fn()
const active: ActiveOrganization = { context: { organization_id: 'alpha', name: 'Alpha', slug: 'alpha', language: 'fr', timezone: 'UTC', roles: ['member'], permissions: ['calendar.write'], actor_user_id: 42, is_owner: false, membership_id: 'membership' }, revision: 'revision', confirmed: true }
const first = { id: 'first', label: 'Joueur MLBB 1' }, second = { id: 'second', label: 'Joueur MLBB 2' }, third = { id: 'third', label: 'Joueur MLBB 3' }

beforeEach(() => {
  vi.resetAllMocks()
  request.mockImplementation(async path => {
    const current = Number(new URL(path, 'http://example.test').searchParams.get('page') ?? 1)
    return { data: (current === 1 ? [first, second] : [third]).map(choice => ({ ...choice, status: 'active' })), meta: { current_page: current, last_page: 2, total: 3 } }
  })
})

describe.each([{ kind: 'participants', limit: 50 }, { kind: 'ressources', limit: 20 }])('sélecteur de $kind', ({ kind, limit }) => {
  function Example({ initial = [first], disabled = false }: { initial?: CalendarReference[]; disabled?: boolean }) {
    const [selected, setSelected] = useState(initial)
    const props = { active, root: 'tenants/alpha/calendar', disabled, onInvalid: invalid, selected, onChange: setSelected }
    return kind === 'participants' ? <CalendarParticipantPicker {...props} /> : <CalendarResourcePicker {...props} />
  }

  it('affiche chaque choix une seule fois et permet de cocher puis décocher', async () => {
    const user = userEvent.setup()
    render(<Example />)
    await screen.findByRole('checkbox', { name: second.label })
    expect(screen.getAllByText(first.label)).toHaveLength(1)
    expect(screen.getAllByRole('checkbox')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: /Retirer/ })).not.toBeInTheDocument()
    const checkbox = screen.getByRole('checkbox', { name: first.label })
    expect(checkbox).toBeChecked()
    await user.click(checkbox)
    expect(checkbox).not.toBeChecked()
    expect(screen.getByRole('group')).toHaveAccessibleName(new RegExp('0/' + limit))
    await user.click(checkbox)
    expect(checkbox).toBeChecked()
    expect(checkbox).toHaveFocus()
    expect(screen.getByRole('group')).toHaveAccessibleName(new RegExp('1/' + limit))
  })

  it('conserve les choix des autres pages et permet de les retirer sans doublon', async () => {
    const user = userEvent.setup()
    render(<Example />)
    await user.click(await screen.findByRole('button', { name: 'Page 2' }))
    await screen.findByRole('checkbox', { name: third.label })
    expect(screen.getAllByText(first.label)).toHaveLength(1)
    await user.click(screen.getByRole('checkbox', { name: first.label }))
    expect(screen.queryByRole('checkbox', { name: first.label })).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: third.label }))
    await user.click(screen.getByRole('button', { name: 'Page 1' }))
    await screen.findByRole('checkbox', { name: first.label })
    expect(screen.getByRole('checkbox', { name: first.label })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: third.label })).toBeChecked()
    expect(screen.getAllByRole('checkbox')).toHaveLength(3)
    expect(request).toHaveBeenLastCalledWith(expect.stringContaining('page=1'), expect.objectContaining({ revision: active.revision }))
  })

  it('respecte la limite tout en permettant de libérer une place', async () => {
    const user = userEvent.setup()
    render(<Example initial={[first, ...Array.from({ length: limit - 1 }, (_, index) => ({ id: 'selected-' + index, label: 'Sélection ' + index }))]} />)
    const available = await screen.findByRole('checkbox', { name: second.label })
    expect(available).toBeDisabled()
    const selected = screen.getByRole('checkbox', { name: first.label })
    expect(selected).toBeEnabled()
    await user.click(selected)
    expect(available).toBeEnabled()
    await user.click(available)
    expect(available).toBeChecked()
    expect(selected).toBeDisabled()
    expect(screen.getByRole('group')).toHaveAccessibleName(new RegExp(limit + '/' + limit))
  })

  it('désactive les choix et la pagination quand le formulaire est verrouillé', async () => {
    render(<Example disabled />)
    await screen.findByRole('checkbox', { name: second.label })
    expect(screen.getByRole('checkbox', { name: first.label })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: second.label })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Page 2' })).toBeDisabled()
  })
})

it('garde une ressource archivée ou indisponible retirable', async () => {
  const user = userEvent.setup(), changed = vi.fn()
  render(<CalendarResourcePicker active={active} root="tenants/alpha/calendar" disabled={false} onInvalid={invalid} selected={[{ id: 'archived', label: null, archived: true }]} onChange={changed} />)
  const checkbox = screen.getByRole('checkbox', { name: 'Ressource indisponible · Archivée' })
  expect(checkbox).toBeChecked()
  await waitFor(() => expect(screen.getByRole('checkbox', { name: first.label })).toBeVisible())
  await user.click(checkbox)
  expect(changed).toHaveBeenCalledWith([])
})
