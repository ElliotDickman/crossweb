import { chromium } from 'playwright'
const browser = await chromium.launch()
try {
  const p = await browser.newPage()
  await p.setContent(
    '<style>p{width:125px;font:16px/20px Arial}</style><p>1. An <i>unusually</i> long <b>clue</b> with accents and an apostrophe in café’s</p>',
  )
  await p.emulateMedia({ media: 'print' })
  console.log(
    'print height',
    await p.locator('p').evaluate((e) => e.offsetHeight),
    'PDF bytes',
    (await p.pdf()).length,
  )
  function index() {
    const start = performance.now(),
      postings = new Map(),
      scores = new Uint8Array(400000)
    for (let i = 0; i < scores.length; i++) {
      const word = i.toString(26).padStart(6, '0')
      scores[i] = i % 101
      for (let j = 0; j < word.length; j++) {
        const key = j + word[j]
        if (!postings.has(key)) postings.set(key, [])
        postings.get(key).push(i)
      }
    }
    postMessage([postings.size, performance.now() - start])
  }
  console.log(
    'postings and ms',
    await p.evaluate(
      (code) =>
        new Promise((resolve, reject) => {
          const worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })))
          worker.onmessage = (e) => resolve(e.data)
          worker.onerror = reject
        }),
      '(' + index + ')()',
    ),
  )
} finally {
  await browser.close()
}
