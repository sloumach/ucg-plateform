import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { WorkspaceEditor } from './WorkspaceEditor'
import { WorkspaceFeedback } from './WorkspaceFeedback'
import { useWorkspaceDialogLock } from './workspaceDialogContext'

describe('fenêtres de travail', () => {
  it('conserve le contenu directement affiché lorsqu’il s’agit de la page principale', () => {
    const overflow = document.body.style.overflow
    render(<WorkspaceEditor title="Calendrier" modal={false} onClose={vi.fn()}><p>Activités</p></WorkspaceEditor>)
    expect(screen.getByText('Activités')).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.body.style.overflow).toBe(overflow)
  })

  it('annonce son titre, place le focus et ferme avec Échap', () => {
    const close = vi.fn()
    render(<WorkspaceEditor title="Fiche joueur" onClose={close}><p>Détails</p></WorkspaceEditor>)
    const dialog = screen.getByRole('dialog', { name: 'Fiche joueur' })
    expect(within(dialog).getByRole('heading', { name: 'Fiche joueur' })).toHaveFocus()
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(close).toHaveBeenCalledOnce()
  })

  it('bloque la fermeture pendant une opération du panneau enfant', async () => {
    const close = vi.fn(), interaction = userEvent.setup()
    function Pending() { useWorkspaceDialogLock(true); return <p>Confirmation en cours</p> }
    render(<WorkspaceEditor title="Effectif" onClose={close}><Pending /></WorkspaceEditor>)
    const dialog = screen.getByRole('dialog', { name: 'Effectif' })
    const button = within(dialog).getByRole('button', { name: 'Fermer la fenêtre' })
    expect(button).toBeDisabled()
    await interaction.click(button)
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(close).not.toHaveBeenCalled()
  })

  it('restaure le défilement même si des fenêtres imbriquées sont démontées ensemble', () => {
    const previous = document.body.style.overflow
    const view = render(<WorkspaceEditor title="Effectif" onClose={vi.fn()}>
      <WorkspaceEditor title="Appartenance" onClose={vi.fn()}><p>Formulaire</p></WorkspaceEditor>
    </WorkspaceEditor>)
    expect(document.body.style.overflow).toBe('hidden')
    view.unmount()
    expect(document.body.style.overflow).toBe(previous)
  })

  it('ferme uniquement la fenêtre intérieure sur Échap', () => {
    const parent = vi.fn(), child = vi.fn()
    render(<WorkspaceEditor title="Effectif" onClose={parent}>
      <WorkspaceEditor title="Appartenance" onClose={child}><p>Formulaire</p></WorkspaceEditor>
    </WorkspaceEditor>)
    fireEvent(screen.getByRole('dialog', { name: 'Appartenance' }), new Event('cancel', { cancelable: true, bubbles: true }))
    expect(child).toHaveBeenCalledOnce()
    expect(parent).not.toHaveBeenCalled()
  })

  it('affiche la confirmation dans la fenêtre du formulaire qui l’a déclenchée', async () => {
    const interaction = userEvent.setup()
    function Editor() {
      const [form, setForm] = useState<HTMLFormElement | null>(null)
      return <>
        <WorkspaceFeedback form={form}>{form && <p role="alert">Vérifiez l’organisation</p>}</WorkspaceFeedback>
        <WorkspaceEditor title="Ajouter une appartenance" onClose={vi.fn()}>
          <form onSubmit={(event) => { event.preventDefault(); setForm(event.currentTarget) }}><button>Enregistrer</button></form>
        </WorkspaceEditor>
      </>
    }
    render(<Editor />)
    await interaction.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('Vérifiez l’organisation')
  })

  it('rend le focus au déclencheur après la fermeture', async () => {
    const interaction = userEvent.setup()
    function Page() {
      const [open, setOpen] = useState(false)
      return <><button onClick={() => setOpen(true)}>Ouvrir la fiche</button>{open && <WorkspaceEditor title="Joueur" onClose={() => setOpen(false)}><p>Fiche</p></WorkspaceEditor>}</>
    }
    render(<Page />)
    const trigger = screen.getByRole('button', { name: 'Ouvrir la fiche' })
    await interaction.click(trigger)
    await interaction.click(screen.getByRole('button', { name: 'Fermer la fenêtre' }))
    await act(async () => {})
    expect(trigger).toHaveFocus()
  })
})
