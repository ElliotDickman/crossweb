import { neon } from '@neondatabase/serverless'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { correct, hasSolution, playGrid } from '../src/solve.ts'
import { decode } from '../src/native.ts'

let keys: ReturnType<typeof createRemoteJWKSet> | undefined
const max = 4 * 1024 * 1024
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i

function reply(status: number, data: unknown = null) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export default {
  async fetch(request: Request) {
    const query = new URL(request.url).searchParams
    const method = request.method
    const token = query.get('play')
    if (token !== null) {
      if (!uuid.test(token)) return reply(404)
      if (method !== 'GET' && method !== 'POST') return reply(405)
      if (!process.env.DATABASE_URL) return reply(503)
      try {
        const sql = neon(process.env.DATABASE_URL)
        const [row] = await sql`SELECT snapshot, revision FROM crossweb.shares WHERE token = ${token}`
        if (!row) return reply(404)
        const puzzle = decode(JSON.stringify(row.snapshot))
        if (method === 'GET') return reply(200, { puzzle: playGrid(puzzle), revision: row.revision })
        if (Number(query.get('revision')) !== row.revision) return reply(409)
        if (Number(request.headers.get('content-length')) > max) return reply(413)
        const raw = await request.text()
        if (Buffer.byteLength(raw) > max) return reply(413)
        try {
          return reply(200, { correct: correct(puzzle, JSON.parse(raw)) })
        } catch {
          return reply(400)
        }
      } catch {
        return reply(503)
      }
    }
    const authorization = request.headers.get('authorization')
    if (!authorization?.startsWith('Bearer ')) return reply(401)
    const { DATABASE_URL, NEON_AUTH_BASE_URL, NEON_AUTH_JWKS_URL } = process.env
    if (!DATABASE_URL || !NEON_AUTH_BASE_URL) return reply(503)
    let owner: string
    try {
      keys ??= createRemoteJWKSet(
        new URL(NEON_AUTH_JWKS_URL || NEON_AUTH_BASE_URL + '/.well-known/jwks.json'),
      )
      const { payload } = await jwtVerify(authorization.slice(7), keys, {
        issuer: new URL(NEON_AUTH_BASE_URL).origin,
        algorithms: ['EdDSA'],
        requiredClaims: ['sub', 'exp'],
      })
      if (!payload.sub || !uuid.test(payload.sub) || payload.isAnonymous) return reply(401)
      owner = payload.sub
      if (request.headers.get('x-crossweb-user') !== owner) return reply(401)
    } catch {
      return reply(401)
    }
    const id = query.get('id')
    const revision = Number(query.get('revision'))
    if (id !== null && !uuid.test(id)) return reply(400)
    if (method === 'PUT' || method === 'DELETE') {
      if (!id || !Number.isSafeInteger(revision) || revision < 1) return reply(400)
    }
    try {
      const sql = neon(DATABASE_URL)
      if (query.has('share')) {
        if (!id || !Number.isSafeInteger(revision) || revision < 1) return reply(400)
        if (method === 'DELETE') {
          const [removed] = await sql`DELETE FROM crossweb.shares
            WHERE owner_id = ${owner} AND puzzle_id = ${id} AND revision = ${revision}
            AND token = ${query.get('share')} RETURNING token`
          return removed ? reply(200) : reply(409)
        }
        if (method === 'GET') {
          const [link] = await sql`SELECT token, revision FROM crossweb.shares
            WHERE owner_id = ${owner} AND puzzle_id = ${id}`
          return reply(200, link ?? null)
        }
        if (method !== 'POST') return reply(405)
        const [source] = await sql`SELECT puzzle FROM crossweb.puzzles
          WHERE owner_id = ${owner} AND id = ${id} AND revision = ${revision}`
        if (!source) return reply(409)
        if (!hasSolution(decode(JSON.stringify(source.puzzle)))) return reply(400)
        const existing = query.get('share')
        if (existing && !uuid.test(existing)) return reply(400)
        const [link] = existing
          ? await sql`UPDATE crossweb.shares s SET revision = p.revision, snapshot = p.puzzle
              FROM crossweb.puzzles p WHERE p.owner_id = ${owner} AND p.id = ${id}
              AND p.revision = ${revision} AND s.owner_id = p.owner_id AND s.puzzle_id = p.id
              AND s.token = ${existing} AND s.revision <= p.revision RETURNING s.token, s.revision`
          : await sql`INSERT INTO crossweb.shares (owner_id, puzzle_id, revision, snapshot)
              SELECT owner_id, id, revision, puzzle FROM crossweb.puzzles
              WHERE owner_id = ${owner} AND id = ${id} AND revision = ${revision}
              ON CONFLICT DO NOTHING RETURNING token, revision`
        return link ? reply(200, link) : reply(409)
      }
      if (method === 'GET') {
        if (!id) {
          const offset = Number(query.get('offset'))
          if (!Number.isSafeInteger(offset) || offset < 0) return reply(400)
          return reply(
            200,
            await sql`SELECT id, revision, modified, left(puzzle->>'title', 256) AS title
            FROM crossweb.puzzles WHERE owner_id = ${owner}
            ORDER BY modified DESC, id LIMIT 51 OFFSET ${offset}`,
          )
        }
        const [row] = await sql`SELECT id, revision, puzzle FROM crossweb.puzzles
          WHERE owner_id = ${owner} AND id = ${id}`
        return row ? reply(200, row) : reply(404)
      }
      if (method === 'DELETE') {
        const [row] = await sql`DELETE FROM crossweb.puzzles
          WHERE owner_id = ${owner} AND id = ${id} AND revision = ${revision} RETURNING id`
        return row ? reply(200, row) : reply(409)
      }
      if (method !== 'POST' && method !== 'PUT') return reply(405)
      if (method === 'POST' && id) return reply(400)
      if (Number(request.headers.get('content-length')) > max) return reply(413)
      const raw = await request.text()
      if (Buffer.byteLength(raw) > max) return reply(413)
      try {
        decode(raw)
      } catch {
        return reply(400)
      }
      const [row] =
        method === 'POST'
          ? await sql`INSERT INTO crossweb.puzzles (owner_id, puzzle)
          VALUES (${owner}, ${raw}::jsonb) RETURNING id, revision`
          : await sql`UPDATE crossweb.puzzles SET puzzle = ${raw}::jsonb, revision = revision + 1, modified = now()
          WHERE owner_id = ${owner} AND id = ${id} AND revision = ${revision} RETURNING id, revision`
      return row ? reply(200, row) : reply(409)
    } catch {
      return reply(503)
    }
  },
}
