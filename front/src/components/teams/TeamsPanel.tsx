import { RecordScope, RecordCard, RecordTitle } from '../layout/RecordScope'
import { useRecordListState } from '../layout/recordNavigation'
import { usePageDisclosure } from '../layout/usePageDisclosure'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { tenancyRequest, type ActiveOrganization, type Page } from '../../api/tenancy'
import type { OrganizationGame } from '../../api/gameCatalogue'
import { isAbortError } from '../../api/errors'
import { teamKinds, teamLabel as text, teamStatuses, teamsPath, type Team } from '../../api/teams'
import { t } from '../../i18n/fr'
import { Button } from '../Button'
import { FormField } from '../FormField'
import { Pagination } from '../data/Pagination'
import { Alert } from '../feedback/Alert'
import { apiError, changedValues, shouldReloadContext } from '../people/peopleFormValues'
import { SelectField } from '../people/peopleForms'
import { usePeopleMutation } from '../people/usePeopleMutation'
import { TeamMembershipPanel } from './TeamMembershipPanel'
import { rosterText } from '../../api/teamMemberships'
import { TeamLineupPanel } from './TeamLineupPanel'
import { lineupText } from '../../api/teamLineups'
import { WorkspaceEditor } from '../layout/WorkspaceEditor'
import { WorkspaceFilters } from '../layout/WorkspaceFilters'

type TeamView = { mode: 'create' } | { mode: 'edit' | 'roster' | 'lineups'; team: Team }

export function TeamsPanel({ active, disabled, onInvalid }: { active: ActiveOrganization; disabled: boolean; onInvalid: () => void }) {
  const org = active.context?.organization_id, revision = active.revision ?? undefined
  const allowed = active.context?.permissions.includes('sports.read') ?? false
  const canManage = allowed && (active.context?.permissions.includes('teams.manage') ?? false)
  const [open, setOpen, isPage] = usePageDisclosure('liste'), [page, setPage] = useRecordListState("equipes", "page", 1), [refresh, setRefresh] = useState(0)
  const [filters, setFilters] = useRecordListState<Record<string, string>>("equipes", "filters", {})
  const [list, setList] = useState<Page<Team> | null>(null), [games, setGames] = useState<OrganizationGame[]>([])
  const [view, setView] = useState<TeamView | null>(null)
  const returnFocus = useRef<HTMLButtonElement | null>(null)
  const [loading, setLoading] = useState(false), [error, setError] = useState<ReturnType<typeof apiError> | null>(null)
  const mutation = usePeopleMutation<Team>(active, () => { setView(null); setRefresh((value) => value + 1) }, (failure) => {
    if (failure.status === 409 && failure.code === 'TEAM_SLUG_ALREADY_EXISTS') return
    onInvalid()
  })
  useEffect(() => {
    if (!view && !loading && list && returnFocus.current) {
      returnFocus.current.focus({ preventScroll: true })
      returnFocus.current = null
    }
  }, [view, loading, list])

  useEffect(() => {
    if (!org || !allowed || !open) return
    const controller = new AbortController()
    const load = async () => {
      setLoading(true); setList(null); setView(null); setError(null)
      const query = new URLSearchParams({ per_page: '10', page: String(page), ...filters })
      try {
        const [next, catalogue] = await Promise.all([
          tenancyRequest<Page<Team>>(teamsPath(org) + '?' + query, { revision, signal: controller.signal }),
          tenancyRequest<Page<OrganizationGame>>('tenants/' + org + '/games?per_page=100&page=1', { revision, signal: controller.signal }),
        ])
        if (!controller.signal.aborted) { setList(next); setGames(catalogue.data) }
      } catch (failure) {
        if (controller.signal.aborted || isAbortError(failure)) return
        const next = apiError(failure); setError(next); if (shouldReloadContext(next)) onInvalid()
      } finally { if (!controller.signal.aborted) setLoading(false) }
    }
    void load(); return () => controller.abort()
  }, [org, revision, allowed, open, page, filters, refresh, onInvalid])
  if (!org || !allowed) return null
  const blocked = disabled || loading || mutation.blocked
  const team = view && view.mode !== 'create' ? view.team : null
  const edit = view?.mode === 'create' || view?.mode === 'edit'
  const openView = (next: TeamView, trigger: HTMLButtonElement) => {
    returnFocus.current = trigger
    setView(next)
  }
  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFilters(Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value !== '').map(([key, value]) => [key, String(value)])))
    setPage(1)
  }
  return <section aria-label={text('title')} className="ui-panel grid min-w-0 gap-4 p-4 sm:p-5"><RecordScope scope="equipes" loading={loading} disabled={blocked}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      {!isPage && (open && <h2 className="text-xl font-bold">{text('title')}</h2>)}
      {!isPage && <Button disabled={disabled || mutation.blocked} aria-expanded={open} onClick={() => { setOpen(!open); setView(null) }}>{open ? text('close') : text('title')}</Button>}
    </div>
    {open && <>
      {loading && <p role="status">{text('loading')}</p>}
      {error && <Alert tone="error" title={error.message} requestId={error.requestId} />}
      {mutation.feedback}
      <div className="grid min-w-0 gap-4">
      {!canManage && <p>{text('readOnly')}</p>}
      {canManage && <Button variant="primary" className="justify-self-start" disabled={blocked || !games.some((game) => game.enabled)} onClick={(event) => openView({ mode: 'create' }, event.currentTarget)}>{text('create')}</Button>}
      {canManage && !loading && !games.some((game) => game.enabled) && <p>{text('noGames')}</p>}
      <WorkspaceFilters>
        <form aria-label={text('search')} onSubmit={filter} className="ui-filters grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FormField name="q" label={text('q')} maxLength={80} disabled={blocked} />
          <FormField name="season" label={text('season')} maxLength={64} disabled={blocked} />
          <SelectField name="kind" title={text('kind')} disabled={blocked}><option value="">{text('all')}</option>{teamKinds.map((kind) => <option key={kind} value={kind}>{text('kind.' + kind)}</option>)}</SelectField>
          <SelectField name="status" title={text('status')} disabled={blocked}><option value="">{text('all')}</option>{teamStatuses.map((status) => <option key={status} value={status}>{text('status.' + status)}</option>)}</SelectField>
          <SelectField name="game_id" title={text('game')} disabled={blocked}><option value="">{text('all')}</option>{games.map((game) => <option key={game.id} value={game.id}>{game.name}</option>)}</SelectField>
          <SelectField name="sort" title={text('sort')} disabled={blocked}><option value="name">{text('sort.name')}</option><option value="newest">{text('sort.newest')}</option></SelectField>
          <Button type="submit" disabled={blocked}>{text('search')}</Button>
        </form>
      </WorkspaceFilters>
      <p className="text-sm text-slate-400">{text('private')}</p>
      {list?.data.length === 0 && <p className="ui-state text-sm">{text('empty')}</p>}
      {list && <ul className="ui-card-grid">{list.data.map((team) => <RecordCard key={team.id} id={"card0:" + String(team.id)} title={<>{team.name}</>} preview={<><div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <RecordTitle level={3} className="text-lg font-bold wrap-anywhere">{team.name}</RecordTitle>
            <p className="text-sm text-muted wrap-anywhere">{team.game_name} · {team.season} · {text('kind.' + team.kind)}</p>
          </div>
          <span className={team.status === 'active' ? 'rounded-md bg-emerald-400/10 px-2.5 py-1 text-sm font-medium text-emerald-200' : 'rounded-md bg-slate-700/60 px-2.5 py-1 text-sm font-medium text-slate-200'}>{text('status.' + team.status)}</span>
        </div>{team.custom_category && <p>{team.custom_category}</p>}</>} className="ui-card grid min-w-0 gap-3 p-4" disabled={blocked}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <RecordTitle level={3} className="text-lg font-bold wrap-anywhere">{team.name}</RecordTitle>
            <p className="text-sm text-muted wrap-anywhere">{team.game_name} · {team.season} · {text('kind.' + team.kind)}</p>
          </div>
          <span className={team.status === 'active' ? 'rounded-md bg-emerald-400/10 px-2.5 py-1 text-sm font-medium text-emerald-200' : 'rounded-md bg-slate-700/60 px-2.5 py-1 text-sm font-medium text-slate-200'}>{text('status.' + team.status)}</span>
        </div>
        {team.custom_category && <p>{team.custom_category}</p>}{team.public_description && <p className="break-words [overflow-wrap:anywhere]">{team.public_description}</p>}
        <p className="break-words text-sm text-slate-400 [overflow-wrap:anywhere]">{team.slug}{team.short_name && ' · ' + team.short_name}{team.color && ' · ' + team.color}</p>
        <div className="flex flex-wrap items-center gap-2 border-t border-outline pt-3">
        <Button disabled={blocked} onClick={(event) => openView({ mode: 'roster', team }, event.currentTarget)}>{rosterText('title')}</Button>
        <Button disabled={blocked} onClick={(event) => openView({ mode: 'lineups', team }, event.currentTarget)}>{lineupText('title')}</Button>
        {canManage && team.status !== 'archived' && <>
          <Button disabled={blocked} onClick={(event) => openView({ mode: 'edit', team }, event.currentTarget)}>{text('edit')}</Button>
          <form aria-label={text('archive') + ' ' + team.name} onSubmit={(event) => mutation.propose(event, text('archive') + ' ' + team.name, teamsPath(org, team.id), { version: team.version, status: 'archived' }, true)}>
            <Button type="submit" disabled={blocked}>{text('archive')}</Button>
          </form>
        </>}
        </div>
      </RecordCard>)}</ul>}
      {list && <Pagination currentPage={list.meta.current_page} totalPages={list.meta.last_page} disabled={blocked} onPageChange={setPage} />}
      {canManage && list?.data.some((item) => item.status !== 'archived') && <p className="text-sm text-slate-400">{text('archiveHint')}</p>}
      </div>
      {view && (view.mode === 'roster' || view.mode === 'lineups') && <WorkspaceEditor title={view.team.name} onClose={() => setView(null)} disabled={blocked} closeLabel={view.mode === 'roster' ? rosterText('closePanel') : lineupText('close')}>
      <div role="group" aria-label={t('workspace.teamSections')} className="workspace-record-tabs">
        <Button aria-pressed={view.mode === 'roster'} disabled={blocked} onClick={() => setView({ mode: 'roster', team: view.team })}>{t('workspace.teamRoster')}</Button>
        <Button aria-pressed={view.mode === 'lineups'} disabled={blocked} onClick={() => setView({ mode: 'lineups', team: view.team })}>{t('workspace.teamLineups')}</Button>
      </div>
        {view.mode === 'roster'
          ? <TeamMembershipPanel active={active} team={view.team} disabled={blocked} onInvalid={onInvalid} onClose={() => setView(null)} />
          : <TeamLineupPanel active={active} team={view.team} disabled={blocked} onInvalid={onInvalid} onClose={() => setView(null)} />}
      </WorkspaceEditor>}
      {edit && <WorkspaceEditor title={team ? text('edit') + ' · ' + team.name : text('create')} onClose={() => setView(null)} disabled={blocked}>
        <TeamForm key={team ? team.id + team.version : 'new'} team={team}
        games={games.filter((game) => game.enabled)} disabled={blocked} errors={mutation.errors(teamsPath(org, team?.id))}
        onCancel={() => setView(null)} onSubmit={(event) => {
          const body = changedValues(event.currentTarget, team)
          mutation.propose(event, text('save'), teamsPath(org, team?.id), { ...body, ...(team ? { version: team.version } : {}) }, !!team)
        }} />
      </WorkspaceEditor>}
    </>}
  </RecordScope></section>
}
function TeamForm({ team, games, disabled, errors, onSubmit, onCancel }: {
  team: Team | null; games: OrganizationGame[]; disabled: boolean; errors: Record<string, string[]>
  onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel: () => void
}) {
  const [kind, setKind] = useState(team?.kind ?? 'first')
  const [category, setCategory] = useState(team?.custom_category ?? '')
  return <form aria-label={text('save')} onSubmit={onSubmit} className="ui-editor grid min-w-0 gap-3 p-4 sm:grid-cols-2">
    {team ? <p className="break-words sm:col-span-2 [overflow-wrap:anywhere]">{team.game_name} · {team.slug} · {team.season}. {text('stable')}</p> : <>
      <SelectField name="game_id" title={text('game')} disabled={disabled} defaultValue="" error={errors.game_id?.[0]}><option value="">{text('chooseGame')}</option>{games.map((game) => <option value={game.id} key={game.id}>{game.name}</option>)}</SelectField>
      <FormField name="slug" label={text('slug')} required maxLength={80} disabled={disabled} error={errors.slug?.[0]} />
      <FormField name="season" label={text('season')} required maxLength={64} disabled={disabled} error={errors.season?.[0]} />
    </>}
    <FormField name="name" label={text('name')} defaultValue={team?.name ?? ''} required maxLength={120} disabled={disabled} error={errors.name?.[0]} />
    <SelectField name="kind" title={text('kind')} value={kind} disabled={disabled} onChange={(value) => { setKind(value as Team['kind']); if (value !== 'custom') setCategory('') }} error={errors.kind?.[0]}>
      {teamKinds.map((value) => <option key={value} value={value}>{text('kind.' + value)}</option>)}
    </SelectField>
    {kind === 'custom' ? <FormField name="custom_category" label={text('custom_category')} value={category} onChange={(event) => setCategory(event.target.value)} maxLength={80} disabled={disabled}
      required error={errors.custom_category?.[0]} /> : <input type="hidden" name="custom_category" value="" />}
    <FormField name="short_name" label={text('short_name')} defaultValue={team?.short_name ?? ''} maxLength={16} disabled={disabled} error={errors.short_name?.[0]} />
    <FormField name="color" label={text('color')} defaultValue={team?.color ?? ''} maxLength={7} disabled={disabled} error={errors.color?.[0]} />
    <FormField name="public_description" label={text('public_description')} defaultValue={team?.public_description ?? ''} maxLength={1000} disabled={disabled} error={errors.public_description?.[0]} />
    <SelectField name="status" title={text('status')} defaultValue={team?.status ?? 'draft'} disabled={disabled}>
      {teamStatuses.filter((value) => value !== 'archived').map((value) => <option key={value} value={value}>{text('status.' + value)}</option>)}
    </SelectField>
    <div className="flex flex-wrap gap-3 sm:col-span-2"><Button variant="primary" type="submit" disabled={disabled}>{text('save')}</Button><Button disabled={disabled} onClick={onCancel}>{t('tenant.cancel')}</Button></div>
  </form>
}
