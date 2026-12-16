import type { Project } from './model'
export type Saved = {
  id: string
  revision: number
  project: Project
  history: Project[]
  pattern: boolean
  source?: { name: string; bytes: ArrayBuffer }
  time: number
}
export class Stale extends Error {}
function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('crossweb', 3)
    request.onerror = request.onblocked = () => reject()
    request.onupgradeneeded = (e) => {
      const db = request.result
      if (e.oldVersion < 3) db.createObjectStore('resources')
      if (e.oldVersion === 0) db.createObjectStore('projects', { keyPath: 'id' })
      if (e.oldVersion === 1) {
        // Prototype rows had no checkpoint list. Copy before writing any upgrades.
        const backup = db.createObjectStore('backupV1')
        const rows = request.transaction!.objectStore('projects').openCursor()
        rows.onsuccess = () => {
          const c = rows.result
          if (!c) return
          backup.put(c.value, c.key)
          c.update({ history: [], pattern: false, ...c.value })
          c.continue()
        }
      }
    }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}
export async function recent() {
  const db = await database()
  try {
    return await new Promise<Saved[]>((resolve, reject) => {
      const req = db.transaction('projects').objectStore('projects').getAll()
      req.onsuccess = () => resolve(req.result.sort((a, b) => b.time - a.time))
      req.onerror = () => reject()
    })
  } finally {
    db.close()
  }
}
async function write(id: string, revision: number, project: Project, pattern: boolean, source?: File) {
  const original = source ? { name: source.name, bytes: await source.arrayBuffer() } : undefined
  const db = await database()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('projects', 'readwrite')
      const table = tx.objectStore('projects')
      const req = table.get(id)
      let stale = false
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(stale ? new Stale() : tx.error)
      req.onsuccess = () => {
        const previous: Saved | undefined = req.result
        if ((previous?.revision ?? 0) !== revision) {
          stale = true
          tx.abort()
          return
        }
        const history = previous ? [previous.project, ...previous.history].slice(0, 8) : []
        try {
          table.put({
            id,
            revision: revision + 1,
            project,
            pattern,
            time: Date.now(),
            history,
            source: original ?? previous?.source,
          })
        } catch {
          tx.abort()
        }
      }
    })
  } finally {
    db.close()
  }
}
let queue = Promise.resolve()
const stopped = new WeakSet<object>()
export function save(
  id: string,
  revision: number,
  project: Project,
  pattern = false,
  session: object = {},
  source?: File,
) {
  const done = queue.then(async () => {
    if (stopped.has(session)) throw new Stale()
    try {
      await write(id, revision, project, pattern, source)
    } catch (error) {
      stopped.add(session)
      throw error
    }
  })
  queue = done.catch(() => {})
  return done
}
export async function savedRows() {
  await queue
  return recent()
}
export async function localData<T>(key: string, value?: T) {
  const db = await database()
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction('resources', value === undefined ? 'readonly' : 'readwrite')
      const store = tx.objectStore('resources')
      const req = value === undefined ? store.get(key) : store.put(value, key)
      tx.oncomplete = () => resolve(value ?? (req.result as T))
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}
