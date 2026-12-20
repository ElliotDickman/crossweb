import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'

test('the compiled puzzle function starts with only JavaScript files', async (t) => {
  // Vite resolves .ts imports in development. The deployed Node function has only .js files.
  const root = mkdtempSync(join(process.cwd(), '.api-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const config = ts.readConfigFile('tsconfig.json', ts.sys.readFile)
  const { options } = ts.convertCompilerOptionsFromJson(config.config.compilerOptions, process.cwd())
  mkdirSync(join(root, 'api'))
  mkdirSync(join(root, 'src'))
  for (const fileName of ['api/puzzles.ts', 'src/native.ts', 'src/model.ts', 'src/solve.ts']) {
    const { outputText } = ts.transpileModule(readFileSync(fileName, 'utf8'), {
      fileName,
      compilerOptions: { ...options, noEmit: false },
    })
    writeFileSync(join(root, fileName.replace(/\.ts$/, '.js')), outputText)
  }
  const { default: puzzles } = await import(pathToFileURL(join(root, 'api/puzzles.js')).href)
  const response = await puzzles.fetch(new Request('https://localhost/api/puzzles?offset=0'))
  assert.equal(response.status, 401)
})
