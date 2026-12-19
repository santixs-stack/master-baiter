const version='mb-ink-fork-v19'
const files=['./','index.html','lake-fork.html','icon.png','title.webp','reactions.webp','manifest.webmanifest','fork.webp','family.webp','catch-dad.webp','catch-son.webp','Caveat.ttf','lake0.m4a','tackle.wav','fork-score.js']
self.addEventListener('install',event=>event.waitUntil(caches.open(version).then(cache=>cache.addAll(files.map(path=>new Request(path,{cache:'reload'}))))))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('mb-ink-fork-')&&k!==version)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method==='GET')e.respondWith(caches.open(version).then(async c=>(await c.match(e.request,{ignoreSearch:true}))||fetch(e.request)))
})
