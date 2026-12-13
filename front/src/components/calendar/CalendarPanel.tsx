import { RecordScope, RecordCard, RecordTitle } from '../layout/RecordScope'
import { useRecordListState } from '../layout/recordNavigation'
import { t as workspaceText } from '../../i18n/fr'
import { usePageDisclosure } from '../layout/usePageDisclosure'
import { ContextDiscussion } from '../communication/ContextDiscussion'
import { ContextMedia } from '../media/ContextMedia'
import { useState } from 'react'
import type { ActiveOrganization } from '../../api/tenancy'
import { calendarKinds, calendarText as text, calendarDate as date, safeCalendarUrl, type CalendarActivity, type CalendarPage } from '../../api/calendar'
import { defaultCalendarWindow } from '../../api/calendarTime'
import { Button } from '../Button'
import { FormField } from '../FormField'
import { Pagination } from '../data/Pagination'
import { Alert } from '../feedback/Alert'
import { AsyncState } from '../feedback/AsyncState'
import { SelectField } from '../people/peopleForms'
import { usePeopleMutation } from '../people/usePeopleMutation'
import { usePartnershipList } from '../partnerships/usePartnershipList'
import { CalendarForm } from './CalendarForm'
import { CalendarResourcesPanel } from './CalendarResourcesPanel'
import { bookingText } from '../../api/calendarConflicts'
import { CalendarConflictHistory } from './CalendarConflictHistory'
import { CalendarInvitationsPanel } from './CalendarInvitationsPanel'
import { CalendarFeedPanel } from './CalendarFeedPanel'
import { CalendarChangesPanel } from './CalendarChangesPanel'
import { CalendarCancellationForm } from './CalendarCancellationForm'
import { changeText } from '../../api/calendarChanges'
import { WorkspaceFilters } from '../layout/WorkspaceFilters'
import { WorkspaceEditor } from '../layout/WorkspaceEditor'
type Props = { active: ActiveOrganization; disabled: boolean; onInvalid: () => void; limited?: boolean }
export function CalendarPanel({ active, disabled, onInvalid, limited = false }: Props) {
  const [open, setOpen, isPage] = usePageDisclosure('activites'), [page, setPage] = useRecordListState("activites", "page", 1), [refresh, setRefresh] = useState(0)
  const [filters, setFilters] = useRecordListState("activites", "filters", () => ({ ...defaultCalendarWindow(), timezone: '', kind: '', management: false, archived: false }))
  const [editor, setEditor] = useState<CalendarActivity | 'new' | null>(null)
  const [history, setHistory] = useState<string | null>(null)
  const [changeHistory, setChangeHistory] = useState<string | null>(null), [cancellation, setCancellation] = useState<CalendarActivity | null>(null)
  const permissions = active.context?.permissions ?? [], canRead = permissions.includes('calendar.read'), canWrite = permissions.includes('calendar.write')
  const root = 'tenants/' + active.context!.organization_id + '/calendar'
  const params = new URLSearchParams({ from_date: filters.from, to_date: filters.to, page: String(page), per_page: '10',
    ...(filters.timezone ? { timezone: filters.timezone } : {}), ...(filters.kind ? { kind: filters.kind } : {}),
    ...(filters.management ? { management: '1', ...(filters.archived ? { archived: '1' } : {}) } : {}) })
  const { list, loading, error } = usePartnershipList<CalendarActivity, CalendarPage>(root + '/activities?' + params, active, open && canRead, onInvalid, refresh)
  const mutation = usePeopleMutation<CalendarActivity>(active, () => { setEditor(null); setCancellation(null); setRefresh((n) => n + 1) }, onInvalid)
  const blocked = disabled || mutation.blocked, timezone = list?.calendar.display_timezone ?? (filters.timezone || active.context!.timezone)
  if (!canRead) return null
  return <section aria-label={text('title')} className="ui-panel grid min-w-0 gap-4 p-4">
    {!isPage && <h2 className="text-xl font-bold">{text('title')}</h2>}<p className="text-sm text-slate-400">{text('hint')}</p>
    {!isPage && <Button disabled={blocked} aria-expanded={open} onClick={() => { setOpen(!open); setEditor(null); setHistory(null); setCancellation(null); setChangeHistory(null) }}>{text(open ? 'close' : 'open')}</Button>}
    {open && <WorkspaceEditor modal={!isPage} title={text('title')} onClose={() => { setOpen(!open); setEditor(null); setHistory(null); setCancellation(null); setChangeHistory(null) }} disabled={blocked}><RecordScope scope="activites:context0" loading={loading} disabled={blocked}><>
      {mutation.feedback}
      <div className="grid min-w-0 gap-4">
        {!isPage && <div className="ui-card-grid">
          {!limited && <CalendarFeedPanel {...{ active, root, onInvalid }} disabled={blocked} />}
          {!limited && <CalendarChangesPanel {...{ active, root, onInvalid, timezone }} disabled={blocked} />}
          <CalendarInvitationsPanel {...{ active, root, onInvalid }} disabled={blocked} />
          {canWrite && !limited && <CalendarResourcesPanel {...{ active, root, onInvalid }} disabled={blocked} />}
        </div>}
        <WorkspaceFilters>
          <form aria-label={text('filter')} className="ui-filters grid min-w-0 gap-3 sm:grid-cols-2" onSubmit={(event) => {
            event.preventDefault(); const values = new FormData(event.currentTarget)
            setFilters({ from: String(values.get('from_date') ?? ''), to: String(values.get('to_date') ?? ''), timezone: String(values.get('timezone') ?? '').trim(),
              kind: String(values.get('kind') ?? ''), management: canWrite && values.get('management') === '1', archived: values.has('archived') })
            setPage(1); setEditor(null); setCancellation(null)
          }}>
            <FormField name="from_date" label={text('fromDate')} type="date" defaultValue={filters.from} required disabled={blocked} error={error?.fieldErrors.from_date?.[0]} />
            <FormField name="to_date" label={text('toDate')} type="date" defaultValue={filters.to} required disabled={blocked} error={error?.fieldErrors.to_date?.[0]} />
            <FormField name="timezone" label={text('displayTimezone')} defaultValue={filters.timezone} placeholder={list?.calendar.viewer_timezone ?? active.context!.timezone} disabled={blocked} error={error?.fieldErrors.timezone?.[0]} />
            <SelectField name="kind" title={text('kind')} defaultValue="" disabled={blocked}><option value="">{text('allKinds')}</option>{calendarKinds.map((key) => <option key={key} value={key}>{text('kind.' + key)}</option>)}</SelectField>
            {canWrite && !limited && <><SelectField name="management" title={text('mode')} defaultValue="0" disabled={blocked}><option value="0">{text('myCalendar')}</option><option value="1">{text('management')}</option></SelectField>
              <FormField name="archived" label={text('archivedFilter')} type="checkbox" disabled={blocked} /></>}
            <p className="text-sm text-slate-400 sm:col-span-2">{text('windowHint')}</p>
            <div className="flex flex-wrap gap-3 sm:col-span-2"><Button variant="primary" type="submit" disabled={blocked}>{text('filterAction')}</Button><Button disabled={blocked} onClick={() => setRefresh((n) => n + 1)}>{text('refresh')}</Button></div>
          </form>
        </WorkspaceFilters>
        <p className="text-sm text-cyan-200 [overflow-wrap:anywhere]">{text('displayedIn')} : {timezone}</p>
        {filters.management && <p className="text-sm text-amber-200">{text('managementHint')}</p>}
        {canWrite && !limited && <Button variant="primary" className="justify-self-start" disabled={blocked} onClick={() => { setEditor('new'); setCancellation(null) }}>{text('new')}</Button>}
        {loading && <AsyncState variant="loading" title={text('loading')} />}
        {error && <Alert tone="error" title={error.message} requestId={error.requestId} />}
        {list?.data.length === 0 && <p className="ui-state text-sm">{text('empty')}</p>}
        <ol className="ui-card-grid ui-card-grid-wide">{list?.data.map((item) => <RecordCard key={item.id} id={"card0:" + String(item.id)} title={<>{item.title}</>} preview={<><div className="flex flex-wrap items-start justify-between gap-2">
            <RecordTitle level={3} className="text-lg font-bold wrap-anywhere">{item.title}</RecordTitle>
            <p className="rounded-md bg-field px-2 py-1 text-xs font-medium text-muted">{text('kind.' + item.kind)} · {text('visibility.' + item.visibility)}</p>
          </div><p className="font-semibold text-cyan-100 wrap-anywhere">
            <time dateTime={item.starts_at}>{date(item.starts_at, timezone)}</time>
            {' → '}
            <time dateTime={item.ends_at}>{date(item.ends_at, timezone)}</time>
          </p></>} className="ui-card grid min-w-0 gap-2 border-s-4 border-s-cyan-700 p-4" disabled={blocked}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <RecordTitle level={3} className="text-lg font-bold wrap-anywhere">{item.title}</RecordTitle>
            <p className="rounded-md bg-field px-2 py-1 text-xs font-medium text-muted">{text('kind.' + item.kind)} · {text('visibility.' + item.visibility)}</p>
          </div>
          <p className="font-semibold text-cyan-100 wrap-anywhere">
            <time dateTime={item.starts_at}>{date(item.starts_at, timezone)}</time>
            {' → '}
            <time dateTime={item.ends_at}>{date(item.ends_at, timezone)}</time>
          </p>
          <p className="text-sm text-slate-400 [overflow-wrap:anywhere]">{text('origin')} : {item.origin_timezone} · {date(item.starts_at, item.origin_timezone)} → {date(item.ends_at, item.origin_timezone)}</p>
          {item.team_id && <p>{text('team')} : {item.team_label ?? text('currentTeam')}</p>}
          {item.description && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{item.description}</p>}
          {item.location && <p className="[overflow-wrap:anywhere]">{text('location')} : {item.location}</p>}
          {safeCalendarUrl(item.url) && <a className="w-fit text-cyan-300 underline" href={safeCalendarUrl(item.url)!} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{text('openLink')}</a>}
          <p className="text-sm text-slate-400">{text('participants')} : {item.participants.length}</p>
          {item.participants.length > 0 && <ul className="flex min-w-0 flex-wrap gap-2">{item.participants.map((person) => <li key={person.id} className="rounded-lg bg-slate-800 px-2 py-1 text-sm [overflow-wrap:anywhere]">{person.label ?? text('unavailablePerson')}</li>)}</ul>}
          {(item.resources ?? []).length > 0 && <p className="[overflow-wrap:anywhere]">{bookingText('resources')} : {item.resources!.map((resource) => resource.label ?? bookingText('unknownResource')).join(', ')}</p>}
          {item.archived_at && <p>{item.cancelled_at ? changeText('cancelled') : text('archived')}</p>}
          {canWrite && <Button disabled={blocked} onClick={() => setChangeHistory(item.id)}>{changeText('history')}</Button>}
          {canWrite && permissions.includes('calendar.invitations.manage') && <CalendarInvitationsPanel key={item.id + item.version} {...{ active, root, onInvalid }} activity={item} disabled={blocked} />}
          {canWrite && permissions.includes('availability.read') && <Button disabled={blocked} onClick={() => setHistory(item.id)}>{bookingText('history')}</Button>}
          {canWrite && !item.archived_at && <div className="flex flex-wrap gap-3"><Button disabled={blocked} onClick={() => { setEditor(item); setCancellation(null) }}>{text('edit')}</Button>
            <Button disabled={blocked} onClick={() => { setCancellation(item); setEditor(null) }}>{changeText('cancelAction')}</Button>
          </div>}
          {!item.archived_at && !item.cancelled_at && <ContextDiscussion {...{ active, onInvalid }} type="event" id={item.id} disabled={blocked} />}
          {!item.archived_at && !item.cancelled_at && <ContextMedia key={'media:' + item.id + ':' + item.version} {...{ active, onInvalid }} type="event" id={item.id} disabled={blocked} />}
        </RecordCard>)}</ol>
        {list && <Pagination currentPage={list.meta.current_page} totalPages={list.meta.last_page} disabled={blocked || loading} onPageChange={(next) => { setPage(next); setEditor(null); setCancellation(null) }} />}
      </div>
      {editor && <WorkspaceEditor title={editor === 'new' ? text('new') : text('edit') + ' · ' + editor.title} onClose={() => setEditor(null)} disabled={blocked}>
        <CalendarForm limited={limited} key={editor === 'new' ? 'new' : editor.id + editor.version} {...{ active, root, onInvalid }} item={editor === 'new' ? null : editor}
        defaultTimezone={list?.calendar.viewer_timezone ?? active.context!.timezone} disabled={blocked} errors={mutation.errors(root + '/activities' + (editor === 'new' ? '' : '/' + editor.id))} onCancel={() => setEditor(null)}
        onSubmit={(event, values) => mutation.propose(event, text('save'), root + '/activities' + (editor === 'new' ? '' : '/' + editor.id), { ...values, ...(editor === 'new' ? {} : { version: editor.version }) }, editor !== 'new')} />
      </WorkspaceEditor>}
      {history && <WorkspaceEditor title={workspaceText('workspace.history')} onClose={() => setHistory(null)} disabled={blocked}><CalendarConflictHistory key={history} {...{ active, timezone, onInvalid }} path={root + '/activities/' + history} disabled={blocked} onClose={() => setHistory(null)} /></WorkspaceEditor>}
      {changeHistory && <WorkspaceEditor title={workspaceText('workspace.details')} onClose={() => setChangeHistory(null)} disabled={blocked}><CalendarChangesPanel key={changeHistory} {...{ active, root, timezone, onInvalid }} activity={changeHistory} disabled={blocked} onClose={() => setChangeHistory(null)} /></WorkspaceEditor>}
      {cancellation && <WorkspaceEditor title={changeText('cancelAction')} onClose={() => setCancellation(null)} disabled={blocked}>
        <CalendarCancellationForm key={cancellation.id + cancellation.version} title={cancellation.title} disabled={blocked}
          errors={mutation.errors(root + '/activities/' + cancellation.id)} onCancel={() => setCancellation(null)}
          onSubmit={(event, reason) => mutation.propose(event, changeText('cancelAction'), root + '/activities/' + cancellation.id,
            { version: cancellation.version, archive: true, change_reason: reason }, true)} />
      </WorkspaceEditor>}
      <p className="text-sm text-slate-400">{text('limits')}</p>
    </></RecordScope></WorkspaceEditor>}
  </section>
}
