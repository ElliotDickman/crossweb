import { cellPaint } from './cellPaint'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { useAppearance } from './Appearance'
import { Rich } from './Clues'
import { Icon } from './Icon'
import { key, scan, type Direction, type Entry, type Project } from './model'
import { decode, limit } from './native'
import { references } from './proof'
import { checkAnswers, hasSolution } from './solve'
import { t } from './text'
import { revealCursor, watchViewport } from './viewport'
import './solver.css'

// iPadOS can report a desktop Mac user agent.
const mobileDevice =
  navigator.maxTouchPoints > 0 &&
  (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

export function SharedPuzzle({ token }: { token: string }) {
  useAppearance()
  useLayoutEffect(watchViewport, [])
  const [data, setData] = useState<{ puzzle: Project; revision: number }>()
  const [error, setError] = useState('')
  const url = '/api/puzzles?play=' + encodeURIComponent(token)
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      if (!/^[a-f\d-]{36}$/i.test(token)) return setError(t.linkUnavailable)
      const res = await fetch(url, {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
        credentials: 'omit',
        cache: 'no-store',
      })
      if (res.status === 404) return setError(t.linkUnavailable)
      if (!res.ok) throw Error()
      const raw = await res.text()
      if (raw.length > limit) throw Error()
      const row = JSON.parse(raw)
      setData({ puzzle: decode(JSON.stringify(row.puzzle)), revision: row.revision })
    }
    load().catch(() => {
      if (!controller.signal.aborted) setError(t.onlineFailed)
    })
    return () => controller.abort()
  }, [url, token])
  if (!data)
    return (
      <main className="solve-loading">
        <strong>{t.app}</strong>
        <div role="status">{error || t.loading}</div>
        {error && <button onClick={() => location.reload()}>{t.onlineRetry}</button>}
      </main>
    )
  return (
    <Solver
      puzzle={data.puzzle}
      progressId={token}
      sharedRevision={data.revision}
      checkUrl={url + '&revision=' + data.revision}
    />
  )
}

function loadAnswers(p: Project, storageKey: string, sharedRevision?: number): string[] {
  try {
    let raw = localStorage.getItem(storageKey)
    if (raw === null && sharedRevision !== undefined) {
      // Older versions saved each revision separately. Published revisions can skip numbers.
      const prefix = storageKey.split(':').slice(0, 2).join(':') + ':'
      let latest = 0
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (!key?.startsWith(prefix)) continue
        const revision = Number(key.slice(prefix.length))
        if (Number.isSafeInteger(revision) && revision > latest && revision <= sharedRevision)
          latest = revision
      }
      if (latest) raw = localStorage.getItem(prefix + latest)
    }
    const answers = JSON.parse(raw ?? 'null')
    if (
      Array.isArray(answers) &&
      answers.length === p.cells.length &&
      answers.every((v) => typeof v === 'string')
    )
      return answers.map((v, j) => (p.cells[j].block ? '' : v))
  } catch {
    // Storage can be unavailable in private windows.
  }
  return p.cells.map(() => '')
}

export function Solver({
  puzzle: p,
  progressId,
  sharedRevision,
  checkUrl,
  close,
}: {
  puzzle: Project
  progressId: string
  sharedRevision?: number
  checkUrl?: string
  close?: () => void
}) {
  const storageKey = 'solve:' + progressId +
    (sharedRevision === undefined ? '' : ':' + p.width + 'x' + p.height)
  const [answers, setAnswers] = useState(() => loadAnswers(p, storageKey, sharedRevision))
  const [index, select] = useState(() => p.cells.findIndex((c) => !c.block))
  const [direction, turn] = useState<Direction>('across')
  const [size, resize] = useState(24)
  const [message, report] = useState('')
  const [storageError, setStorageError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [mistakes, mark] = useState<Set<number>>(new Set())
  const [undo, setUndo] = useState<string[][]>([])
  const board = useRef<HTMLDivElement>(null)
  const [keypad, setKeypad] = useState(mobileDevice && index >= 0)
  const [digits, setDigits] = useState(false)
  const [checking, setChecking] = useState(false)
  const checkMenu = useRef<HTMLDivElement>(null)
  const clueButton = useRef<HTMLButtonElement>(null)
  const current = useRef<HTMLButtonElement>(null)
  const checkId = useRef(0)
  const grid = useMemo(() => scan(p), [p])
  const entries = useMemo(
    () => [...p.entries.filter((a) => a.dir === 'across'), ...p.entries.filter((a) => a.dir === 'down')],
    [p],
  )
  const cross = grid.crossing[index]
  const hit = cross?.[direction] ?? cross?.across ?? cross?.down
  const entry = hit && p.entries[hit.slot]
  const dir = entry?.dir ?? direction
  const label = (a: Entry) => [p.cells[a.at[0]].label || grid.numbers.get(a.at[0]), t[a.dir]].join(' ')
  const open = p.cells.filter((c) => !c.block).length
  const filled = answers.filter(Boolean).length
  const checkable = !!checkUrl || hasSolution(p)
  useLayoutEffect(() => {
    const el = board.current
    if (!el) return
    const observer = new ResizeObserver(([{ contentRect }]) => {
      resize(
        Math.max(
          14,
          Math.floor(Math.min((contentRect.width - 4) / p.width, (contentRect.height - 4) / p.height)),
        ),
      )
    })
    observer.observe(el)
    el.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true })
    return () => observer.disconnect()
  }, [p])
  useLayoutEffect(() => {
    if (board.current) revealCursor(board.current)
  }, [index, size])
  useLayoutEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest' })
    if (clueButton.current) clueButton.current.scrollTop = 0
  }, [entry, keypad, size])

  useEffect(() => {
    if (!checking) return
    function outside(ev: PointerEvent) {
      if (!checkMenu.current?.contains(ev.target as Node)) setChecking(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [checking])

  function go(j: number, d = dir) {
    if (!p.cells[j] || p.cells[j].block) return
    select(j)
    turn(d)
    board.current?.querySelector<HTMLElement>('[data-index="' + j + '"]')?.focus({ preventScroll: true })
  }
  function step(delta: number) {
    if (!entries.length) return
    const at = entry ? entries.indexOf(entry) : delta > 0 ? -1 : 0
    const next = entries[(at + delta + entries.length) % entries.length]
    go(next.at.find((j) => !answers[j]) ?? next.at[0], next.dir)
  }
  function commit(next: string[], remember = true) {
    checkId.current++
    setBusy(false)
    report('')
    mark((prev) => new Set([...prev].filter((j) => answers[j] === next[j])))
    if (remember) setUndo((prev) => [...prev.slice(-99), answers])
    setAnswers(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }
  function write(value: string, back = false) {
    if (index < 0) return
    const at =
      back && !answers[index] && entry && hit && hit.offset > 0 ? entry.at[hit.offset - 1] : index
    const next = answers.slice()
    next[at] = key(value)
    if (next[at] !== answers[at]) commit(next)
    if (value && entry && hit) {
      const after = entry.at.slice(hit.offset + 1)
      const blank = after.find((j) => !next[j])
      go(blank ?? after[0] ?? at)
    } else go(at)
  }
  function undoLast() {
    if (!undo.length) return
    commit(undo[undo.length - 1], false)
    setUndo(undo.slice(0, -1))
    go(index)
  }
  async function check(scope: 'square' | 'word' | 'puzzle') {
    if (scope === 'word' && !entry) return
    const area = scope === 'square' ? [index] : scope === 'word' ? entry?.at : undefined
    const guesses = area ? answers.map((v, j) => (area.includes(j) ? v : '')) : answers
    if (!checkable || busy || !guesses.some(Boolean)) return
    const id = ++checkId.current
    setBusy(true)
    report('')
    go(index)
    try {
      let result: ReturnType<typeof checkAnswers>
      if (checkUrl) {
        const res = await fetch(checkUrl, {
          method: 'POST',
          credentials: 'omit',
          body: JSON.stringify(guesses),
          signal: AbortSignal.timeout(15000),
        })
        if (id !== checkId.current) return
        if (res.status === 409) return report(t.newVersion)
        if (res.status === 404) return report(t.linkUnavailable)
        if (!res.ok) throw Error()
        result = await res.json()
      } else result = checkAnswers(p, guesses)
      if (id !== checkId.current) return
      const { incorrect } = result
      if (!Array.isArray(incorrect) || incorrect.some((j) => !Number.isInteger(j) || !guesses[j]))
        throw Error()
      mark((prev) => new Set([...Array.from(prev).filter((j) => !guesses[j]), ...incorrect]))
      const problem =
        incorrect.length === 1 ? t.incorrectSquare : t.incorrectSquares + ' · ' + incorrect.length
      if (scope === 'square') {
        const position = t.position(Math.floor(index / p.width) + 1, (index % p.width) + 1)
        report(position + ' · ' + (incorrect.length ? problem : t.squareCorrect))
      } else if (scope === 'word' && entry) {
        const success = entry.at.every((j) => answers[j]) ? t.wordCorrect : t.wordSoFar
        report(label(entry) + ' · ' + (incorrect.length ? problem : success))
      } else report(incorrect.length ? problem : result.correct ? t.solved : t.correctSoFar)
    } catch {
      if (id === checkId.current) report(t.checkFailed)
    } finally {
      if (id === checkId.current) setBusy(false)
    }
  }
  function moveArrow(k: string) {
    const horizontal = k === 'ArrowLeft' || k === 'ArrowRight'
    const delta = (horizontal ? 1 : p.width) * (k === 'ArrowLeft' || k === 'ArrowUp' ? -1 : 1)
    for (let j = index + delta; p.cells[j]; j += delta) {
      if (horizontal && Math.floor(j / p.width) !== Math.floor(index / p.width)) break
      if (!p.cells[j].block) return go(j, horizontal ? 'across' : 'down')
    }
  }
  const other = dir === 'across' ? 'down' : 'across'
  function onKey(ev: KeyboardEvent) {
    if (ev.nativeEvent.isComposing || ev.altKey) return
    const k = ev.key
    if (ev.ctrlKey || ev.metaKey) {
      if (k.toLowerCase() !== 'z' || ev.shiftKey) return
      undoLast()
    } else if (k === 'Tab') step(ev.shiftKey ? -1 : 1)
    else if (k === 'Escape') {
      setKeypad(false)
      document.querySelector<HTMLElement>('.solver button:enabled')?.focus()
    } else if (k === ' ' || k === 'Enter') go(index, other)
    else if (k.startsWith('Arrow')) moveArrow(k)
    else if (k === 'Backspace' || k === 'Delete') write('', k === 'Backspace')
    else if (/^[\p{L}\p{N}]$/u.test(k)) write(k)
    else return
    ev.preventDefault()
  }
  function clue(a: Entry) {
    return (
      <>
        <strong>{label(a)}</strong> <Rich entry={a} /> {references(p, a, label)}
      </>
    )
  }
  function onCheckKey(ev: KeyboardEvent) {
    if (ev.key === 'Escape' && checking) {
      setChecking(false)
      checkMenu.current?.querySelector('button')?.focus()
    } else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      const up = ev.key === 'ArrowUp'
      // Render the menu before moving focus into it.
      flushSync(() => setChecking(true))
      const items = Array.from(
        checkMenu.current?.querySelectorAll<HTMLButtonElement>('.menu button:enabled') ?? [],
      )
      const at = items.indexOf(ev.target as HTMLButtonElement)
      items.at(at < 0 ? (up ? -1 : 0) : (at + (up ? -1 : 1)) % items.length)?.focus()
    } else return
    ev.preventDefault()
  }
  function checkItem(scope: 'square' | 'word' | 'puzzle', text: string, ready: boolean) {
    return (
      <button
        disabled={busy || !ready}
        onClick={() => {
          setChecking(false)
          void check(scope)
        }}
      >
        {text}
      </button>
    )
  }
  const activeClue = (
    <div className="solve-clue">
      <button aria-label={t.previous} onClick={() => step(-1)}>
        ‹
      </button>
      <button ref={clueButton} disabled={!entry} title={t.switch} onClick={() => go(index, other)}>
        {entry ? clue(entry) : index < 0 ? t.noSquares : t.cell}
      </button>
      <button aria-label={t.next} onClick={() => step(1)}>
        ›
      </button>
    </div>
  )
  return (
    <main className={keypad ? 'solver keypad-open' : 'solver'}>
      <div className="solve-heading">
        {close && <button onClick={close}>{t.editor}</button>}
        <div>
          <strong>{p.title || t.untitled}</strong>
          {p.author && <small>{p.author}</small>}
        </div>
        <button disabled={!undo.length} title={t.undo} aria-label={t.undo} onClick={undoLast}>
          <Icon name="undo" />
        </button>
        <button
          disabled={!filled}
          onClick={() => {
            if (window.confirm(t.confirmStart)) commit(answers.map(() => ''))
            go(index)
          }}
        >
          {t.startOver}
        </button>
        <div
          className="solve-check"
          ref={checkMenu}
          onKeyDown={onCheckKey}
          onBlur={(ev) => {
            if (ev.relatedTarget && !ev.currentTarget.contains(ev.relatedTarget)) setChecking(false)
          }}
        >
          <button
            disabled={!checkable}
            aria-expanded={checking}
            onClick={() => setChecking(!checking)}
          >
            {t.checkAnswers}
            <Icon name="expand" />
          </button>
          {checking && (
            <section className="menu">
              {checkItem('square', t.checkSquare, !!answers[index])}
              {checkItem('word', t.checkWord, !!entry?.at.some((j) => answers[j]))}
              {checkItem('puzzle', t.checkPuzzle, !!filled)}
            </section>
          )}
        </div>
      </div>
      {!keypad && activeClue}
      <div className="work">
        <div className="board" ref={board} onKeyDown={onKey}>
          <div
            role="grid"
            aria-label={p.title || t.untitled}
            style={{ width: p.width * size, fontSize: size }}
          >
            {Array.from({ length: p.height }, (_, row) => (
              <div role="row" key={row}>
                {p.cells.slice(row * p.width, (row + 1) * p.width).map((c, col) => {
                  const j = row * p.width + col
                  const active = j === index
                  const number = c.label || grid.numbers.get(j)
                  return (
                    <button
                      key={j}
                      role="gridcell"
                      data-index={j}
                      tabIndex={active ? 0 : -1}
                      disabled={c.block}
                      aria-selected={active}
                      aria-invalid={mistakes.has(j) || undefined}
                      aria-label={[
                        t.position(row + 1, col + 1),
                        active && entry && label(entry),
                        c.block ? t.block : answers[j] || t.empty,
                        mistakes.has(j) && t.incorrectSquare,
                        !c.block && c.circle && t.circle,
                        !c.block && c.outline && t.border,
                        !c.block && c.shade && t.highlightCell,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                      className={[
                        c.block && 'black',
                        c.circle && 'circle',
                        !c.block && (c.ink || c.numberInk || c.shade) && 'custom-color',
                        active && 'active',
                        entry?.at.includes(j) && 'run ' + dir,
                        entry?.at[0] === j && 'run-start',
                        entry?.at.at(-1) === j && 'run-end',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      style={cellPaint(c)}
                      onClick={() => go(j, active ? other : dir)}
                    >
                      {!c.block && (
                        <>
                          <small style={{ color: c.numberInk }}>{number}</small>
                          {c.outline && <i className="outline" />}
                          <span
                            style={{
                              color: c.ink,
                              fontSize: Math.min(0.57, 1.18 / answers[j].length) + 'em',
                            }}
                          >
                            {answers[j]}
                          </span>
                          {mistakes.has(j) && (
                            <i className="solve-mistake" aria-hidden="true">
                              ×
                            </i>
                          )}
                        </>
                      )}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
        <aside>
          {entries.map((a) => (
            <button
              key={a.id}
              ref={entry === a ? current : undefined}
              aria-current={entry === a}
              onClick={() => go(a.at[0], a.dir)}
            >
              {clue(a)}
            </button>
          ))}
        </aside>
        {keypad && (
          <div className="solve-entry">
            {activeClue}
            <div className="solve-keys" role="group" aria-label={t.keyboard}>
              {[digits ? '1234567890' : 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].map((row, n) => (
                <div key={n}>
                  {n === 2 && (
                    <button className="key-action" onClick={() => setDigits(!digits)}>
                      {digits ? t.lettersKey : t.digitsKey}
                    </button>
                  )}
                  {Array.from(row, (letter) => (
                    <button key={letter} onClick={() => write(letter)}>
                      {letter}
                    </button>
                  ))}
                  {n === 2 && (
                    <button
                      className="key-action"
                      aria-label={t.backspace}
                      onClick={() => write('', true)}
                    >
                      ⌫
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <footer>
        {mobileDevice && (
          <button
            className="solve-keyboard"
            disabled={index < 0}
            aria-pressed={keypad}
            onClick={() => {
              setKeypad(!keypad)
              setDigits(false)
              go(index)
            }}
          >
            {keypad ? t.done : t.keyboard}
          </button>
        )}
        <button
          disabled={index < 0}
          onClick={() => {
            const value = window.prompt(t.rebus, answers[index])
            if (value !== null) write(value.trim())
            else go(index)
          }}
        >
          {t.rebus}
        </button>
        {!mobileDevice && (
          <button className="solve-erase" disabled={index < 0} onClick={() => write('', true)}>
            {t.backspace}
          </button>
        )}
        <span className="solve-count">
          {filled} / {open}
        </span>
        {storageError && <small role="alert">{t.progressFailed}</small>}
        <strong role="status">{busy ? t.accountWait : message || (!checkable && t.partialSolve)}</strong>
      </footer>
      {p.copyright && <small className="solve-credit">{p.copyright}</small>}
    </main>
  )
}
