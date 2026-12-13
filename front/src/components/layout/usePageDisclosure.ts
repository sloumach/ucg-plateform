import { createContext, useContext, useState } from 'react'

export const WorkspacePageContext = createContext<string | null>(null)

export function usePageDisclosure(id: string, initiallyExpanded = false) {
  const page = useContext(WorkspacePageContext) === id
  const [expanded, setExpanded] = useState(initiallyExpanded)
  return [page || expanded, setExpanded, page] as const
}
