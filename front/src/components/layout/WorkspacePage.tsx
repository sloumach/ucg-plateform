import type { ReactNode } from 'react'
import { WorkspacePageContext } from './usePageDisclosure'

export function WorkspacePage({ id, children }: { id: string; children: ReactNode }) {
  return <WorkspacePageContext.Provider value={id}><div className="workspace-page">{children}</div></WorkspacePageContext.Provider>
}

