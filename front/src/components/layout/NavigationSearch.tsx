import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { t } from '../../i18n/fr'
import type { WorkspaceLink } from './workspaceNavigation'

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr')

export function NavigationSearch({ links, onNavigate }: { links: WorkspaceLink[]; onNavigate: (event: MouseEvent<HTMLAnchorElement>, href: string) => void }) {
  const [query, setQuery] = useState('')
  const root = useRef<HTMLFormElement>(null)
  const results = query.trim() ? links.filter((link) => normalize(link.label).includes(normalize(query.trim()))) : []
  useEffect(() => {
    const close = (event: PointerEvent) => { if (event.target instanceof Node && !root.current?.contains(event.target)) setQuery('') }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])
  return <form ref={root} role="search" aria-label={t('workspace.searchPages')} className="workspace-search" onSubmit={(event) => {
    event.preventDefault()
    root.current?.querySelector<HTMLAnchorElement>('a')?.click()
  }} onKeyDown={(event) => {
    if (event.key === 'Escape') {
      setQuery(''); root.current?.querySelector('input')?.focus(); event.stopPropagation()
    } else if (event.key === 'ArrowDown' && event.target instanceof HTMLInputElement && results.length) {
      event.preventDefault(); root.current?.querySelector<HTMLAnchorElement>('a')?.focus()
    }
  }}>
    <input type="search" className="ui-input" aria-label={t('workspace.searchPages')} placeholder={t('workspace.searchPages')} value={query} autoComplete="off" onChange={(event) => setQuery(event.target.value)} />
    {query.trim() && <div className="workspace-search-results">
      <p className="sr-only" role="status">{t('workspace.searchCount', { count: results.length })}</p>
      {results.length === 0 ? <p className="p-3 text-sm text-muted">{t('workspace.noPage')}</p> : <nav aria-label={t('workspace.searchResults')}><ul>
        {results.map((link) => <li key={link.id}><a href={link.href} className="workspace-nav-link" onClick={(event) => { onNavigate(event, link.href); setQuery('') }}>{link.label}</a></li>)}
      </ul></nav>}
    </div>}
  </form>
}
