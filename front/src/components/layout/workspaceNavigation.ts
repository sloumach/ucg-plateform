import type { AuthenticatedUser } from '../../api/auth'
import type { ActiveOrganization } from '../../api/tenancy'
import { t } from '../../i18n/fr'
import { organizationSections } from '../tenancy/organizationSections'

export type WorkspaceLink = { id: string; label: string; href: string }
export type WorkspaceGroup = { id: string; label: string; links: WorkspaceLink[] }

export function workspaceHref(space = 'organisations', section?: string, tool?: string): string {
  const url = new URL(window.location.href)
  for (const key of ['espace', 'vue', 'rubrique', 'outil', 'fiche', 'vue-liste']) url.searchParams.delete(key)
  if (space !== 'organisations') url.searchParams.set('espace', space)
  if (space === 'organisations') {
    if (section && section !== 'apercu') url.searchParams.set('rubrique', section)
    if (tool) url.searchParams.set('outil', tool)
  } else if (tool && !((space === 'compte' && tool === 'profil') || (space === 'catalogues' && tool === 'jeux'))) url.searchParams.set('vue', tool)
  return url.pathname + url.search + url.hash
}

export function navigateWorkspace(href: string) {
  if (href === window.location.pathname + window.location.search + window.location.hash) return
  window.history.pushState(null, '', href)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export function workspaceGroups(user: AuthenticatedUser, context: ActiveOrganization['context']): WorkspaceGroup[] {
  const groups: WorkspaceGroup[] = [
    { id: 'sport', label: t('workspace.group.sport'), links: [] },
    { id: 'collaboration', label: t('workspace.group.collaboration'), links: [] },
    { id: 'management', label: t('workspace.group.management'), links: [] },
    { id: 'administration', label: t('workspace.group.administration'), links: [] },
    { id: 'personal', label: t('workspace.group.personal'), links: [] },
    { id: 'platform', label: t('workspace.group.platform'), links: [] },
  ]
  const add = (group: string, id: string, label: string, href: string) => groups.find((item) => item.id === group)!.links.push({ id, label, href })
  if (context) {
    for (const section of organizationSections(context)) {
      for (const tool of section.tools) {
        let group = ['equipes', 'calendrier', 'matchs', 'academie', 'personnes'].includes(section.id) ? 'sport'
          : section.id === 'collaboration' ? 'collaboration' : section.id === 'acces' ? 'administration' : 'management'
        if (['jeux', 'adversaires', 'ressources'].includes(tool.id)) group = 'administration'
        if (['equipes-autorisees', 'acces-limites', 'convocations', 'notifications-planning', 'flux-calendrier'].includes(tool.id) || (tool.id === 'affectations' && !context.permissions.includes('roles.assign'))) group = 'personal'
        const label = tool.id === 'liste' ? t('workspace.page.teams') : tool.id === 'fiches' ? t('workspace.page.people')
          : tool.id === 'activites' ? t('workspace.page.calendar') : t(tool.label)
        add(group, section.id + ':' + tool.id, label, workspaceHref('organisations', section.id, tool.id))
      }
    }
  }
  add('personal', 'organisations', t('workspace.organizations'), workspaceHref())
  add('personal', 'compte:profil', t('workspace.account'), workspaceHref('compte', undefined, 'profil'))
  add('personal', 'compte:securite', t('workspace.accountMfa'), workspaceHref('compte', undefined, 'securite'))
  if (user.can_provision_clients) add('platform', 'clients', t('workspace.clients'), workspaceHref('clients'))
  if (user.email_verified) {
    add('platform', 'catalogues:jeux', t('workspace.catalogueGames'), workspaceHref('catalogues', undefined, 'jeux'))
    add('platform', 'catalogues:metriques', t('workspace.catalogueMetrics'), workspaceHref('catalogues', undefined, 'metriques'))
  }
  return groups.filter((group) => group.links.length > 0)
}

export function currentWorkspaceLink(groups: WorkspaceGroup[], context: ActiveOrganization['context']): WorkspaceLink | undefined {
  const query = new URLSearchParams(window.location.search)
  const space = query.get('espace') ?? 'organisations'
  let id = space
  if (space === 'organisations' && context) {
    const sections = organizationSections(context)
    const section = sections.find((item) => item.id === query.get('rubrique')) ?? sections[0]
    const tool = section.tools.find((item) => item.id === query.get('outil')) ?? section.tools[0]
    id = tool ? section.id + ':' + tool.id : 'organisations'
  } else if (space === 'compte' || space === 'catalogues') id += ':' + (query.get('vue') ?? (space === 'compte' ? 'profil' : 'jeux'))
  return groups.flatMap((group) => group.links).find((link) => link.id === id)
}
