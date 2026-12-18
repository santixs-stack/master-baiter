// Retire only the previous Dawn cache between sessions. Older bookmarks
// open the main game even when the previous demo was installed.
self.addEventListener('activate', event => event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('master-baiter-dawn-'))await caches.delete(name)
 await self.registration.unregister()
})()))
self.addEventListener('fetch',event=>{
 if(event.request.mode==='navigate')event.respondWith(Response.redirect(new URL('../',self.registration.scope).href,302))
})
