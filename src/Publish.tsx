import { useState, useRef, useEffect } from 'react'
import { t } from './text'
import { formats, initial, fields, profile, type Contact, type Output } from './printSettings'
import { type Project } from './model'
import { localData } from './storage'
import { saveFile } from './native'
import { proof } from './proof'
type Preview = { url: string; blob: Blob; pages: number }
export function Publish({ p, close }: { p: Project; close: () => void }) {
  const [settings, setSettings] = useState(initial),
    [format, choose] = useState<Output['format']>('blank')
  const [contact, update] = useState<Partial<Contact>>({}),
    [filename, name] = useState('crossword')
  const [preview, show] = useState<Preview>(),
    [busy, setBusy] = useState(false),
    [message, say] = useState('')
  const modal = useRef<HTMLDialogElement>(null),
    active = useRef<Worker | null>(null)
  useEffect(() => {
    modal.current?.showModal()
    localData<typeof initial>('print')
      .then((v) => {
        if (v) setSettings({ ...v, anonymous: true, includeAuthor: false })
      })
      .catch(() => say(t.failed))
    return () => active.current?.terminate()
  }, [])
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url)
    },
    [preview],
  )
  function reset() {
    active.current?.terminate()
    active.current = null
    show(undefined)
    setBusy(false)
    say('')
  }
  function generate() {
    reset()
    setBusy(true)
    const worker = new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' })
    active.current = worker
    worker.onmessage = ({ data }) => {
      if (worker !== active.current) return
      setBusy(false)
      worker.terminate()
      if (data.error) {
        say(data.error)
        return
      }
      const blob = new Blob([data.bytes], { type: 'application/pdf' })
      show({ blob, url: URL.createObjectURL(blob), pages: data.pages })
      localData('print', settings).catch(() => say(t.failed))
    }
    worker.onerror = () => {
      reset()
      say(t.pdfError)
    }
    worker.postMessage({ project: p, options: { settings, format, contact } })
  }
  const visible = fields.filter(
    (k) => !settings.anonymous || !['byline', 'phone', 'email', 'address'].includes(k),
  )
  const included = [
    settings.pdfTitle && t.title,
    settings.includeAuthor && !settings.anonymous && t.author,
    format === 'cover' &&
      visible
        .filter((k) => contact[k])
        .map((k) => t[k])
        .join(', '),
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <dialog ref={modal} className="publication" onCancel={close} aria-label={t.pdf}>
      <div className="tools">
        <header>
          <strong>{t.pdf}</strong>
          <button onClick={close}>{t.close}</button>
        </header>
        <label>
          {t.fileType}
          <select
            value={format}
            onChange={(e) => {
              reset()
              choose(e.target.value as Output['format'])
            }}
          >
            {formats.map((k) => (
              <option key={k} value={k}>
                {t[k]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.paper}
          <select
            value={settings.paper}
            onChange={(e) => {
              reset()
              setSettings({ ...settings, paper: e.target.value })
            }}
          >
            {(['letter', 'a4', 'custom'] as const).map((k) => (
              <option key={k} value={k}>
                {t[k]}
              </option>
            ))}
          </select>
        </label>
        {(['width', 'height', 'margin', 'fontSize', 'columns', 'cellSize'] as const)
          .filter((k) => settings.paper === 'custom' || (k !== 'width' && k !== 'height'))
          .map((k) => (
            <label key={k}>
              {t[k]}
              <input
                type="number"
                min={0}
                value={settings[k]}
                onChange={(e) => {
                  reset()
                  setSettings({ ...settings, [k]: +e.target.value })
                }}
              />
            </label>
          ))}
        {(['anonymous', 'pdfTitle', 'includeAuthor', 'numbered', 'grayscale'] as const).map((k) => (
          <label key={k}>
            {t[k]}
            <input
              type="checkbox"
              disabled={k === 'includeAuthor' && settings.anonymous}
              checked={k === 'includeAuthor' && settings.anonymous ? false : settings[k]}
              onChange={() => {
                reset()
                setSettings({ ...settings, [k]: !settings[k] })
              }}
            />
          </label>
        ))}
        <label>
          {t.filename}
          <input value={filename} onChange={(e) => name(e.target.value)} />
        </label>
        <details open={format === 'cover'}>
          <summary>{t.package}</summary>
          <label>
            {t.profile}
            <select>
              <option>{t.generic}</option>
              <option disabled>{t[profile.name as 'nyt']}</option>
            </select>
          </label>
          <p>
            {t.nyt} · {t.unverified}
          </p>
          {format === 'cover' && (
            <>
              {visible.map((k) => (
                <label key={k}>
                  {t[k]}
                  <textarea
                    value={contact[k] ?? ''}
                    onChange={(e) => {
                      reset()
                      update({ ...contact, [k]: e.target.value })
                    }}
                  />
                </label>
              ))}
              {!settings.anonymous && (
                <>
                  <button
                    onClick={() =>
                      localData(
                        'contact',
                        Object.fromEntries(fields.slice(0, 4).map((k) => [k, contact[k]])),
                      )
                        .then(() => say(t.saved))
                        .catch(() => say(t.failed))
                    }
                  >
                    {t.saveContact}
                  </button>
                  <button
                    onClick={() =>
                      localData<Partial<Contact>>('contact')
                        .then((v) => {
                          reset()
                          if (v) update({ ...contact, ...v })
                          else say(t.noContact)
                        })
                        .catch(() => say(t.failed))
                    }
                  >
                    {t.useContact}
                  </button>
                </>
              )}
            </>
          )}
          <p>
            {t.checks} · {proof(p).length}
          </p>
          <button
            onClick={() =>
              saveFile(
                new Blob([
                  [
                    t.generic,
                    t.unverified,
                    t[format],
                    t.included + ' · ' + included,
                    ...proof(p).map(
                      (x) =>
                        x.label + ' · ' + t.position(Math.floor(x.i / p.width) + 1, (x.i % p.width) + 1),
                    ),
                  ].join('\n'),
                ]),
                'checklist.txt',
              )
            }
          >
            {t.checklist}
          </button>
        </details>
        <p>
          {t.included} · {included || t.none}
        </p>
        {message && <p role="alert">{message}</p>}
        <button className="primary" disabled={busy} onClick={generate}>
          {t.previewPDF}
        </button>
        {busy && <button onClick={reset}>{t.stop}</button>}
        {preview && (
          <>
            <p>
              {t.pages} · {preview.pages}
            </p>
            <button onClick={() => saveFile(preview.blob, (filename || 'crossword') + '.pdf')}>
              {t.getPDF}
            </button>
          </>
        )}
      </div>
      {preview && <iframe title={t.previewPDF} src={preview.url} />}
    </dialog>
  )
}
