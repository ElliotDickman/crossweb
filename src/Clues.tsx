import { useEffect, useState, useRef } from 'react'
import type { Entry, Project, Edit } from './model'
import { clueChanges, proof, references, replaceClues } from './proof'
import { localData } from './storage'
import { saveFile } from './native'
import { t } from './text'
export function Rich({ entry: e }: { entry: Entry }) {
  let start = 0
  const ranges = e.marks.map((m, i) => {
    const before = e.clue.slice(start, m.start)
    start = m.end
    return (
      <span key={i}>
        {before}
        <span
          style={{ fontWeight: m.bold ? 'bold' : undefined, fontStyle: m.italic ? 'italic' : undefined }}
        >
          {e.clue.slice(m.start, m.end)}
        </span>
      </span>
    )
  })
  return (
    <>
      {ranges}
      {e.clue.slice(start)}
    </>
  )
}
type RecordClue = { clue: string; answer: string; source: string; date: string; uses: number }
type Props = {
  showFill: (value: string) => string
  mode: 'workshop' | 'proof'
  p: Project
  slot: number
  entryName: (e: Entry) => string
  go: (i: number, e?: Entry) => void
  apply: (fn: Edit) => void
  leave: () => void
}
export function Clues({ mode, p, slot, entryName, showFill, go, apply, leave }: Props) {
  const e = p.entries[slot],
    answer = e?.answer.join('') ?? ''
  const [filter, setFilter] = useState(''),
    [show, toggle] = useState(false),
    [find, match] = useState(''),
    [replacement, replace] = useState(''),
    [table, paste] = useState('')
  const [bank, store] = useState<RecordClue[]>([]),
    [source, setSource] = useState(''),
    [term, search] = useState(''),
    [failed, fail] = useState(false)
  const [text, setText] = useState(e?.clue ?? ''),
    [marks, style] = useState(e?.marks ?? [])
  const input = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    document.getElementById('clue-pane')?.focus()
    localData<RecordClue[]>('bank')
      .then((v) => store(v ?? []))
      .catch(() => fail(true))
  }, [])
  useEffect(() => {
    setText(e?.clue ?? '')
    style(e?.marks ?? [])
  }, [e])
  function update(rows: RecordClue[]) {
    store(rows)
    localData('bank', rows).catch(() => fail(true))
  }
  function mark(bold: boolean) {
    const el = input.current!,
      a = el.selectionStart,
      b = el.selectionEnd
    const start = a === b ? 0 : a,
      end = a === b ? text.length : b
    if (end <= start) return
    const old = marks.find((m) => m.start === start && m.end === end)
    const range = {
      start,
      end,
      bold: bold ? !old?.bold : !!old?.bold,
      italic: bold ? !!old?.italic : !old?.italic,
    }
    style(
      [
        ...marks.filter((m) => m.end <= start || m.start >= end),
        ...(range.bold || range.italic ? [range] : []),
      ].sort((x, y) => x.start - y.start),
    )
  }
  let changes
  try {
    changes = clueChanges(p, find, replacement, table)
  } catch {
    changes = undefined
  }
  const next = p.entries
    .slice(slot + 1)
    .concat(p.entries.slice(0, slot + 1))
    .find((a) => !a.clue)
  const issues = mode === 'proof' ? proof(p) : []
  const labels = [...new Set(issues.map((x) => x.label))]
  return (
    <section
      className="tools"
      id="clue-pane"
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
      {mode === 'proof' ? (
        <>
          {!issues.length && t.noItems}
          {labels.map((label) => (
            <details key={label}>
              <summary>
                {label} · {issues.filter((x) => x.label === label).length}
              </summary>
              {issues
                .filter((x) => x.label === label)
                .map((x, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      leave()
                      go(x.i, x.entry)
                    }}
                  >
                    {x.entry
                      ? entryName(x.entry)
                      : t.position(Math.floor(x.i / p.width) + 1, (x.i % p.width) + 1)}
                  </button>
                ))}
            </details>
          ))}
        </>
      ) : (
        <>
          <button disabled={!next} onClick={() => go(next!.at[0], next)}>
            {t.nextMissing}
          </button>
          {e && (
            <form
              key={e.id}
              onSubmit={(ev) => {
                ev.preventDefault()
                const data = new FormData(ev.currentTarget),
                  val = (k: string) => String(data.get(k) ?? '')
                apply((d) => {
                  const a = d.entries[slot]
                  a.clue = text
                  a.marks = marks
                  a.review = false
                  a.refs = data.getAll('refs').map(Number)
                  const editorial = {
                    draft: val('draft'),
                    note: val('note'),
                    exception: val('exception'),
                    privateMark: data.has('highlight'),
                  }
                  if (Object.values(editorial).some(Boolean)) a.editorial = editorial
                  else delete a.editorial
                })
              }}
            >
              <textarea
                aria-label={t.clue}
                ref={input}
                value={text}
                onChange={(ev) => {
                  setText(ev.target.value)
                  style([])
                }}
              />
              <div>
                <button type="button" onClick={() => mark(true)}>
                  {t.bold}
                </button>
                <button type="button" onClick={() => mark(false)}>
                  {t.italic}
                </button>
              </div>
              <div>
                <Rich entry={{ ...e, clue: text, marks }} />
              </div>
              <label>
                {t.privateMark}
                <input type="checkbox" name="highlight" defaultChecked={e.editorial?.privateMark} />
              </label>
              <label>
                {t.link}
                <select name="refs" multiple defaultValue={e.refs.map(String)}>
                  {p.entries
                    .concat(p.lost.filter((a) => e.refs.includes(a.id)))
                    .filter((a) => a.id !== e.id)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {p.lost.includes(a) ? t.unresolved : entryName(a)}
                      </option>
                    ))}
                </select>
              </label>
              <details>
                <summary>{t.privateNotes}</summary>
                <label>
                  {t.draft}
                  <textarea name="draft" defaultValue={e.editorial?.draft} />
                </label>
                <label>
                  {t.notes}
                  <textarea name="note" defaultValue={e.editorial?.note} />
                </label>
                <label>
                  {t.ignore}
                  <input name="exception" defaultValue={e.editorial?.exception} />
                </label>
              </details>
              <button className="primary">{t.save}</button>
            </form>
          )}
          <details>
            <summary>{t.bank}</summary>
            <label>
              {t.selectFile}
              <input
                type="file"
                accept=".json"
                onChange={async (ev) => {
                  const f = ev.target.files?.[0]
                  if (!f) return
                  try {
                    if (f.size > 8000000) throw RangeError()
                    const rows: RecordClue[] = JSON.parse(await f.text())
                    if (
                      !Array.isArray(rows) ||
                      rows.length > 50000 ||
                      !rows.every(
                        (r) =>
                          Object.keys(r).length === 5 &&
                          [r.answer, r.clue, r.date, r.source].every((v) => typeof v === 'string') &&
                          Number.isSafeInteger(r.uses),
                      )
                    )
                      throw TypeError()
                    update([...bank, ...rows])
                  } catch {
                    fail(true)
                  }
                }}
              />
            </label>
            <label>
              {t.sourceName}
              <input value={source} onChange={(ev) => setSource(ev.target.value)} />
            </label>
            <button
              disabled={!text || !answer}
              onClick={() =>
                update([
                  { clue: text, answer, source, date: new Date().toISOString(), uses: 0 },
                  ...bank,
                ])
              }
            >
              {t.add}
            </button>
            <button onClick={() => saveFile(new Blob([JSON.stringify(bank)]), 'clues.json')}>
              {t.export}
            </button>
            <label>
              {t.filter}
              <input value={term} onChange={(ev) => search(ev.target.value)} />
            </label>
            {bank
              .filter((a) =>
                (a.answer + ' ' + a.clue + ' ' + a.source).toLowerCase().includes(term.toLowerCase()),
              )
              .map((a, i) => (
                <button
                  key={i}
                  onClick={() => {
                    setText(a.clue)
                    style([])
                    update(bank.map((b) => (a === b ? { ...b, uses: b.uses + 1 } : b)))
                  }}
                >
                  {a.answer} · {a.clue} · {a.source} · {a.uses}
                </button>
              ))}
          </details>
          <details>
            <summary>{t.replaceAll}</summary>
            <label>
              {t.findText}
              <input value={find} onChange={(ev) => match(ev.target.value)} />
            </label>
            <label>
              {t.replaceText}
              <input value={replacement} onChange={(ev) => replace(ev.target.value)} />
            </label>
            <label>
              {t.pasteClues}
              <textarea
                placeholder={t.pasteHelp}
                maxLength={100000}
                value={table}
                onChange={(ev) => paste(ev.target.value)}
              />
            </label>
            {!changes ? (
              t.large
            ) : (
              <>
                <p>
                  {t.unmatched} · {changes.unmatched.join(', ')}
                </p>
                {[...changes.updates].map(([id, c]) => (
                  <p key={id}>
                    {entryName(p.entries.find((a) => a.id === id)!)} · {c}
                  </p>
                ))}
                <button
                  disabled={!changes.updates.size || !!changes.unmatched.length}
                  onClick={() => apply((d) => replaceClues(d, changes.updates))}
                >
                  {t.apply} · {changes.updates.size}
                </button>
              </>
            )}
          </details>
          <label>
            {t.filter}
            <input value={filter} onChange={(ev) => setFilter(ev.target.value)} />
          </label>
          <label>
            {t.showAnswer}
            <input type="checkbox" checked={show} onChange={() => toggle(!show)} />
          </label>
          {p.entries
            .filter((a) => a.clue.toLowerCase().includes(filter.toLowerCase()))
            .map((a) => (
              <section key={a.id}>
                <button onClick={() => go(a.at[0], a)}>
                  {entryName(a)} · <Rich entry={a} /> {references(p, a, entryName)}{' '}
                  {show && showFill(a.answer.join(''))}
                </button>
              </section>
            ))}
        </>
      )}
    </section>
  )
}
