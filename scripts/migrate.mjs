import { Client } from '@neondatabase/serverless'
import { migrate } from './migrations.mjs'

async function run() {
  const deploying = process.argv.includes('--deploy')
  if (deploying && !process.env.VERCEL_ENV) throw new Error('Set VERCEL_ENV for the deployment build.')
  if (deploying && process.env.VERCEL_ENV !== 'production') {
    console.log('Skipping database migrations outside Vercel production.')
    return
  }
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('Set DATABASE_URL for the migration process.')
  const client = new Client({ connectionString, connectionTimeoutMillis: 15000 })
  await client.connect()
  try {
    await migrate(client)
  } finally {
    await client.end()
  }
}

run().catch((error) => {
  // Connection errors can contain credentials. Report only safe diagnostics.
  const code = /^[A-Z0-9_]+$/.test(error.code) ? error.code : ''
  const message =
    /^(Set DATABASE_URL|Set VERCEL_ENV|Migration history differs|Expected a migration|Empty migration)/.test(
      error.message,
    )
      ? error.message
      : 'Check the database connection, managed Auth schema and migration permissions.'
  console.error('Migration failed.', code, message)
  process.exitCode = 1
})
