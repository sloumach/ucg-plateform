import { createContext, useContext, useEffect, useSyncExternalStore } from 'react'

export const WorkspaceDialogContext = createContext<(() => () => void) | null>(null)

export function useWorkspaceDialogLock(locked: boolean) {
  const acquire = useContext(WorkspaceDialogContext)
  useEffect(() => locked ? acquire?.() : undefined, [acquire, locked])
}

const notificationHosts: { dialog: HTMLDialogElement; host: HTMLElement }[] = []
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const snapshot = () => notificationHosts.at(-1)?.host ?? null

export function registerDialogNotifications(dialog: HTMLDialogElement, host: HTMLElement) {
  const entry = { dialog, host }
  const descendant = notificationHosts.findIndex((item) => dialog.contains(item.dialog))
  notificationHosts.splice(descendant < 0 ? notificationHosts.length : descendant, 0, entry)
  listeners.forEach((listener) => listener())
  return () => {
    const index = notificationHosts.indexOf(entry)
    if (index >= 0) notificationHosts.splice(index, 1)
    listeners.forEach((listener) => listener())
  }
}

export function useWorkspaceNotificationHost() {
  return useSyncExternalStore(subscribe, snapshot, () => null)
}
