import { RecordScope, RecordCard, RecordTitle } from '../layout/RecordScope'
import { useRecordListState } from '../layout/recordNavigation'
import { useState, type FormEvent } from 'react'
import type { ActiveOrganization } from '../../api/tenancy'
import { agreementText as text, exposureChannels, type SponsorshipAgreement, type SponsorshipExposure, type SponsorshipReference } from '../../api/sponsorshipAgreements'
import { t } from '../../i18n/fr'
import { Button } from '../Button'
import { FormField } from '../FormField'
import { Pagination } from '../data/Pagination'
import { Alert } from '../feedback/Alert'
import { SelectField } from '../people/peopleForms'
import { changedValues } from '../people/peopleFormValues'
import { usePeopleMutation } from '../people/usePeopleMutation'
import { usePartnershipList } from './usePartnershipList'
import { SponsorshipReferenceSelect, SponsorshipTextArea } from './SponsorshipFields'
import { WorkspaceEditor } from '../layout/WorkspaceEditor'

type Props = { active: ActiveOrganization; record: SponsorshipAgreement; path: string; disabled: boolean; readOnly?: boolean; onChanged: () => void; onInvalid: () => void }
export function AgreementExposuresPanel({ active, record, path, disabled, readOnly = false, onChanged, onInvalid }: Props) {
  const [page, setPage] = useRecordListState("expositions", "page", 1), [editor, setEditor] = useState<SponsorshipExposure | 'new' | null>(null)
  const { list, loading, error } = usePartnershipList<SponsorshipExposure>(path + '?per_page=10&page=' + page, active, true, onInvalid)
  const mutation = usePeopleMutation(active, onChanged, onInvalid)
  const writable = !readOnly && active.context!.permissions.includes('partnerships.write') && ['draft', 'approved'].includes(record.status)
  const blocked = disabled || mutation.blocked
  return <section aria-label={text('exposures')} className="ui-panel grid min-w-0 gap-3 p-3"><RecordScope scope="expositions" loading={loading} disabled={blocked}>
    <h4 className="font-bold">{text('exposures')}</h4>
    <p className="text-sm text-slate-400">{text('exclusiveHint')}</p>
    {mutation.feedback}
    {loading && <p role="status">{text('loading')}</p>}
    {error && <Alert tone="error" title={error.message} requestId={error.requestId} />}
    {list?.data.length === 0 && <p className="ui-state text-sm">{text('empty')}</p>}
    <div className="grid min-w-0 gap-4">
      {writable && <Button disabled={blocked} onClick={() => setEditor('new')}>{text('newExposure')}</Button>}
      <ul className="ui-card-grid">{list?.data.map((exposure) => <RecordCard key={exposure.id} id={"card0:" + String(exposure.id)} title={<>{exposure.target_label} · {text('channel.' + exposure.channel)}</>} preview={<><RecordTitle level={0} className="font-bold [overflow-wrap:anywhere]">{exposure.target_label} · {text('channel.' + exposure.channel)}</RecordTitle>{exposure.description && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{exposure.description}</p>}</>} className="ui-card grid min-w-0 gap-2 p-3" disabled={blocked}>
        <RecordTitle level={0} className="font-bold [overflow-wrap:anywhere]">{exposure.target_label} · {text('channel.' + exposure.channel)}</RecordTitle>
        {exposure.target_current === false && <Alert tone="warning" title={text('targetChanged')} />}
        {exposure.description && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{exposure.description}</p>}
        <p className="[overflow-wrap:anywhere]">{text('authorization_reference')} : {exposure.authorization_reference}</p>
        {exposure.exclusivity_key && <p className="[overflow-wrap:anywhere]">{text('exclusivity_key')} : {exposure.exclusivity_key}</p>}
        <p className={exposure.exposure_authorized ? 'text-emerald-300' : 'text-amber-200'}>{text(exposure.status === 'archived' ? 'archivedExposure' : exposure.exposure_authorized ? 'authorized' : 'notAuthorized')}</p>
        {writable && exposure.status === 'active' && <>
          <Button disabled={blocked} onClick={() => setEditor(exposure)}>{text('editExposure')}</Button>
          <form aria-label={text('archiveExposure')} onSubmit={(event) => mutation.propose(event, text('archiveExposure'), path + '/' + exposure.id, { version: exposure.version, agreement_version: record.version, status: 'archived' }, true)}>
            <Button type="submit" disabled={blocked}>{text('archiveExposure')}</Button>
          </form>
        </>}
      </RecordCard>)}</ul>
      {list && <Pagination currentPage={list.meta.current_page} totalPages={list.meta.last_page} disabled={blocked} onPageChange={setPage} />}
    </div>
    {editor && <WorkspaceEditor title={editor === 'new' ? text('newExposure') : text('editExposure')} onClose={() => setEditor(null)} disabled={blocked}>
      <ExposureForm key={editor === 'new' ? 'new' : editor.id} {...{ active, disabled: blocked, onInvalid }} exposure={editor === 'new' ? null : editor}
      errors={mutation.errors(path + (editor === 'new' ? '' : '/' + editor.id))} onCancel={() => setEditor(null)} onSubmit={(event) => {
        const exposure = editor === 'new' ? null : editor
        const values = changedValues(event.currentTarget, exposure), data = new FormData(event.currentTarget)
        delete values.confirm_target_version
        if (data.has('target_version')) values.target_version = data.get('target_version')
        mutation.propose(event, text('saveExposure'), path + (exposure ? '/' + exposure.id : ''), { ...values, agreement_version: record.version, ...(exposure ? { version: exposure.version } : {}) }, !!exposure)
      }} />
    </WorkspaceEditor>}
  </RecordScope></section>
}

function ExposureForm({ active, exposure, disabled, errors, onInvalid, onCancel, onSubmit }: {
  active: ActiveOrganization; exposure: SponsorshipExposure | null; disabled: boolean; errors: Record<string, string[]>; onInvalid: () => void; onCancel: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const [type, setType] = useState('organization'), [target, setTarget] = useState<SponsorshipReference | null>(null), [confirmed, setConfirmed] = useState(false)
  const permissions = active.context?.permissions ?? []
  const contextual = exposure ? ['event', 'content'].includes(exposure.target_type) : ['event', 'content'].includes(type)
  const version = exposure ? (confirmed ? exposure.current_target_version : exposure.target_version) : target?.version
  const pendingReference = contextual && (!version || (exposure?.target_current === false && !confirmed))
  const refs = 'tenants/' + active.context!.organization_id + '/sponsorship-references/'
  return <form noValidate aria-label={text('saveExposure')} className="grid min-w-0 gap-3" onSubmit={onSubmit}>
    {!exposure && <>
      <SelectField name="target_type" title={text('target_type')} value={type} onChange={(next) => { setType(next); setTarget(null) }} disabled={disabled} error={errors.target_type?.[0]}>
        {['organization', 'team', 'player', ...(permissions.includes('calendar.read') ? ['event'] : []), ...(permissions.includes('media.read') ? ['content'] : [])].map((target) => <option key={target} value={target}>{text('target.' + target)}</option>)}
      </SelectField>
      {type === 'organization' ? <input type="hidden" name="target_id" value={active.context!.organization_id} /> : <SponsorshipReferenceSelect key={type} active={active} path={refs + ({ team: 'teams', player: 'players', event: 'events', content: 'contents' }[type])} name="target_id" title={text(contextual ? 'contextTarget' : 'target_id')} disabled={disabled} error={errors.target_id?.[0]} onInvalid={onInvalid} onSelect={setTarget} />}
    </>}
    {contextual && <>
      <p className="text-sm text-slate-400 [overflow-wrap:anywhere]">{text('contextHint')}</p>
      {exposure && <p className="[overflow-wrap:anywhere]">{text('fixedTarget')} : {exposure.target_label}</p>}
      {exposure?.target_current === false && <FormField name="confirm_target_version" type="checkbox" label={text('confirmTargetVersion')} checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} disabled={disabled || !exposure.current_target_version} />}
      <input type="hidden" name="target_version" value={version ?? ''} />
      {errors.target_version?.[0] && <Alert tone="error" title={errors.target_version[0]} />}
    </>}
    <SelectField name="channel" title={text('channel')} defaultValue={exposure?.channel ?? 'website'} disabled={disabled} error={errors.channel?.[0]}>
      {exposureChannels.map((channel) => <option key={channel} value={channel}>{text('channel.' + channel)}</option>)}
    </SelectField>
    <SponsorshipTextArea name="description" title={text('description')} value={exposure?.description ?? ''} disabled={disabled} error={errors.description?.[0]} />
    <FormField name="authorization_reference" label={text('authorization_reference')} defaultValue={exposure?.authorization_reference ?? ''} required maxLength={160} disabled={disabled} error={errors.authorization_reference?.[0]} />
    <FormField name="exclusivity_key" label={text('exclusivity_key')} defaultValue={exposure?.exclusivity_key ?? ''} maxLength={80} disabled={disabled} error={errors.exclusivity_key?.[0]} />
    <div className="flex flex-wrap gap-3"><Button type="submit" disabled={disabled || pendingReference}>{text('saveExposure')}</Button><Button disabled={disabled} onClick={onCancel}>{t('tenant.cancel')}</Button></div>
  </form>
}
