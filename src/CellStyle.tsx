import type { Cell } from './model'
import { cellPaint, type StylePatch } from './cellPaint'
import { t } from './text'

const highlights = [
  [t.yellowCell, '#ffe680'],
  [t.orangeCell, '#ffc798'],
  [t.pinkCell, '#ffb6cc'],
  [t.purpleCell, '#d7c4ff'],
  [t.blueCell, '#a9d9ff'],
  [t.greenCell, '#a7e7c2'],
  [t.grayCell, '#d5d8dc'],
]

export function CellStyle({
  cell,
  cells,
  number,
  patch,
  update,
}: {
  cell: Cell
  cells: Cell[]
  number?: number
  patch: StylePatch
  update: (patch: StylePatch) => void
}) {
  const draft = { ...cell, ...patch }
  const token = draft.display || draft.token
  function mixed(key: keyof StylePatch) {
    return !(key in patch) && cells.some((c) => c[key] !== cell[key])
  }
  function toggle(key: 'circle' | 'outline', label: string) {
    return (
      <label>
        <input
          type="checkbox"
          name={key}
          checked={!mixed(key) && !!draft[key]}
          ref={(el) => {
            if (el) el.indeterminate = mixed(key)
          }}
          onChange={(ev) => update({ ...patch, [key]: ev.target.checked })}
        />
        {label}
      </label>
    )
  }
  function color(key: 'shade' | 'ink' | 'numberInk', label: string, name: string) {
    const value = draft[key] || (key === 'shade' ? highlights[0][1] : '#000000')
    return (
      <div className="cell-color">
        <label>
          <input
            type="checkbox"
            name={name}
            checked={!mixed(key) && !!draft[key]}
            ref={(el) => {
              if (el) el.indeterminate = mixed(key)
            }}
            onChange={(ev) =>
              update({ ...patch, [key]: ev.target.checked ? value : key === 'shade' ? '' : undefined })
            }
          />
          {label}
        </label>
        {mixed(key) && <small>{t.mixedStyle}</small>}
        <input
          type="color"
          name={key === 'shade' ? 'color' : key}
          aria-label={label}
          value={value}
          onChange={(ev) => update({ ...patch, [key]: ev.target.value })}
        />
      </div>
    )
  }
  return (
    <div className="cell-style">
      <div className="cell-marks">
        <div
          className={draft.circle ? 'cell-sample circle' : 'cell-sample'}
          style={cellPaint(draft)}
          aria-hidden="true"
        >
          <small style={{ color: draft.numberInk }}>{draft.label || number}</small>
          {draft.outline && <i className="outline" />}
          <span style={{ color: draft.ink, fontSize: Math.min(0.57, 1.18 / token.length) + 'em' }}>
            {token}
          </span>
        </div>
        {toggle('circle', t.circle)}
        {toggle('outline', t.border)}
      </div>
      <div role="group" aria-label={t.highlightCell}>
        {t.highlightCell}
        <div className="cell-swatches">
          {highlights.map(([label, shade]) => (
            <button
              key={shade}
              type="button"
              aria-label={label}
              title={label}
              style={{ backgroundColor: shade }}
              aria-pressed={!mixed('shade') && draft.shade.toLowerCase() === shade}
              onClick={() => update({ ...patch, shade })}
            />
          ))}
        </div>
      </div>
      {color('shade', t.shade, 'shade')}
      {color('ink', t.letterColor, 'useInk')}
      {color('numberInk', t.numberColor, 'useNumber')}
      <label>
        {t.label}
        <input
          name="label"
          value={mixed('label') ? '' : draft.label}
          placeholder={mixed('label') ? t.mixedStyle : number?.toString()}
          onChange={(ev) => update({ ...patch, label: ev.target.value })}
        />
      </label>
      {cells.length > 1 && <small>{t.selectedStyle}</small>}
    </div>
  )
}
