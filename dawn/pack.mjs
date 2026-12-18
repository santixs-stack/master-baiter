// Run node pack.mjs from dawn/ after a change to the game shell or scripts.
// An older installed worker caches / and all .js URLs (even query strings).
// This alternate entry can start on the new code without evicting saved data.
import { readFileSync, writeFileSync } from 'node:fs'
const read=file=>readFileSync(file,'utf8').trimEnd()
const page=read('index.html')
 .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
 .replace(/<script src="([a-z]+\.js)"><\/script>/g,(_,file)=>'<script>'+read(file)+'</script>')
for(const path of ['play.html','fly.html','net.html','trip.html','cast.html'])writeFileSync(path,page+'\n')
