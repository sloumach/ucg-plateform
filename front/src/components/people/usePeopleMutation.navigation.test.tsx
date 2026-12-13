import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { tenancyRequest, type ActiveOrganization } from '../../api/tenancy'
import { NotificationProvider } from '../feedback/NotificationProvider'
import { RecordCard, RecordPages, RecordScope, RecordTitle } from '../layout/RecordScope'
import { usePeopleMutation } from './usePeopleMutation'

vi.mock('../../api/tenancy', () => ({ tenancyRequest: vi.fn() }))
const request = vi.mocked(tenancyRequest)
const active: ActiveOrganization = { context: { organization_id: 'alpha', name: 'Alpha', slug: 'alpha', timezone: 'UTC', language: 'fr', roles: ['member'], permissions: [], is_owner: false, actor_user_id: 42, membership_id: 'member' }, revision: 'revision', confirmed: false }

function Example({ saved }: { saved: () => void }) {
  const mutation = usePeopleMutation(active, saved, () => {})
  return <RecordScope scope="equipes" disabled={mutation.blocked}>
    {mutation.feedback}
    <ul><RecordCard id="mlbb" title="MLBB" preview={<RecordTitle>MLBB</RecordTitle>}>
      <form onSubmit={event => mutation.propose(event, 'Modifier', 'tenants/alpha/teams/mlbb', { name: 'MLBB' }, true)}><button>Enregistrer</button></form>
    </RecordCard></ul>
  </RecordScope>
}

beforeEach(() => {
  vi.resetAllMocks()
  window.history.replaceState(null, '', '/?rubrique=equipes')
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

it('ne lance pas une écriture si le navigateur quitte la fiche pendant la confirmation du contexte', async () => {
  const user = userEvent.setup(), saved = vi.fn()
  let confirm!: (value: unknown) => void
  request.mockImplementation(() => new Promise(resolve => { confirm = resolve }))
  render(<RecordPages><NotificationProvider><Example saved={saved} /></NotificationProvider></RecordPages>)
  await user.click(screen.getByRole('link', { name: /MLBB/ }))
  await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
  await user.click(screen.getByRole('button', { name: 'Confirmer et continuer' }))
  expect(request).toHaveBeenCalledTimes(1)
  expect(request.mock.calls[0][0]).toBe('active-organization/confirmation')
  act(() => window.history.back())
  await waitFor(() => expect(screen.getByRole('link', { name: /MLBB/ })).toBeVisible())
  await act(async () => confirm({ data: { ...active, confirmed: true } }))
  expect(request).toHaveBeenCalledTimes(1)
  expect(saved).not.toHaveBeenCalled()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
