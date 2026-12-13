import { useContext, useEffect, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react'
import { navigateWorkspace } from './workspaceNavigation'
import { RecordsEnabledContext } from './recordContext'
import { WorkspaceDialogContext } from './workspaceDialogContext'

type ListValue = string | number | boolean | null | Record<string, string | number | boolean | null>
type ListStates = Record<string, Record<string, ListValue>>
const subscribe = (changed: () => void) => { window.addEventListener('popstate', changed); return () => window.removeEventListener('popstate', changed) }
const snapshot = () => window.location.search

export function useRecordLocation() { return useSyncExternalStore(subscribe, snapshot, () => '') }
export function recordPath(search = window.location.search) { return new URLSearchParams(search).getAll('fiche').filter((key) => key.length <= 300) }

function validValue(value: unknown, initial: unknown): value is ListValue {
  if (typeof value !== typeof initial) return false
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 && value <= 100000
  if (typeof value === 'string') return value.length <= 1000
  if (typeof value === 'boolean' || value === null) return true
  return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.entries(value).length <= 32
    && Object.entries(value).every(([key, item]) => /^[a-zA-Z0-9_-]+$/.test(key) && !['__proto__', 'constructor', 'prototype'].includes(key)
      && (typeof item === 'string' && item.length <= 1000 || typeof item === 'boolean' || typeof item === 'number' && Number.isFinite(item) || item === null))
}

function urlListStates(): ListStates {
  const encoded = new URLSearchParams(window.location.search).get('vue-liste')
  if (!encoded || encoded.length > 16000) return {}
  try {
    const value: unknown = JSON.parse(encoded)
    return value && typeof value === 'object' && !Array.isArray(value) ? value as ListStates : {}
  } catch { return {} }
}

export function useRecordListState<T>(scope: string, name: string, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const enabled = useContext(RecordsEnabledContext), inDialog = useContext(WorkspaceDialogContext) !== null
  const [value, setValue] = useState<T>(() => {
    const fallback = typeof initial === 'function' ? (initial as () => T)() : initial
    if (!enabled || inDialog) return fallback
    const candidate: unknown = urlListStates()[scope]?.[name] ?? window.history.state?.recordLists?.[scope]?.[name]
    return validValue(candidate, fallback) ? candidate as T : fallback
  })
  useEffect(() => {
    if (!enabled || inDialog) return
    const current = window.history.state ?? {}
    window.history.replaceState({ ...current, recordLists: { ...current.recordLists, [scope]: { ...current.recordLists?.[scope], [name]: value } } }, '')
  }, [scope, name, value, enabled, inDialog])
  return [value, setValue]
}

export function recordHref(scope: string, id: string) {
  const url = new URL(window.location.href), path = recordPath()
  const index = path.findIndex((key) => key.startsWith(scope + '/'))
  const next = [...(index < 0 ? path : path.slice(0, index)), scope + '/' + id]
  url.searchParams.delete('fiche')
  next.forEach((key) => url.searchParams.append('fiche', key))
  const lists = window.history.state?.recordLists ?? urlListStates()
  if (Object.keys(lists).length) url.searchParams.set('vue-liste', JSON.stringify(lists))
  return url.pathname + url.search + url.hash
}

export function openRecord(href: string) {
  const previous = window.history.state ?? {}
  window.history.replaceState({ ...previous, recordScroll: window.scrollY }, '')
  const origin = window.location.pathname + window.location.search + window.location.hash
  window.history.pushState({ ...previous, recordOrigin: origin, recordScroll: 0 }, '', href)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export function backFromRecord(scope: string) {
  const url = new URL(window.location.href), path = recordPath(), index = path.findIndex((key) => key.startsWith(scope + '/'))
  url.searchParams.delete('fiche')
  path.slice(0, Math.max(0, index)).forEach((key) => url.searchParams.append('fiche', key))
  const target = url.pathname + url.search + url.hash
  if (window.history.state?.recordOrigin) window.history.back()
  else navigateWorkspace(target)
}
