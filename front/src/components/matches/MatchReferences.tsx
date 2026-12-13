import { useState } from 'react'
import type { ActiveOrganization, Page } from '../../api/tenancy'
import { matchText as text, type MatchChoice, type MatchParticipantKind, type MatchSelection } from '../../api/matches'
import { usePartnershipList } from '../partnerships/usePartnershipList'
import { SelectField } from '../people/peopleForms'
import { Pagination } from '../data/Pagination'
import { Alert } from '../feedback/Alert'
import { Button } from '../Button'

type Props = { active: ActiveOrganization; root: string; disabled: boolean; onInvalid: () => void }
type ChoiceProps = Props & { name?: string; type: 'game' | MatchParticipantKind; title: string; value: string; label?: string; game?: string; error?: string; load?: boolean; placeholder?: string; emptyMessage?: string; onChange: (choice: MatchChoice | null) => void }
export function MatchReferenceSelect({ active, root, disabled, onInvalid, type, title, value, label, game, error, load = true, name, placeholder, emptyMessage, onChange }: ChoiceProps) {
  const [page, setPage] = useState(1)
  const params = new URLSearchParams({ page: String(page), per_page: '10', ...(game ? { game_id: game } : {}) })
  const { list, loading, error: failure } = usePartnershipList<MatchChoice, Page<MatchChoice>>(root + '/references/' + type + '?' + params, active, load, onInvalid)
  return <div className="grid min-w-0 gap-2">
    <SelectField name={name ?? 'reference_' + type} title={title} value={value} disabled={disabled || loading} error={error} onChange={(id) => onChange(list?.data.find((row) => row.id === id) ?? null)}>
      <option value="">{placeholder ?? text('select')}</option>
      {value && !list?.data.some((row) => row.id === value) && <option value={value}>{label ?? text('storedReference')}</option>}
      {list?.data.map((row) => <option key={row.id} value={row.id}>{row.label}</option>)}
    </SelectField>
    {loading && <p role="status">{text('loadingChoices')}</p>}
    {failure && <Alert tone="error" title={failure.message} requestId={failure.requestId} />}
    {load && !loading && !failure && list?.data.length === 0 && emptyMessage && <p className="text-sm text-muted">{emptyMessage}</p>}
    {list && <Pagination currentPage={list.meta.current_page} totalPages={list.meta.last_page} disabled={disabled || loading} onPageChange={setPage} />}
  </div>
}
export function MatchParticipants({ active, root, disabled, onInvalid, game, selected, onChange, error }: Props & { game: string; selected: MatchSelection[]; onChange: (next: MatchSelection[]) => void; error?: string }) {
  return <fieldset className="ui-editor grid min-w-0 gap-3 p-3">
    <legend>{text('participants')}</legend><p className="text-sm text-muted">{text('participantsHint')}</p>
    {!game && <p role="status" className="rounded-lg border border-cyan-400/30 bg-cyan-400/5 p-3 text-sm">{text('chooseGameFirst')}</p>}
    <div className="grid min-w-0 gap-3 xl:grid-cols-3">
      {(['team', 'opponent_snapshot', 'person'] as const).map(kind => <MatchParticipantChoice key={kind + game} {...{ active, root, disabled, onInvalid, game, selected, onChange, kind }} />)}
    </div>
    {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
    <section aria-label={text('participantsAdded')} className="grid min-w-0 gap-2">
      <h3 className="font-semibold">{text('participantsAdded')} ({selected.length})</h3>
      {selected.length === 0 && <p className="text-sm text-muted">{text('noParticipantsAdded')}</p>}
      <ol className="grid min-w-0 gap-2 sm:grid-cols-2">{selected.map((p, index) => <li key={p.kind + p.source_id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-outline p-3">
        <div className="min-w-0 wrap-anywhere"><p className="font-semibold">{index + 1}. {p.label}</p><p className="text-sm text-muted">{text('picker.title.' + p.kind)}</p></div>
        <Button disabled={disabled} aria-label={text('remove') + ' ' + p.label} onClick={() => onChange(selected.filter((_, i) => i !== index))}>{text('remove')}</Button>
      </li>)}</ol>
    </section>
  </fieldset>
}

function MatchParticipantChoice({ active, root, disabled, onInvalid, game, selected, onChange, kind }: Props & { game: string; selected: MatchSelection[]; onChange: (next: MatchSelection[]) => void; kind: MatchParticipantKind }) {
  const [choice, setChoice] = useState<MatchChoice | null>(null)
  const blocked = disabled || !game || !choice || selected.length >= 100 || selected.some(participant => participant.kind === kind && participant.source_id === choice.id)
  return <section aria-label={text('picker.title.' + kind)} className="grid min-w-0 content-start gap-3 rounded-lg border border-outline p-3">
    <h3 className="font-semibold">{text('picker.title.' + kind)}</h3>
    <p className="text-sm text-muted">{text('picker.hint.' + kind)}</p>
    <MatchReferenceSelect {...{ active, root, onInvalid, game }} disabled={disabled || !game} load={Boolean(game)} type={kind} title={text('picker.choice.' + kind)}
      placeholder={text(!game ? 'gameRequired' : 'picker.choice.' + kind)} emptyMessage={text('picker.empty.' + kind)} value={choice?.id ?? ''} label={choice?.label} onChange={setChoice} />
    <Button className="justify-self-start" disabled={blocked} onClick={() => {
      if (!blocked && choice) { onChange([...selected, { kind, source_id: choice.id, label: choice.label }]); setChoice(null) }
    }}>{text('picker.add.' + kind)}</Button>
  </section>
}
