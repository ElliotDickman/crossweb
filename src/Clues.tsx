import { useEffect, useState, useRef } from 'react'
import type { Entry, Project, Edit } from './model'
import { clueChanges, proof, references, replaceClues } from './proof'
import { localData } from './storage'
import { saveFile } from './native'
import { activeStyle, editText, formatRange, type Draft } from './clueFormat'
import { t } from './text'
export function Rich({ entry: e }: { entry: Draft }) {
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
export function ClueEditor({ draft, update, label, finish }: {
  draft: Draft
  update: (next: Draft) => void
  label: string
  finish?: (save: boolean) => void
}) {
  const input = useRef<HTMLTextAreaElement>(null)
  const [selection, select] = useState([0, 0])
  const { clue, marks } = draft
  const [start, end] = selection[0] === selection[1] ? [0, clue.length] : selection
  function format(key: 'bold' | 'italic' | 'reset') {
    const field = input.current!
    const { selectionStart: a, selectionEnd: b } = field
    update({ clue, marks: formatRange(marks, a === b ? 0 : a, a === b ? clue.length : b, key) })
    field.focus()
  }
  return (
    <div
      className="clue-editor"
      onBlur={(ev) => {
        if (!ev.currentTarget.contains(ev.relatedTarget)) finish?.(true)
      }}
      onKeyDown={(ev) => {
        if (ev.nativeEvent.isComposing) return
        const key = ev.key.toLowerCase()
        if ((ev.metaKey || ev.ctrlKey) && !ev.altKey && !ev.shiftKey && (key === 'b' || key === 'i')) {
          ev.preventDefault()
          format(key === 'b' ? 'bold' : 'italic')
        } else if (finish && (ev.key === 'Escape' ||
          (ev.target === input.current && ev.key === 'Enter' && !ev.shiftKey))) {
          ev.preventDefault()
          ev.stopPropagation()
          finish(ev.key === 'Enter')
        }
      }}
    >
      <textarea
        ref={input}
        aria-label={label}
        autoFocus={!!finish}
        rows={2}
        value={clue}
        onFocus={(ev) => {
          if (finish && !ev.currentTarget.parentElement?.contains(ev.relatedTarget))
            ev.currentTarget.setSelectionRange(clue.length, clue.length)
        }}
        onSelect={(ev) => select([ev.currentTarget.selectionStart, ev.currentTarget.selectionEnd])}
        onChange={(ev) => update(editText(draft, ev.target.value))}
      />
      <div className="clue-format" role="group" aria-label={t.formatting}>
        {(['bold', 'italic', 'reset'] as const).map((key) => (
          <button
            key={key}
            type="button"
            className={key}
            disabled={!clue || (key === 'reset' && !marks.length)}
            aria-pressed={key === 'reset' ? undefined : activeStyle(marks, start, end, key)}
            onMouseDown={(ev) => ev.preventDefault()}
            onClick={() => format(key)}
          >
            {t[key]}
          </button>
        ))}
      </div>
      {!!marks.length && <div className="clue-preview"><Rich entry={draft} /></div>}
    </div>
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
              <ClueEditor
                label={t.clue}
                draft={{ clue: text, marks }}
                update={(next) => {
                  setText(next.clue)
                  style(next.marks)
                }}
              />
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
              <section key={a.id} data-missing-clue={!a.clue || undefined}>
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
