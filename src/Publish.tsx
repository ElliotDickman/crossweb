import { useState, useRef, useEffect, useMemo } from 'react'
import { t } from './text'
import {
  authorFields,
  formats,
  initial,
  fields,
  profile,
  type Contact,
  type Output,
  type Settings,
} from './printSettings'
import { type Project } from './model'
import { localData } from './storage'
import { saveFile } from './native'
import { proof } from './proof'
import './publish.css'

type Preview = { url: string; blob: Blob; pages: number }
const names = {
  nyt: t.nytLayout,
  blank: t.pdfBlank,
  solution: t.pdfSolution,
  answers: t.pdfAnswers,
  manuscript: t.manuscript,
  cover: t.cover,
}
const dimensions = {
  width: [t.pdfWidth, 150, 3000],
  height: [t.pdfHeight, 150, 3000],
  margin: [t.margin, 12, 1500],
  fontSize: [t.fontSize, 7, 30],
  columns: [t.columns, 1, 4],
  cellSize: [t.cellSize, 8, 3000],
} as const

export function Publish({ p, close }: { p: Project; close: () => void }) {
  const [settings, setSettings] = useState(initial)
  const [format, choose] = useState<Output['format']>('blank')
  const [contact, update] = useState<Partial<Contact>>({})
  const [filename, name] = useState('crossword')
  const [preview, show] = useState<Preview>()
  const [error, fail] = useState('')
  const [message, say] = useState('')
  const [ready, setReady] = useState(false)
  const [submission, setSubmission] = useState(false)
  const previewPane = useRef<HTMLDivElement>(null)
  const [paused, pause] = useState(false)
  const modal = useRef<HTMLDialogElement>(null)
  const issues = useMemo(() => proof(p), [p])
  const counts = new Map<string, number>()
  for (const issue of issues) counts.set(issue.label, (counts.get(issue.label) ?? 0) + 1)
  const nyt = format === 'nyt'
  function selectFormat(next: Output['format']) {
    refresh()
    choose(next)
    setSubmission(false)
    if (next === 'nyt' && contact.byline === undefined && p.author)
      update({ ...contact, byline: p.author })
  }
  const grid = format === 'blank' || format === 'solution'
  const columns = format !== 'solution' && format !== 'cover'
  const layout = useMemo(
    () => ({
      ...settings,
      ...(!columns && { columns: initial.columns }),
      ...(format === 'solution' && { fontSize: initial.fontSize }),
      ...(!grid && { cellSize: initial.cellSize }),
      ...(settings.paper !== 'custom' && { width: initial.width, height: initial.height }),
    }),
    [settings, columns, format, grid],
  )
  const visible = nyt
    ? authorFields
    : fields.filter((k) => !settings.anonymous || !['byline', 'phone', 'email', 'address'].includes(k))
  const included =
    [
      !nyt && settings.pdfTitle && p.title && t.title,
      !nyt && settings.includeAuthor && !settings.anonymous && p.author && t.author,
      ...(format === 'cover' || nyt ? visible.filter((k) => contact[k]).map((k) => t[k]) : []),
    ]
      .filter(Boolean)
      .join(', ') || t.none
  const file = (filename.trim().replace(/\.pdf$/i, '') || 'crossword') + '.pdf'
  const size = p.width + ' × ' + p.height

  useEffect(() => {
    modal.current?.showModal()
    localData<Settings>('print')
      .then((v) => {
        if (v) setSettings({ ...initial, ...v, anonymous: true, includeAuthor: false })
      })
      .catch(() => say(t.failed))
      .finally(() => setReady(true))
  }, [])

  // Cancel work for the previous settings before starting a new preview.
  useEffect(() => {
    if (!ready || paused) return
    const invalid = modal.current?.querySelector<HTMLInputElement>('input:invalid')
    if (invalid) {
      fail((invalid.labels?.[0]?.textContent ?? '') + ' · ' + invalid.validationMessage)
      return
    }
    let worker: Worker | undefined
    let url: string | undefined
    const timer = window.setTimeout(() => {
      worker = new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }) => {
        if (!worker) return
        worker.terminate()
        if (data.error) return fail(data.error)
        const blob = new Blob([data.bytes], { type: 'application/pdf' })
        url = URL.createObjectURL(blob)
        show({ blob, url, pages: data.pages })
      }
      worker.onerror = () => {
        worker?.terminate()
        fail(t.pdfError)
      }
      worker.postMessage({
        project: p,
        options: {
          settings: format === 'nyt' ? { ...initial, anonymous: false } : layout,
          format,
          contact,
        },
      })
    }, 250)
    return () => {
      clearTimeout(timer)
      worker?.terminate()
      worker = undefined
      if (url) URL.revokeObjectURL(url)
    }
  }, [ready, paused, p, layout, format, contact])

  function refresh() {
    show(undefined)
    fail('')
    say('')
    pause(false)
  }
  function change(values: Partial<Settings>) {
    refresh()
    setSettings({ ...settings, ...values })
  }
  function number(k: keyof typeof dimensions) {
    const [label, min, max] = dimensions[k]
    return (
      <label>
        {label}
        <input
          type="number"
          step={k === 'columns' ? 1 : 'any'}
          min={min}
          max={max}
          value={settings[k] || ''}
          onChange={(e) => change({ [k]: Number(e.target.value) })}
        />
      </label>
    )
  }
  function toggle(k: 'anonymous' | 'pdfTitle' | 'includeAuthor' | 'grayscale' | 'numbered') {
    return (
      <label className="pdf-toggle">
        <input type="checkbox" checked={settings[k]} onChange={() => change({ [k]: !settings[k] })} />
        {t[k]}
      </label>
    )
  }
  const contactLabel = (k: keyof Contact) =>
    nyt && k === 'byline' ? t.nytName : nyt && k === 'address' ? t.nytAddress : t[k]
  const missing = authorFields.filter((k) => !contact[k]?.trim()).map(contactLabel)
  async function saveContact() {
    try {
      const saved = nyt ? await localData<Partial<Contact>>('contact') : undefined
      const keys = nyt ? authorFields : fields.slice(0, 4)
      await localData('contact', { ...saved, ...Object.fromEntries(keys.map((k) => [k, contact[k]])) })
      say(t.saved)
    } catch {
      say(t.failed)
    }
  }
  function downloadChecklist() {
    const lines = [
      t.generic,
      t.pdfNoRules,
      file,
      names[format],
      ...(nyt && missing.length ? [t.nytMissing + ' · ' + missing.join(', ')] : []),
      t.pdfDimensions + ' · ' + size,
      t.included + ' · ' + included,
      t.pdfReview + ' · ' + issues.length,
      ...issues.map(
        (x) => x.label + ' · ' + t.position(Math.floor(x.i / p.width) + 1, (x.i % p.width) + 1),
      ),
    ]
    saveFile(new Blob([lines.join('\n')], { type: 'text/plain' }), 'checklist.txt')
  }
  function download() {
    if (!preview) return
    saveFile(preview.blob, file)
    if (!nyt) localData('print', layout).catch(() => say(t.failed))
  }
  return (
    <dialog ref={modal} className="publication" onCancel={close} aria-label={t.pdfExport}>
      <div className="pdf-heading">
        <h2>{t.pdfExport}</h2>
        <span>
          {p.title || t.untitled} · {size}
        </span>
        <button onClick={close}>{t.close}</button>
      </div>
      <div className="pdf-body">
        <div className="pdf-options">
          <div className="pdf-nav">
            <button aria-pressed={!submission} onClick={() => setSubmission(false)}>
              {t.pdfOptions}
            </button>
            <button aria-pressed={submission} onClick={() => setSubmission(true)}>
              {t.pdfSubmission}
            </button>
          </div>
          <fieldset disabled={!ready}>
            <div hidden={submission}>
              <section>
                <label>
                  {t.fileType}
                  <select
                    value={format}
                    onChange={(e) => selectFormat(e.target.value as Output['format'])}
                  >
                    {formats.map((k) => (
                      <option key={k} value={k}>
                        {names[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t.filename}
                  <input value={filename} onChange={(e) => name(e.target.value)} />
                </label>
              </section>
              {nyt ? (
                <section>
                  <strong>{t.nyt}</strong>
                  <small>{t.nytDescription}</small>
                  <a href={profile.sample} target="_blank" rel="noreferrer">
                    {t.nytSample}
                  </a>
                </section>
              ) : (
                <>
                  {' '}
                  <section>
                    <div className="pdf-heading">
                      <strong>{t.pdfLayout}</strong>
                      <button
                        onClick={() =>
                          change({
                            ...initial,
                            anonymous: settings.anonymous,
                            includeAuthor: settings.includeAuthor,
                            pdfTitle: settings.pdfTitle,
                          })
                        }
                      >
                        {t.pdfReset}
                      </button>
                    </div>
                    <div className="pdf-pair">
                      <label>
                        {t.paper}
                        <select
                          value={settings.paper}
                          onChange={(e) => change({ paper: e.target.value })}
                        >
                          {(['letter', 'a4', 'custom'] as const).map((k) => (
                            <option key={k} value={k}>
                              {t[k]}
                            </option>
                          ))}
                        </select>
                      </label>
                      {number('margin')}
                      {settings.paper === 'custom' && (
                        <>
                          {number('width')}
                          {number('height')}
                        </>
                      )}
                      {format !== 'solution' && number('fontSize')}
                      {columns && number('columns')}
                    </div>
                    {grid && (
                      <div className="pdf-pair">
                        <label className="pdf-toggle">
                          <input
                            type="checkbox"
                            checked={!settings.cellSize}
                            onChange={(e) => change({ cellSize: e.target.checked ? 0 : 24 })}
                          />
                          {t.pdfFit}
                        </label>
                        {!!settings.cellSize && number('cellSize')}
                      </div>
                    )}
                    <div className="pdf-pair">
                      {format !== 'cover' && toggle('numbered')}
                      {grid && toggle('grayscale')}
                    </div>
                  </section>
                  <section>
                    <strong>{t.pdfDetails}</strong>
                    <div className="pdf-pair">
                      {toggle('pdfTitle')}
                      {toggle('anonymous')}
                      {!settings.anonymous && toggle('includeAuthor')}
                    </div>
                    {settings.anonymous ? (
                      <small>{t.pdfPersonal}</small>
                    ) : (
                      settings.includeAuthor && !p.author && <small>{t.pdfMissingAuthor}</small>
                    )}
                    <small>
                      {t.included} · {included}
                    </small>
                  </section>
                </>
              )}
              {(format === 'cover' || nyt) && (
                <section>
                  <strong>{nyt ? t.contact : t.pdfContact}</strong>
                  {nyt && missing.length > 0 && (
                    <small>
                      {t.nytMissing} · {missing.join(', ')}
                    </small>
                  )}
                  {(nyt || !settings.anonymous) && (
                    <div className="pdf-actions">
                      <button
                        onClick={() =>
                          localData<Partial<Contact>>('contact')
                            .then((v) => {
                              if (v) {
                                refresh()
                                update((current) => ({ ...current, ...v }))
                              } else say(t.noContact)
                            })
                            .catch(() => say(t.failed))
                        }
                      >
                        {t.useContact}
                      </button>
                      <button onClick={saveContact}>{t.saveContact}</button>
                    </div>
                  )}
                  {visible.map((k) => (
                    <label key={k}>
                      {contactLabel(k)}
                      <textarea
                        rows={2}
                        value={contact[k] ?? ''}
                        onChange={(e) => {
                          refresh()
                          update({ ...contact, [k]: e.target.value })
                        }}
                      />
                    </label>
                  ))}
                </section>
              )}
            </div>
            <div hidden={!submission}>
              <section>
                <strong>{nyt ? t.nytLayout : t.generic}</strong>
                <div>
                  {t.pdfReview} · {issues.length}
                </div>
                {Array.from(counts, ([label, count]) => (
                  <div className="pdf-issue" key={label}>
                    {label}
                    <strong>{count}</strong>
                  </div>
                ))}
                <button onClick={downloadChecklist}>{t.pdfChecklist}</button>
              </section>
              <section>
                <strong>{t.nyt}</strong>
                <small>{t.nytInfo}</small>
                <button onClick={() => selectFormat('nyt')}>{t.nytUse}</button>
                <a href={profile.sample} target="_blank" rel="noreferrer">
                  {t.nytSample}
                </a>
                <a href={profile.source} target="_blank" rel="noreferrer">
                  {t.pdfGuidelines}
                </a>
                <a href={profile.portal} target="_blank" rel="noreferrer">
                  {t.pdfPortal}
                </a>
              </section>
            </div>
          </fieldset>
        </div>
        <div className="pdf-view" ref={previewPane}>
          <div className="pdf-heading">
            <strong>{t.pdfPreview}</strong>
            {preview && (
              <span>
                {t.pages} · {preview.pages}
              </span>
            )}
            {preview && (
              <a href={preview.url} target="_blank" rel="noreferrer">
                {t.pdfOpen}
              </a>
            )}
          </div>
          {preview ? (
            <iframe title={t.previewPDF} src={preview.url + '#toolbar=0&view=Fit'} />
          ) : (
            <div className="pdf-wait" role="status">
              {error || (paused ? t.pdfStopped : t.pdfWorking)}
              {!error && !paused && <button onClick={() => pause(true)}>{t.stop}</button>}
            </div>
          )}
        </div>
      </div>
      <div className="pdf-heading pdf-bottom">
        <span role="status">{message || error || file}</span>
        <button
          onClick={() => {
            previewPane.current?.scrollIntoView({ block: 'nearest' })
            if (paused || error) {
              refresh()
              setSettings({ ...settings })
            } else previewPane.current?.querySelector('iframe')?.focus()
          }}
        >
          {t.previewPDF}
        </button>
        <button className="primary" disabled={!preview} onClick={download}>
          {t.getPDF}
        </button>
      </div>
    </dialog>
  )
}
