import { useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../Button'
import { t } from '../../i18n/fr'
import { registerDialogNotifications, WorkspaceDialogContext } from './workspaceDialogContext'
import { RecordDetailContext, RecordModalScopeContext, RecordScopeContext } from './recordContext'

let openEditors = 0
let previousOverflow = ''

export function WorkspaceEditor({ title = t('workspace.details'), children, onClose, disabled = false, closeLabel, modal = true }: {
  title?: string; children: ReactNode; onClose: () => void; disabled?: boolean; closeLabel?: string; modal?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const recordScope = useContext(RecordScopeContext), modalScope = useContext(RecordModalScopeContext)
  const inRecordDetail = useContext(RecordDetailContext)
  const previousRecord = useRef(recordScope?.selected)
  const heading = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  const notifications = useRef<HTMLDivElement>(null)
  const [locks, setLocks] = useState(0)
  const acquire = useCallback(() => {
    setLocks((count) => count + 1)
    return () => setLocks((count) => count - 1)
  }, [])
  const blocked = disabled || locks > 0
  useEffect(() => {
    if (previousRecord.current !== recordScope?.selected) onClose()
    previousRecord.current = recordScope?.selected
  }, [recordScope?.selected, onClose])

  useEffect(() => {
    if (!modal) return
    const element = dialog.current
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (openEditors++ === 0) {
      previousOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    }
    if (typeof element?.showModal === 'function') element.showModal()
    else element?.setAttribute('open', '')
    heading.current?.focus()
    const unregister = element && notifications.current ? registerDialogNotifications(element, notifications.current) : undefined
    return () => {
      unregister?.()
      element?.close?.()
      if (--openEditors === 0) document.body.style.overflow = previousOverflow
      queueMicrotask(() => {
        if (trigger?.isConnected && document.activeElement === document.body) trigger.focus({ preventScroll: true })
      })
    }
  }, [modal])

  if (!modal) return <>{children}</>
  const content = <RecordModalScopeContext.Provider value={recordScope?.scope ?? modalScope}><dialog ref={dialog} aria-labelledby={titleId} aria-modal="true" data-workspace-dialog className="workspace-dialog" onCancel={(event) => {
    event.preventDefault()
    event.stopPropagation()
    if (!blocked) onClose()
  }}>
    <header className="workspace-dialog-header">
      <h2 id={titleId} ref={heading} tabIndex={-1} className="text-xl font-semibold wrap-anywhere focus:outline-none">{title}</h2>
      <Button disabled={blocked} onClick={onClose}>{closeLabel ?? t('workspace.closeDialog')}</Button>
    </header>
    <div className="workspace-editor grid min-w-0 gap-4 p-4 sm:p-6">
      <div ref={notifications} className="workspace-dialog-feedback" />
      <div data-workspace-feedback className="workspace-dialog-feedback" />
      <WorkspaceDialogContext.Provider value={acquire}>{children}</WorkspaceDialogContext.Provider>
    </div>
  </dialog></RecordModalScopeContext.Provider>
  return !inRecordDetail && recordScope?.selected && recordScope.overlayHost && modalScope !== recordScope.scope ? createPortal(content, recordScope.overlayHost) : content
}
