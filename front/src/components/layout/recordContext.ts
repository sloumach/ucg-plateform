import { createContext, type ReactNode } from 'react'

export type RecordDescriptor = { id: string; title: ReactNode; content: ReactNode; anchor: HTMLElement | null }
export type RecordScopeValue = {
  scope: string; selected: string | null; overlayHost: HTMLElement | null; feedbackHost: HTMLElement | null
  register: (record: RecordDescriptor) => () => void
  acquireLock: () => () => void
  local: boolean; open: (id: string, href: string) => void
}
export const RecordsEnabledContext = createContext(false)
export const RecordScopeContext = createContext<RecordScopeValue | null>(null)
export const RecordDetailContext = createContext(false)
export const RecordModalScopeContext = createContext<string | null>(null)
