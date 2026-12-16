import { chromium } from 'playwright'
import { preview } from 'vite'
import { cpus } from 'node:os'
import { readdirSync } from 'node:fs'
const server = await preview({ preview: { host: '127.0.0.1', port: 5189, strictPort: true } })
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:5189')
  await page.waitForSelector('[role=gridcell]')
  const report = await page.evaluate(
    async (asset) => {
      const times = []
      for (let i = 0; i < 40; i++) {
        const el = document.querySelector('[role=gridcell][tabindex="0"]')
        const start = performance.now()
        el.dispatchEvent(
          new KeyboardEvent('keydown', { key: String.fromCharCode(65 + (i % 26)), bubbles: true }),
        )
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        times.push(performance.now() - start)
      }
      const worker = new Worker('/assets/' + asset)
      const rows = Array.from({ length: 400000 }, (_, i) => ({
        word: i.toString(26).toUpperCase().padStart(6, '0'),
        score: i % 101,
        tags: '',
      }))
      const matches = []
      const filter = {
        min: 1,
        max: 80,
        score: 0,
        prefix: '',
        suffix: '',
        contains: '',
        anagram: '',
        exclude: '',
      }
      for (let i = 0; i < 21; i++) {
        const begin = performance.now()
        const answer = await new Promise((resolve, reject) => {
          worker.onerror = reject
          worker.onmessage = (e) => resolve(e.data)
          worker.postMessage({
            id: i,
            revision: 1,
            library: i
              ? undefined
              : { banned: [], personal: [], lists: [{ name: 'synthetic', enabled: true, rows }] },
            mode: 'search',
            page: 0,
            query: '00?0??',
            plan: { filter },
          })
        })
        if (!answer.items.length) throw Error('Expected matches')
        matches.push(performance.now() - begin)
      }
      const cold = matches.shift()
      const start = performance.now()
      worker.terminate()
      const termination = performance.now() - start
      const p95 = (arr) => arr.sort((a, b) => a - b)[Math.ceil(arr.length * 0.95) - 1]
      return { keyToSecondFrame: p95(times), cold, warmP95: p95(matches), terminationCall: termination }
    },
    readdirSync('dist/assets').find((x) => x.startsWith('search.worker')),
  )
  console.log(cpus()[0].model, browser.version(), report)
} finally {
  await browser.close()
  server.httpServer.close()
}
