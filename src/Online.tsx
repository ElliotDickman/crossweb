import { useEffect, useRef, useState } from 'react'
import { key, problem, request, user, version, type Listing, type useOnline } from './cloud'
import { localData } from './storage'
import { hasSolution } from './solve'
import { decode } from './native'
import type { Project } from './model'
import type { useWorkspace } from './workspace'
import { Icon } from './Icon'
import { t } from './text'

export function Online({
  cloud,
  open,
  close,
  account,
  localStatus,
  project,
}: {
  cloud: ReturnType<typeof useOnline>
  open: (p: Project, id: string) => void
  close: () => void
  account: () => void
  localStatus: ReturnType<typeof useWorkspace>['status']
  project: Project
}) {
  const [owner, setOwner] = useState('')
  const [email, setEmail] = useState('')
  const [rows, setRows] = useState<Listing[]>([])
  const [more, setMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const active = useRef(true)
  const busy = loading || cloud.busy
  const linked = cloud.link?.owner === owner
  async function run(task: () => Promise<void>) {
    setLoading(true)
    setError('')
    try {
      await task()
    } catch (e) {
      setError(problem(e))
    } finally {
      setLoading(false)
    }
  }
  async function list(offset = 0) {
    const who = await user()
    const page: Listing[] = await request(who.id, 'GET', '?offset=' + offset)
    setOwner(who.id)
    setEmail(who.email)
    setMore(page.length > 50)
    setRows([...(offset && owner === who.id ? rows : []), ...page.slice(0, 50)])
  }
  useEffect(() => {
    active.current = true
    void run(list)
    return () => {
      active.current = false
    }
  }, [])
  async function load(row: Listing) {
    const data = await request(owner, 'GET', version(row))
    const puzzle = decode(JSON.stringify(data.puzzle))
    if (!active.current) return
    const id = crypto.randomUUID()
    await localData(key(id), { owner, id: data.id, revision: data.revision, saved: 1 })
    if (active.current) open(puzzle, id)
  }
  async function remove(row: Listing) {
    if (!window.confirm(t.onlineDelete)) return
    await request(owner, 'DELETE', version(row))
    if (linked && cloud.link?.id === row.id) await cloud.detach()
    await list()
  }
  function save(copy: boolean) {
    void run(async () => {
      if (await cloud.save(owner, copy)) await list()
    })
  }
  const saved = localStatus === 'saved'
  const otherAccount = owner && cloud.link && !linked
  const issue = error || (otherAccount ? t.onlineOther : cloud.error)
  const ready = linked && saved && !issue && cloud.status === t.onlineSaved
  const canUpdate = !otherAccount && issue !== t.onlineConflict && issue !== t.onlineLarge
  const canCopy = cloud.link && issue !== t.onlineLarge
  const { width, height, cells } = project
  const status = saved && linked && !issue ? cloud.status : t[localStatus]
  return (
    <form className="online-dialog" onSubmit={(ev) => ev.preventDefault()}>
      <div className="online-heading">
        <h2 id="heading"><Icon name="online" />{t.online}</h2>
        {email && <small>{email}</small>}
      </div>
      <section className="online-current" aria-label={t.onlineCurrent}>
        <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {cells.map((cell, i) => (
            <rect key={i} x={i % width} y={Math.floor(i / width)} width="1" height="1"
              fill={cell.block ? 'currentColor' : 'white'} stroke="currentColor" strokeWidth=".06" />
          ))}
        </svg>
        <div>
          <strong>{project.title || t.untitled}</strong>
          <small aria-live="polite">{width} × {height} · {status}</small>
        </div>
        {ready && <Icon name="check" />}
      </section>
      <div className="online-actions">
        {issue && <div role="alert">{issue}</div>}
        {loading && !cloud.status && <div role="status">{t.accountWait}</div>}
        {error === t.onlineSignIn ? (
          <button type="button" className="primary" onClick={account}>{t.signIn}</button>
        ) : error ? (
          <button type="button" disabled={busy} onClick={() => void run(list)}>{t.onlineRetry}</button>
        ) : owner && (
          <>
            {(otherAccount || issue === t.onlineSignIn) && (
              <button type="button" onClick={account}>{t.account}</button>
            )}
            {!issue && <small>{linked ? t.onlineLinked : t.onlineAuto}</small>}
            {cloud.busy && !linked && cloud.status && <div role="status">{cloud.status}</div>}
            {!ready && canUpdate && !cloud.busy && (
              <button type="button" disabled={busy || !saved} className="primary" onClick={() => save(false)}>
                <Icon name="upload" />{t.saveOnline}
              </button>
            )}
            {linked && cloud.link && (
              <Share key={cloud.link.id} link={cloud.link} project={project} ready={ready && !busy} />
            )}
            {canCopy && (
              <button type="button" disabled={busy || !saved} className={canUpdate ? undefined : 'primary'}
                aria-describedby="copy-hint" onClick={() => save(true)}>
                {t.onlineCopy}
              </button>
            )}
            {canCopy && <small id="copy-hint">{t.onlineCopyHint}</small>}
          </>
        )}
      </div>
      {owner && !error && (
        <section className="online-library">
          <h3>{t.onlineLibrary}</h3>
          {!rows.length && !busy && <small>{t.onlineEmpty}</small>}
          <div className="online-rows">
            {rows.map((row) => (
              <div className="cloud-row" key={row.id}>
                <button type="button" disabled={busy} onClick={() => void run(() => load(row))}>
                  {row.title || t.untitled}
                  {linked && cloud.link?.id === row.id && <em>{t.onlineCurrent}</em>}
                  <small>{new Date(row.modified).toLocaleString(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}</small>
                </button>
                <button type="button" disabled={busy} onClick={() => void run(() => remove(row))}>
                  {t.remove}
                </button>
              </div>
            ))}
            {more && (
              <button type="button" disabled={busy} onClick={() => void run(() => list(rows.length))}>
                {t.onlineMore}
              </button>
            )}
          </div>
        </section>
      )}
      <footer>
        <button type="button" onClick={close}>{t.close}</button>
      </footer>
    </form>
  )
}

function Share({ link, project, ready }: {
  link: NonNullable<ReturnType<typeof useOnline>['link']>
  project: Project
  ready: boolean
}) {
  const [shared, setShared] = useState<{ token: string; revision: number } | null>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const url = shared ? location.origin + '/?solve=' + shared.token : ''
  async function change(method: 'GET' | 'POST' | 'DELETE') {
    if (busy || (method === 'DELETE' && !window.confirm(t.confirmStop))) return
    setBusy(true)
    setError('')
    setCopyStatus('')
    try {
      const target = method === 'DELETE' && shared ? { id: link.id, revision: shared.revision } : link
      const query = version(target) + '&share=' + (shared?.token ?? '')
      setShared(await request(link.owner, method, query))
    } catch (err) {
      setError(problem(err))
      if (method !== 'GET') setShared(undefined)
    } finally {
      setBusy(false)
    }
  }
  const current = shared?.revision === link.revision
  return (
    <details className="share" onToggle={(ev) => {
      if (ev.currentTarget.open && shared === undefined) void change('GET')
    }}>
      <summary>{t.sharePuzzle}</summary>
      <small>{t.shareInfo}</small>
      {busy && <small role="status">{t.accountWait}</small>}
      {error && <div role="alert">{error}</div>}
      {shared && (
        <>
          <div className="link-field">
            <input aria-label={t.playLink} value={url} readOnly onFocus={(e) => e.target.select()} />
            <button type="button" onClick={async () => {
              try {
                await navigator.clipboard.writeText(url)
                setCopyStatus(t.copiedLink)
              } catch {
                setCopyStatus(t.copyManually)
              }
            }}>{t.copyLink}</button>
          </div>
          <small role="status">{copyStatus}</small>
          <a href={url} target="_blank" rel="noreferrer">{t.solve}</a>
          <button type="button" disabled={busy} onClick={() => void change('DELETE')}>{t.stopLink}</button>
          {!current && <small>{t.oldLink}</small>}
        </>
      )}
      {shared === undefined && error && (
        <button type="button" disabled={busy} onClick={() => void change('GET')}>{t.onlineRetry}</button>
      )}
      {shared !== undefined && !current && (
        hasSolution(project) ? (
          <>
            {project.entries.some((e) => !e.clue) && <small>{t.shareNoClues}</small>}
            <button type="button" className="primary" disabled={!ready || busy} onClick={() => void change('POST')}>
              {shared ? t.updateLink : t.createLink}
            </button>
          </>
        ) : <small>{t.shareIncomplete}</small>
      )}
    </details>
  )
}
