import { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react'
import { type Project, type Edit, blocks } from './model'
import { defaults, parseList, normalize, valid, type Library, type Candidate } from './words'
import { type Outcome, type Proposal } from './fill'
import { localData } from './storage'
import { saveFile } from './native'
import { t } from './text'
export const modes = ['search', 'find', 'library', 'fill', 'refill'] as const
export type Mode = (typeof modes)[number]
const sample: Library = {
  personal: [],
  banned: [],
  lists: [
    {
      name: t.sample,
      enabled: true,
      rows: parseList('CAT;90\nCAR;80\nCAN;70\nCAP;60\nARE;85\nTEN;88').rows,
    },
  ],
}
const settings = {
  filter: defaults,
  repeats: false,
  replace: false,
  fragment: 0,
  seed: 0,
  budget: 1000,
  solutions: 3,
}
type Config = typeof settings
type Props = {
  mode: Mode
  p: Project
  slot: number
  selection: number[]
  preview: (item?: Proposal) => void
  apply: (fn: Edit, confirm: boolean) => void
  leave: () => void
}
export function WordPane({ mode, p, slot, selection, preview, apply, leave }: Props) {
  const [lib, setLib] = useState<Library>(),
    [previous, remember] = useState<Library>()
  const [config, setConfig] = useState(settings),
    [configs, setConfigs] = useState<{ name: string; value: Config }[]>([])
  const [query, setQuery] = useState(''),
    [supported, support] = useState(false),
    [shorter, shorten] = useState(false),
    [sort, order] = useState('score')
  const [nodes, count] = useState(0)
  const [page, setPage] = useState(0),
    [result, setResult] = useState<Outcome>(),
    [busy, setBusy] = useState(false),
    [error, report] = useState('')
  const [draft, setDraft] = useState({ word: '', score: 50, tags: '' })
  const [file, setFile] = useState<File>(),
    [raw, setRaw] = useState(''),
    [encoding, setEncoding] = useState('utf-8'),
    [columns, setColumns] = useState([1, 2, 3])
  const [name, setName] = useState('')
  const worker = useRef<Worker | null>(null),
    job = useRef(0),
    rev = useRef(0),
    indexed = useRef<Library>(undefined)
  const entry = p.entries[slot],
    fill = mode === 'fill' || mode === 'refill'
  const key = selection.join(',')
  const { filter } = config
  const parsed = useMemo(
    () => parseList(raw, columns[0] - 1, columns[1] - 1, columns[2] - 1),
    [raw, columns],
  )
  const pending = useRef(Promise.resolve())
  function save(k: string, v: unknown) {
    pending.current = pending.current
      .then(async () => {
        await localData(k, v)
      })
      .catch(() => report(t.listFailed))
  }
  function update(next: Library) {
    remember(lib)
    setLib(next)
    save('lists', next)
  }
  function personal(word: string, score: number, tags: string) {
    const k = normalize(word)
    if (!lib || !valid(k) || !Number.isFinite(score) || score < 0 || score > 100) {
      report(t.badSearch)
      return
    }
    update({
      ...lib,
      personal: [{ word, score, tags }, ...lib.personal.filter((r) => normalize(r.word) !== k)],
    })
  }
  useEffect(() => {
    let alive = true
    localData<Library>('lists')
      .then((v) => {
        if (alive) setLib(v ?? sample)
      })
      .catch(() => {
        setLib(sample)
        report(t.listFailed)
      })
    localData<typeof configs>('configs')
      .then((v) => {
        if (alive && v) setConfigs(v)
      })
      .catch(() => report(t.listFailed))
    return () => {
      alive = false
      worker.current?.terminate()
      job.current++
    }
  }, [])
  useEffect(() => {
    if (!file) return
    let alive = true
    setRaw('')
    if (file.size > 32 * 1024 * 1024) {
      report(t.large)
      return
    }
    file
      .arrayBuffer()
      .then((bytes) => {
        if (!alive) return
        const text = new TextDecoder(encoding, { fatal: true }).decode(bytes)
        if (text.split('\n').length > 600000) throw RangeError()
        setRaw(text)
      })
      .catch(() => report(t.invalid))
    return () => {
      alive = false
    }
  }, [file, encoding])
  const [paused, setPaused] = useState(false)
  const suspending = useRef(false)
  function pause() {
    if (!fill) {
      stop()
      report(t.stopped)
      return
    }
    const id = job.current
    suspending.current = true
    worker.current?.postMessage({ id, revision: rev.current, action: 'pause' })
    setTimeout(() => {
      if (suspending.current && job.current === id) {
        stop()
        report(t.stopped)
      }
    }, 120)
  }
  function resume() {
    setPaused(false)
    setBusy(true)
    report('')
    worker.current?.postMessage({ id: job.current, revision: rev.current, action: 'resume' })
  }
  function stop() {
    suspending.current = false
    setPaused(false)
    job.current++
    worker.current?.terminate()
    worker.current = null
    indexed.current = undefined
    setBusy(false)
    setResult(undefined)
    preview()
  }
  function run(chain?: Proposal) {
    if (!lib || mode === 'library' || (mode === 'find' && !entry)) return
    setPaused(false)
    suspending.current = false
    count(0)
    const id = ++job.current
    const w = (worker.current ??= new Worker(new URL('./search.worker.ts', import.meta.url), {
      type: 'module',
    }))
    const library = indexed.current === lib ? undefined : lib
    if (library) {
      indexed.current = lib
      rev.current++
    }
    const revision = rev.current
    setResult(undefined)
    setBusy(true)
    report('')
    preview()
    w.onmessage = ({ data }) => {
      if (id !== job.current || data.id !== id || data.revision !== revision) return
      if (data.paused) {
        suspending.current = false
        setPaused(true)
        setBusy(false)
        report(t.stopped)
        return
      }
      if (suspending.current || data.nodes === undefined) return
      count(data.nodes)
      if (data.status) {
        setResult(data)
        setBusy(false)
      }
    }
    w.onerror = () => {
      if (job.current === id) {
        stop()
        report(t.badSearch)
      }
    }
    const scope = chain || mode === 'fill' ? p.cells.map((_, i) => i) : selection
    w.postMessage({
      id,
      revision,
      library,
      p: chain ? { ...p, cells: p.cells.map((c, i) => ({ ...c, token: chain.tokens[i] })) } : p,
      plan: {
        ...config,
        slot,
        scope,
        replace: mode === 'refill' || (mode === 'find' && config.replace),
      },
      mode: chain ? 'fill' : mode,
      query,
      supported,
      sort,
      shorter,
      page,
    })
  }
  useEffect(() => {
    setPage(0)
  }, [mode, p, slot, key, lib, query, config, sort, supported, shorter])
  useLayoutEffect(() => {
    if (busy || paused) stop()
    else {
      job.current++
      setResult(undefined)
      preview()
      setBusy(false)
    }
    if (mode === 'library' || fill || !lib) return
    const timer = setTimeout(() => run(), 65)
    return () => clearTimeout(timer)
  }, [mode, p, slot, key, lib, query, config, sort, supported, shorter, page])
  useEffect(() => {
    const el = document.getElementById('word-pane')
    el?.focus()
  }, [mode])
  function choose(item: Proposal) {
    if (mode === 'search' || !item.tokens.length) return
    const overwrite = item.tokens.some((v, i) => p.cells[i].token && p.cells[i].token !== v)
    apply(
      (d) => {
        item.tokens.forEach((v, i) => {
          if (d.cells[i].token !== v) {
            d.cells[i].token = v
            d.cells[i].display = ''
          }
        })
        if (item.block !== undefined) blocks(d, [item.block], true)
      },
      overwrite || item.block !== undefined,
    )
  }
  function controls(r: Candidate) {
    return (
      <div>
        <button onClick={() => personal(r.word, Math.min(100, r.score + 1), r.tags)}>{t.raise}</button>
        <button onClick={() => personal(r.word, Math.max(0, r.score - 1), r.tags)}>{t.lower}</button>
        <button onClick={() => update({ ...lib!, banned: [...lib!.banned, r.key] })}>{t.ban}</button>
      </div>
    )
  }
  if (!lib) return <span>{t.loading}</span>
  return (
    <section
      id="word-pane"
      className="tools"
      tabIndex={-1}
      onKeyDown={(ev) => {
        if (ev.key === 'Escape') {
          ev.preventDefault()
          stop()
          leave()
        }
      }}
    >
      <header>
        <strong>{t[mode]}</strong>
        <button
          onClick={() => {
            stop()
            leave()
          }}
        >
          {t.close}
        </button>
      </header>
      {error && <p role="alert">{error}</p>}
      {mode === 'library' ? (
        <>
          {lib.lists.map((list, i) => (
            <section key={i}>
              <label>
                <input
                  type="checkbox"
                  checked={list.enabled}
                  onChange={() =>
                    update({
                      ...lib,
                      lists: lib.lists.map((l, j) => (i === j ? { ...l, enabled: !l.enabled } : l)),
                    })
                  }
                />
                {list.name} · {list.rows.length}
              </label>
              <button
                disabled={!i}
                onClick={() => update({ ...lib, lists: [list, ...lib.lists.filter((l) => l !== list)] })}
              >
                {t.promote}
              </button>
              <button
                onClick={() =>
                  saveFile(
                    new Blob([
                      list.rows
                        .map((r) =>
                          [r.word, r.score, r.tags]
                            .map((x) => '"' + String(x).replaceAll('"', '""') + '"')
                            .join(';'),
                        )
                        .join('\n'),
                    ]),
                    list.name + '.csv',
                  )
                }
              >
                {t.export}
              </button>
              <button onClick={() => update({ ...lib, lists: lib.lists.filter((l) => l !== list) })}>
                {t.remove}
              </button>
            </section>
          ))}
          <button disabled={!previous} onClick={() => update(previous!)}>
            {t.undo}
          </button>
          <details>
            <summary>{t.importList}</summary>
            <input
              aria-label={t.selectFile}
              type="file"
              onChange={(e) => setFile(e.target.files?.[0])}
            />
            <label>
              {t.encoding}
              <select value={encoding} onChange={(e) => setEncoding(e.target.value)}>
                {['utf-8', 'windows-1252', 'utf-16le'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {[t.wordCol, t.scoreCol, t.tagCol].map((label, i) => (
              <label key={i}>
                {label}
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={columns[i]}
                  onChange={(e) => setColumns(columns.map((x, j) => (i === j ? +e.target.value : x)))}
                />
              </label>
            ))}
            <p>
              {t.rowCount} · {parsed.rows.length}
            </p>
            {parsed.rows.slice(0, 5).map((r, i) => (
              <div key={i}>
                {r.word} · {r.score} · {r.tags}
              </div>
            ))}
            <p>
              {t.badRows} · {parsed.bad.length} {parsed.bad.slice(0, 30).join(', ')}
            </p>
            <button
              disabled={!parsed.rows.length}
              onClick={() => {
                update({
                  ...lib,
                  lists: [{ name: file!.name, enabled: true, rows: parsed.rows }, ...lib.lists],
                })
                setRaw('')
              }}
            >
              {t.add}
            </button>
            <button
              disabled={!parsed.rows.length || !lib.lists.length}
              onClick={() =>
                update({
                  ...lib,
                  lists: lib.lists.map((l, i) => (i ? l : { ...l, rows: [...parsed.rows, ...l.rows] })),
                })
              }
            >
              {t.merge}
            </button>
          </details>
          <h3>{t.personal}</h3>
          <label>
            {t.word}
            <input value={draft.word} onChange={(e) => setDraft({ ...draft, word: e.target.value })} />
          </label>
          <label>
            {t.score}
            <input
              type="number"
              min={0}
              max={100}
              value={draft.score}
              onChange={(e) => setDraft({ ...draft, score: +e.target.value })}
            />
          </label>
          <label>
            {t.tags}
            <input value={draft.tags} onChange={(e) => setDraft({ ...draft, tags: e.target.value })} />
          </label>
          <button
            disabled={!entry || entry.answer.includes('')}
            onClick={() => setDraft({ ...draft, word: entry.answer.join('') })}
          >
            {t.entry}
          </button>
          <button onClick={() => personal(draft.word, draft.score, draft.tags)}>{t.save}</button>
          {lib.personal.map((r) => (
            <div key={r.word}>
              <button onClick={() => setDraft(r)}>
                {r.word} · {r.score}
              </button>
              <button onClick={() => update({ ...lib, personal: lib.personal.filter((a) => a !== r) })}>
                {t.remove}
              </button>
            </div>
          ))}
          <h3>{t.banned}</h3>
          {lib.banned.map((k) => (
            <button
              key={k}
              onClick={() => update({ ...lib, banned: lib.banned.filter((a) => a !== k) })}
            >
              {t.unban} · {k}
            </button>
          ))}
        </>
      ) : (
        <>
          {mode === 'search' && (
            <label>
              {t.query}
              <input value={query} placeholder={t.syntax} onChange={(e) => setQuery(e.target.value)} />
            </label>
          )}
          {mode === 'find' && (
            <>
              <label>
                {t.support}
                <input type="checkbox" checked={supported} onChange={() => support(!supported)} />
              </label>
              <label>
                {t.shorter}
                <input type="checkbox" checked={shorter} onChange={() => shorten(!shorter)} />
              </label>
              <label>
                {t.replace}
                <input
                  type="checkbox"
                  checked={config.replace}
                  onChange={() => setConfig({ ...config, replace: !config.replace })}
                />
              </label>
            </>
          )}
          {!fill && (
            <label>
              {t.sort}
              <select value={sort} onChange={(e) => order(e.target.value)}>
                {(['score', 'alphabet', 'flexibility'] as const)
                  .filter((s) => s !== 'flexibility' || mode === 'find')
                  .map((s) => (
                    <option key={s} value={s}>
                      {t[s]}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <details>
            <summary>{t.settingsFill}</summary>
            {(['score', 'min', 'max'] as const).map((k) => (
              <label key={k}>
                {t[k]}
                <input
                  type="number"
                  value={filter[k] ?? ''}
                  onChange={(e) => setConfig({ ...config, filter: { ...filter, [k]: +e.target.value } })}
                />
              </label>
            ))}
            {(
              [
                'prefix',
                'suffix',
                'contains',
                'anagram',
                'exclude',
                'byLength',
                'requiredTag',
                'omitTag',
              ] as const
            ).map((k) => (
              <label key={k}>
                {t[k]}
                <input
                  value={filter[k] ?? ''}
                  onChange={(e) => setConfig({ ...config, filter: { ...filter, [k]: e.target.value } })}
                />
              </label>
            ))}
            {(['seed', 'budget', 'fragment', 'solutions'] as const).map((k) => (
              <label key={k}>
                {k === 'solutions' ? t.alternatives : t[k]}
                <input
                  type="number"
                  min={0}
                  value={config[k]}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      [k]: Math.min(
                        k === 'solutions' ? 50 : 60000,
                        Math.max(k === 'seed' || k === 'fragment' ? 0 : 1, Math.floor(+e.target.value)),
                      ),
                    })
                  }
                />
              </label>
            ))}
            <label>
              {t.title}
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <button
              disabled={!name}
              onClick={() => {
                const records = [{ name, value: config }, ...configs.filter((c) => c.name !== name)]
                setConfigs(records)
                save('configs', records)
              }}
            >
              {t.save}
            </button>
            {configs.map((c) => (
              <button
                key={c.name}
                onClick={() => {
                  setName(c.name)
                  setConfig(c.value)
                }}
              >
                {c.name}
              </button>
            ))}
          </details>
          {mode !== 'search' && (
            <label>
              {t.repeats}
              <input
                type="checkbox"
                checked={config.repeats}
                onChange={() => setConfig({ ...config, repeats: !config.repeats })}
              />
            </label>
          )}
          {paused && <button onClick={resume}>{t.resume}</button>}
          {fill && !busy && <button onClick={() => run()}>{t.start}</button>}
          {busy && (
            <span>
              {t.running} · {nodes}
            </span>
          )}
          {busy && <button onClick={pause}>{t.stop}</button>}
          {result && (
            <>
              <p>
                {result.status === 'invalid'
                  ? t.badSearch
                  : result.status === 'conflict'
                    ? t.preConflict
                    : t[result.status]}{' '}
                · {fill ? result.items.length : result.nodes}
              </p>
              {result.dead !== undefined &&
                result.items.length === 0 &&
                t.position(Math.floor(result.dead / p.width) + 1, (result.dead % p.width) + 1)}
              {result.items.map((item, i) => (
                <section key={i}>
                  <button
                    className="candidate"
                    onFocus={() => preview(item)}
                    onMouseEnter={() => preview(item)}
                    onMouseLeave={() => preview()}
                    onBlur={() => preview()}
                    onClick={() => choose(item)}
                  >
                    {item.entry
                      ? item.entry.word + ' · ' + item.score + ' · ' + item.entry.source
                      : t.apply +
                        ' ' +
                        (i + 1) +
                        ' · ' +
                        t.score +
                        ' ' +
                        item.score +
                        ' · ' +
                        t.weakest +
                        ' ' +
                        item.weakest}
                  </button>
                  {item.support && <small>{item.support.join(' / ')}</small>}
                  {mode === 'find' && item.entry && item.block === undefined && !config.replace && (
                    <button onClick={() => run(item)}>{t.fill}</button>
                  )}
                  {item.entry && controls(item.entry)}
                </section>
              ))}
              {!fill && (
                <>
                  <button disabled={!page} onClick={() => setPage(page - 1)}>
                    {t.previousPage}
                  </button>
                  <button disabled={result.nodes <= (page + 1) * 50} onClick={() => setPage(page + 1)}>
                    {t.nextPage}
                  </button>
                </>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
