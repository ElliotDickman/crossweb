import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'

const directory = new URL('../db/', import.meta.url)

async function migrations() {
  const files = (await readdir(directory)).filter(
    (name) => name.endsWith('.sql') && name !== 'puzzles.sql',
  )
  files.sort()
  // Keep the original installation script as the baseline for existing databases.
  files.unshift('puzzles.sql')
  return Promise.all(
    files.map(async (name, index) => {
      const prefix = String(index + 1).padStart(4, '0') + '_'
      if (index && !name.startsWith(prefix))
        throw new Error('Expected a migration starting with ' + prefix)
      const sql = (await readFile(new URL(name, directory), 'utf8')).replaceAll('\r\n', '\n')
      if (!sql.trim()) throw new Error('Empty migration: ' + name)
      const checksum = createHash('sha256').update(sql).digest('hex')
      return { name, sql, checksum }
    }),
  )
}

export async function migrate(client) {
  const files = await migrations()
  await client.query('BEGIN')
  try {
    await client.query("SET LOCAL lock_timeout = '30s'")
    await client.query("SET LOCAL statement_timeout = '120s'")
    await client.query("SELECT pg_advisory_xact_lock(hashtext('crossweb.migrations'))")
    await client.query('CREATE SCHEMA IF NOT EXISTS crossweb')
    await client.query(`CREATE TABLE IF NOT EXISTS crossweb.migrations (
      version integer PRIMARY KEY,
      name text NOT NULL UNIQUE,
      checksum text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`)
    await client.query('REVOKE ALL ON crossweb.migrations FROM PUBLIC')
    const { rows } = await client.query(
      'SELECT version, name, checksum FROM crossweb.migrations ORDER BY version',
    )
    for (const [index, row] of rows.entries()) {
      const file = files[index]
      if (row.version !== index + 1 || file?.name !== row.name || file.checksum !== row.checksum)
        throw new Error(
          'Migration history differs at version ' + row.version + '. Restore the original SQL file.',
        )
    }
    for (let index = rows.length; index < files.length; index++) {
      const { name, sql, checksum } = files[index]
      console.log('Applying', name)
      await client.query(sql)
      await client.query(
        'INSERT INTO crossweb.migrations (version, name, checksum) VALUES ($1, $2, $3)',
        [index + 1, name, checksum],
      )
    }
    await client.query('COMMIT')
    console.log('Database up to date. Migrations applied:', files.length - rows.length)
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  }
}
