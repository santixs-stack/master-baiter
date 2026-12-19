const version='mb-ink-fork-v50'
const files=['./','index.html','lake-fork.html','fish-guide.html','play.html','tour.html','icon.png','title.webp','reactions.webp','manifest.webmanifest','fork.webp','amistad.webp','okeechobee.webp','ida.webp','chinook.webp','lost.webp','family.webp','catch-dad.webp','catch-son.webp','Caveat.ttf','lake0.m4a','tackle.wav','fork-score.js']
self.addEventListener('install',event=>event.waitUntil(caches.open(version).then(cache=>cache.addAll(files.map(path=>new Request(path,{cache:'reload'}))))))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('mb-ink-fork-')&&k!==version)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET')return
 const url=new URL(req.url)
 const fresh=req.mode==='navigate'&&url.searchParams.has('build')&&url.href.startsWith(self.registration.scope)
 event.respondWith((async()=>{
  // Only explicit build links check the server first. Never replace the
  // installed release piecemeal or force a reload during an active fight.
  if(fresh){
   try{
    const page=await fetch(req,{cache:'no-store'})
    if(page.ok)return page
   }catch{}
  }
  const cache=await caches.open(version)
  return await cache.match(req,{ignoreSearch:true})||fetch(req)
 })())
})
