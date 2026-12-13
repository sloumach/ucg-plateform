import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RecordCard, RecordPages, RecordScope, RecordTitle } from './RecordScope'
import { WorkspaceEditor } from './WorkspaceEditor'
import { useRecordListState } from './recordNavigation'
import { workspaceHref } from './workspaceNavigation'
import { RecordDetailContext } from './recordContext'

function Example() {
  const [editing, setEditing] = useState(false)
  return <RecordPages><RecordScope scope="equipes">
    <button>Créer une équipe</button>
    <ul>{['MLBB', 'VALORANT'].map(name => <RecordCard key={name} id={name} title={name} preview={<RecordTitle>{name}</RecordTitle>}>
      <RecordTitle>{name}</RecordTitle><p>Équipe active</p><button onClick={() => setEditing(true)}>Modifier {name}</button>
    </RecordCard>)}</ul>
    {editing && <WorkspaceEditor title="Modifier l’équipe" onClose={() => setEditing(false)}><form><label>Nom<input defaultValue="MLBB" /></label></form></WorkspaceEditor>}
  </RecordScope></RecordPages>
}

describe('cartes et pages de détail', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/?rubrique=equipes&outil=liste')
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('réserve les actions à la page dédiée, avec une URL et un retour à la liste', async () => {
    const user = userEvent.setup()
    render(<Example />)
    expect(screen.queryByRole('button', { name: 'Modifier MLBB' })).not.toBeInTheDocument()
    const link = screen.getByRole('link', { name: /MLBB/ })
    await user.click(link)
    expect(new URLSearchParams(window.location.search).get('fiche')).toBe('equipes/MLBB')
    expect(screen.getByRole('heading', { name: 'MLBB', level: 2 })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Modifier MLBB' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Créer une équipe' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Retour à la liste' }))
    await waitFor(() => expect(screen.getByRole('link', { name: /MLBB/ })).toBeVisible())
    expect(link).toHaveFocus()
  })

  it('garde les formulaires en modale visible au-dessus de la page', async () => {
    const user = userEvent.setup()
    render(<Example />)
    await user.click(screen.getByRole('link', { name: /MLBB/ }))
    await user.click(screen.getByRole('button', { name: 'Modifier MLBB' }))
    const dialog = screen.getByRole('dialog', { name: 'Modifier l’équipe' })
    expect(dialog).toBeVisible()
    expect(within(dialog).getByLabelText('Nom')).toHaveValue('MLBB')
    await user.click(within(dialog).getByRole('button', { name: 'Fermer la fenêtre' }))
    expect(screen.getByRole('heading', { name: 'MLBB', level: 2 })).toBeVisible()
  })

  it('conserve une fenêtre issue du contenu de la fiche dans son contexte visible', async () => {
    const user = userEvent.setup()
    function Invitations() {
      const [open, setOpen] = useState(false)
      return <section aria-label="Convocations"><button onClick={() => setOpen(true)}>Préparer</button>
        {open && <WorkspaceEditor title="Convocations" onClose={() => setOpen(false)}><label>Échéance<input /></label></WorkspaceEditor>}
      </section>
    }
    render(<RecordPages><RecordScope scope="activites"><ul><RecordCard id="1" title="Entraînement" preview={<RecordTitle>Entraînement</RecordTitle>}><Invitations /></RecordCard></ul></RecordScope></RecordPages>)
    await user.click(screen.getByRole('link', { name: /Entraînement/ }))
    await user.click(screen.getByRole('button', { name: 'Préparer' }))
    const context = screen.getByRole('region', { name: 'Convocations' })
    expect(within(context).getByRole('dialog', { name: 'Convocations' })).toBeVisible()
    expect(within(context).getByLabelText('Échéance')).toBeVisible()
  })

  it('ferme la modale quand le navigateur revient à la liste', async () => {
    const user = userEvent.setup()
    render(<Example />)
    await user.click(screen.getByRole('link', { name: /MLBB/ }))
    await user.click(screen.getByRole('button', { name: 'Modifier MLBB' }))
    act(() => window.history.back())
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('link', { name: /MLBB/ })).toBeVisible()
  })

  it('verrouille le retour local pendant une opération', async () => {
    const user = userEvent.setup()
    function Locked() {
      const [busy, setBusy] = useState(false)
      return <RecordScope scope="appartenances" disabled={busy}><ul><RecordCard id="1" title="Joueur" preview={<RecordTitle>Joueur</RecordTitle>}><button onClick={() => setBusy(true)}>Enregistrer</button></RecordCard></ul></RecordScope>
    }
    render(<RecordPages><WorkspaceEditor title="Effectif" onClose={() => {}}><Locked /></WorkspaceEditor></RecordPages>)
    await user.click(screen.getByRole('button', { name: /Joueur/ }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(screen.getByRole('button', { name: 'Retour à la liste' })).toBeDisabled()
  })

  it('affiche un éditeur de sous-fiche même si la liste vient du contenu d’une autre fiche', async () => {
    const user = userEvent.setup()
    function Roster() {
      const [editing, setEditing] = useState(false)
      return <RecordScope scope="appartenances"><ul><RecordCard id="1" title="Joueur" preview={<RecordTitle>Joueur</RecordTitle>}><button onClick={() => setEditing(true)}>Modifier</button></RecordCard></ul>
        {editing && <WorkspaceEditor title="Modifier le joueur" onClose={() => setEditing(false)}><label>Nom<input /></label></WorkspaceEditor>}
      </RecordScope>
    }
    render(<RecordPages><RecordDetailContext.Provider value><WorkspaceEditor title="Effectif" onClose={() => {}}><Roster /></WorkspaceEditor></RecordDetailContext.Provider></RecordPages>)
    await user.click(screen.getByRole('button', { name: /Joueur/ }))
    await user.click(screen.getByRole('button', { name: 'Modifier' }))
    expect(screen.getByRole('dialog', { name: 'Modifier le joueur' })).toBeVisible()
    expect(screen.getByLabelText('Nom')).toBeVisible()
  })

  it('restaure la pagination d’un lien direct avant de résoudre la fiche', () => {
    const url = new URL(window.location.href)
    url.searchParams.set('fiche', 'equipes/deuxieme')
    url.searchParams.set('vue-liste', JSON.stringify({ equipes: { page: 2 } }))
    window.history.replaceState(null, '', url)
    function Pages() {
      const [page] = useRecordListState('equipes', 'page', 1)
      const id = page === 2 ? 'deuxieme' : 'premiere'
      return <RecordScope scope="equipes"><ul><RecordCard id={id} title={id} preview={<RecordTitle>{id}</RecordTitle>}><RecordTitle>{id}</RecordTitle><p>Page {page}</p></RecordCard></ul></RecordScope>
    }
    render(<RecordPages><Pages /></RecordPages>)
    expect(screen.getByRole('heading', { name: 'deuxieme', level: 2 })).toBeVisible()
    expect(screen.getByText('Page 2')).toBeVisible()
  })

  it('refuse une fiche absente sans afficher les actions d’un autre élément', async () => {
    window.history.replaceState(null, '', '/?fiche=equipes/inconnu')
    render(<Example />)
    expect(await screen.findByText('Cette fiche n’est plus accessible dans cette liste.')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Modifier/ })).not.toBeInTheDocument()
  })

  it('garde une sélection multiple utilisable sans ouvrir la fiche', async () => {
    const user = userEvent.setup()
    render(<RecordPages><RecordScope scope="observations"><ul><RecordCard id="1" title="Mesure" preview={<RecordTitle>Mesure</RecordTitle>} selection={<label><input type="checkbox" />Sélectionner</label>}><button>Corriger</button></RecordCard></ul></RecordScope></RecordPages>)
    await user.click(screen.getByRole('checkbox', { name: 'Sélectionner' }))
    expect(screen.getByRole('checkbox')).toBeChecked()
    expect(new URLSearchParams(window.location.search).has('fiche')).toBe(false)
  })

  it('retire la fiche quand on change de menu', async () => {
    const user = userEvent.setup()
    render(<Example />)
    await user.click(screen.getByRole('link', { name: /MLBB/ }))
    const url = new URL(workspaceHref('organisations', 'calendrier', 'activites'), window.location.origin)
    expect(url.searchParams.has('fiche')).toBe(false)
    expect(url.searchParams.has('vue-liste')).toBe(false)
  })

  it('ouvre une sous-fiche dans la modale courante sans changer la page principale', async () => {
    const user = userEvent.setup(), close = vi.fn()
    render(<RecordPages><WorkspaceEditor title="Effectif" onClose={close}><RecordScope scope="appartenances"><ul><RecordCard id="joueur" title="Joueur" preview={<RecordTitle>Joueur</RecordTitle>}><RecordTitle>Joueur</RecordTitle><button>Clôturer la période</button></RecordCard></ul></RecordScope></WorkspaceEditor></RecordPages>)
    await user.click(screen.getByRole('button', { name: /Joueur/ }))
    expect(screen.getByRole('button', { name: 'Clôturer la période' })).toBeVisible()
    expect(new URLSearchParams(window.location.search).has('fiche')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Retour à la liste' }))
    expect(screen.getByRole('dialog', { name: 'Effectif' })).toBeVisible()
    expect(close).not.toHaveBeenCalled()
  })
})
