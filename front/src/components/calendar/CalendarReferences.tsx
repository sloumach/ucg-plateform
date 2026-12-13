import { useState } from 'react'
import type { ActiveOrganization } from '../../api/tenancy'
import { calendarText as text, type CalendarReference } from '../../api/calendar'
import { Pagination } from '../data/Pagination'
import { Alert } from '../feedback/Alert'
import { SelectField } from '../people/peopleForms'
import { usePartnershipList } from '../partnerships/usePartnershipList'
type Props = { active: ActiveOrganization; root: string; disabled: boolean; onInvalid: () => void; error?: string }
export function CalendarTeamSelect({ active, root, disabled, onInvalid, error, value, onChange, currentLabel }: Props & { value: string; onChange: (value: string) => void; currentLabel: string | null }) {
  const [page, setPage] = useState(1)
  const { list, loading, error: failure } = usePartnershipList<CalendarReference>(root + '/teams?page=' + page + '&per_page=10', active, true, onInvalid)
  return <div className="grid min-w-0 gap-2">
    <SelectField name="team_id" title={text('team')} value={value} onChange={onChange} disabled={disabled} error={error}>
      <option value="">{text('noTeam')}</option>
      {value && !list?.data.some((team) => team.id === value) && <option value={value}>{currentLabel ?? text('currentTeam')}</option>}
      {list?.data.map((team) => <option key={team.id} value={team.id}>{team.label}</option>)}
    </SelectField>
    {loading && <p role="status">{text('loading')}</p>}
    {failure && <Alert tone="error" title={failure.message} requestId={failure.requestId} />}
    {list && <Pagination currentPage={list.meta.current_page} totalPages={list.meta.last_page} disabled={disabled || loading} onPageChange={setPage} />}
  </div>
}
export function CalendarParticipantPicker({ active, root, disabled, onInvalid, error, selected, onChange }: Props & { selected: CalendarReference[]; onChange: (selected: CalendarReference[]) => void }) {
  const [page, setPage] = useState(1)
  const { list, loading, error: failure } = usePartnershipList<CalendarReference>(root + '/people?page=' + page + '&per_page=10', active, true, onInvalid)
  const currentIds = new Set(list?.data.map(person => person.id))
  const choices = [...(list?.data ?? []), ...selected.filter(person => !currentIds.has(person.id))]
  const selectedIds = new Set(selected.map(person => person.id))
  return <fieldset className="ui-editor grid min-w-0 gap-3 p-3">
    <legend>{text('participants')} ({selected.length}/50)</legend>
    <p className="text-sm text-slate-400">{text('participantsHint')}</p>
    <div className="grid max-h-64 min-w-0 gap-2 overflow-y-auto overscroll-contain sm:grid-cols-2 xl:grid-cols-3">{choices.map((person) => <label key={person.id} className={'flex min-h-11 min-w-0 items-center gap-3 rounded-lg border p-3 ' + (selectedIds.has(person.id) ? 'border-cyan-400/40 bg-cyan-400/10' : 'border-outline')}>
      <input type="checkbox" className="shrink-0" checked={selectedIds.has(person.id)} disabled={disabled || (selected.length >= 50 && !selectedIds.has(person.id))}
        onChange={(event) => onChange(event.target.checked ? [...selected, person] : selected.filter((item) => item.id !== person.id))} />
      <span className="min-w-0 wrap-anywhere">{person.label ?? text('unavailablePerson')}</span>
    </label>)}</div>
    {loading && <p role="status">{text('loading')}</p>}
    {failure && <Alert tone="error" title={failure.message} requestId={failure.requestId} />}
    {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
    {list && <Pagination currentPage={list.meta.current_page} totalPages={list.meta.last_page} disabled={disabled || loading} onPageChange={setPage} />}
  </fieldset>
}
