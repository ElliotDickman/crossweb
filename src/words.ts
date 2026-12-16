import { key } from './model.ts'
export type Word = { word: string; score: number; tags: string }
export type List = { name: string; enabled: boolean; rows: Word[] }
export type Library = { lists: List[]; banned: string[]; personal: Word[] }
export type Candidate = Word & { key: string; source: string }
export const normalize = (s: string) => key(s).replace(/[\s'’.-]/gu, '')
export function valid(s: string) {
  return /^[A-Z0-9]{1,80}$/.test(s)
}
function columns(s: string, sep: string) {
  const fields: string[] = []
  let quoted = false,
    value = ''
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (ch === '"') {
      if (quoted && s[i + 1] === '"') {
        value += ch
        i++
      } else quoted = !quoted
    } else if (!quoted && ch === sep) {
      fields.push(value)
      value = ''
    } else value += ch
  }
  if (quoted) return []
  return [...fields, value]
}
export function parseList(raw: string, word = 0, score = 1, tags = 2) {
  if (raw.length > 32 * 1024 * 1024) throw RangeError()
  const rows: Word[] = [],
    bad: number[] = []
  const lines = raw.split(/\r?\n/)
  if (lines.length > 600001) throw RangeError()
  const sep = ['\t', ';', ','].find((s) => lines[0].includes(s)) ?? ''
  lines.forEach((line, i) => {
    if (!line.trim()) return
    const cols = columns(line, sep)
    const s = cols[word] ?? '',
      n = Number(cols[score]?.trim() || 50)
    if (s.length > 160 || !valid(normalize(s)) || !Number.isFinite(n) || n < 0 || n > 100)
      bad.push(i + 1)
    else rows.push({ word: s, score: n, tags: cols[tags] ?? '' })
  })
  return { rows, bad }
}
export function buildIndex(lib: Library, personal: string) {
  const all = new Map<string, Candidate>(),
    banned = new Set(lib.banned)
  for (const list of [{ name: personal, rows: lib.personal, enabled: true }, ...lib.lists]) {
    if (!list.enabled) continue
    for (const row of list.rows) {
      const k = normalize(row.word)
      if (!banned.has(k) && !all.has(k) && valid(k)) all.set(k, { ...row, key: k, source: list.name })
    }
  }
  const rows = Array.from(all.values()).sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))
  const postings = new Map<string, number[]>()
  function add(k: string, i: number) {
    let list = postings.get(k)
    if (!list) postings.set(k, (list = []))
    list.push(i)
  }
  rows.forEach((r, i) => {
    add(String(r.key.length), i)
    for (let j = 0; j < r.key.length; j++) add(j + ':' + r.key[j], i)
  })
  return { rows, all, postings }
}
export type Index = ReturnType<typeof buildIndex>
export type Filter = {
  min: number
  max: number
  score: number
  prefix: string
  suffix: string
  contains: string
  anagram: string
  byLength?: string
  requiredTag?: string
  omitTag?: string
  exclude: string
}
export const defaults: Filter = {
  min: 1,
  max: 80,
  score: 0,
  prefix: '',
  suffix: '',
  contains: '',
  anagram: '',
  byLength: '',
  requiredTag: '',
  omitTag: '',
  exclude: '',
}
const sorted = (s: string) => normalize(s).split('').sort().join('')
export function matches(index: Index, pattern: string, f = defaults) {
  const s = normalize(pattern)
  if (s.length > 160) throw RangeError()
  const parts: string[] = s.match(/\[(?:!|\^)?[A-Z0-9]+\]|[A-Z0-9?*]/g) ?? []
  if (parts.join('') !== s) throw RangeError()
  const star = parts.includes('*')
  let ids = star ? undefined : (index.postings.get(String(parts.length)) ?? [])
  if (!star)
    parts.forEach((c, j) => {
      if (/^[A-Z0-9]$/.test(c)) {
        const posting = index.postings.get(j + ':' + c) ?? []
        if (posting.length < ids!.length) ids = posting
      }
    })
  const anagram = sorted(f.anagram),
    prefix = normalize(f.prefix),
    suffix = normalize(f.suffix),
    contains = normalize(f.contains)
  const thresholds = new Map<number, number>()
  for (const pair of f.byLength?.split(',') ?? []) {
    if (!pair) continue
    if (!/^\d{1,2}=\d{1,3}$/.test(pair)) throw RangeError()
    const [size, minimum] = pair.split('=').map(Number)
    thresholds.set(size, minimum)
  }
  const blocked = new Set(f.exclude.split(/[,\n]/).map(normalize))
  function accepts(p: string, c: string) {
    return p === '?' || p === c || (p[0] === '[' && (p[1] === '!' || p[1] === '^') !== p.includes(c))
  }
  function test(k: string) {
    let j = 0,
      i = 0,
      last = -1,
      start = 0
    while (i < k.length) {
      if (parts[j] === '*') {
        last = j++
        start = i
      } else if (j < parts.length && accepts(parts[j], k[i])) {
        i++
        j++
      } else if (last !== -1) {
        j = last + 1
        i = ++start
      } else return false
    }
    while (parts[j] === '*') j++
    return j === parts.length
  }
  return (ids ? ids.map((i) => index.rows[i]) : index.rows).filter((r) => {
    const k = r.key
    return (
      r.score >= Math.max(f.score, thresholds.get(k.length) ?? 0) &&
      (!f.requiredTag || r.tags.split(/[, ]/).includes(f.requiredTag)) &&
      (!f.omitTag || !r.tags.split(/[, ]/).includes(f.omitTag)) &&
      k.length >= f.min &&
      k.length <= f.max &&
      !blocked.has(k) &&
      k.startsWith(prefix) &&
      k.endsWith(suffix) &&
      k.includes(contains) &&
      (!anagram || sorted(k) === anagram) &&
      test(k)
    )
  })
}
