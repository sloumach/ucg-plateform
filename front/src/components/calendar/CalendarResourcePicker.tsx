import { useState } from 'react'
import type { ActiveOrganization } from '../../api/tenancy'
import { bookingText as text, type CalendarResource, type CalendarBookingResource } from '../../api/calendarConflicts'
import { usePartnershipList } from '../partnerships/usePartnershipList'
import { Pagination } from '../data/Pagination'
import { Alert } from '../feedback/Alert'
export function CalendarResourcePicker({ active, root, disabled, onInvalid, selected, onChange, error }: {
  active: ActiveOrganization; root: string; disabled: boolean; onInvalid: () => void; selected: CalendarBookingResource[]; onChange: (value: CalendarBookingResource[]) => void; error?: string
}) {
  const [page, setPage] = useState(1)
  const { list, loading, error: failure } = usePartnershipList<CalendarResource>(root + '/resources?page=' + page + '&per_page=10', active, true, onInvalid)
  const currentIds = new Set(list?.data.map(resource => resource.id))
  const choices: CalendarBookingResource[] = [...(list?.data.map(resource => ({ id: resource.id, label: resource.label, archived: resource.status === 'archived' })) ?? []), ...selected.filter(resource => !currentIds.has(resource.id))]
  const selectedIds = new Set(selected.map(resource => resource.id))
  return <fieldset className="ui-editor grid min-w-0 gap-3 p-3">
    <legend>{text('resources')} ({selected.length}/20)</legend><p className="text-sm text-slate-400">{text('resourcesHint')}</p>
    <div className="grid max-h-64 min-w-0 gap-2 overflow-y-auto overscroll-contain sm:grid-cols-2 xl:grid-cols-3">{choices.map((resource) => <label key={resource.id} className={'flex min-h-11 min-w-0 items-center gap-3 rounded-lg border p-3 ' + (selectedIds.has(resource.id) ? 'border-cyan-400/40 bg-cyan-400/10' : 'border-outline')}>
      <input type="checkbox" className="shrink-0" checked={selectedIds.has(resource.id)} disabled={disabled || (selected.length >= 20 && !selectedIds.has(resource.id))}
        onChange={(event) => onChange(event.target.checked ? [...selected, { id: resource.id, label: resource.label }] : selected.filter((item) => item.id !== resource.id))} />
      <span className="min-w-0 wrap-anywhere">{resource.label ?? text('unknownResource')}{resource.archived ? ' · ' + text('archivedResource') : ''}</span>
    </label>)}</div>
    {loading && <p role="status">{text('loading')}</p>}{failure && <Alert tone="error" title={failure.message} requestId={failure.requestId} />}{error && <p role="alert">{error}</p>}
    {list && <Pagination currentPage={list.meta.current_page} totalPages={list.meta.last_page} disabled={disabled || loading} onPageChange={setPage} />}
  </fieldset>
}
