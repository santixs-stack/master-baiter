'use strict'
const prefix='master-baiter-dawn-',version=prefix+'06'
const url=name=>new URL(name,self.registration.scope).href
const files=['./','play.html','fly.html','net.html','trip.html','cast.html','album.js','../score.js','../cast0.jpg','../cast3.jpg','../cast5.jpg','motion.js','index.html','manifest.webmanifest','style.css','game.js','lake.js','boat.js','icon.png','../Caveat.ttf','../tackle.wav',
 ...Array.from({length:10},(_,i)=>'../f'+i+'.webp'),
 ...Array.from({length:4},(_,i)=>'../lake'+i+'.m4a')].map(url)
self.addEventListener('install',ev=>ev.waitUntil(caches.open(version).then(c=>c.addAll(files.map(path=>new Request(path,{cache:'reload'}))))))
self.addEventListener('activate',ev=>ev.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',ev=>{
 const req=ev.request,path=req.url.split('?')[0]
 if(req.method!=='GET'||!files.includes(path))return
 ev.respondWith((async()=>{
  let cache=await caches.open(version),data=await cache.match(path)
  if(!data)return fetch(req)
  const range=req.headers.get('range')
  if(!range)return data
  const bytes=await data.arrayBuffer(),size=bytes.byteLength,m=/^bytes=(\d+)-(\d*)$/.exec(range)
  if(!m)return data
  const start=+m[1],end=m[2]?Math.min(+m[2],size-1):size-1
  if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}})
  return new Response(bytes.slice(start,end+1),{status:206,headers:{'Accept-Ranges':'bytes','Content-Type':data.headers.get('Content-Type'),'Content-Length':String(end-start+1),'Content-Range':'bytes '+start+'-'+end+'/'+size}})
 })())
})
