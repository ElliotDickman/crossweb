import { useEffect, useRef, useState } from 'react'
import { key, problem, request, user, version, type Listing, type useOnline } from './cloud'
import { localData } from './storage'
import { decode } from './native'
import type { Project } from './model'
import { t } from './text'

export function Online({
  cloud,
  open,
  close,
  account,
  saved,
  title,
}: {
  cloud: ReturnType<typeof useOnline>
  open: (p: Project, id: string) => void
  close: () => void
  account: () => void
  saved: boolean
  title: string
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
  return (
    <form onSubmit={(ev) => ev.preventDefault()}>
      <h2 id="heading">{t.online}</h2>
      {email && <small>{email}</small>}
      {loading && <span role="status">{t.accountWait}</span>}
      {(error || cloud.error) && <span role="alert">{error || cloud.error}</span>}
      {error === t.onlineSignIn ? (
        <button onClick={account}>{t.account}</button>
      ) : (
        error && (
          <button disabled={busy} onClick={() => void run(list)}>
            {t.onlineRetry}
          </button>
        )
      )}
      {owner && !error && (
        <>
          <strong>{title}</strong>
          <small>{linked ? cloud.status : t.onlineAuto}</small>
          {linked && cloud.error === t.onlineSignIn && <button onClick={account}>{t.account}</button>}
          {(!cloud.link || linked) && (
            <button disabled={busy || !saved} className="primary" onClick={() => save(false)}>
              {t.saveOnline}
            </button>
          )}
          {cloud.link && (
            <button disabled={busy || !saved} onClick={() => save(true)}>
              {t.onlineCopy}
            </button>
          )}
          {!rows.length && !busy && <span>{t.onlineEmpty}</span>}
          {rows.map((row) => (
            <div className="cloud-row" key={row.id}>
              <button disabled={busy} onClick={() => void run(() => load(row))}>
                {row.title || t.untitled}
                <br />
                <small>{new Date(row.modified).toLocaleString()}</small>
              </button>
              <button disabled={busy} onClick={() => void run(() => remove(row))}>
                {t.remove}
              </button>
            </div>
          ))}
          {more && (
            <button disabled={busy} onClick={() => void run(() => list(rows.length))}>
              {t.onlineMore}
            </button>
          )}
        </>
      )}
      <footer>
        <button type="button" onClick={close}>
          {t.close}
        </button>
      </footer>
    </form>
  )
}
