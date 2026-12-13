import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import {
  NotificationProvider,
} from './NotificationProvider'
import { useNotifications } from './notificationContext'
import { WorkspaceEditor } from '../layout/WorkspaceEditor'

function NotificationHarness() {
  const { notify } = useNotifications()

  return (
    <button
      type="button"
      onClick={() =>
        notify({
          type: 'error',
          message: 'Échec de l’opération.',
          requestId: 'request-456',
        })
      }
    >
      Déclencher
    </button>
  )
}

describe('NotificationProvider', () => {
  it('affiche les notifications dans la fenêtre active et permet de les fermer', async () => {
    const user = userEvent.setup()
    render(<NotificationProvider>
      <WorkspaceEditor title="Fiche joueur" onClose={() => {}}>
        <WorkspaceEditor title="Modifier la fiche" onClose={() => {}}><NotificationHarness /></WorkspaceEditor>
      </WorkspaceEditor>
    </NotificationProvider>)
    await user.click(screen.getByRole('button', { name: 'Déclencher' }))
    const editor = screen.getByRole('dialog', { name: 'Modifier la fiche' })
    expect(within(editor).getByRole('alert')).toHaveTextContent('Échec de l’opération.')
    await user.click(within(editor).getByRole('button', { name: 'Fermer la notification' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('garde les erreurs visibles, affiche leur référence et évite les doublons', async () => {
    const user = userEvent.setup()

    render(
      <NotificationProvider>
        <NotificationHarness />
      </NotificationProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Déclencher' }))
    await user.click(screen.getByRole('button', { name: 'Déclencher' }))

    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getByRole('alert')).toHaveTextContent('Échec de l’opération.')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Référence de support : request-456',
    )

    await user.click(screen.getByRole('button', { name: 'Fermer la notification' }))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
