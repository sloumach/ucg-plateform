import { RecordScope, RecordCard, RecordTitle } from '../layout/RecordScope'
import { useRecordListState } from '../layout/recordNavigation'
import { usePageDisclosure } from '../layout/usePageDisclosure'
import { useState, type FormEvent } from 'react'
import type { ActiveOrganization } from '../../api/tenancy'
import { communicationText as text, communicationDate as date, type Announcement } from '../../api/communication'
import { Button } from '../Button'
import { Pagination } from '../data/Pagination'
import { SelectField } from '../people/peopleForms'
import { usePeopleMutation } from '../people/usePeopleMutation'
import { usePartnershipList } from '../partnerships/usePartnershipList'
import { CommunicationForm, PublishForm } from './CommunicationForm'
import { CommentThread, CommunicationInbox, CommunicationPreferencesForm, CommunicationLoadState } from './CommunicationViews'
import { WorkspaceEditor } from '../layout/WorkspaceEditor'
import { navigateWorkspace } from '../layout/workspaceNavigation'

export type CommunicationProps = { active: ActiveOrganization; disabled: boolean; onInvalid: () => void }
export function CommunicationPanel({ active, disabled, onInvalid }: CommunicationProps) {
  const [open, setOpen, isPage] = usePageDisclosure('communications'), [view, setView] = useRecordListState('annonces', 'view', 'feed'), [page, setPage] = useRecordListState("annonces", "page", 1), [refresh, setRefresh] = useState(0)
  const [status, setStatus] = useRecordListState("annonces", "status", ''), [editor, setEditor] = useState<Announcement | 'new' | null>(null), [thread, setThread] = useState<Announcement | null>(null)
  const permissions = active.context?.permissions ?? [], canRead = permissions.includes('communication.read'), canWrite = permissions.includes('communication.write'), canPublish = permissions.includes('communication.publish')
  const root = 'tenants/' + active.context!.organization_id + '/communication', management = view === 'management'
  const path = root + '/announcements?page=' + page + '&per_page=10' + (management ? '&management=1' + (status ? '&status=' + status : '') : '')
  const { list, loading, error } = usePartnershipList<Announcement>(path, active, open && canRead && ['feed', 'management'].includes(view), onInvalid, refresh)
  const mutation = usePeopleMutation(active, () => { setEditor(null); setThread(null); setRefresh((n) => n + 1) }, onInvalid)
  const blocked = disabled || mutation.blocked
  if (!canRead) return null
  function changeView(next: string) {
    setView(next); setPage(1); setEditor(null); setThread(null)
    const url = new URL(window.location.href)
    if (url.searchParams.has('fiche')) {
      url.searchParams.delete('fiche'); url.searchParams.delete('vue-liste')
      navigateWorkspace(url.pathname + url.search + url.hash)
    }
  }
  function action(event: FormEvent<HTMLFormElement>, item: Announcement, name: string, extra: Record<string, unknown> = {}) {
    mutation.propose(event, text('action.' + name), root + '/announcements/' + item.id, { version: item.version, action: name, ...extra }, true)
  }
  return <section aria-label={text('title')} className="ui-panel grid min-w-0 gap-4 p-4"><RecordScope scope="annonces" loading={loading} disabled={blocked}>
    {!isPage && <h2 className="text-xl font-bold">{text('title')}</h2>}
    <p className="text-sm text-slate-400">{text('hint')}</p>
    {!isPage && <Button disabled={blocked} aria-expanded={open} onClick={() => { setOpen(!open); setEditor(null); setThread(null) }}>{text(open ? 'close' : 'open')}</Button>}
    {open && <>
      {mutation.feedback}
      <div role="group" aria-label={text('views')} className="flex flex-wrap gap-2">
        {['feed', ...(canWrite ? ['management'] : []), 'inbox', 'preferences'].map((key) => <Button key={key} aria-pressed={view === key} disabled={blocked} onClick={() => changeView(key)}>{text('view.' + key)}</Button>)}
        <Button disabled={blocked} onClick={() => { setThread(null); setRefresh((n) => n + 1) }}>{text('refresh')}</Button>
      </div>
      {['feed', 'management'].includes(view) && <>
        <div className="grid min-w-0 gap-4">
          {management && <><p className="text-sm text-amber-200">{text('managementHint')}</p>
            <SelectField name="status" title={text('statusFilter')} value={status} disabled={blocked} onChange={(next) => { setStatus(next); setPage(1); setThread(null) }}>
              <option value="">{text('all')}</option>{['draft', 'published', 'withdrawn'].map((key) => <option key={key} value={key}>{text('status.' + key)}</option>)}
            </SelectField>
            <Button disabled={blocked} onClick={() => { setEditor('new'); setThread(null) }}>{text('new')}</Button>
          </>}
          <CommunicationLoadState {...{ loading, error }} />
          {list?.data.length === 0 && <p className="ui-state text-sm">{text('empty')}</p>}
          <ul className="ui-card-grid ui-card-grid-wide">{list?.data.map((item) => <RecordCard key={item.id} id={"card0:" + String(item.id)} title={<>{item.title}</>} preview={<><RecordTitle level={3} className="font-bold [overflow-wrap:anywhere]">{item.title}</RecordTitle><p>{text('status.' + item.status)} · {text('target.' + item.target_type)}</p></>} className="ui-card grid min-w-0 gap-3 p-3" disabled={blocked}>
            <RecordTitle level={3} className="font-bold [overflow-wrap:anywhere]">{item.title}</RecordTitle>
            <p>{text('status.' + item.status)} · {text('target.' + item.target_type)}</p>
            {item.published_at && <p className="text-sm text-slate-400">{text('publishedAt')} : {date(item.published_at, active.context!.timezone)}</p>}
            {item.expires_at && <p className="text-sm text-slate-400">{text('expiresAt')} : {date(item.expires_at, active.context!.timezone)}</p>}
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{item.body}</p>
            <p>{text(item.comments_enabled ? 'commentsOpen' : 'commentsClosed')}</p>
            {management && item.status === 'draft' && <>
              <Button disabled={blocked} onClick={() => { setEditor(item); setThread(null) }}>{text('edit')}</Button>
              {canPublish && <PublishForm disabled={blocked} errors={mutation.errors(root + '/announcements/' + item.id)} onSubmit={(event, notify) => action(event, item, 'publish', { confirm_publication: true, notify_members: notify })} />}
            </>}
            {management && item.status === 'published' && <div className="flex flex-wrap gap-2">
              <form onSubmit={(event) => action(event, item, 'comments', { comments_enabled: !item.comments_enabled })}><Button type="submit" disabled={blocked}>{text(item.comments_enabled ? 'closeComments' : 'openComments')}</Button></form>
              {canPublish && <form onSubmit={(event) => action(event, item, 'withdraw')}><Button type="submit" disabled={blocked}>{text('action.withdraw')}</Button></form>}
            </div>}
            {item.status !== 'draft' && <Button disabled={blocked} onClick={() => { setThread(thread?.id === item.id ? null : item); setEditor(null) }}>{text('comments')}</Button>}
          </RecordCard>)}</ul>
          {list && <Pagination currentPage={list.meta.current_page} totalPages={list.meta.last_page} disabled={blocked || loading} onPageChange={(next) => { setPage(next); setThread(null) }} />}
        </div>
        {editor && management && <WorkspaceEditor title={editor === 'new' ? text('new') : text('edit') + ' · ' + editor.title} onClose={() => setEditor(null)} disabled={blocked}>
          <CommunicationForm key={editor === 'new' ? 'new' : editor.id + editor.version} {...{ active, onInvalid, root }} disabled={blocked} item={editor === 'new' ? null : editor}
          errors={mutation.errors(root + '/announcements' + (editor === 'new' ? '' : '/' + editor.id))} onCancel={() => setEditor(null)}
          onSubmit={(event, values) => mutation.propose(event, text('save'), root + '/announcements' + (editor === 'new' ? '' : '/' + editor.id), { ...values, ...(editor === 'new' ? {} : { version: editor.version }) }, editor !== 'new')} />
        </WorkspaceEditor>}
        {thread && <WorkspaceEditor title={thread.title} onClose={() => setThread(null)} disabled={blocked}><CommentThread key={thread.id + thread.version + management} {...{ active, root, onInvalid, management }} item={thread} disabled={blocked} errors={mutation.errors(root + '/announcements/' + thread.id + '/comments')}
          onSubmit={(event, values) => mutation.propose(event, text('sendComment'), root + '/announcements/' + thread.id + '/comments', { ...values, version: thread.version })} /></WorkspaceEditor>}
      </>}
      {view === 'inbox' && <CommunicationInbox {...{ active, root, onInvalid, refresh }} disabled={blocked}
        onRead={(event, id) => mutation.propose(event, text('read'), root + '/inbox/' + id + '/read', {})} />}
      {view === 'preferences' && <CommunicationPreferencesForm key={refresh} {...{ active, root, onInvalid }} disabled={blocked}
        errors={mutation.errors(root + '/preferences')} onSubmit={(event, values) => mutation.propose(event, text('savePreferences'), root + '/preferences', values, true)} />}
      <p className="text-sm text-slate-400">{text('limits')}</p>
    </>}
  </RecordScope></section>
}
