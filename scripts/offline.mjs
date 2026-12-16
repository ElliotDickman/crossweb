import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const assets = [
  'index.html',
  'fonts/OFL.txt',
  ...readdirSync('dist/assets')
    .sort()
    .map((f) => 'assets/' + f),
]
const hash = createHash('sha256')
for (const file of assets) hash.update(file).update(readFileSync('dist/' + file))
const version = hash.digest('hex').slice(0, 20)
writeFileSync(
  'dist/sw.js',
  `
const prefix='crossweb-shell:'+self.registration.scope+':'
const name=prefix+'${version}'
const files=${JSON.stringify(assets)}
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(name).then(cache=>cache.addAll(files.map(f=>new Request(f,{cache:'reload'})))))
})
// Keep the previous worker while any editor still uses its assets.
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==name).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
})
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url)
 if(event.request.method!=='GET'||!url.href.startsWith(self.registration.scope))return
 const file=url.pathname.slice(new URL(self.registration.scope).pathname.length)||'index.html'
 if(!files.includes(file))return
 event.respondWith(caches.open(name).then(cache=>cache.match(file)).then(cached=>cached||fetch(event.request)))
})
`,
)
