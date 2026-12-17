import { useEffect, useRef, useState } from 'react'
import type { Project } from './model'
import { localData } from './storage'
import { t } from './text'

export type Version = { id: string; revision: number }
type Link = Version & { owner: string; saved: number }
export type Listing = Version & { title: string; modified: string }
export const key = (id: string) => 'online:' + id
export const version = (v: Version) => '?id=' + encodeURIComponent(v.id) + '&revision=' + v.revision

export async function user() {
  const { auth } = await import('./auth')
  const { data, error } = await auth.getSession()
  if (error) throw t.onlineFailed
  if (!data) throw t.onlineSignIn
  return data.user
}

export async function request(owner: string, method: string, query = '', puzzle?: Project) {
  const { auth } = await import('./auth')
  const body = puzzle && JSON.stringify(puzzle)
  if (body && new Blob([body]).size > 4 * 1024 * 1024) throw t.onlineLarge
  const { data } = await auth.token()
  if (!data?.token) throw t.onlineSignIn
  const res = await fetch('/api/puzzles' + query, {
    method,
    body,
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
    headers: {
      Authorization: 'Bearer ' + data.token,
      'X-Crossweb-User': owner,
      'Content-Type': 'application/json',
    },
  })
  if (res.status === 401) throw t.onlineSignIn
  if (res.status === 409 || res.status === 404) throw t.onlineConflict
  if (res.status === 413) throw t.onlineLarge
  if (!res.ok) throw t.onlineFailed
  return res.json()
}

export function problem(e: unknown) {
  return typeof e === 'string' &&
    [t.onlineSignIn, t.onlineConflict, t.onlineLarge, t.onlineOther].some((x) => x === e)
    ? e
    : t.onlineFailed
}

export function useOnline(
  id: string,
  revision: number,
  project: Project,
  saved: boolean,
  accountOpen: boolean,
) {
  // Undefined means the local lookup is pending. Null means a local-only puzzle.
  const [link, setLink] = useState<Link | null>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  const current = useRef(id)
  const uploading = useRef(false)
  useEffect(() => {
    current.current = id
    setError('')
    setLink(undefined)
    if (!import.meta.env.VITE_NEON_AUTH_URL) return
    let active = true
    localData<Link>(key(id)).then(
      (value) => {
        if (active) setLink(value ?? null)
      },
      () => {
        if (active) setError(t.onlineFailed)
      },
    )
    return () => {
      active = false
    }
  }, [id])
  useEffect(() => {
    const resume = () => setRetry((n) => n + 1)
    window.addEventListener('online', resume)
    return () => window.removeEventListener('online', resume)
  }, [])
  async function save(owner?: string, copy = false) {
    if (uploading.current || current.current !== id) return
    uploading.current = true
    setBusy(true)
    setError('')
    try {
      const who = await user()
      if (owner && owner !== who.id) throw t.onlineSignIn
      const previous = copy ? undefined : link
      if (previous && previous.owner !== who.id) throw t.onlineOther
      const result: Version = await request(
        who.id,
        previous ? 'PUT' : 'POST',
        previous ? version(previous) : '',
        project,
      )
      const next: Link = { id: result.id, revision: result.revision, owner: who.id, saved: revision }
      await localData(key(id), next)
      if (current.current === id) setLink(next)
      return true
    } catch (e) {
      if (current.current === id) setError(problem(e))
      return false
    } finally {
      uploading.current = false
      setBusy(false)
    }
  }
  const pending = link && revision > link.saved
  useEffect(() => {
    if (!pending || !saved || accountOpen || busy || !navigator.onLine || error === t.onlineConflict)
      return
    const timer = setTimeout(() => void save(), 1500)
    return () => clearTimeout(timer)
  }, [id, revision, link, saved, accountOpen, retry])
  async function detach() {
    await localData(key(id), null)
    setLink(null)
    setError('')
  }
  const status = busy ? t.onlineBusy : link ? (pending || error ? t.onlinePending : t.onlineSaved) : ''
  return { link, error, busy: busy || link === undefined, status, save, detach }
}
