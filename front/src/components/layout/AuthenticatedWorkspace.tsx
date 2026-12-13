import { useEffect, useRef, useState, type MouseEvent } from 'react'
import type { AuthenticatedUser } from '../../api/auth'
import type { ActiveOrganization } from '../../api/tenancy'
import { t } from '../../i18n/fr'
import { Button } from '../Button'
import { AccountSecurityPanel } from '../auth/AccountSecurityPanel'
import { MfaPanel } from '../auth/MfaPanel'
import { MetricCataloguePanel } from '../performance/MetricCataloguePanel'
import { ClientOnboardingPanel } from '../tenancy/ClientOnboardingPanel'
import { TenantWorkspace } from '../tenancy/TenantWorkspace'
import { GameCataloguePanel } from '../teams/GameCataloguePanel'
import { Brand } from './Brand'
import { NavigationSearch } from './NavigationSearch'
import { WorkspacePage } from './WorkspacePage'
import { RecordPages } from './RecordScope'
import { currentWorkspaceLink, navigateWorkspace, workspaceGroups, workspaceHref } from './workspaceNavigation'

export function AuthenticatedWorkspace({ user, activeTenant, onContextChange, onAccountChanged, onLogout, loggingOut }: {
  user: AuthenticatedUser; activeTenant: ActiveOrganization['context']
  onContextChange: (context: ActiveOrganization['context']) => void
  onAccountChanged: (user: AuthenticatedUser | null) => void
  onLogout: () => void; loggingOut: boolean
}) {
  const [location, setLocation] = useState(() => window.location.search)
  const [showRecoveryCodes, setShowRecoveryCodes] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const mfaPending = (user.mfa.required || user.mfa.enabled) && !user.mfa.verified
  const verificationInProgress = mfaPending || showRecoveryCodes
  const query = new URLSearchParams(location), requestedSpace = query.get('espace') ?? 'organisations'
  const groups = workspaceGroups(user, activeTenant), current = currentWorkspaceLink(groups, activeTenant)
  const section = verificationInProgress ? 'compte'
    : requestedSpace === 'compte' || (requestedSpace === 'catalogues' && user.email_verified) || (requestedSpace === 'clients' && user.can_provision_clients)
      ? requestedSpace : 'organisations'
  const requestedTool = query.get('vue')
  const tool = section === 'compte' ? (verificationInProgress || requestedTool === 'securite' ? 'securite' : 'profil')
    : section === 'catalogues' ? (requestedTool === 'metriques' ? 'metriques' : 'jeux') : null
  const title = mfaPending ? t('workspace.verify') : current?.label ?? t('workspace.organizations')

  useEffect(() => {
    const changed = () => setLocation(window.location.search)
    window.addEventListener('popstate', changed)
    return () => window.removeEventListener('popstate', changed)
  }, [])
  useEffect(() => { if (!showRecoveryCodes) heading.current?.focus() }, [section, tool, showRecoveryCodes])
  useEffect(() => {
    if (!menuOpen) return
    const dialog = menu.current, previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    if (typeof dialog?.showModal === 'function') dialog.showModal()
    else dialog?.setAttribute('open', '')
    return () => { dialog?.close?.(); document.body.style.overflow = previousOverflow }
  }, [menuOpen])
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const desktop = window.matchMedia('(min-width: 1024px)')
    const changed = () => { if (desktop.matches) setMenuOpen(false) }
    desktop.addEventListener('change', changed)
    return () => desktop.removeEventListener('change', changed)
  }, [])

  function follow(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    setMenuOpen(false)
    navigateWorkspace(href)
  }
  const navigation = (mobile = false) => <nav aria-label={t(mobile ? 'workspace.mobileNavigation' : 'workspace.navigation')}>
    {groups.map((group) => <section key={group.id} className="workspace-nav-group" aria-labelledby={(mobile ? 'mobile-' : '') + 'nav-' + group.id}>
      <h2 id={(mobile ? 'mobile-' : '') + 'nav-' + group.id} className="workspace-nav-heading">{group.label}</h2>
      <ul>{group.links.map((link) => <li key={link.id}>
        <a href={link.href} className="workspace-nav-link" aria-current={current?.id === link.id ? 'page' : undefined} onClick={(event) => follow(event, link.href)}>{link.label}</a>
      </li>)}</ul>
    </section>)}
  </nav>

  return <RecordPages><div className="workspace-shell">
    <a href="#workspace-main" className="workspace-skip-link">{t('workspace.skipToContent')}</a>
    <header className="workspace-header sticky top-0 z-30"><div className="workspace-topbar">
      {!verificationInProgress && <Button ref={menuButton} className="workspace-menu-toggle lg:hidden" aria-expanded={menuOpen} aria-controls="workspace-mobile-menu" onClick={() => setMenuOpen(true)}>{t('workspace.menu')}</Button>}
      <Brand />
      {!verificationInProgress && <>
        <a href={workspaceHref()} onClick={(event) => follow(event, workspaceHref())} className="workspace-organization" aria-label={t('workspace.changeOrganization')}>
          <span className="text-xs text-muted">{t('tenant.sections.currentLabel')}</span>
          {activeTenant ? <span role="group" aria-label={t('tenant.header')} title={activeTenant.name} className="font-semibold wrap-anywhere">{activeTenant.name}</span> : <span className="font-semibold">{t('workspace.chooseOrganization')}</span>}
        </a>
        <NavigationSearch links={groups.flatMap((group) => group.links)} onNavigate={follow} />
        <a className="workspace-profile" href={workspaceHref('compte', undefined, 'profil')} onClick={(event) => follow(event, workspaceHref('compte', undefined, 'profil'))} aria-label={t('workspace.openProfile')}>
          <span aria-hidden="true" className="workspace-avatar">{user.name.slice(0, 1).toLocaleUpperCase('fr')}</span><span className="workspace-profile-name">{user.name}</span>
        </a>
      </>}
      <Button onClick={onLogout} isLoading={loggingOut} loadingLabel={t('auth.loggingOut')} className="workspace-logout">{t('auth.logout')}</Button>
    </div></header>
    <div className={verificationInProgress ? 'workspace-verification' : 'workspace-body'}>
      {!verificationInProgress && <aside className="workspace-sidebar workspace-desktop-navigation">{navigation()}</aside>}
      <main id="workspace-main" className="workspace-main" tabIndex={-1}>
        {section !== 'organisations' && <h1 ref={heading} tabIndex={-1} className="workspace-page-title">{title}</h1>}
        {section === 'compte' && <div className="ui-panel mt-6 max-w-2xl p-4 sm:p-6">
          <h2 className="text-lg font-semibold wrap-anywhere">{user.name}</h2><p className="mt-1 text-sm wrap-anywhere text-muted">{user.email}</p>
          {tool === 'profil' ? <AccountSecurityPanel user={user} />
            : <MfaPanel user={user} onUserChanged={onAccountChanged} onRecoveryCodesVisibilityChange={setShowRecoveryCodes} />}
        </div>}
        {!verificationInProgress && <div hidden={section !== 'organisations'}>{!activeTenant && <p className="mb-4 text-sm text-muted">{t('auth.welcome', { name: user.name })}</p>}<TenantWorkspace userId={user.id} onContextChange={onContextChange} embedded pageActive={section === 'organisations'} /></div>}
        {section === 'clients' && <WorkspacePage id="clients"><ClientOnboardingPanel /></WorkspacePage>}
        {section === 'catalogues' && <WorkspacePage key={tool} id={tool === 'metriques' ? 'metric-catalogue' : 'game-catalogue'}>
          {tool === 'metriques' ? <MetricCataloguePanel /> : <GameCataloguePanel />}
        </WorkspacePage>}
      </main>
    </div>
    {menuOpen && !verificationInProgress && <dialog ref={menu} id="workspace-mobile-menu" className="workspace-mobile-menu" aria-label={t('workspace.menu')} onCancel={() => setMenuOpen(false)} onClose={() => setMenuOpen(false)} onClick={(event) => { if (event.target === menu.current) setMenuOpen(false) }}>
      <div className="workspace-mobile-menu-content">
        <div className="flex items-center justify-between gap-3"><Brand /><Button onClick={() => { setMenuOpen(false); menuButton.current?.focus() }}>{t('workspace.closeMenu')}</Button></div>
        {navigation(true)}
      </div>
    </dialog>}
  </div></RecordPages>
}
