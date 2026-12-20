import { create, edit, type Project } from './model.ts'
import { limit } from './native.ts'
const magic = 'ACROSS&DOWN\0'
function check(b: unknown) {
  if (!b) throw TypeError()
}
function latin(s: string) {
  check(!/[^\x01-\xff]/.test(s))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}
function string(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return s
}
function sum(bytes: Uint8Array, v = 0) {
  for (const b of bytes) v = (((v >> 1) | ((v & 1) << 15)) + b) & 65535
  return v
}
function checks(
  header: Uint8Array,
  answer: Uint8Array,
  player: Uint8Array,
  fields: Uint8Array[],
  notes: boolean,
) {
  const cib = sum(header.subarray(44, 52))
  let total = sum(player, sum(answer, cib)),
    text = 0
  fields.forEach((part, i) => {
    const last = i === fields.length - 1
    if (!part.length || (last && !notes)) return
    const bytes = i < 3 || last ? new Uint8Array([...part, 0]) : part
    total = sum(bytes, total)
    text = sum(bytes, text)
  })
  const masked = new Uint8Array(8)
  ;[cib, sum(answer), sum(player), text].forEach((n, i) => {
    masked[i] = n ^ 'ICHE'.charCodeAt(i)
    masked[i + 4] = (n >> 8) ^ 'ATED'.charCodeAt(i)
  })
  return { cib, total, masked }
}
export function readPuz(b: Uint8Array) {
  check(b.length >= 52 && b.length <= limit && string(b.slice(2, 14)) === magic)
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const word = (i: number) => v.getUint16(i, true)
  const version = string(b.slice(24, 27))
  check(['1.2', '1.3', '1.4', '2.0'].includes(version) && !b[27] && word(48) === 1 && !word(50))
  const decode = (bytes: Uint8Array) =>
    version === '2.0' ? new TextDecoder('utf-8', { fatal: true }).decode(bytes) : string(bytes)
  const w = b[44],
    h = b[45],
    n = w * h
  const base = create(w, h)
  check(word(46) <= 2 * n)
  let pos = 52
  function take(len: number) {
    check(pos + len <= b.length)
    const out = b.subarray(pos, pos + len)
    pos += len
    return out
  }
  const answer = take(n),
    player = take(n)
  const fields = Array.from({ length: word(46) + 4 }, () => {
    const end = b.indexOf(0, pos)
    check(end >= pos)
    const s = take(end - pos)
    pos++
    return s
  })
  const cs = checks(b, answer, player, fields, version !== '1.2')
  check(cs.total === word(0) && cs.cib === word(14) && cs.masked.every((x, i) => b[i + 16] === x))
  const ext = new Map<string, Uint8Array>()
  while (pos < b.length) {
    const id = string(take(4)),
      len = word(pos),
      checksum = word(pos + 2)
    pos += 4
    const bytes = take(len)
    check(!ext.has(id) && sum(bytes) === checksum && take(1)[0] === 0)
    ext.set(id, bytes)
  }
  const index = ext.get('GRBS'),
    flags = ext.get('GEXT'),
    table = new Map<number, string>()
  check((!index || index.length === n) && (!flags || flags.length === n))
  for (const pair of decode(ext.get('RTBL') ?? new Uint8Array()).split(';')) {
    if (!pair) continue
    const m = /^\s*(\d+):(.+)$/u.exec(pair)
    if (!m || table.has(+m[1] + 1)) throw TypeError()
    table.set(+m[1] + 1, m[2])
  }
  const p = edit(base, (d) =>
    d.cells.forEach((c, i) => {
      c.block = answer[i] === 46
      check(c.block === (player[i] === 46) && answer[i] >= 32 && player[i] >= 32)
      c.circle = !!((flags?.[i] ?? 0) & 128)
      const id = index?.[i]
      if (id) {
        check(table.has(id) && !c.block)
        c.token = table.get(id)!
        c.display = String.fromCharCode(answer[i])
      } else if (!c.block && answer[i] !== 45) c.token = String.fromCharCode(answer[i])
    }),
  )
  check(p.entries.length === word(46))
  const [title, author, copyright, ...clues] = fields.map(decode)
  Object.assign(p, { title, author, copyright, notes: clues.pop() })
  p.entries.forEach((e, i) => (e.clue = clues[i]))
  const extras = Array.from(ext.keys()).filter((k) => !['GRBS', 'RTBL', 'GEXT', 'RUSR'].includes(k))
  const user = ext.get('RUSR')
  const userTokens = user ? decode(user).split('\0') : []
  check(!user || userTokens.length <= n + 1)
  const progress = player.some((x) => x !== 45 && x !== 46) || !!user || flags?.some((x) => x & 127)
  return { project: p, extras, progress, player: string(player), userTokens }
}
export function writePuz(p: Project) {
  const header = new Uint8Array(52),
    view = new DataView(header.buffer)
  const put = (i: number, x: number) => view.setUint16(i, x, true)
  header.set(latin(magic.slice(0, -1)), 2)
  header.set(latin('1.3'), 24)
  header.set([p.width, p.height], 44)
  put(46, p.entries.length)
  put(48, 1)
  const flags = new Uint8Array(p.cells.length),
    index = new Uint8Array(flags.length),
    tokens: string[] = []
  const answer = latin(
    p.cells
      .map((c, i) => {
        if (c.circle) flags[i] = 128
        if (c.block) return '.'
        check(c.token && c.token !== '.' && c.token !== '-' && !/[;\0]/.test(c.token))
        const token = c.token.toUpperCase()
        const letter = c.display.toUpperCase() || token[0]
        check(letter.length === 1 && !/[.\-\x00-\x1f]/.test(letter))
        if (token.length > 1 || letter !== token) {
          if (!tokens.includes(token)) tokens.push(token)
          check(tokens.length <= 255)
          index[i] = tokens.indexOf(token) + 1
        }
        return letter
      })
      .join(''),
  )
  const player = answer.map((b) => (b === 46 ? 46 : 45))
  const fields = [p.title, p.author, p.copyright, ...p.entries.map((e) => e.clue), p.notes].map(latin)
  const { total, cib, masked } = checks(header, answer, player, fields, true)
  put(0, total)
  put(14, cib)
  header.set(masked, 16)
  const zero = new Uint8Array(1)
  const parts: Uint8Array[] = [header, answer, player, ...fields.flatMap((s) => [s, zero])]
  function extension(id: string, data: Uint8Array) {
    check(data.length <= 65535)
    const bytes = new Uint8Array(8),
      v = new DataView(bytes.buffer)
    bytes.set(latin(id))
    v.setUint16(4, data.length, true)
    v.setUint16(6, sum(data), true)
    parts.push(bytes, data, zero)
  }
  if (tokens.length) {
    extension('GRBS', index)
    extension('RTBL', latin(tokens.map((s, i) => String(i).padStart(2, ' ') + ':' + s + ';').join('')))
  }
  if (flags.some(Boolean)) extension('GEXT', flags)
  const out = new Uint8Array(parts.reduce((n, a) => n + a.length, 0))
  let pos = 0
  for (const part of parts) {
    out.set(part, pos)
    pos += part.length
  }
  return out
}
