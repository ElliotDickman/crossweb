import type { Entry } from './model'

export type Draft = Pick<Entry, 'clue' | 'marks'>
type Marks = Entry['marks']
type Style = 'bold' | 'italic' | 'reset'

function append(out: Marks, mark: Marks[number]) {
  if (mark.start >= mark.end || !(mark.bold || mark.italic)) return
  const last = out.at(-1)
  if (last && last.end === mark.start && last.bold === mark.bold && last.italic === mark.italic)
    last.end = mark.end
  else out.push(mark)
}

export function activeStyle(marks: Marks, start: number, end: number, key: 'bold' | 'italic') {
  if (start === end) return false
  for (const m of marks) {
    if (m.end <= start) continue
    if (m.start > start || !m[key]) return false
    if (m.end >= end) return true
    start = m.end
  }
  return false
}

export function formatRange(marks: Marks, start: number, end: number, key: Style) {
  if (start === end) return marks
  const out: Marks = []
  const enable = key !== 'reset' && !activeStyle(marks, start, end, key)
  const blank = { bold: false, italic: false }
  let cursor = start
  function apply(to: number, style = blank) {
    if (key !== 'reset') append(out, { ...style, start: cursor, end: to, [key]: enable })
    cursor = to
  }
  for (const m of marks) {
    if (m.start < start) append(out, { ...m, end: Math.min(start, m.end) })
    if (cursor < end && m.start > cursor) apply(Math.min(end, m.start))
    if (m.end > cursor && cursor < end) apply(Math.min(end, m.end), m)
    if (m.end > end) append(out, { ...m, start: Math.max(end, m.start) })
  }
  if (cursor < end) apply(end)
  return out
}

// Keep both unchanged ends of the clue. A replacement inside a styled run inherits its style.
export function editText({ clue, marks }: Draft, next: string): Draft {
  const delta = next.length - clue.length
  let start = 0, end = clue.length
  while (start < end && clue[start] === next[start]) start++
  while (end > start && end + delta > start && clue[end - 1] === next[end + delta - 1]) end--
  const out: Marks = []
  for (const m of marks) {
    if (m.end <= start) append(out, { ...m })
    else if (m.start >= end) append(out, { ...m, start: m.start + delta, end: m.end + delta })
    else if (m.start <= start && m.end >= end) append(out, { ...m, end: m.end + delta })
    else {
      append(out, { ...m, end: start })
      append(out, { ...m, start: end + delta, end: m.end + delta })
    }
  }
  return { clue: next, marks: out }
}
