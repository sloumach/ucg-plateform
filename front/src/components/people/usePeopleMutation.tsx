import { useContext, useEffect, useRef, useState, type FormEvent } from 'react'
import { tenancyRequest, type ActiveOrganization } from '../../api/tenancy'
import type { ApiSuccessResponse } from '../../api/contracts'
import { t } from '../../i18n/fr'
import { Button } from '../Button'
import { Alert } from '../feedback/Alert'
import { useNotifications } from '../feedback/notificationContext'
import { apiError } from './peopleFormValues'
import type { ApiClientError } from '../../api/errors'
import { WorkspaceFeedback } from '../layout/WorkspaceFeedback'
import { useWorkspaceDialogLock } from '../layout/workspaceDialogContext'
import { recordPath } from '../layout/recordNavigation'
import { RecordsEnabledContext, RecordScopeContext } from '../layout/recordContext'

type Pending = { label: string; path: string; method: 'POST' | 'PATCH'; body: Record<string, unknown> | FormData; form: HTMLFormElement }
export function usePeopleMutation<T = unknown>(active: ActiveOrganization, onSaved: (data: T) => void, onInvalid: (error: ApiClientError) => void) {
  const [pending, setPending] = useState<Pending | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiClientError | null>(null)
  const [target, setTarget] = useState<string | null>(null)
  const [feedbackForm, setFeedbackForm] = useState<HTMLFormElement | null>(null)
  const mutationGeneration = useRef(0)
  const recordsEnabled = useContext(RecordsEnabledContext)
  const acquireRecordLock = useContext(RecordScopeContext)?.acquireLock
  useEffect(() => { if (busy || pending) return acquireRecordLock?.() }, [busy, pending, acquireRecordLock])
  const previousNavigation = useRef(recordPath().join('|'))
  useEffect(() => {
    if (!recordsEnabled) return
    const changed = () => {
      const key = recordPath().join('|')
      if (key === previousNavigation.current) return
      previousNavigation.current = key
      mutationGeneration.current++
      setPending(null); setBusy(false); setError(null); setTarget(null); setFeedbackForm(null)
    }
    window.addEventListener('popstate', changed)
    return () => window.removeEventListener('popstate', changed)
  }, [recordsEnabled])
  useWorkspaceDialogLock(busy || pending !== null)
  const alive = useRef(true)
  const returnFocus = useRef<HTMLElement | null>(null)
  const region = useRef<HTMLDivElement>(null)
  const { notify } = useNotifications()
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => { if (pending) region.current?.focus(); else if (!busy) returnFocus.current?.focus() }, [pending, busy])

  function propose(event: FormEvent<HTMLFormElement>, name: string, path: string, body: Record<string, unknown> | FormData, editing = false) {
    event.preventDefault()
    setError(null); setTarget(null)
    if (editing && Object.keys(body).filter((key) => key !== 'version').length === 0) {
      notify({ type: 'info', message: t('people.noChanges') }); return
    }
    returnFocus.current = event.currentTarget.querySelector('button[type="submit"]')
    setFeedbackForm(event.currentTarget)
    setPending({ label: name, path, body, method: editing ? 'PATCH' : 'POST', form: event.currentTarget })
  }
  async function save() {
    if (!pending || !active.context || !active.revision || busy) return
    const action = pending
    const recordKey = recordPath().join('|'), version = mutationGeneration.current
    const current = () => alive.current && mutationGeneration.current === version && recordPath().join('|') === recordKey
    setBusy(true)
    try {
      if (!active.confirmed) await tenancyRequest('active-organization/confirmation', { method: 'POST', body: { organization_id: active.context.organization_id, revision: active.revision, confirm: true } })
      // A tenant switch can unmount this panel while confirmation is in flight.
      if (!current()) return
      const result = await tenancyRequest<ApiSuccessResponse<T>>(action.path, { method: action.method, body: action.body, revision: active.revision })
      if (!current()) return
      notify(result.notification ?? { type: 'success', message: t('tenant.done') })
      setPending(null); onSaved(result.data)
    } catch (failure) {
      if (!current()) return
      const next = apiError(failure)
      setError(next); setTarget(action.path); setPending(null)
      const field = Object.keys(next.fieldErrors)[0]
      const element = field ? Array.from(action.form.elements).find((item) => item.getAttribute('name') === field) : null
      if (element instanceof HTMLElement) returnFocus.current = element
      if ([401, 403, 404, 409].includes(next.status ?? 0)) {
        notify({ type: 'warning', message: next.message, requestId: next.requestId })
        onInvalid(next)
      }
    } finally { if (current()) setBusy(false) }
  }
  const feedback = <WorkspaceFeedback form={feedbackForm} title={t('tenant.confirmTitle')} onClose={pending ? () => setPending(null) : undefined} disabled={busy}>
    {error && <Alert tone="error" title={error.message} requestId={error.requestId} />}
    {pending && <div ref={region} tabIndex={-1} role="region" aria-label={t('tenant.confirmTitle')} className="ui-confirmation grid min-w-0 grid-cols-1 gap-3">
      <p className="[overflow-wrap:anywhere]">{t('tenant.confirmMessage', { action: pending.label, name: active.context?.name ?? '' })}</p>
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" isLoading={busy} loadingLabel={t('tenant.busy')} onClick={() => void save()}>{t('tenant.confirm')}</Button>
        <Button disabled={busy} onClick={() => setPending(null)}>{t('tenant.cancel')}</Button>
      </div>
    </div>}
  </WorkspaceFeedback>
  return { propose, feedback, blocked: busy || pending !== null, errors: (path: string) => target === path ? error?.fieldErrors ?? {} : {} }
}
