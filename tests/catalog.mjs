import ts from 'typescript'
import { readdirSync, readFileSync } from 'node:fs'
for (const path of readdirSync('src', { recursive: true }).filter(
  (p) => /\.tsx?$/.test(p) && p !== 'text.ts',
)) {
  const file = ts.createSourceFile(
    path,
    readFileSync('src/' + path, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  )
  function visit(n) {
    if (
      (ts.isJsxText(n) && /[\p{L}\p{N}]/u.test(n.text)) ||
      (ts.isJsxAttribute(n) &&
        /^(title|placeholder|aria-label|alt)$/.test(n.name.getText()) &&
        n.initializer &&
        ts.isStringLiteral(n.initializer)) ||
      (ts.isStringLiteralLike(n) &&
        /[A-Za-z]{2,} [a-z]{2,}/.test(n.text) &&
        !(path === 'xml.ts' && n.text.includes('<') && n.text.includes('=')) &&
        !ts.isJsxAttribute(n.parent))
    )
      throw Error(path + ' ' + n.getText())
    ts.forEachChild(n, visit)
  }
  visit(file)
}
