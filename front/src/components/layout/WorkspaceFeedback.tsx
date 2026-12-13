import { createPortal } from 'react-dom'
import { useContext, useEffect, useRef, type ReactNode } from 'react'
import { WorkspaceEditor } from './WorkspaceEditor'
import { RecordScopeContext } from './recordContext'

export function WorkspaceFeedback({ form, children, title, onClose, disabled }: {
  form: HTMLFormElement | null; children: ReactNode; title?: string; onClose?: () => void; disabled?: boolean
}) {
  const recordScope = useContext(RecordScopeContext), previousRecord = useRef(recordScope?.selected)
  useEffect(() => {
    if (previousRecord.current !== recordScope?.selected) onClose?.()
    previousRecord.current = recordScope?.selected
  }, [recordScope?.selected, onClose])
  const host = form?.isConnected ? form.closest('[data-workspace-dialog]')?.querySelector<HTMLElement>('[data-workspace-feedback]') : null
  if (host) return createPortal(children, host)
  if (!onClose && recordScope?.selected && recordScope.feedbackHost) return createPortal(children, recordScope.feedbackHost)
  return onClose && title ? <WorkspaceEditor title={title} onClose={onClose} disabled={disabled}>{children}</WorkspaceEditor> : children
}
