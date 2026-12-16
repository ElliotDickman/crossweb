import { useEffect, useRef, useState } from 'react'
import { create, type Project } from './model'
import { recent, save, Stale, type Saved } from './storage'
import { decode } from './native'

export function useWorkspace() {
  const [project, setProject] = useState(() => create())
  const [status, setStatus] = useState<'loading' | 'saving' | 'saved' | 'failed' | 'stale' | 'unsaved'>(
    'loading',
  )
  const session = useRef({ id: crypto.randomUUID() as string, revision: 0, failed: false })
  const undo = useRef<Project[]>([]),
    redo = useRef<Project[]>([])
  function persist(p: Project, source?: File) {
    const current = session.current
    setProject(p)
    if (current.failed) return
    setStatus('saving')
    const revision = current.revision++
    save(current.id, revision, p, false, current, source).then(
      () => {
        if (session.current === current && revision + 1 === current.revision) setStatus('saved')
      },
      (error) => {
        if (session.current !== current || current.failed) return
        current.failed = true
        setStatus(error instanceof Stale ? 'stale' : 'failed')
      },
    )
  }
  function open(p: Project, row?: Saved, initial = false, source?: File, localId?: string) {
    session.current = {
      id: row?.id ?? localId ?? crypto.randomUUID(),
      revision: row?.revision ?? 0,
      failed: false,
    }
    undo.current = []
    redo.current = []
    if (initial) {
      setProject(p)
      setStatus('saved')
    } else persist(p, source)
  }
  useEffect(() => {
    recent()
      .then((rows) => {
        const row = rows.find((r) => !r.pattern)
        if (row) open(decode(JSON.stringify(row.project)), row, true)
        else setStatus('unsaved')
      })
      .catch(() => setStatus('failed'))
  }, [])
  const dirty = ['failed', 'stale', 'saving'].includes(status)
  useEffect(() => {
    if (!dirty) return
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  function commit(p: Project) {
    undo.current.push(project)
    if (undo.current.length > 100) undo.current.shift()
    redo.current = []
    persist(p)
  }
  function travel(back: boolean) {
    const prev = (back ? undo : redo).current.pop()
    if (!prev) return
    ;(back ? redo : undo).current.push(project)
    persist(prev)
  }
  return {
    project,
    status,
    open,
    ensureSaved: () => {
      if (status === 'unsaved') persist(project)
    },
    commit,
    travel,
    canUndo: !!undo.current.length,
    canRedo: !!redo.current.length,
    dirty,
    id: session.current.id,
    revision: session.current.revision,
  }
}
