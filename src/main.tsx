import { CellStyle } from './CellStyle'
import { applyStyle, cellPaint, type StylePatch } from './cellPaint'
import { SharedPuzzle, Solver } from './Solver'
import { Appearance, useAppearance } from './Appearance'
import { Icon } from './Icon'
import { useGridTouch } from './gridTouch'
import { Account } from './Account'
import { Online } from './Online'
import { useOnline, user } from './cloud'
import { watchViewport, revealCursor } from './viewport'
import { Publish } from './Publish'
import type { Draft } from './clueFormat'
import { Clues, Rich, ClueEditor } from './Clues'
import { references } from './proof'
import { Construction } from './Construction'
import { WordPane, modes, type Mode } from './WordPane'
import type { Proposal } from './fill'
import { createRoot } from 'react-dom/client'
import {
  useState,
  useRef,
  useLayoutEffect,
  useEffect,
  useMemo,
  type KeyboardEvent,
  type FormEvent,
} from 'react'
import { t } from './text'
import {
  create,
  edit,
  scan,
  protectedAt,
  nextIncomplete,
  nextGap,
  partners,
  blocks,
  Conflict,
  copyText,
  empty,
  region,
  paste,
  rectangle,
  reshape,
  symmetries,
  type Direction,
  type Edit,
  type Project,
  type Entry,
  type Symmetry,
} from './model'
import { readFile, losses, publish } from './exchange'
import { saveFile, download, limit } from './native'
import { savedRows, save, type Saved } from './storage'
import { useWorkspace } from './workspace'
import './style.css'

type Command = Exclude<keyof typeof t, 'position'>
type View = 'editor' | 'blank' | 'solution'
const keyOptions = { ' ': t.space, '.': t.period, Tab: t.tab, Enter: t.enter, '/': '/', ';': ';' }
const standard = { block: '.', switch: ' ', next: 'Tab' }
const compiler = { block: ' ', switch: 'Tab', next: '.' }
// Preserve Shift + the next-entry key for backward navigation.
const wordKey = (bindings: typeof standard) => bindings.next === ' ' ? 'Enter' : ' '
function readKeys() {
  try {
    const keys = JSON.parse(localStorage.getItem('bindings') || 'null')
    if (
      keys &&
      Object.keys(standard).every((k) => Object.hasOwn(keyOptions, keys[k])) &&
      new Set([keys.block, keys.switch, keys.next]).size === 3
    )
      return keys as typeof standard
  } catch {
    /* Storage may be disabled. */
  }
  return standard
}
function readPane() {
  try {
    const value = JSON.parse(localStorage.getItem('sidePane') || 'null')
    if (
      typeof value?.open === 'boolean' &&
      Number.isInteger(value.width) &&
      value.width >= 210 &&
      value.width <= 600
    )
      return {
        open: value.open as boolean,
        width: value.width as number,
        combined: value.combined === true,
        highlightMissing: value.highlightMissing === true,
      }
  } catch {
    /* Use defaults if storage is unavailable. */
  }
  return { open: true, width: 290, combined: false, highlightMissing: false }
}
const shortcuts: Partial<Record<Command, string>> = {
  undo: t.undoHint,
  redo: t.redoHint,
  block: '.',
  next: t.tab,
  previous: t.backTab,
  switch: t.space,
  exit: t.esc,
  clear: t.del,
  tools: t.menuKey,
  copy: t.copyKey,
  cut: t.cutKey,
  paste: t.pasteKey,
  lock: t.lockKey,
  unlock: t.lockKey,
  lockEntry: t.lockEntryKey,
  unlockEntry: t.lockEntryKey,
  all: t.allKey,
}
const name = (p: Project) => p.title || t.untitled
const patternToken = (v: string) => (v.length > 1 ? '[' + v + ']' : v || '·')
const coord = (i: number, w: number) => t.position(Math.floor(i / w) + 1, (i % w) + 1)
const formText = (data: FormData, k: string) => String(data.get(k) ?? '')
const sizes = ['15', '21', 'custom']
// A stable editable target lets native keyboards delete on an empty cell.
const caret = '\u200b'
function App() {
  useLayoutEffect(watchViewport, [])
  const typing = useRef<HTMLInputElement>(null)
  const [clueEdit, setClueEdit] = useState<number>()
  const [draft, setDraft] = useState<Draft>({ clue: '', marks: [] })
  const touch = useRef(false)
  const [writing, setWriting] = useState(false)
  function startTyping() {
    const input = typing.current
    if (!input) return
    focusGrid.current = false
    input.focus({ preventScroll: true })
    input.setSelectionRange(input.value.length, input.value.length)
  }
  function finishTyping() {
    typing.current?.blur()
    focus()
  }
  function mobileText(input: HTMLInputElement, deleting = false) {
    const value = input.value.replaceAll(caret, '')
    input.value = caret
    input.setSelectionRange(1, 1)
    if (deleting) {
      type('', -1)
      return
    }
    if (value === keys.switch) command('switch')
    else if (value === keys.next) command('next')
    else if (value === keys.block) command('block')
    else if (/^\p{L}\p{M}*$/u.test(value)) type(value, 1)
    else if (value) change((d) => paste(d, i, dir, value), true)
  }

  const [publishing, publishPDF] = useState(false)
  const [mode, setMode] = useState<Mode | 'themes' | 'inventory' | 'proof' | 'workshop'>()
  const [suggestion, suggest] = useState<Proposal>()
  function leave() {
    setMode(undefined)
    suggest(undefined)
    focus()
  }
  const appearance = useAppearance()
  const [keys, setKeys] = useState(readKeys)
  const [allCaps, setAllCaps] = useState(() => {
    try {
      return localStorage.getItem('allCaps') !== 'false'
    } catch {
      return true
    }
  })
  const showFill = (value: string) => (allCaps ? value.toUpperCase() : value)
  const [draftKeys, configure] = useState(keys)
  const binding = (key: string) => keyOptions[key as keyof typeof keyOptions]
  const hints = {
    ...shortcuts,
    entry: '⇧' + binding(wordKey(keys)),
    focusPane: t.focusKey,
    erase: t.backspace,
    block: binding(keys.block),
    switch: binding(keys.switch),
    next: binding(keys.next),
    previous: '⇧' + binding(keys.next),
  }
  const ws = useWorkspace(),
    p = ws.project,
    w = p.width,
    h = p.height
  const grid = useMemo(() => scan(p), [p]),
    fixed = useMemo(() => protectedAt(p), [p])
  const [cursor, setCursor] = useState(0),
    i = Math.min(cursor, p.cells.length - 1),
    cell = p.cells[i]
  const [direction, setDirection] = useState<Direction>('across')
  const cross = grid.crossing[i],
    dir =
      cross[direction] || (!cross.across && !cross.down) ? direction : cross.across ? 'across' : 'down'
  const slot = cross[dir]?.slot,
    e: Entry | undefined = slot === undefined ? undefined : p.entries[slot]
  const [stylePatch, setStylePatch] = useState<StylePatch>({})
  const [selection, select] = useState<number[]>([]),
    selected = selection.length ? selection : [i]
  const marked = useMemo(() => new Set(selection.length > 1 ? selection : []), [selection])
  const [solving, setSolving] = useState(false)
  const [view, setView] = useState<View>('editor'),
    editing = view === 'editor'
  const [layout, setLayout] = useState(readPane)
  const { open: pane, width: side, combined } = layout
  const showCombined = combined && pane && !mode
  const setPane = (open: boolean) => setLayout((prev) => ({ ...prev, open }))
  const setSide = (width: number) => setLayout((prev) => ({ ...prev, width: Math.round(width) }))
  useEffect(() => {
    try {
      localStorage.setItem('sidePane', JSON.stringify(layout))
    } catch {
      /* Keep the in-session preference. */
    }
  }, [layout])
  const [second, setSecond] = useState(false),
    [tab, setTab] = useState<'words' | 'clues'>('words')
  const [requestedZoom, setZoom] = useState(1),
    [fitSize, setFitSize] = useState(32)
  const zoom = Math.max(14 / fitSize, requestedZoom)
  const size = Math.max(14, Math.floor(fitSize * zoom))
  const [tool, setTool] = useState(false),
    [stroke, renderStroke] = useState<{ indices: number[]; block: boolean }>()
  // Pointer events can arrive before React paints the previous move.
  const currentStroke = useRef<typeof stroke>(undefined)
  function setStroke(value: typeof stroke) {
    currentStroke.current = value
    renderStroke(value)
  }
  const preview = new Set(stroke?.indices.flatMap((j) => partners(p, j)))
  const [menu, setMenu] = useState<Command>(),
    [dialog, setDialog] = useState<Command>()
  const [rows, setRows] = useState<Saved[]>([]),
    [preset, setPreset] = useState('15')
  const [initials, setInitials] = useState('')
  const accountOpen = dialog === 'account'
  const [returnOnline, setReturnOnline] = useState(false)
  const cloud = useOnline(ws.id, ws.revision, p, ws.status === 'saved', accountOpen)
  useEffect(() => {
    if (
      !import.meta.env.VITE_NEON_AUTH_URL ||
      accountOpen ||
      new URLSearchParams(location.search).has('neon_auth_session_verifier')
    )
      return
    let active = true
    user()
      .then(({ name }) => {
        if (!active) return
        const parts = name.trim().split(/\s+/)
        setInitials(
          [parts[0], parts.length > 1 ? parts.at(-1) : '']
            .map((word) => Array.from(word || '')[0])
            .join('')
            .toUpperCase(),
        )
      })
      .catch(() => {
        if (active) setInitials('')
      })
    return () => {
      active = false
    }
  }, [accountOpen])
  const [message, setMessage] = useState<Command>(),
    [conflict, setConflict] = useState<number>()
  const [pending, setPending] = useState<Project>()
  const [clip, setClip] = useState<{ source: Project; indices: number[] }>()
  const board = useRef<HTMLDivElement>(null),
    modal = useRef<HTMLDialogElement>(null),
    picker = useRef<HTMLInputElement>(null)
  const gestures = useGridTouch(board, zoom, size, setZoom, () => setStroke(undefined))
  const focusGrid = useRef(true),
    anchor = useRef(0)
  const additive = useRef<{ start: number; base: number[] } | null>(null)
  useEffect(() => {
    const end = () => {
      additive.current = null
    }
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    window.addEventListener('blur', end)
    return () => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('blur', end)
    }
  }, [])
  const loading = ws.status === 'loading'
  useEffect(() => {
    if (
      !loading &&
      import.meta.env.VITE_NEON_AUTH_URL &&
      new URLSearchParams(location.search).has('neon_auth_session_verifier')
    )
      setDialog('account')
  }, [loading])
  const entryName = (a: Entry) =>
    [p.cells[a.at[0]].label || grid.numbers.get(a.at[0]), t[a.dir]].join(' ')
  const pattern = (a: Entry) => showFill(a.answer.map(patternToken).join(''))
  const count = p.cells.filter((c) => c.block).length
  const openCount = p.cells.length - count
  const filledCount = p.cells.filter((c) => !c.block && c.token).length
  const issues = useMemo(
    () =>
      [
        ...Array.from(grid.short, (index) => ({ index, dir: undefined, reason: 'short' as const })),
        ...grid.areas
          .slice(1)
          .map((area) => ({ index: area[0], dir: undefined, reason: 'disconnected' as const })),
        ...p.entries
          .filter((a) => a.review)
          .map((a) => ({ index: a.at[0], dir: a.dir, reason: 'review' as const })),
      ].sort((a, b) => a.index - b.index),
    [grid, p],
  )
  const stats = [
    ['entries', t.entries, p.entries.length],
    ['blocks', t.blocks, count + ' (' + Math.round((100 * count) / p.cells.length) + '%)'],
    ['openCells', t.filled, (openCount ? Math.floor((100 * filledCount) / openCount) : 0) + '%'],
    ['checks', t.issues, issues.length],
  ] as const
  function focus() {
    if (typing.current && document.activeElement === typing.current) return
    focusGrid.current = true
    requestAnimationFrame(() => {
      if (!modal.current?.open && focusGrid.current && document.activeElement !== typing.current)
        board.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true })
    })
  }
  function close() {
    appearance.setPreview(undefined)
    setReturnOnline(false)
    setMenu(undefined)
    setDialog(undefined)
    setPending(undefined)
    focus()
  }
  function go(j: number, d: Direction = dir, extend = false) {
    if (j < 0 || j >= p.cells.length) return
    setCursor(j)
    setDirection(d)
    if (!extend) anchor.current = j
    select(extend ? rectangle(p, anchor.current, j) : [])
    setMessage(undefined)
    setConflict(undefined)
    focus()
  }
  function addCells(j: number, base: number[], group: number[]) {
    go(j)
    select([...new Set([...base, ...group])].sort((a, b) => a - b))
  }
  function startGroup(j: number, wholeWord: boolean) {
    if (wholeWord) {
      const crossing = grid.crossing[j]
      const hit = crossing[dir] ?? crossing.across ?? crossing.down
      if (hit) addCells(j, selected, p.entries[hit.slot].at)
      return
    }
    additive.current = { start: j, base: selected }
    if (selected.includes(j) && selected.length > 1) {
      const remaining = selected.filter((k) => k !== j)
      go(i === j ? remaining[remaining.length - 1] : i)
      select(remaining)
    } else addCells(j, selected, [j])
  }
  function reset() {
    setMode(undefined)
    suggest(undefined)
    setCursor(0)
    anchor.current = 0
    select([])
    setDirection('across')
    setView('editor')
    setZoom(1)
    setTool(false)
    close()
  }
  useLayoutEffect(() => {
    if (!board.current) return
    const box = board.current
    const measure = () => {
      const inset = parseFloat(getComputedStyle(box).paddingLeft) * 2 + 4
      revealCursor(box)
      setFitSize(
        Math.max(
          window.matchMedia('(max-width:750px),(any-pointer:coarse)').matches ? 14 : 18,
          Math.floor(Math.min((box.clientWidth - inset) / w, (box.clientHeight - inset) / h)),
        ),
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [w, h, loading, solving])
  useLayoutEffect(() => {
    if (loading) return
    const target = board.current?.querySelector<HTMLElement>('[tabindex="0"]')
    if (
      focusGrid.current &&
      !dialog &&
      !menu &&
      !publishing &&
      document.activeElement !== typing.current
    )
      target?.focus({ preventScroll: true })
    if (board.current) revealCursor(board.current)
  }, [i, dir, loading, size, dialog, menu, p, solving])
  useLayoutEffect(() => {
    // Keep the crossing visible in a long answer without moving the board.
    for (const mark of document.querySelectorAll<HTMLElement>('.pattern > mark')) {
      const line = mark.parentElement!
      if (line.scrollWidth > line.clientWidth)
        line.scrollLeft = mark.offsetLeft - (line.clientWidth - mark.offsetWidth) / 2
    }
  }, [i, p, pane, side, view, loading, allCaps])
  useLayoutEffect(() => {
    if (dialog) {
      modal.current?.showModal()
      modal.current
        ?.querySelector<HTMLElement>(
          dialog === 'theme' ? 'input:checked' : 'input:not([type=hidden]),textarea,select,button:enabled',
        )
        ?.focus({ preventScroll: true })
    } else if (modal.current?.open) {
      modal.current.close()
      if (focusGrid.current)
        board.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true })
    }
  }, [dialog])
  useEffect(() => {
    function outside(ev: Event) {
      if (!(ev.target as Element).closest('nav')) setMenu(undefined)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [])
  function commit(next: Project) {
    if (new Blob([JSON.stringify(next)]).size > limit) {
      close()
      setMessage('large')
      return
    }
    ws.commit(next)
    if (next.width !== w || next.height !== h) reset()
    else close()
  }
  function change(fn: Edit, confirm = false) {
    setMessage(undefined)
    setConflict(undefined)
    try {
      const next = edit(p, fn)
      if (JSON.stringify(next) === JSON.stringify(p)) {
        close()
        return true
      }
      if (confirm) {
        setPending(next)
        setDialog('apply')
      } else commit(next)
      return true
    } catch (error) {
      close()
      if (error instanceof Conflict) {
        setConflict(error.index)
        setMessage('conflict')
      } else setMessage('outside')
      return false
    }
  }
  function saveClue(a: Entry) {
    if (a.clue === draft.clue && a.marks === draft.marks && !a.review) return close()
    change((d) => {
      const x = d.entries.find((y) => y.id === a.id)!
      x.clue = draft.clue
      x.marks = draft.marks
      x.review = false
    })
  }
  function paint(indices: number[], state: boolean) {
    change(
      (d) => blocks(d, indices, state),
      state &&
        indices.some((j) =>
          partners(p, j).some(
            (k) => p.cells[k].token || p.entries.some((a) => a.clue && a.at.includes(k)),
          ),
        ),
    )
  }
  useLayoutEffect(() => {
    if (!stroke) return
    const done = () => {
      const final = currentStroke.current
      setStroke(undefined)
      if (final) paint(final.indices, final.block)
    }
    const cancel = () => setStroke(undefined)
    window.addEventListener('pointerup', done)
    window.addEventListener('pointercancel', cancel)
    return () => {
      window.removeEventListener('pointerup', done)
      window.removeEventListener('pointercancel', cancel)
    }
  })
  function advance(step: number) {
    if (!e) return
    for (let k = e.at.indexOf(i) + step; k >= 0 && k < e.at.length; k += step)
      if (!fixed.has(e.at[k])) {
        go(e.at[k])
        break
      }
  }
  function type(v: string, step: number) {
    if (cell.block) return
    if (fixed.has(i)) {
      setMessage('conflict')
      setConflict(i)
      return
    }
    if (
      change((d) => {
        d.cells[i].token = v
        d.cells[i].display = ''
      }) &&
      step
    )
      advance(step)
  }
  const cellMenu: Command[] = [
    'editClue',
    cell.locked ? 'unlock' : 'lock',
    e?.locked ? 'unlockEntry' : 'lockEntry',
    'rebus',
    'style',
    'clear',
    'reset',
  ]
  const menus: Partial<Record<Command, Command[]>> = {
    file: [
      'new',
      'open',
      'recent',
      'recovery',
      'details',
      'saveCopy',
      'download',
      'source',
      'patternSave',
      'patterns',
      'export',
      ...(import.meta.env.VITE_NEON_AUTH_URL ? ['account' as const, 'online' as const] : []),
    ],
    edit: [
      'undo',
      'redo',
      'cut',
      'copy',
      'copyText',
      'paste',
      'pasteText',
      'go',
      'cell',
      'rect',
      'entry',
      'area',
      'all',
      'move',
      'rotate',
      'flipX',
      'flipY',
      'clear',
      'reset',
      'erase',
    ],
    grid: [
      'tool',
      'block',
      'tools',
      ...cellMenu.slice(1, 5),
      p.pattern ? 'unlockPattern' : 'lockPattern',
      'symmetry',
      'resize',
      'insertRow',
      'removeRow',
      'insertCol',
      'removeCol',
      'checks',
      'blocks',
      'openCells',
    ],
    words: [
      ...modes,
      'themes',
      'inventory',
      'words',
      'next',
      'previous',
      'nextIncomplete',
      'nextGap',
      'nextProblem',
      'switch',
      'entries',
    ],
    clues: ['workshop', 'proof', 'clues', 'editClue', 'lost'],
    view: [
      'editor',
      'solve',
      'blank',
      'solution',
      'theme',
      'allCaps',
      'pane',
      'focusPane',
      'combined',
      'highlightMissing',
      'second',
      'zoomIn',
      'zoomOut',
      'fit',
      'keys',
      'exit',
    ],
    export: ['exportProject', 'puz', 'xml', 'pdf'],
  }
  const readOnly: Command[] = [
    'account',
    'online',
    'new',
    'open',
    'recent',
    'recovery',
    'saveCopy',
    'download',
    'exportProject',
    'patterns',
    'export',
    'puz',
    'pdf',
    'xml',
    'source',
    'checks',
    'blocks',
    'openCells',
    'nextIncomplete',
    'nextGap',
    'nextProblem',
    'entries',
    'words',
    'clues',
    'next',
    'previous',
    'switch',
    ...menus.view!,
  ]
  function disabled(k: Command) {
    return (
      (!editing && !readOnly.includes(k)) ||
      ((k === 'editClue' || k === 'lockEntry' || k === 'entry') && !e) ||
      (k === 'style' && selected.every((j) => p.cells[j].block)) ||
      (k === 'rebus' && cell.block) ||
      (k === 'undo' && !ws.canUndo) ||
      (k === 'redo' && !ws.canRedo) ||
      (k === 'paste' && !clip)
    )
  }
  function command(k: Command) {
    if (disabled(k)) return
    if (
      k === 'proof' ||
      k === 'workshop' ||
      k === 'themes' ||
      k === 'inventory' ||
      modes.some((m) => m === k)
    ) {
      close()
      setPane(true)
      suggest(undefined)
      setMode(k as Mode | 'themes' | 'inventory' | 'proof' | 'workshop')
      focusGrid.current = false
      return
    }
    if (['words', 'clues', 'combined', 'second', 'blank', 'solution', 'pane', 'new', 'open'].includes(k)) {
      setMode(undefined)
      suggest(undefined)
    }
    close()
    setMessage(undefined)
    setConflict(undefined)
    switch (k) {
      case 'editClue':
        setDraft(e!)
        setDialog(k)
        break
      case 'online':
        ws.ensureSaved()
        setDialog(k)
        break
      case 'undo':
      case 'redo':
        ws.travel(k === 'undo')
        select([])
        anchor.current = 0
        break
      case 'keys':
        configure(keys)
        setDialog(k)
        break
      case 'exit':
        focusGrid.current = false
        document.querySelector<HTMLButtonElement>('nav>div>button')?.focus()
        break
      case 'open':
        picker.current?.click()
        break
      case 'pdf':
        publishPDF(true)
        break
      case 'source':
        savedRows()
          .then((rows) => {
            const file = rows.find((r) => r.id === ws.id)?.source
            if (file) saveFile(new Blob([file.bytes]), file.name)
            else setMessage('noSource')
          })
          .catch(() => setMessage('failed'))
        break
      case 'exportProject': {
        const exported = {
          ...p,
          cells: p.cells.map((c) => ({
            ...c,
            token: c.token.toUpperCase(),
            display: c.display.toUpperCase(),
          })),
          entries: p.entries.map((e) => ({ ...e, answer: e.answer.map((token) => token.toUpperCase()) })),
        }
        if (new Blob([JSON.stringify(exported)]).size > limit) setMessage('large')
        else download(exported)
        break
      }
      case 'download':
      case 'export':
        download(p)
        break
      case 'patterns':
      case 'recent':
      case 'recovery':
        savedRows()
          .then((data) => {
            setRows(data)
            setDialog(k)
          })
          .catch(() => setMessage('failed'))
        break
      case 'solve':
        setSolving(true)
        break
      case 'editor':
      case 'blank':
      case 'solution':
        setView(k)
        setTool(false)
        break
      case 'focusPane':
        focusGrid.current = false
        setPane(true)
        requestAnimationFrame(() =>
          document.querySelector<HTMLInputElement>('aside>.lists>.list:not([hidden]) input')?.focus(),
        )
        break
      case 'allCaps':
        setAllCaps(!allCaps)
        try {
          localStorage.setItem('allCaps', String(!allCaps))
        } catch {
          // The preference still works for this session.
        }
        break
      case 'pane':
        setPane(!pane)
        break
      case 'highlightMissing':
        setLayout((prev) => ({ ...prev, highlightMissing: !prev.highlightMissing }))
        break
      case 'combined':
        setLayout({ ...layout, open: true, combined: !showCombined })
        break
      case 'second':
        setSecond(combined || !second)
        setLayout({ ...layout, open: true, combined: false })
        break
      case 'zoomIn':
        setZoom(Math.min(5, zoom * 1.2))
        break
      case 'zoomOut':
        setZoom(Math.max(0.5, zoom / 1.2))
        break
      case 'fit':
        setZoom(1)
        break
      case 'words':
      case 'clues':
        setTab(k)
        setLayout({ ...layout, open: true, combined: false })
        break
      case 'cell':
        go(i)
        break
      case 'entry':
        anchor.current = i
        select(e!.at)
        break
      case 'area':
        select(grid.areas.find((a) => a.includes(i)) ?? [i])
        break
      case 'all':
        select(p.cells.map((_, j) => j))
        break
      case 'nextIncomplete': {
        const next = nextIncomplete(p, slot)
        if (next) go(next.index, next.dir)
        else setMessage('noIncomplete')
        break
      }
      case 'nextGap': {
        const next = nextGap(p, i)
        if (next !== undefined) go(next)
        else setMessage('noGap')
        break
      }
      case 'nextProblem': {
        const next = issues.find((item) => item.index > i) ?? issues[0]
        if (next) {
          go(next.index, next.dir)
          setMessage(next.reason)
        } else setMessage('noProblem')
        break
      }
      case 'next':
      case 'previous': {
        const forward = k === 'next'
        const same = p.entries.filter((a) => a.dir === dir)
        const other = p.entries.filter((a) => a.dir !== dir)
        const index = e ? same.indexOf(e) : forward ? -1 : same.length
        const edge = forward ? 0 : -1
        const next = same[index + (forward ? 1 : -1)] ?? other.at(edge) ?? same.at(edge)
        if (next) go(next.at[0], next.dir)
        break
      }
      case 'switch':
        go(i, dir === 'across' ? 'down' : 'across')
        break
      case 'tool':
        setTool(!tool)
        break
      case 'block':
        paint(selected, !cell.block)
        break
      case 'lock':
      case 'unlock':
        change((d) => {
          for (const j of selected) d.cells[j].locked = k === 'lock'
        })
        break
      case 'lockEntry':
      case 'unlockEntry':
        change((d) => {
          d.entries[slot!].locked = k === 'lockEntry'
        })
        break
      case 'lockPattern':
      case 'unlockPattern':
        change((d) => {
          d.pattern = k === 'lockPattern'
        })
        break
      case 'erase':
        type('', -1)
        break
      case 'copyText':
        setDialog(k)
        break
      case 'copy':
      case 'cut':
        setClip({ source: p, indices: selected })
        if (k === 'cut')
          change((d) => {
            for (const j of selected) d.cells[j] = { ...empty(), locked: d.cells[j].locked }
          }, true)
        break
      case 'clear':
        change((d) => {
          for (const j of selected) d.cells[j].token = d.cells[j].display = ''
        }, selected.length > 1)
        break
      case 'style':
        setStylePatch({})
        setDialog(k)
        break
      case 'reset':
        change((d) => {
          for (const j of selected) {
            const c = d.cells[j]
            delete c.ink
            delete c.numberInk
            delete c.outline
            Object.assign(c, { circle: false, shade: '', label: '' })
          }
        }, true)
        break
      case 'paste':
        change((d) => region(d, clip!.indices, 'copy', i, clip!.source), true)
        break
      case 'flipX':
      case 'flipY':
      case 'rotate': {
        const start = Math.min(...selected.map((j) => j % w)) + Math.floor(Math.min(...selected) / w) * w
        change((d) => region(d, selected, k, start), true)
        break
      }
      case 'insertRow':
      case 'removeRow': {
        const dy = k === 'insertRow' ? 1 : -1
        change((d) => reshape(d, w, h + dy, 0, dy, Math.floor(i / w)), true)
        break
      }
      case 'insertCol':
      case 'removeCol': {
        const dx = k === 'insertCol' ? 1 : -1
        change((d) => reshape(d, w + dx, h, dx, 0, undefined, i % w), true)
        break
      }
      default:
        setPreset('15')
        setDialog(k)
    }
  }
  function keyDown(ev: KeyboardEvent) {
    if (ev.altKey || ev.nativeEvent.isComposing) return
    const key = ev.key,
      mod = ev.ctrlKey || ev.metaKey
    if (mod) {
      const letter = key.toLowerCase()
      if (letter === 'z' && editing) command(ev.shiftKey ? 'redo' : 'undo')
      else if (letter === 'l' && ev.shiftKey) command(e?.locked ? 'unlockEntry' : 'lockEntry')
      else if (letter === 'l') command(selected.every((j) => p.cells[j].locked) ? 'unlock' : 'lock')
      else if (letter === 'a' && !ev.shiftKey) command('all')
      else return
    } else if (key === 'F6') command('focusPane')
    else if (key === 'Escape') {
      if (stroke) setStroke(undefined)
      else command('exit')
    } else if (editing && ev.shiftKey && key === wordKey(keys)) {
      command('entry')
    } else if (
      key === keys.next ||
      (ev.shiftKey &&
        ({ Period: '.', Slash: '/', Semicolon: ';' } as Record<string, string>)[ev.code] === keys.next)
    )
      command(ev.shiftKey ? 'previous' : 'next')
    else if (key === keys.switch) command('switch')
    else if (key === keys.block) command('block')
    else if (key === 'ContextMenu' || (key === 'F10' && ev.shiftKey)) command('tools')
    else if (key.startsWith('Arrow')) {
      const offset =
        key === 'ArrowLeft'
          ? i % w
            ? -1
            : 0
          : key === 'ArrowRight'
            ? (i + 1) % w
              ? 1
              : 0
            : key === 'ArrowUp'
              ? -w
              : w
      go(
        i + offset,
        keys.block === ' ' && keys.switch === 'Tab' && !ev.shiftKey
          ? key === 'ArrowDown'
            ? 'down'
            : key === 'ArrowRight'
              ? 'across'
              : dir
          : dir,
        ev.shiftKey,
      )
    } else if (!editing) return
    else if (key === 'Delete') command('clear')
    else if (key === 'Backspace') type('', -1)
    else if (/^\p{L}$/u.test(key)) type(key, 1)
    else return
    ev.preventDefault()
  }

  function openProject(next: Project, row?: Saved, source?: File, localId?: string) {
    if (new Blob([JSON.stringify(next)]).size > limit) {
      close()
      setMessage('large')
      return
    }
    if (ws.dirty && dialog !== 'saveCopy' && !window.confirm(t.warning)) return
    ws.open(next, row, false, source, localId)
    reset()
    setMessage(undefined)
    setConflict(undefined)
  }
  async function importProject(file: File) {
    try {
      const result = await readFile(file)
      if (result.warnings.length && !window.confirm([t.original, ...result.warnings].join('\n'))) return
      openProject(result.project, undefined, file)
    } catch {
      setMessage('invalid')
      focus()
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const value = (k: string) => formText(data, k)
    const width = Number(value('width')),
      height = Number(value('height'))
    const dest = (Number(value('row')) - 1) * w + Number(value('col')) - 1
    const title = value('title')
    switch (dialog) {
      case 'theme':
        appearance.save()
        close()
        break
      case 'puz':
      case 'xml':
        try {
          publish(p, dialog === 'puz')
          close()
        } catch {
          close()
          setMessage('unavailable')
        }
        break
      case 'keys':
        if (new Set(Object.values(draftKeys)).size !== 3) return
        setKeys(draftKeys)
        try {
          localStorage.setItem('bindings', JSON.stringify(draftKeys))
        } catch {
          setMessage('unsaved')
        }
        close()
        break
      case 'apply':
        commit(pending!)
        break
      case 'new':
        openProject(preset === 'custom' ? create(width, height, title) : create(+preset, +preset, title))
        break
      case 'saveCopy':
        openProject({ ...p, title })
        break
      case 'patternSave': {
        const pattern = edit(create(w, h, title), (d) => {
          d.symmetry = p.symmetry
          d.cells.forEach((c, j) => (c.block = p.cells[j].block))
        })
        if (new Blob([JSON.stringify(pattern)]).size > limit) {
          close()
          setMessage('large')
          break
        }
        save(crypto.randomUUID(), 0, pattern, true).then(
          () => setMessage('stored'),
          () => setMessage('failed'),
        )
        close()
        break
      }
      case 'details':
        change((d) => {
          Object.assign(d, {
            title,
            author: value('author'),
            notes: value('notes'),
            copyright: value('copyright'),
          })
        })
        break
      case 'editClue':
        saveClue(e!)
        break
      case 'rebus':
        change((d) => {
          d.cells[i].token = value('token')
          d.cells[i].display = value('display')
        })
        break
      case 'style':
        change((d) => {
          for (const j of selected) applyStyle(d.cells[j], stylePatch)
        }, selected.length > 1)
        break
      case 'symmetry':
        change((d) => {
          d.symmetry = value('symmetry') as Symmetry
        })
        break
      case 'go':
        go(dest)
        close()
        break
      case 'rect':
        select(rectangle(p, i, dest))
        anchor.current = i
        close()
        break
      case 'move':
        change((d) => region(d, selected, 'move', dest), true)
        break
      case 'resize': {
        const a = value('anchor')
        if (width !== height && ['diagonal', 'quarter'].includes(p.symmetry)) {
          close()
          setMessage('sizeError')
          break
        }
        const dx = width - w,
          dy = height - h
        change(
          (d) =>
            reshape(
              d,
              width,
              height,
              a === 'center' ? Math.floor(dx / 2) : a.endsWith('Right') ? dx : 0,
              a === 'center' ? Math.floor(dy / 2) : a.startsWith('bottom') ? dy : 0,
            ),
          true,
        )
        break
      }
      case 'pasteText':
        change((d) => paste(d, i, dir, value('text')), true)
        break
      default:
        close()
    }
  }
  function toolbar(
    k: 'undo' | 'redo' | 'tool' | 'lock' | 'unlock' | 'editClue' | 'style' | 'pane' | 'zoomIn' | 'zoomOut',
  ) {
    const label = k === 'tool' || k === 'lock' || k === 'unlock' || k === 'editClue'
    return (
      <button
        data-command={k}
        title={t[k]}
        aria-label={t[k]}
        aria-pressed={k === 'tool' ? tool : k === 'pane' ? pane : undefined}
        disabled={
          disabled(k) ||
          (k === 'zoomIn' && zoom >= 5) ||
          (k === 'zoomOut' && (zoom <= 0.5 || size <= 14))
        }
        onClick={() => command(k)}
      >
        <Icon name={k} />
        {label && t[k]}
      </button>
    )
  }
  function commandButton(k: Command, label = t[k]) {
    const toggles: Partial<Record<Command, boolean>> = {
      tool,
      allCaps,
      combined: showCombined,
      highlightMissing: layout.highlightMissing,
      pane,
      second: second && !combined,
    }
    const pressed = toggles[k] ?? (k === view || (!combined && k === tab) ? true : undefined)
    return (
      <button
        type="button"
        key={k}
        data-command={k}
        disabled={disabled(k)}
        aria-pressed={pressed}
        title={k === 'combined' ? t.combined : undefined}
        onClick={() => command(k)}
      >
        {label}
        {k === 'theme' && <kbd>{t[appearance.current]}</kbd>}
        {hints[k] && <kbd>{hints[k]}</kbd>}
      </button>
    )
  }
  function numberField(k: 'width' | 'height' | 'row' | 'col', initial: number, max = 51) {
    return (
      <label>
        {t[k]}
        <input name={k} type="number" required min={1} max={max} defaultValue={initial} />
      </label>
    )
  }
  function field(k: 'title' | 'author' | 'copyright' | 'token' | 'display' | 'label', v = '') {
    return (
      <label>
        {t[k]}
        <input name={k} defaultValue={v} />
      </label>
    )
  }
  function listButton(j: number, d: Direction = dir, description?: string) {
    return (
      <button
        type="button"
        key={j}
        onClick={() => {
          close()
          go(j, d)
        }}
      >
        {description || coord(j, w)}
      </button>
    )
  }
  function contents(k: Command) {
    if (k === 'puz' || k === 'xml') {
      const { blocked, omitted } = losses(p, k === 'puz')
      return (
        <>
          {blocked.length > 0 && <strong>{t.unavailable}</strong>}
          {blocked.map((s, i) => (
            <div key={i}>{s}</div>
          ))}
          {omitted.length > 0 && <strong>{t.lostData}</strong>}
          {omitted.map((s, i) => (
            <div key={i}>{s}</div>
          ))}
          {commandButton('download')}
        </>
      )
    }
    switch (k) {
      case 'theme':
        return <Appearance {...appearance} />
      case 'copyText':
        return (
          <textarea
            aria-label={t.copyText}
            readOnly
            onFocus={(ev) => ev.target.select()}
            value={copyText(p, selected)}
          />
        )
      case 'keys':
        return (
          <>
            <div>
              <button type="button" onClick={() => configure(standard)}>
                {t.standard}
              </button>
              <button type="button" onClick={() => configure(compiler)}>
                {t.compiler}
              </button>
            </div>
            {(['block', 'switch', 'next'] as const).map((action) => (
              <label key={action}>
                {t[action]}
                <select
                  value={draftKeys[action]}
                  onChange={(ev) => configure({ ...draftKeys, [action]: ev.target.value })}
                >
                  {Object.entries(keyOptions).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <div>
              {t.selectWord} <kbd>{'⇧' + binding(wordKey(draftKeys))}</kbd>
            </div>
            <div>{t.selectGroups}</div>
            <div>{t.addWord}</div>
            {new Set(Object.values(draftKeys)).size !== 3 && <span role="alert">{t.duplicate}</span>}
          </>
        )
      case 'new':
      case 'resize':
        return (
          <>
            {k === 'new' ? (
              <>
                {field('title')}
                <label>
                  {t.size}
                  <select value={preset} onChange={(ev) => setPreset(ev.target.value)}>
                    {sizes.map((s) => (
                      <option key={s} value={s}>
                        {s === 'custom' ? t.custom : s + ' × ' + s}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <label>
                {t.anchor}
                <select name="anchor">
                  {(['topLeft', 'topRight', 'center', 'bottomLeft', 'bottomRight'] as const).map((a) => (
                    <option key={a} value={a}>
                      {t[a]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {(k === 'resize' || preset === 'custom') && (
              <>
                {numberField('width', w)}
                {numberField('height', h)}
              </>
            )}
          </>
        )
      case 'details':
        return (
          <>
            {field('title', p.title)}
            {field('author', p.author)}
            {field('copyright', p.copyright)}
            <label>
              {t.notes}
              <textarea name="notes" defaultValue={p.notes} />
            </label>
          </>
        )
      case 'patternSave':
      case 'saveCopy':
        return field('title', p.title)
      case 'recent':
      case 'patterns':
      case 'recovery': {
        const options =
          k === 'recovery'
            ? rows
                .find((r) => r.id === ws.id)
                ?.history.map((project, index) => (
                  <button
                    type="button"
                    key={index}
                    onClick={() => {
                      close()
                      commit(project)
                    }}
                  >
                    {index + 1} · {name(project)} ·{' '}
                    {project.cells
                      .map((c) => showFill(c.token))
                      .join('')
                      .slice(0, 30)}
                  </button>
                ))
            : rows
                .filter((row) => row.pattern === (k === 'patterns'))
                .map((row) => (
                  <button
                    type="button"
                    key={row.id}
                    onClick={() => openProject(row.project, row.pattern ? undefined : row)}
                  >
                    {name(row.project)} · {row.project.width} × {row.project.height} ·{' '}
                    {new Date(row.time).toLocaleString()}
                  </button>
                ))
        return options?.length ? options : t.noItems
      }
      case 'symmetry':
        return (
          <label>
            {t.symmetry}
            <select name="symmetry" defaultValue={p.symmetry}>
              {symmetries.map((s) => (
                <option key={s} value={s} disabled={w !== h && (s === 'quarter' || s === 'diagonal')}>
                  {t[s]}
                </option>
              ))}
            </select>
          </label>
        )
      case 'go':
      case 'rect':
      case 'move':
        return (
          <>
            {numberField('row', Math.floor(i / w) + 1, h)}
            {numberField('col', (i % w) + 1, w)}
          </>
        )
      case 'editClue':
        return (
          <>
            <strong>{entryName(e!)}</strong>
            <ClueEditor draft={draft} update={setDraft} label={entryName(e!)} />
          </>
        )
      case 'pasteText':
        return (
          <label>
            {t.token}
            <textarea name="text" required />
          </label>
        )
      case 'tools':
        return (['find', 'entry', ...cellMenu] as Command[]).map((k) => commandButton(k))
      case 'style': {
        const open = selected.filter((j) => !p.cells[j].block)
        const sample = open.includes(i) ? i : open[0]
        return (
          <CellStyle
            cells={open.map((j) => p.cells[j])}
            cell={p.cells[sample]}
            number={grid.numbers.get(sample)}
            patch={stylePatch}
            update={setStylePatch}
          />
        )
      }
      case 'rebus':
        return (
          <>
            {field('token', cell.token)}
            {field('display', cell.display)}
          </>
        )
      case 'lost':
        return p.lost.length
          ? p.lost.map((a, index) => (
              <section key={a.id}>
                {showFill(a.answer.join(''))} · {a.clue}
                <button
                  type="button"
                  disabled={!e}
                  onClick={() =>
                    change((d) => {
                      const old = d.lost[index],
                        target = d.entries[slot!]
                      if (target.clue || target.refs.length || target.editorial)
                        d.lost.push({ ...target, id: d.next++, locked: false })
                      Object.assign(target, {
                        clue: old.clue,
                        editorial: old.editorial,
                        marks: old.marks,
                        refs: old.refs,
                        review: true,
                      })
                    }, true)
                  }
                >
                  {t.recover}
                </button>
              </section>
            ))
          : t.noItems
      case 'apply':
        return (
          pending && (
            <>
              <p>
                {t.changed} ·{' '}
                {pending.cells.filter((c, j) => JSON.stringify(c) !== JSON.stringify(p.cells[j])).length}
              </p>
              <p>
                {t.removed} · {Math.max(0, p.cells.length - pending.cells.length)}
              </p>
              <p>
                {t.lost} · {Math.max(0, pending.lost.length - p.lost.length)}
              </p>
            </>
          )
        )
      case 'blocks':
        return count ? p.cells.map((c, j) => (c.block ? listButton(j) : null)) : t.noItems
      case 'openCells':
        return (
          <>
            <strong>
              {t.filled} · {filledCount} / {openCount}
            </strong>
            <strong>
              {t.unfilled} · {openCount - filledCount}
            </strong>
            {p.cells.map((c, j) => (!c.block && !c.token ? listButton(j) : null))}
            {filledCount > 0 && (
              <strong>
                {t.filled} · {filledCount}
              </strong>
            )}
            {p.cells.map((c, j) => (!c.block && c.token ? listButton(j) : null))}
          </>
        )
      case 'entries':
        return p.entries.map((a) => (
          <div key={a.id}>{listButton(a.at[0], a.dir, entryName(a) + ' · ' + pattern(a))}</div>
        ))
      case 'checks':
        return (
          <>
            <strong>
              {t.isolated} · {grid.areas.filter((a) => a.length === 1).length}
            </strong>
            {grid.areas.filter((a) => a.length === 1).map((a) => listButton(a[0]))}
            <strong>
              {t.areas} · {grid.areas.length}
            </strong>
            {grid.areas.map((a) => listButton(a[0]))}
            <strong>
              {t.short} · {grid.short.size}
            </strong>
            {Array.from(grid.short, (j) => listButton(j))}
            {p.entries
              .filter((a) => a.review)
              .map((a) => (
                <div key={a.id}>{listButton(a.at[0], a.dir, entryName(a) + ' · ' + t.review)}</div>
              ))}
          </>
        )
    }
  }
  const dismiss =
    (dialog === 'puz' && losses(p, true).blocked.length > 0) ||
    (dialog &&
      [
        'recent',
        'patterns',
        'recovery',
        'tools',
        'lost',
        'checks',
        'entries',
        'blocks',
        'openCells',
      ].includes(dialog))
  const [filters, setFilters] = useState({ words: '', clues: '', combined: '' })
  const activeRow = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (showCombined && (!filters.combined || clueEdit || focusGrid.current))
      activeRow.current?.scrollIntoView({ block: 'nearest' })
  }, [showCombined, e?.id, clueEdit, filters.combined, loading])
  function clueButton(a: Entry) {
    return editing && clueEdit === a.id ? (
      <ClueEditor
        label={[t.editClue, entryName(a)].join(' ')}
        draft={draft}
        update={setDraft}
        finish={(save) => {
          setClueEdit(undefined)
          if (save) saveClue(a)
          focus()
        }}
      />
    ) : (
      <button
        className="cross-clue"
        aria-label={[t.editClue, entryName(a), a.clue].join(' ')}
        disabled={!editing}
        onClick={() => {
          if (!a.at.includes(i)) go(a.at[0], a.dir)
          else setDirection(a.dir)
          focusGrid.current = false
          setDraft(a)
          setClueEdit(a.id)
        }}
      >
        {a.review && <small>{t.review} · </small>}
        {a.clue ? (
          <span className={editing && a.editorial?.privateMark ? 'highlight' : ''}>
            <Rich entry={a} /> {references(p, a, entryName)}
          </span>
        ) : (
          t.editClue
        )}
      </button>
    )
  }
  function entries(k: 'words' | 'clues' | 'combined') {
    const paired = k === 'combined'
    const query = filters[k].trim().toLowerCase()
    const address = query.match(/^(\d+)\s*(a|across|d|down)$/)
    const target = address && [address[1], address[2][0] === 'a' ? t.across : t.down].join(' ')
    const matches: { entry: Entry; name: string; value: string }[] = []
    const ordered = paired
      ? [...p.entries.filter((a) => a.dir === 'across'), ...p.entries.filter((a) => a.dir === 'down')]
      : p.entries
    for (const entry of ordered) {
      const name = entryName(entry)
      const value = k === 'clues' ? entry.clue : paired && view === 'blank' ? '' : pattern(entry)
      if (name === target) matches.unshift({ entry, name, value })
      else if (
        !query ||
        value.toLowerCase().includes(query) ||
        (paired && entry.clue.toLowerCase().includes(query))
      ) {
        matches.push({ entry, name, value })
      }
    }
    return (
      <section className="list" data-list={k} hidden={!paired && tab !== k && !second} key={k}>
        <div className="entry-filter">
          <Icon name="filter" />
          <input
            aria-label={t.filter + ' ' + t[k]}
            placeholder={paired ? t.filter : t.filter + ' ' + t[k]}
            value={filters[k]}
            onChange={(ev) => setFilters({ ...filters, [k]: ev.target.value })}
            onKeyDown={(ev) => {
              if (ev.key !== 'Enter' || ev.nativeEvent.isComposing || !query) return
              ev.preventDefault()
              const first = matches[0]?.entry
              if (first) go(first.at[0], first.dir)
            }}
          />
          <small aria-live="polite">
            {query && (matches.length ? t.matches + ' · ' + matches.length : t.noMatches)}
          </small>
          {filters[k] && (
            <button
              aria-label={t.clearFilter}
              title={t.clearFilter}
              onClick={(ev) => {
                ev.currentTarget.parentElement?.querySelector('input')?.focus()
                setFilters({ ...filters, [k]: '' })
              }}
            >
              <Icon name="clearFilter" />
            </button>
          )}
        </div>
        <div className={paired ? 'paired-results' : 'entry-results'}>
          {matches.map(({ entry: a, name, value }) => paired ? (
            <div
              key={a.id}
              className="word-clue"
              data-missing-clue={!a.clue || undefined}
              ref={a === e ? activeRow : undefined}
            >
              <button className="word-line" aria-current={a === e} onClick={() => go(a.at[0], a.dir)}>
                <strong>{name}</strong>
                <span>{value}</span>
              </button>
              {clueButton(a)}
            </div>
          ) : (
            <button
              key={a.id}
              data-missing-clue={!a.clue || undefined}
              aria-current={a === e}
              onClick={() => go(a.at[0], a.dir)}
            >
              <small>{name}</small>
              <span>{k === 'clues' ? <Rich entry={a} /> : view === 'blank' ? '' : value}</span>
            </button>
          ))}
        </div>
      </section>
    )
  }
  if (loading) return <main>{t.loading}</main>
  if (solving) return (
    <Solver puzzle={p} progressId={ws.id + ':' + ws.revision}
      close={() => {
        setSolving(false)
        focus()
      }} />
  )
  return (
    <main
      className={writing ? 'writing' : undefined}
      onFocusCapture={(ev) => {
        if (ev.target.matches('input,textarea,select')) focusGrid.current = false
      }}
      onDragOver={(ev) => ev.preventDefault()}
      onDrop={(ev) => {
        ev.preventDefault()
        const file = ev.dataTransfer.files[0]
        if (file && !dialog) void importProject(file)
      }}
      onKeyDown={(ev) => {
        if (ev.key === 'Escape' && !dialog && menu) {
          ev.preventDefault()
          close()
        }
      }}
    >
      <nav>
        {Object.entries(menus).map(([key, commands]) => {
          const k = key as Command
          return (
            <div key={k}>
              <button
                aria-expanded={menu === k}
                onClick={() => {
                  focusGrid.current = false
                  setMenu(menu === k ? undefined : k)
                }}
                onKeyDown={(ev) => {
                  if (ev.key === 'ArrowDown') {
                    setMenu(k)
                    const item = ev.currentTarget
                    requestAnimationFrame(() =>
                      item.nextElementSibling?.querySelector('button')?.focus(),
                    )
                  }
                }}
              >
                {t[k]}
              </button>
              {menu === k && (
                <section
                  className="menu"
                  onKeyDown={(ev) => {
                    if (['ArrowUp', 'ArrowDown'].includes(ev.key)) {
                      ev.preventDefault()
                      const buttons = Array.from(
                        ev.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'),
                      )
                      buttons[
                        (buttons.indexOf(ev.target as HTMLButtonElement) +
                          (ev.key === 'ArrowUp' ? -1 : 1) +
                          buttons.length) %
                          buttons.length
                      ]?.focus()
                    }
                  }}
                >
                  {commands.map((c) => commandButton(c))}
                </section>
              )}
            </div>
          )
        })}
        <strong>{name(p)}</strong>
        {import.meta.env.VITE_NEON_AUTH_URL ? (
          <span className="save-controls">
            {!cloud.status && <span role="status">{t[ws.status]}</span>}
            <button
              className="cloud-link"
              title={cloud.error || t.manageOnline}
              aria-haspopup="dialog"
              onClick={() => command('online')}
            >
              <Icon name={cloud.status ? 'online' : 'upload'} />
              {cloud.status ? (
                <span role="status">
                  {ws.status !== 'saved' ? t[ws.status] : cloud.error ? t.onlineError : cloud.status}
                </span>
              ) : t.saveOnline}
            </button>
          </span>
        ) : (
          <span role="status">{t[ws.status]}</span>
        )}
        {import.meta.env.VITE_NEON_AUTH_URL && (
          <button
            className="account-link"
            aria-label={t.manageAccount}
            title={t.account}
            onClick={() => command('account')}
          >
            {initials || <Icon name="account" />}
          </button>
        )}
      </nav>
      <header
        onPointerDown={(ev) => {
          if (writing) ev.preventDefault()
        }}
      >
        {editing && (
          <button
            className="keyboard-toggle"
            disabled={!writing && (tool || cell.block)}
            onPointerDown={(ev) => ev.preventDefault()}
            onClick={() => (writing ? finishTyping() : startTyping())}
          >
            {writing ? t.done : t.keyboard}
          </button>
        )}
        {writing && (
          <button
            className="typing-dir"
            aria-label={t.switch}
            onPointerDown={(ev) => ev.preventDefault()}
            onClick={() => command('switch')}
          >
            {t[dir]}
          </button>
        )}
        {toolbar('undo')}
        {toolbar('redo')}
        <b />
        {toolbar('tool')}
        {toolbar(cell.locked ? 'unlock' : 'lock')}
        {toolbar('style')}
        {toolbar('editClue')}
        <b />
        <div className="grid-zoom">
          {toolbar('zoomOut')}
          <button title={t.fit} aria-label={t.fit} onClick={() => command('fit')}>
            {t.fitShort}
          </button>
          {toolbar('zoomIn')}
        </div>
        <b />
        {toolbar('pane')}
        <span>
          {p.pattern && t.lockedPattern} {t[p.symmetry]}
        </span>
      </header>
      <div className="work">
        {editing && (
          <input
            className="grid-input"
            ref={typing}
            tabIndex={-1}
            aria-label={[
              t.gridInput,
              coord(i, w),
              e ? entryName(e) : t[dir],
              showFill(cell.token) || t.empty,
              fixed.has(i) ? t.locked : '',
            ].join(' ')}
            defaultValue={caret}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize={allCaps ? 'characters' : 'none'}
            spellCheck={false}
            enterKeyHint="done"
            onFocus={() => {
              focusGrid.current = false
              setWriting(true)
            }}
            onBlur={() => setWriting(false)}
            onKeyDown={(ev) => {
              if (ev.nativeEvent.isComposing) return
              if (ev.key === 'Enter' || ev.key === 'Escape') {
                ev.preventDefault()
                finishTyping()
              } else if (ev.ctrlKey || ev.metaKey || ev.key.startsWith('Arrow') || ev.key === 'Tab')
                keyDown(ev)
            }}
            onInput={(ev) => {
              const event = ev.nativeEvent as InputEvent
              if (!event.isComposing)
                mobileText(
                  ev.currentTarget,
                  event.inputType?.startsWith('delete') || ev.currentTarget.value === '',
                )
            }}
            onCompositionEnd={(ev) => {
              if (ev.currentTarget.value !== caret) mobileText(ev.currentTarget)
            }}
            onPaste={(ev) => {
              ev.preventDefault()
              const text = ev.clipboardData.getData('text/plain')
              if (text && text.length <= limit) change((d) => paste(d, i, dir, text), true)
              else if (text) setMessage('large')
            }}
          />
        )}
        <div
          className="board"
          ref={board}
          onPointerDown={(ev) => {
            if (ev.pointerType !== 'touch') focusGrid.current = true
          }}
          onPointerMove={(ev) => {
            const stroke = currentStroke.current
            if (ev.pointerType !== 'touch' || !stroke) return
            const el = document
              .elementFromPoint(ev.clientX, ev.clientY)
              ?.closest<HTMLElement>('[data-index]')
            if (el && ev.currentTarget.contains(el)) {
              const j = Number(el.dataset.index)
              if (!stroke.indices.includes(j)) setStroke({ ...stroke, indices: [...stroke.indices, j] })
            }
          }}
        >
          <div
            {...gestures}
            role="grid"
            className={tool ? 'painting' : undefined}
            aria-label={t.grid}
            aria-multiselectable={editing}
            aria-rowcount={h}
            aria-colcount={w}
            style={{ width: w * size, fontSize: size, ['--print' as string]: 90 / w + 'vw' }}
            onKeyDown={keyDown}
            onCopy={(ev) => {
              ev.preventDefault()
              ev.clipboardData.setData('text/plain', copyText(p, selected))
              command('copy')
            }}
            onCut={(ev) => {
              if (!editing) return
              ev.preventDefault()
              ev.clipboardData.setData('text/plain', copyText(p, selected))
              command('cut')
            }}
            onPaste={(ev) => {
              if (!editing) return
              ev.preventDefault()
              const text = ev.clipboardData.getData('text/plain')
              if (clip && text.replaceAll('\r', '') === copyText(clip.source, clip.indices))
                command('paste')
              else if (text.length > limit) setMessage('large')
              else if (text) change((d) => paste(d, i, dir, text), true)
              else if (clip) command('paste')
            }}
          >
            {Array.from({ length: h }, (_, y) => (
              <div role="row" key={y}>
                {p.cells.slice(y * w, (y + 1) * w).map((c, x) => {
                  const j = y * w + x,
                    active = i === j,
                    locked = fixed.has(j),
                    number = c.label || grid.numbers.get(j),
                    original = showFill(c.display || c.token),
                    v =
                      editing && suggestion?.tokens[j] !== undefined && suggestion.tokens[j] !== c.token
                        ? showFill(suggestion.tokens[j])
                        : original
                  const inRegion = editing && marked.has(j)
                  const label = [
                    coord(j, w),
                    active && e ? entryName(e) : number,
                    active && !e ? t[dir] : '',
                    c.block ? t.block : view === 'blank' ? t.empty : showFill(c.token) || t.empty,
                    editing && (locked ? t.locked : t.unlocked),
                    !c.block && c.circle && t.circle,
                    !c.block && c.outline && t.border,
                    !c.block && c.shade && t.highlightCell,
                  ]
                    .filter(Boolean)
                    .join(', ')
                  return (
                    <button
                      key={j}
                      role="gridcell"
                      data-index={j}
                      tabIndex={active ? 0 : -1}
                      aria-label={label}
                      aria-selected={editing && selected.includes(j)}
                      className={[
                        c.block ? 'black' : '',
                        c.circle ? 'circle' : '',
                        !c.block && (c.ink || c.numberInk || c.shade) ? 'custom-color' : '',
                        editing && !marked.size && e?.at.includes(j) ? 'run' : '',
                        editing && active ? 'active' : '',
                        inRegion ? 'region' : '',
                        inRegion && (j < w || !marked.has(j - w)) ? 'edge-t' : '',
                        inRegion && ((j + 1) % w === 0 || !marked.has(j + 1)) ? 'edge-r' : '',
                        inRegion && (j + w >= p.cells.length || !marked.has(j + w)) ? 'edge-b' : '',
                        inRegion && (j % w === 0 || !marked.has(j - 1)) ? 'edge-l' : '',
                        editing && locked ? 'locked' : '',
                        editing &&
                        (preview.has(j) ||
                          (suggestion?.block !== undefined &&
                            partners(p, suggestion.block).includes(j)) ||
                          (suggestion?.tokens[j] !== undefined && suggestion.tokens[j] !== c.token))
                          ? 'preview'
                          : '',
                        editing && active ? dir : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      style={cellPaint(c)}
                      onContextMenu={(ev) => {
                        ev.preventDefault()
                        // macOS can also send a context menu event for Control-click.
                        if (editing && ev.ctrlKey) return
                        if (selected.includes(j)) {
                          setCursor(j)
                          anchor.current = j
                        } else go(j)
                        setDialog('tools')
                      }}
                      onPointerDown={(ev) => {
                        if (ev.button !== 0) return
                        touch.current = ev.pointerType === 'touch'
                        ev.preventDefault()
                        if (touch.current && !tool) return
                        if (editing && (ev.metaKey || ev.ctrlKey)) {
                          startGroup(j, ev.shiftKey)
                        } else if (tool && editing) {
                          setStroke({ indices: [j], block: !c.block })
                          go(j)
                        } else
                          go(
                            j,
                            active && !ev.shiftKey ? (dir === 'across' ? 'down' : 'across') : dir,
                            ev.shiftKey,
                          )
                      }}
                      onPointerEnter={(ev) => {
                        if (ev.pointerType === 'touch') return
                        const drag = additive.current
                        if (drag && ev.buttons === 1) {
                          addCells(j, drag.base, rectangle(p, drag.start, j))
                          return
                        }
                        const activeStroke = currentStroke.current
                        if (activeStroke && !activeStroke.indices.includes(j))
                          setStroke({ ...activeStroke, indices: [...activeStroke.indices, j] })
                        else if (!tool && ev.buttons === 1 && editing && !ev.ctrlKey && !ev.metaKey)
                          go(j, dir, true)
                      }}
                      onClick={(ev) => {
                        if (touch.current && !tool && ev.detail) {
                          if (editing && !c.block) startTyping()
                          else typing.current?.blur()
                          go(j, writing && active ? (dir === 'across' ? 'down' : 'across') : dir)
                        } else if (!ev.detail)
                          go(j, active ? (dir === 'across' ? 'down' : 'across') : dir)
                        touch.current = false
                      }}
                    >
                      {!c.block && (
                        <>
                          <small style={{ color: c.numberInk }}>{number}</small>
                          {c.outline && <i className="outline" />}
                          {view !== 'blank' && (
                            <span
                              style={{
                                color: c.ink,
                                fontSize:
                                  Math.min(0.57, 1.18 / Math.max(1, Array.from(v).length)) + 'em',
                              }}
                            >
                              {v !== original ? (
                                <>
                                  <b className="onScreen">{v}</b>
                                  <b className="onPaper">{original}</b>
                                </>
                              ) : (
                                v
                              )}
                            </span>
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
        {pane && (
          <>
            <input
              className="divider"
              aria-label={t.pane}
              type="range"
              min={210}
              max={600}
              value={side}
              onChange={(ev) => setSide(Number(ev.target.value))}
              onPointerDown={(ev) => {
                ev.preventDefault()
                ev.currentTarget.setPointerCapture(ev.pointerId)
              }}
              onPointerMove={(ev) => {
                if (ev.currentTarget.hasPointerCapture(ev.pointerId))
                  setSide(Math.min(600, Math.max(210, window.innerWidth - ev.clientX)))
              }}
            />
            <aside
              style={{ width: side }}
              data-highlight-missing={layout.highlightMissing || undefined}
              onKeyDown={(ev) => {
                if (ev.key === 'Escape' || ev.key === 'F6') {
                  ev.preventDefault()
                  focus()
                }
              }}
            >
              {!showCombined && (
                <section className="current">
                  {!e && <strong>{cell.block ? t.block : t.cell}</strong>}
                  {(['across', 'down'] as const).map((d) => {
                    const hit = cross[d]
                    if (!hit) return null
                    const a = p.entries[hit.slot]
                    return (
                      <div key={d} className="cross-entry" data-missing-clue={!a.clue || undefined}>
                        <button className="cross-line" aria-current={a === e} onClick={() => go(i, d)}>
                          <strong>{entryName(a)}</strong>
                          {view !== 'blank' && (
                            <span className="pattern">
                              {a.answer.map((token, k) => {
                                const part = showFill(patternToken(token))
                                return k === hit.offset ? <mark key={k}>{part}</mark> : part
                              })}
                            </span>
                          )}
                          <small>
                            {t.length} · {a.at.length}
                          </small>
                        </button>
                        {clueButton(a)}
                      </div>
                    )
                  })}
                </section>
              )}
              <header>
                {commandButton('words')}
                {commandButton('clues')}
                {commandButton('combined', t.both)}
              </header>
              {mode === 'proof' || mode === 'workshop' ? (
                <Clues
                  showFill={showFill}
                  mode={mode}
                  p={p}
                  slot={slot ?? -1}
                  entryName={entryName}
                  go={(i, e) => go(i, e?.dir)}
                  apply={(fn) => {
                    leave()
                    change(fn)
                  }}
                  leave={leave}
                />
              ) : mode === 'themes' || mode === 'inventory' ? (
                <Construction
                  showFill={showFill}
                  p={p}
                  id={ws.id}
                  slot={slot ?? -1}
                  mode={mode}
                  entryName={entryName}
                  go={(a) => {
                    leave()
                    go(a.at[0], a.dir)
                  }}
                  apply={(fn) => {
                    leave()
                    change(fn)
                  }}
                  preview={suggest}
                  leave={leave}
                />
              ) : mode ? (
                <WordPane
                  mode={mode}
                  p={p}
                  slot={slot ?? -1}
                  selection={selected}
                  preview={suggest}
                  leave={leave}
                  apply={(fn, confirm) => {
                    leave()
                    change(fn, confirm)
                  }}
                />
              ) : (
                <div className="lists">
                  {combined ? entries('combined') : [entries('words'), entries('clues')]}
                </div>
              )}
            </aside>
          </>
        )}
      </div>
      <footer
        className={
          message ||
          conflict !== undefined ||
          (ws.dirty && ws.status !== 'saving') ||
          (cloud.link && cloud.error)
            ? 'notice'
            : undefined
        }
      >
        {stats.map(([k, label, value]) => (
          <button className="stat" key={k} onClick={() => command(k)}>
            {label}
            <span className="separator"> </span>
            <strong>{value}</strong>
          </button>
        ))}
        <span aria-live="polite">
          {message
            ? t[message]
            : ws.dirty && ws.status !== 'saving'
              ? t[ws.status]
              : (cloud.link && cloud.error) ||
                [coord(i, w), t[dir], selection.length > 1 && selection.length + ' ' + t.selectedCells]
                  .filter(Boolean)
                  .join(' · ')}
        </span>
        {conflict !== undefined && <button onClick={() => go(conflict)}>{t.go}</button>}
        {ws.dirty && ws.status !== 'saving' && commandButton('download')}
      </footer>
      <input
        hidden
        ref={picker}
        type="file"
        aria-label={t.open}
        onChange={(ev) => {
          const f = ev.target.files?.[0]
          ev.target.value = ''
          if (f) void importProject(f)
        }}
      />
      {publishing && (
        <Publish
          p={p}
          close={() => {
            publishPDF(false)
            focus()
          }}
        />
      )}
      <dialog ref={modal} aria-labelledby="heading" onCancel={close}>
        {dialog === 'account' ? (
          <Account
            close={close}
            dirty={ws.dirty}
            onSignedIn={returnOnline ? () => command('online') : undefined}
          />
        ) : dialog === 'online' ? (
          <Online
            close={close}
            account={() => {
              setReturnOnline(true)
              setDialog('account')
            }}
            cloud={cloud}
            project={p}
            localStatus={ws.status}
            open={(project, id) => openProject(project, undefined, undefined, id)}
          />
        ) : (
          dialog && (
            <form key={dialog} onSubmit={submit}>
              <h2 id="heading">{t[dialog]}</h2>
              {contents(dialog)}
              <footer>
                <button type="button" onClick={close}>
                  {dismiss ? t.close : t.cancel}
                </button>
                {!dismiss && <button className="primary">{dialog === 'apply' ? t.apply : t.ok}</button>}
              </footer>
            </form>
          )
        )}
      </dialog>
    </main>
  )
}
document.title = t.app
const playToken = new URLSearchParams(location.search).get('solve')
createRoot(document.getElementById('root')!).render(
  playToken === null ? <App /> : <SharedPuzzle token={playToken} />,
)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    window.alert(t.offlineFailed)
  })
}
