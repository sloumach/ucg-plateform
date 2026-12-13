import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ElementType, type MouseEvent, type ReactNode } from 'react'
import { t } from '../../i18n/fr'
import { Button } from '../Button'
import { AsyncState } from '../feedback/AsyncState'
import { backFromRecord, openRecord, recordHref, recordPath, useRecordLocation } from './recordNavigation'
import { RecordDetailContext, RecordsEnabledContext, RecordScopeContext, type RecordDescriptor } from './recordContext'
import { WorkspaceDialogContext } from './workspaceDialogContext'

export function RecordPages({ children }: { children: ReactNode }) {
  return <RecordsEnabledContext.Provider value>{children}</RecordsEnabledContext.Provider>
}

export function RecordScope(props: { scope: string; loading?: boolean; disabled?: boolean; children: ReactNode }) {
  const enabled = useContext(RecordsEnabledContext)
  return enabled ? <ActiveRecordScope {...props} /> : props.children
}

function ActiveRecordScope({ scope, loading = false, disabled = false, children }: { scope: string; loading?: boolean; disabled?: boolean; children: ReactNode }) {
  const location = useRecordLocation()
  const local = useContext(WorkspaceDialogContext) !== null
  const [localSelection, setLocalSelection] = useState<string | null>(null)
  const selected = local ? localSelection : recordPath(location).find((key) => key.startsWith(scope + '/'))?.slice(scope.length + 1) ?? null
  const [records, setRecords] = useState<Map<string, RecordDescriptor>>(() => new Map())
  const [overlayHost, setOverlayHost] = useState<HTMLDivElement | null>(null)
  const [feedbackHost, setFeedbackHost] = useState<HTMLDivElement | null>(null)
  const [locks, setLocks] = useState(0)
  const acquireLock = useCallback(() => {
    setLocks(count => count + 1)
    return () => setLocks(count => count - 1)
  }, [])
  const [settled, setSettled] = useState(false)
  const heading = useRef<HTMLDivElement>(null), previous = useRef<string | null>(selected)
  const focusedRecord = useRef<string | null>(null)
  const register = useCallback((record: RecordDescriptor) => {
    setRecords((current) => new Map(current).set(record.id, record))
    return () => setRecords((current) => {
      if (current.get(record.id) !== record) return current
      const next = new Map(current); next.delete(record.id); return next
    })
  }, [])
  const open = useCallback((id: string, href: string) => { if (local) setLocalSelection(id); else openRecord(href) }, [local])
  const value = useMemo(() => ({ scope, selected, register, acquireLock, overlayHost, feedbackHost, local, open }), [scope, selected, register, acquireLock, overlayHost, feedbackHost, local, open])
  const record = selected ? records.get(selected) : null
  const hasRecord = Boolean(record)
  useEffect(() => {
    if (loading) return
    const timer = window.setTimeout(() => setSettled(true), 300)
    return () => window.clearTimeout(timer)
  }, [loading])
  useEffect(() => {
    if (previous.current === selected && (!selected || !hasRecord || focusedRecord.current === selected)) return
    if (selected) {
      heading.current?.focus({ preventScroll: true })
      focusedRecord.current = hasRecord ? selected : null
      if (!local) window.scrollTo?.({ top: window.history.state?.recordScroll ?? 0 })
    } else if (previous.current) {
      const anchor = records.get(previous.current)?.anchor ?? records.values().next().value?.anchor
      anchor?.focus({ preventScroll: true })
      focusedRecord.current = null
      if (!local) window.scrollTo?.({ top: window.history.state?.recordScroll ?? 0 })
    }
    previous.current = selected
  }, [selected, hasRecord, local, records])
  return <RecordScopeContext.Provider value={value}>
    <div className="record-scope grid min-w-0 gap-4">
      <div hidden={selected !== null} className="record-list-content grid min-w-0 gap-4"><RecordDetailContext.Provider value={false}>{children}</RecordDetailContext.Provider></div>
      {selected !== null && <section aria-label={t('records.page')} className="record-detail-page grid min-w-0 gap-5">
        <div ref={heading} tabIndex={-1} className="record-detail-heading flex flex-wrap items-center gap-3">
          <Button disabled={disabled || locks > 0} onClick={() => { if (local) setLocalSelection(null); else backFromRecord(scope) }}>{t('records.back')}</Button>
          {record && <p className="text-sm text-muted wrap-anywhere">{record.title}</p>}
        </div>
        <div ref={setFeedbackHost} className="workspace-dialog-feedback" />
        {record ? <RecordDetailContext.Provider value><div className="record-detail-body grid min-w-0 gap-4">{record.content}</div></RecordDetailContext.Provider>
          : loading || !settled ? <AsyncState variant="loading" title={t('records.loading')} />
            : <AsyncState variant="empty" title={t('records.unavailable')} description={t('records.unavailableHint')} />}
      </section>}
      <div ref={setOverlayHost} />
    </div>
  </RecordScopeContext.Provider>
}

export function RecordCard({ id, title, preview, selection, children, as = 'li', className = '', disabled = false, label }: {
  id: string | number; title: ReactNode; preview: ReactNode; selection?: ReactNode; children: ReactNode; as?: 'li' | 'div' | 'article'; className?: string; disabled?: boolean; label?: string
}) {
  const scope = useContext(RecordScopeContext), anchor = useRef<HTMLAnchorElement>(null), localAnchor = useRef<HTMLButtonElement>(null)
  const register = scope?.register, key = scope?.local ? String(id) : String(id).replace(/^card\d+:/, '')
  useLayoutEffect(() => register?.({ id: key, title, content: children, anchor: anchor.current ?? localAnchor.current }), [register, key, title, children])
  const Tag = as as ElementType
  if (!scope) return <Tag className={className} aria-label={label}>{children}</Tag>
  const href = recordHref(scope.scope, key)
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    if (!disabled) scope?.open(key, href)
  }
  return <Tag className="record-card ui-card grid min-w-0" aria-label={label}>
    {selection && <div className="record-card-selection">{selection}</div>}
    {scope.local ? <button ref={localAnchor} type="button" disabled={disabled} onClick={() => scope.open(key, href)} className="record-card-link grid min-w-0 gap-3 text-left">
      <RecordDetailContext.Provider value={false}>{preview}</RecordDetailContext.Provider><span className="record-card-open text-sm font-semibold text-cyan-200">{t('records.open')} <span aria-hidden="true">→</span></span>
    </button> : <a ref={anchor} href={href} onClick={follow} aria-disabled={disabled || undefined} className="record-card-link grid min-w-0 gap-3">
      <RecordDetailContext.Provider value={false}>{preview}</RecordDetailContext.Provider><span className="record-card-open text-sm font-semibold text-cyan-200">{t('records.open')} <span aria-hidden="true">→</span></span>
    </a>}
  </Tag>
}

export function RecordTitle({ level = 3, className, children }: { level?: number; className?: string; children: ReactNode }) {
  const detail = useContext(RecordDetailContext)
  const Tag = (detail ? 'h2' : level ? 'h' + level : 'p') as ElementType
  return <Tag className={detail ? 'text-2xl font-bold wrap-anywhere' : className}>{children}</Tag>
}
