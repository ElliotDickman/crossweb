import { useState, useMemo, useEffect } from 'react'
import { type Entry, type Project, type Edit } from './model'
import { type Theme, arrange, placeTheme, statistics } from './themes'
import { normalize, type Library } from './words'
import { localData } from './storage'
import { type Proposal } from './fill'
import { t } from './text'
type Props = {
  showFill: (value: string) => string
  p: Project
  id: string
  mode: 'themes' | 'inventory'
  slot: number
  entryName: (e: Entry) => string
  go: (e: Entry) => void
  apply: (fn: Edit) => void
  preview: (a?: Proposal) => void
  leave: () => void
}
export function Construction({
  p,
  id,
  mode,
  slot,
  entryName,
  showFill,
  go,
  apply,
  preview,
  leave,
}: Props) {
  const [tray, setTray] = useState<Theme[]>([]),
    [phrase, setPhrase] = useState(''),
    [letters, setLetters] = useState(''),
    [partner, setPartner] = useState(''),
    [fixed, pin] = useState(false)
  const [sort, order] = useState('entry'),
    [scores, setScores] = useState(new Map<string, string>()),
    [failed, fail] = useState(false)
  const stats = useMemo(() => statistics(p), [p])
  const { results, limited } = useMemo(() => arrange(p, tray), [p, tray])
  const current = p.entries[slot]
  useEffect(() => {
    document.getElementById('build-pane')?.focus()
    localData<Theme[]>('tray' + id)
      .then((r) => setTray(r ?? []))
      .catch(() => fail(true))
    localData<Library>('lists')
      .then((lib) => {
        if (!lib) return
        const map = new Map<string, string>(),
          wanted = new Set(p.entries.map((a) => normalize(a.answer.join(''))))
        for (const list of [{ enabled: true, name: t.personal, rows: lib.personal }, ...lib.lists])
          if (list.enabled)
            for (const r of list.rows) {
              const key = normalize(r.word)
              if (wanted.has(key) && !map.has(key) && !lib.banned.includes(key))
                map.set(key, r.score + ' · ' + list.name)
            }
        setScores(map)
      })
      .catch(() => fail(true))
  }, [id, mode, p])
  function update(next: Theme[]) {
    setTray(next)
    localData('tray' + id, next).catch(() => fail(true))
  }
  const rows = p.entries.slice()
  if (sort === 'length') rows.sort((a, b) => a.at.length - b.at.length)
  if (sort === 'alphabet') rows.sort((a, b) => a.answer.join('').localeCompare(b.answer.join('')))
  if (sort === 'clue') rows.sort((a, b) => Number(!!a.clue) - Number(!!b.clue))
  return (
    <section
      className="tools"
      id="build-pane"
      tabIndex={-1}
      onKeyDown={(ev) => {
        if (ev.key === 'Escape') leave()
      }}
    >
      <header>
        <strong>{t[mode]}</strong>
        <button onClick={leave}>{t.close}</button>
      </header>
      {failed && <p>{t.failed}</p>}
      {mode === 'themes' ? (
        <>
          <label>
            {t.phrase}
            <input
              value={phrase}
              onChange={(ev) => {
                setPhrase(ev.target.value)
                setLetters(normalize(ev.target.value))
              }}
            />
          </label>
          <label>
            {t.spelling}
            <input value={letters} onChange={(ev) => setLetters(ev.target.value)} />
          </label>
          <label>
            {t.partner}
            <input value={partner} onChange={(ev) => setPartner(ev.target.value)} />
          </label>
          <label>
            {t.fixed}
            <input type="checkbox" checked={fixed} onChange={() => pin(!fixed)} />
          </label>
          <button
            disabled={!current || !letters || tray.length >= 50}
            onClick={() => {
              update([
                ...tray,
                { phrase, letters, partner, dir: current.dir, id: fixed ? current.id : undefined },
              ])
              setLetters('')
              setPhrase('')
              setPartner('')
            }}
          >
            {t.add}
          </button>
          {tray.map((a, i) => (
            <section key={i}>
              {a.phrase} · {a.letters} · {t[a.dir]} · {a.partner}
              <button onClick={() => update(tray.filter((x) => x !== a))}>{t.remove}</button>
            </section>
          ))}
          <h3>
            {t.placements} · {results.length}
          </h3>
          {limited && <p>{t.limitReached}</p>}
          {results.map((a, i) => (
            <button
              key={i}
              onFocus={() => preview({ tokens: a.tokens, score: 0, weakest: 0 })}
              onMouseEnter={() => preview({ tokens: a.tokens, score: 0, weakest: 0 })}
              onBlur={() => preview()}
              onMouseLeave={() => preview()}
              onClick={() => apply((d) => placeTheme(d, a))}
            >
              {t.lockEntry} · {a.entries.map(entryName).join(', ')}
            </button>
          ))}
        </>
      ) : (
        <>
          <p>
            {t.blocks} · {stats.blocks} ({Math.round((stats.blocks * 100) / p.cells.length)}%)
          </p>
          <p>
            {t.checked} · {stats.checked}
          </p>
          <p>
            {t.missingLetters} · {stats.missing}
          </p>
          <p>
            {t.distribution} · {stats.lengths.map(([n, count]) => n + ' × ' + count).join(', ')}
          </p>
          <label>
            {t.sort}
            <select value={sort} onChange={(ev) => order(ev.target.value)}>
              {(['entry', 'length', 'alphabet', 'clue'] as const).map((k) => (
                <option key={k} value={k}>
                  {t[k]}
                </option>
              ))}
            </select>
          </label>
          {rows.map((a) => (
            <section key={a.id}>
              <button onClick={() => go(a)}>
                {entryName(a)} · {a.at.length} · {showFill(a.answer.map((v) => v || '·').join(''))}{' '}
                {a.locked && t.locked}
              </button>
              <small>
                {a.clue || t.empty} {scores.get(normalize(a.answer.join('')))}
              </small>
            </section>
          ))}
        </>
      )}
    </section>
  )
}
