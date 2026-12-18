'use strict'
const $=s=>document.querySelector(s), menu=$('#menu'), water=$('#water'), overlay=$('#overlay'), panel=$('article'), act=$('#action'), flyBtn=$('#fly'), meter=$('.meters'), hint=$('#hint'), cv=$('canvas'), ctx=cv.getContext('2d')
// Both fishing modes use this range for the bar, tap rewards and warnings.
const greenLow=.28,greenHigh=.70
meter.style.setProperty('--green-start',greenLow*100+'%')
meter.style.setProperty('--green-end',greenHigh*100+'%')
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>', clamp=(v,l,h)=>Math.max(l,Math.min(h,v)), rand=(lo,hi)=>lo+Math.random()*(hi-lo)
const species=[['Largemouth bass',1.2,4.9],['Rainbow trout',.52,2.6],['Brown trout',.65,3.7],['Smallmouth bass',.6,2.9],['Brook trout',.25,1.6],['Golden bass',4.8,7.5]]
const flies=[['Bass popper','Draws bass to the surface.','#ff6638'],['Elk hair caddis','A dry fly for rising trout.','#ffe098'],['Woolly bugger','A streamer for larger fish. Harder to reel in.','#a7d761']]
const flyArt=i=>'<svg viewBox="0 0 56 36" style="width:46px;height:32px"><path stroke="#cee9fc" d="M47 19H22C6 19 11 35 22 32L29 28L24 27"/><path fill="'+flies[i][2]+'" stroke="#07192c" d="'+['M4 4L29 16L9 8L25 19L6 17L27 23L41 23L46 26V11L40 14L29 14Z','M4 18L34 23L45 18L21 5L13 3L24 14L3 9L17 16Z','M3 12L32 15L34 10L37 14L44 12L47 20L34 26L29 22L3 23L13 18Z'][i]+'"/><circle cx="43" cy="17" r="2.4" fill="white" stroke="#091e31"/></svg>'
let save={best:0,caught:0,log:[0,0,0,0,0,0],sound:true}
try{Object.assign(save,JSON.parse(localStorage.getItem('mb-river-1')))}catch{}
function persist(){try{localStorage.setItem('mb-river-1',JSON.stringify(save))}catch{}}
// Original Google Lyria tracks, one per lake. Decode only the current lake.
// The worker provides reel and water effects, plus music if AAC is unavailable.
let studio,requested=-1,playing=-1,stems=[],samples={},lastMix='',songRequest
// ElevenLabs effects are packed as a single mono file. Source offsets
// use 32 kHz frames. AudioContext may decode to a different sample rate.
const cueFrames={"whip":[0,22560],"plop":[22560,20480],"ratchet":[43040,4320],"brake":[47360,41600],"dive":[88960,42080],"spray":[131040,41536],"snap":[172576,11712],"camera":[184288,48960]}
let tackleReady=false
async function loadTackle(){
 try{
  const response=await fetch('tackle.wav?v=8.3')
  if(!response.ok)throw Error('No tackle audio')
  const bank=await ac.decodeAudioData(await response.arrayBuffer())
  const data=bank.getChannelData(0),scale=bank.sampleRate/32000
  const clips={}
  for(const [id,[start,length]] of Object.entries(cueFrames)){
   const part=data.subarray(Math.round(start*scale),Math.round((start+length)*scale))
   const clip=ac.createBuffer(1,part.length,bank.sampleRate)
   clip.getChannelData(0).set(part);clips[id]=clip
  }
  Object.assign(samples,clips);tackleReady=true
 }catch{/* The worker supplies effects offline. */}
}
function cue(id,rate=1,gain=.64,pan=0){
 if(!ac||!save.sound||!samples[id])return false
 const source=ac.createBufferSource(),level=ac.createGain()
 source.buffer=samples[id];source.playbackRate.value=rate;level.gain.value=gain
 source.connect(level)
 if(pan&&ac.createStereoPanner){
  const p=ac.createStereoPanner();p.pan.value=clamp(pan,-1,1);level.connect(p).connect(bus)
 }else level.connect(bus)
 source.start();return true
}
function mix(){
 if(!ac||!stems.length)return
 const fight=phase==='fight',warning=!!run||!!telegraph||staging>0
 const key=[phase,paused,warning,save.sound,fish?.id>=6,playing===stage].join('/')
 if(key===lastMix)return
 lastMix=key
 const quiet=!save.sound||phase==='menu'||playing!==stage
 const gains=stems.length===1
  ?[quiet?0:paused?.08:warning?.18:fight?(fish.id>=6?.41:.34):.27]
  :quiet?[0,0]:paused?[.19,0]:fight?[.52,warning?.38:fish.id>=6?.71:.54]:[.65,0]
 stems.forEach(({amp},i)=>amp.gain.setTargetAtTime(gains[i],ac.currentTime,warning?.035:.12))
}
function playScore(zone,buffers,start=0,loopStart=0,end=0){
 if(zone!==requested)return
 const t=ac.currentTime+.025
 stems.forEach(({src,amp})=>{amp.gain.setTargetAtTime(0,t,.05);src.stop(t+.3)})
 stems=buffers.map(buffer=>{
  const src=ac.createBufferSource(),amp=ac.createGain()
  src.buffer=buffer;src.loop=true;src.loopStart=loopStart;src.loopEnd=end||buffer.duration
  src.connect(amp).connect(bus);amp.gain.value=0;src.start(t,start);return {src,amp}
 })
 playing=zone;lastMix='';mix()
}
function loopSong(zone,buffer){
 const hz=buffer.sampleRate,mono=buffer.getChannelData(0)
 let start=0,end=mono.length
 while(start<end&&Math.abs(mono[start])<.008)start++
 while(end>start&&Math.abs(mono[end-1])<.008)end--
 if(end-start<4*hz)throw Error('Missing music')
 start=Math.max(0,start-Math.round(.01*hz))
 // Crossfade the last phrase into the opening. The first play preserves
 // the full attack. Subsequent loops skip the already mixed first phrase.
 const n=Math.floor(.65*hz)
 for(let c=0;c<buffer.numberOfChannels;c++){
  const channel=buffer.getChannelData(c)
  for(let i=0;i<n;i++){
   const angle=i/(n-1)*Math.PI/2
   channel[end-n+i]=channel[end-n+i]*Math.cos(angle)+channel[start+i]*Math.sin(angle)
  }
 }
 playScore(zone,[buffer],start/hz,(start+n)/hz,end/hz)
}
async function score(){
 if(!ac||!save.sound||requested===stage)return
 const zone=stage
 requested=zone
 songRequest?.abort();songRequest=null
 if(playing===zone){mix();return}
 const controller=songRequest=new AbortController()
 if(!studio&&window.Worker){
  try{
   studio=new Worker('score.js?v=7')
   studio.onmessage=({data:{name,tracks,zone,rate}})=>{
    function clip(data){
     const a=ac.createBuffer(data.length,data[0].length,rate)
     data.forEach((v,i)=>a.getChannelData(i).set(v))
     return a
    }
    if(name!=='score'){if(!tackleReady)samples[name]=clip(tracks);return}
    if(zone===requested&&playing!==zone)playScore(zone,[clip(tracks.slice(0,2)),clip(tracks.slice(2))])
   }
   studio.postMessage('effects')
  }catch{studio=null}
 }
 const deadline=setTimeout(()=>controller.abort(),12000)
 try{
  const response=await fetch('lake'+zone+'.m4a?v=8.2',{signal:controller.signal})
  if(!response.ok)throw Error('Missing track')
  const buffer=await ac.decodeAudioData(await response.arrayBuffer())
  if(controller===songRequest)loopSong(zone,buffer)
 }catch{
  if(controller===songRequest){songRequest=null;studio?.postMessage(zone)}
 }finally{clearTimeout(deadline)}
}

let ac,bus,noise
function audio(){
 if(!save.sound)return
 try{
 if(!ac){
 ac=new(window.AudioContext||window.webkitAudioContext)()
 bus=ac.createGain()
 loadTackle()
 const limiter=ac.createDynamicsCompressor()
 limiter.threshold.value=-12;limiter.ratio.value=5;limiter.attack.value=.005;limiter.release.value=.16
 bus.connect(limiter).connect(ac.destination);bus.gain.value=.63
 noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate)
 const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1
 const src=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain()
 src.buffer=noise;src.loop=true;f.frequency.value=630;g.gain.value=.082;src.connect(f).connect(g).connect(bus);src.start()
 }
 if(ac.state!=="running")ac.resume();score()
 }catch{}
}
function note(a,b,len=.12,delay=0,vol=.19,type='sine'){
 if(!ac||!save.sound)return
 const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+delay
 o.type=type;o.frequency.setValueAtTime(a,t);o.frequency.exponentialRampToValueAtTime(b,t+len)
 g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(vol,t+.009);g.gain.exponentialRampToValueAtTime(.0001,t+len)
 o.connect(g).connect(bus);o.start(t);o.stop(t+len+.03)
}
function fizz(hz,duration){
 if(!ac||!save.sound)return
 const o=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain(),t=ac.currentTime
 o.buffer=noise;f.type='bandpass';f.frequency.setValueAtTime(hz,t);f.frequency.exponentialRampToValueAtTime(hz*.25,t+duration)
 g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(.45,t+.04);g.gain.exponentialRampToValueAtTime(.0001,t+duration)
 o.connect(f).connect(g).connect(bus);o.start();o.stop(t+duration)
}
function jingle(notes){notes.forEach((n,i)=>note(n,n,.43,.09*i,.23,'triangle'))}
function soundUI(){document.querySelectorAll('.sound').forEach(b=>{b.innerHTML=icon(save.sound?'volume':'mute')+(b.classList.contains('plain')?'Sound '+(save.sound?'on':'off'):'');b.setAttribute('aria-label',save.sound?'Mute audio':'Turn on audio')})}
function toggleSound(){save.sound=!save.sound;persist();if(save.sound)audio();if(bus)bus.gain.value=save.sound?.63:0;soundUI();note(530,820)}
soundUI()
document.addEventListener('click',e=>{if(e.target.closest('.sound'))toggleSound()})
for(let i=0;i<44;i++){let b=document.createElement('i');let w=rand(1,4);b.style.cssText='width:'+w+'px;height:'+w+'px;left:'+rand(0,99)+'%;top:'+rand(66,110)+'%;animation-delay:-'+rand(0,4)+'s;animation-duration:'+rand(1.4,4)+'s';$('#foam').append(b)}
const images=['caster','f0','f1','f2','f3','f4','f5','f6','f7','f8','f9','river'].map(name=>{let i=new Image();i.src=name+'.webp';return i})
const bossNames=['Emberjaw','Glacier Fang','Thunderbelly','Sunscale']
const bossColors=['#ff6b32','#5eebff','#d972ff','#ffc12f']
const bossZones=['Cinder Falls','Frost Lake','Storm Hollow','Sunrise Peak']
let chase=false,lives=3,stage=0,choiceLock=null,sceneTime=0,flair=0
species.push(...bossNames.map((s,i)=>[s,7+i*2,12+i*3]))
while(save.log.length<10)save.log.push(0)
save.photos??=[null,null,null,null];save.records??=[0,0,0,0];save.medals??=[0,0,0,0];save.zone??=0;save.rush??=0
const chaseText=()=>landed===2?'Tap '+bossNames[stage]+'!':landed?'One more fish to lure '+bossNames[stage]+'!':'Tap a swimming fish!'
function arcadeHUD(){
 $('#round').textContent='♥'.repeat(lives)
 $('#round').style.color='#ff775c'
 $('#score').textContent=points.toLocaleString()
 $('#bossName').textContent=bossNames[stage]
 $('#bossZone').textContent=bossZones[stage]+'  ·  '+(landed===2?'Boss fight':landed+' / 2 caught')
 $('#bossImage').src='f'+(stage+6)+'.webp'
 water.style.setProperty('--accent',bossColors[stage])
}
function chaseStart(level=save.zone){
 loadLake(level);chase=true;stage=level;lives=3;fly=0;start()
}
function pickChase(browse=false){
 if(!browse&&!save.zone&&!save.log[6])return chaseStart(0)
 show('<h2>River bosses</h2><div class="list">'+bossNames.map((n,i)=>'<button style="--scenery:url(lake'+i+'.webp);--edge:'+bossColors[i]+'" class="entry '+(i===save.zone?'active':'')+'" '+(i>save.zone?'disabled':'')+' id="go'+i+'"><img class="'+(i>save.zone?'unknown':'')+'" src="f'+(i+6)+'.webp" alt=""><div><strong>'+n+'</strong><div class="detail">'+(i>save.zone?'Beat '+bossNames[i-1]:bossZones[i]+(save.records[i]?' · '+save.records[i].toLocaleString()+' pts':save.log[i+6]?' · Landed':'')+(save.medals[i]?' <b>'+ '★'.repeat(save.medals[i])+'</b>':''))+'</div></div></button>').join('')+'</div>',Object.fromEntries(bossNames.map((_,i)=>['go'+i,()=>chaseStart(i)])),close)
}
function chaseAim(){
 loadLake(stage+1)
 const boss=landed===2
 if(boss){const print=new Image();print.src='prize'+stage+'.webp'}
 choiceLock=null;sceneTime=0;choice=boss?0:1;power=.73;arcadeHUD()
 const types=[[1,0,4],[2,4,3],[0,3,2],[4,1,3]][stage]
 spots=Array.from({length:boss?1:3},(_,i)=>({i,weight:boss?1:[.45,.78,.32][i],gold:boss,shift:0,id:boss?6+stage:types[(i+cast)%3]}))
 $('#spots').innerHTML=spots.map(s=>'<button id="spot'+s.i+'" aria-label="Catch '+species[s.id][0]+'"></button>').join('')
 spots.forEach(s=>{const el=$('#spot'+s.i);el.onpointerdown=e=>{if(e.button===0&&e.isPrimary&&phase==='aim'&&!paused){e.preventDefault();hookMoving(s)}};el.onclick=()=>{if(phase==='aim'&&!paused)hookMoving(s)}})
 setPhase('aim','','',chaseText())
 updateTargets()
 if(cast===1||boss){
  const intro=$('#intro')
  intro.hidden=false
  intro.innerHTML='<small>'+(boss?'RIVER BOSS':'STAGE 0'+(stage+1)+' / 04')+'</small><strong>'+(boss?bossNames[stage]:bossZones[stage])+'</strong>'
  intro.getAnimations?.().forEach(a=>{a.currentTime=0;a.play()})
  water.classList.add('opening')
 }
 if(boss){note(96,45,.57);jingle([220,277,330,440])}
}
function updateTargets(){
 for(const s of spots){
 const raw=swimmer(s.i),camera=surfaceCamera(),a={x:raw.x*camera.zoom+camera.x,y:raw.y*camera.zoom+camera.y,r:raw.r*camera.zoom},b=$('#spot'+s.i)
 b.style.cssText='left:'+a.x+'px;top:'+a.y+'px;width:'+Math.max(78,a.r*2.25)+'px;height:'+Math.max(66,a.r*1.54)+'px'
 }
}
function swimmer(i){
 const s=spots[i],big=s.gold
 const t=sceneTime*(.88+.09*i+stage*.05)+i*2.6
 const xm=big?(tall?.52:.62):tall?[.23,.51,.775][i]:[.36,.59,.816][i]
 const ym=big?.48:tall?[.44,.604,.428][i]:[.48,.66,.465][i]
 // Separate heading, depth and tail phases. An accelerating stroke is
 // followed by a glide, with a banked turn at either end of the run.
 const lap=t+.16*Math.sin(t*2+i)+.044*Math.sin(t*4.4)
 const vx=Math.cos(lap),turn=1-ease(Math.abs(vx)/.43),heading=vx>=0?-1:1
 const depth=Math.cos(lap+.41*i),stride=Math.sin(2.1*t+i)
 const r=U*(big?(tall?.224:.2):(.107+s.weight*.048)*(tall?1:1.08))*(1+.066*depth)
 const x=W*(xm+Math.sin(lap)*(big?.175:tall?.078:.089))
 const baseY=H*(ym+.046*depth+.014*stride)
 const age=(t+i*.54+(big?.08:1.6))%(big?3.9:5.45)
 const fraction=clamp01(age/(big?1.04:.89))
 const leap=reduced?0:4*fraction*(1-fraction)*(1-.32*turn)
 const y=baseY+r*(.054*Math.sin(4.1*t)-leap*(big?.65:.91))
 const pitch=.14*Math.sin(lap)+.065*stride+.64*(1-2*fraction)*ease(leap*3)
 const tail=t*6.3+.89*Math.sin(2.3*t+i)+.34*Math.sin(t*4)+i*5
 const yaw=PI*(1-ease((.43-vx)/.86))+.09*Math.sin(2*t)*Math.sign(-vx)*(1-turn)
 return {x,y,r,leap,heading,baseY,angle:lap,turn,depth,pitch,tail,age,yaw}
}
function hookMoving(s){
 audio();incomingCam=surfaceCamera();powerWind=0;flair=0;choice=s.i;choiceLock=swimmer(choice)
 const [name,min,max]=species[s.id]
 quality=choiceLock.leap>.35?2:1
 fish={id:s.id,name,kg:+(min+(max-min)*clamp(rand(.1,.29)+.55*s.weight+.12*quality,0,1)).toFixed(2),level:s.gold?.76+.08*stage:.13+.29*s.weight+.07*stage+.1*landed}
 setPhase('cast','','',quality===2?'Air catch! +150':'Here we go!',true)
 cue('whip',1,.77,choiceLock.x/W-.5)||fizz(3400,.64)
}
function newTarget(s){
 const a=choiceLock||swimmer(s.i),{x,y,r,baseY,leap,heading,turn}=a
 const w=r*(1-.58*turn)
 ctx.save()
 ellipse(x,baseY+r*.17,w*(.91-.18*leap),r*.14,'#00243775')
 ripples(x,baseY,w*.95,.18*s.i)
 // Wakes spread from the caudal fin. Their older ends trail behind
 // the fish, widening in the water rather than rotating with the head.
 for(let side of [-1,1]){
  ctx.beginPath()
  for(let n=0;n<=15;n++){
   const u=n/15,xp=x+heading*w*(.54+u*.94)
   const yp=baseY+r*(side*(.04+.32*u)+.047*Math.sin(u*8-a.tail))
   ctx.lineTo(xp,yp)
  }
  line('rgba(204,249,248,'+(.54*(1-turn))+')',1.3)
 }
 ctx.save()
 ctx.translate(x,y);ctx.rotate(a.pitch*Math.cos(a.yaw))
 ctx.globalAlpha*=.83+.17*leap
 ctx.shadowColor=s.gold?bossColors[stage]:'#042b42'
 ctx.shadowBlur=s.gold?18:4
 swimImage(s.id,r*2,r*(s.gold?1.33:1.12),a.tail,a.yaw)
 ctx.restore()
 // Surface refraction follows the local wave, clipped to the body.
 if(leap<.64){
  ctx.save();ctx.translate(x,baseY)
  ctx.beginPath();ctx.ellipse(0,0,w,.48*r,0,0,TAU);ctx.clip()
  ctx.beginPath()
  for(let j=-18;j<=18;j++)ctx.lineTo(j*w/18,r*(.03+.038*Math.sin(clock*5+j*.72)+.014*Math.cos(clock*7-j)))
  line('#c2ffff90',1.4)
  ctx.lineTo(w,r);ctx.lineTo(-w,r);ctx.closePath()
  const tint=ctx.createLinearGradient(0,0,0,.47*r)
  tint.addColorStop(0,'#38899864');tint.addColorStop(1,'#022f4bb0')
  ctx.globalAlpha*=1-ease(leap/.64);ctx.fillStyle=tint;ctx.fill();ctx.restore()
 }
 if(!reduced){
  const u=a.age-(s.gold?.91:.76)
  if(u>0&&u<.9)ellipse(x,baseY,w*(.39+u*1.55),r*(.09+u*.43),'rgba(226,255,255,'+(.87-u*.93)+')',2)
  for(let j=0;j<22;j++){
   const age=(j%2?u:a.age)-j*.004
   if(age<0||age>.58)continue
   const d=age/.58
   ellipse(x+Math.sin(j*53)*w*(.34+1.14*d),baseY-r*2.3*d*(1-d)*Math.abs(Math.sin(j*17)),1.8,2.5,'rgba(224,255,255,'+(1-d)+')')
  }
 }
 ctx.restore()
}

// Store the wall-clock time where the catch happened, even after travel.
if(!Array.isArray(save.prints))save.prints=[]
function takePrint(gain){
 const now=new Date()
 const entry={id:fish.id,kg:fish.kg,gain,zone:chase?stage:-1,when:now.getTime()-now.getTimezoneOffset()*60000}
 save.prints.unshift(entry)
 save.prints.length=Math.min(save.prints.length,30)
 cue('camera',1,.92)
}
function printView(entry){
 const {id,zone,when}=entry, name=species[id][0],boss=id>=6
 const place=zone<0?'Mountain River':bossZones[zone]
 const date=new Date(when)
 const stamp=Number.isFinite(when)?date.toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'})+' · '+date.toLocaleTimeString('en-US',{timeZone:'UTC',hour:'numeric',minute:'2-digit'}):''
 const img=boss?'prize'+(id-6)+'.webp':'f'+id+'.webp'
 const scenery=zone<0?'river.webp':'lake'+zone+'.webp'
 return '<figure class="photocard instant '+(boss?'legend':'wild')+'" style="--water:url('+scenery+')"><img src="'+img+'" alt="'+name+' catch at '+place+'"><figcaption><h2>'+name+'</h2><span>'+place+'</span>'+(stamp?'<time>'+stamp+'</time>':'')+'</figcaption></figure>'
}
function receipt(entry,heading,extra,buttons){
 return printView(entry)+'<div class="receipt"><div class="tagline">'+heading+'</div><div class="weight">'+entry.kg.toFixed(2)+' kg <span>·</span> +'+entry.gain.toLocaleString()+' pts</div>'+extra+buttons+'</div>'
}
function viewPrint(n){
 const list=save.prints
 const nav='<div class="printNav"><button id="newer" '+(n===0?'disabled':'')+'>‹ Newer</button><span>'+(n+1)+' / '+list.length+'</span><button id="older" '+(n===list.length-1?'disabled':'')+'>Older ›</button></div>'
 show(receipt(list[n],'Catch album',nav,button('albumBack','Catch log')),{newer:()=>viewPrint(n-1),older:()=>viewPrint(n+1),albumBack:()=>journal()},()=>journal())
}
function chaseResult(won,titleText,tip){
 phase='result'
 if(!won){
 lives--;lastTip=tip;note(310,95,.38)
 if(!lives){chaseFinish(false);return}
 show('<div class="kicker">'+lives+' '+(lives===1?'life':'lives')+' left</div><h2>'+titleText+'</h2><p>'+tip+'</p>'+button('again','Try again')+'<button class="plain" id="home">Main menu</button>',{again:nextCast,home:title})
 return
 }
 const gain=Math.round(fish.kg*100)+quality*75+bonus+(fish.id>=6?500:0)
 points+=gain;landed++;save.caught++;takePrint(gain)
 const first=!save.log[fish.id],record=fish.kg>save.log[fish.id]
 save.log[fish.id]=Math.max(save.log[fish.id],fish.kg);save.rush=Math.max(save.rush,points)
 const newBest=points>save.records[stage]&&save.records[stage]>0
 if(landed===3){
  save.records[stage]=Math.max(save.records[stage],points)
  save.medals[stage]=Math.max(save.medals[stage],1+Number(lives===3)+Number(misses===0))
  save.zone=Math.max(save.zone,Math.min(3,stage+1))
  loadLake(stage+1)
 }
 persist();jingle([554,659,880])
 if(landed===3){chaseFinish(true,newBest);return}
 const extra='<div class="detail">Best chain ×'+bestChain+' · '+turns+(turns===1?' pull':' pulls')+'</div><div class="encounter"><img src="f'+(stage+6)+'.webp" alt=""><strong>'+(landed===1?'One more catch to lure '+bossNames[stage]+'!':bossNames[stage]+' surfaced!')+'</strong></div>'
 show(receipt(save.prints[0],first?'Added to catch log':record?'Personal best':'Catch '+landed+' / 2',extra,button('next',landed===2?'Face the boss':'Keep fishing')),{next:nextCast})
}
function awardView(i,kg,total,stars,record=false,archive=false){
 const completed=[true,stars[1],stars[2]]
 const starNames=['Boss caught','Full lives','Clean pulls']
 const name=bossNames[i],header=archive?'Trophy album':i===3?'River champion!':record?'New stage best!':'Boss caught!'
 return printView({id:i+6,zone:i,when:archive?save.photos[i]?.when:save.prints[0]?.when})+
 '<div class="receipt"><div class="tagline">'+header+'</div>'+
 '<div class="weight">'+kg.toFixed(2)+' kg <span>·</span> '+total.toLocaleString()+' pts</div>'+
 '<div class="badges">'+starNames.map((n,j)=>'<div class="'+(completed[j]?'earned':'')+'"><i>★</i>'+n+'</div>').join('')+'</div>'+
 '<div class="detail">'+(archive?'Best scoring catch':('Stage best <b>'+save.records[i].toLocaleString()+'</b> · '+turns+' pulls'))+'</div>'+
 (archive?button('albumBack','Catch log'):button('again',i<3?'Next · '+bossZones[i+1]:'Fish again')+'<button class="textBtn" id="home">Main menu</button>')+'</div>'
}
function openAlbum(i){
 const a=save.photos[i]
 if(a)show(awardView(i,a.kg,a.points,a.stars,false,true),{albumBack:()=>journal()},()=>journal())
}
function chaseFinish(won,record=false){
 phase='summary'
 if(won){
  const stars=[true,lives===3,misses===0]
  const a=save.photos[stage]
  if(!a||points>=a.points)save.photos[stage]={kg:fish.kg,points,stars,when:save.prints[0].when}
  persist()
  show(awardView(stage,fish.kg,points,stars,record),{again:()=>chaseStart((stage+1)%4),home:title})
  if(save.sound)stars.forEach((on,i)=>{if(on)note(660*2**(i/3),660*2**(i/3),.51,.53+i*.115,.14,'triangle')})
  return
 }
 show('<div class="kicker">'+bossZones[stage]+'</div><h2>Out of lives</h2><img class="preview" src="f'+fish.id+'.webp" alt=""><h3>'+fish.name+' escaped!</h3><div class="prize">'+points.toLocaleString()+' pts</div><div class="detail">Stage best '+save.records[stage].toLocaleString()+' pts</div><p>'+lastTip+'</p>'+button('again','Try again')+'<button class="plain" id="home">Main menu</button>',{again:()=>chaseStart(stage),home:title})
}
let lastTip=''
let phase='menu',paused=false,cast=0,points=0,landed=0,biggest=null,fly=0,choice=0,spots=[],quality=0,power=0,elapsed=0,clock=0,hold=false,fish,dist,stress,lastClick,delay,drift,roundBest,particles=[],jump=0,grace=0
const show=(html,handlers={},cancel=null)=>{
 paused=true;drag=null;hold=false;act.classList.remove('down')
 overlay.dataset.view=html.includes('photocard')?'award':html.includes('catchlist')?'journal':html.includes('id="go0"')?'stages':html.includes('id="resume"')?'pause':html.includes('class="preview"')?'prize':'guide'
 overlay.style.setProperty('--window-art','url('+(phase==='menu'?'river':chase?'lake'+stage:'river')+'.webp)')
 overlay.style.setProperty('--zone',phase!=='menu'&&chase?bossColors[stage]:'#46e7ff')
 panel.innerHTML=(cancel?'<button class="circle" id="close" aria-label="Close">'+icon('cross')+'</button>':'')+html
 panel.scrollTop=0;overlay.hidden=false;menu.inert=true;water.inert=true
 for(let [key,fn] of Object.entries(handlers))$('#'+key).onclick=fn
 if(cancel)$('#close').onclick=cancel
 panel.querySelector('button')?.focus({preventScroll:true})
}
function close(){overlay.hidden=true;menu.inert=false;water.inert=false;paused=false;last=performance.now()}
function title(){clearDuel();close();phase='menu';water.hidden=true;menu.hidden=false;$('#start').focus({preventScroll:true})}
const button=(id,caption)=>'<button class="gold" id="'+id+'"><span>'+caption+'</span></button>'
function info(back=close){
 if(chase)return show('<h2>Boss chase</h2><p>Tap a moving fish. Catch two to bring out the boss.</p><p>Tap repeatedly to reel it in. Ease off near red. When the fish runs, swipe in the direction shown.</p><p>Watch for a warning before each boss run. Some bosses chain swipes. Miss two pulls in one fight and you lose a life. Beat all four bosses to claim the river.</p>'+button('ok','Got it'),{ok:back},back)
 show('<h2>How to play</h2><p>Five casts. Score points for weight, accurate casting and quick hooks.</p><div class="list">'+[
 ['hook','Pick a ripple','Tap a ring to aim. Tap your fly to switch between bass and trout flies.'],
 ['play','Cast','Hold Cast and release in the gold zone for a bigger catch.'],
 ['help','Wait for the bite','Let the fly drift. Tap Hook as soon as you see STRIKE!'],
 ['reel','Reel and pull','Tap to reel. Slow down near red. When the fish runs, swipe as shown anywhere on the screen. Miss two pulls and it escapes.']
 ].map(([i,h,t])=>'<div class="entry">'+icon(i)+'<div><strong>'+h+'</strong><div class="detail">'+t+'</div></div></div>').join('')+'</div>'+button('ok','Got it'),{ok:back},back)
}
function journal(back=close){
 const trophies=save.photos.map((a,i)=>a?'<button class="photoButton" id="photo'+i+'" aria-label="View '+bossNames[i]+' trophy"><img alt="" src="prize'+i+'.webp"><span>'+bossNames[i]+'</span></button>':'').join('')
 const album=Object.fromEntries(save.photos.flatMap((a,i)=>a?[['photo'+i,()=>openAlbum(i)]]:[]))
 const roll=save.prints.length?'<button class="roll" id="roll"><img src="'+(save.prints[0].id>=6?'prize'+(save.prints[0].id-6)+'.webp':'f'+save.prints[0].id+'.webp')+'" alt="">Catch album · '+save.prints.length+' ›</button>':''
 if(roll)album.roll=()=>viewPrint(0)
 show('<h2>Catch log</h2><p><b>'+save.log.filter(Boolean).length+' / 10</b> collected &nbsp; · &nbsp; <b>'+save.caught+'</b> landed</p>'+roll+(trophies?'<div class="album">'+trophies+'</div>':'')+'<div class="list catchlist">'+species.map(([s],i)=>'<div class="entry '+(save.log[i]?'known':'missing')+'"><img class="'+(!save.log[i]?'unknown':'')+'" src="f'+i+'.webp" alt=""><div><strong>'+s+'</strong><div class="detail">'+(save.log[i]?'Best '+save.log[i].toFixed(2)+' kg':i>5?bossZones[i-6]:i===5?'Five casts mode':i===0||i===3?'Try the popper.':'Try the caddis.')+'</div></div></div>').join('')+'</div><p>'+icon('trophy')+' Best round &nbsp;<b>'+save.best.toLocaleString()+' pts</b><br>Best chase &nbsp;<b>'+save.rush.toLocaleString()+' pts</b></p>'+button('map','River bosses'),{...album,map:()=>pickChase(true)},back)
}
const songTitles=['Red Maple Cast','Beneath Frozen Arches','Tighten the Drag','Strike at the Azure Summit']
function pause(){
 if(phase==='menu'||paused)return
 if(phase==='power')setPhase('aim','Hold to cast','hook','Hold Cast, then release in gold.')
 show('<h2>Paused</h2><p>'+(chase?bossZones[stage]:'Cast '+cast+' of 5')+' &nbsp; · &nbsp; '+points+' pts</p>'+(playing===stage&&stems.length===1?'<div class="detail">♫ '+songTitles[stage]+'</div>':'')+button('resume','Resume')+'<button class="plain sound"></button><button class="plain" id="guide">How to play</button><button class="plain" id="exit">End round</button>',{resume:close,guide:()=>info(()=>{close();pause()}),exit:()=>chase?title():finish(true)},close)
 soundUI()
}
function pickFly(){
 show('<h2>Fly box</h2><div class="list">'+flies.map(([s,t],i)=>'<button id="pick'+i+'" class="entry '+(i===fly?'active':'')+'">'+flyArt(i)+'<div><strong>'+s+'</strong><div class="detail">'+t+'</div></div></button>').join('')+'</div><p class="detail">Gold ripples attract the golden bass with any fly.</p>',Object.fromEntries(flies.map((_,i)=>['pick'+i,()=>{fly=i;close();updateFly();note(700,980)}])),close)
}
function updateFly(){flyBtn.innerHTML=flyArt(fly)+'<div>'+flies[fly][0]+'<br><small>Change fly</small></div>'}
$('#start').onclick=()=>pickChase()
$('#journal').onclick=()=>journal()
$('#how').onclick=()=>{chase=false;start()}
$('#pauseBtn').onclick=pause
flyBtn.onclick=pickFly
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();ac?.suspend()}else if(save.sound)ac?.resume()})
function start(){
 water.classList.toggle('chase',chase);water.dataset.zone=chase?stage:'classic';if(!chase)stage=0
 $('#castTitle').textContent=chase?'':'Cast'
 $('#round').style.color=''
 $('#bossCard').hidden=!chase
 audio();jingle([392,494,587,784]);close();menu.hidden=true;water.hidden=false
 points=landed=cast=0;biggest=null;roundBest=save.best;size();nextCast()
}
function label(s,bite=false){if(hint.innerHTML!==s)hint.innerHTML=s;hint.classList.toggle('bite',bite)}
function setPhase(p,caption,ico,msg,disabled=false){
 $('#intro').hidden=true;water.classList.remove('opening');phase=p;elapsed=0;label(msg,p==='strike');act.disabled=disabled;act.firstElementChild.innerHTML=(ico?icon(ico):'')+caption
 act.classList.remove('down');hold=false
 $('#spots').hidden=p!=='aim';flyBtn.hidden=p!=='aim';meter.hidden=!['power','fight'].includes(p);meter.classList.toggle('fight',p==='fight')
 $('#progress').hidden=p!=='fight';$('#meterLabel').textContent=p==='power'?'Cast accuracy':'Tension'
}
function nextCast(){
 clearDuel()
 close();cast++;particles=[];jump=0;choice=1
 if(chase)return chaseAim()
 $('#round').textContent=cast+' / 5';$('#score').textContent=points.toLocaleString()
 const prize=landed>=2&&(!spots.some(s=>s.gold&&s.taken)||cast===5)
 spots=[0,1,2].map((i)=>({i,weight:[.25,.53,.83][(i+cast+1)%3],gold:prize&&i===cast%3,shift:rand(-.024,.024)}))
 $('#spots').innerHTML=spots.map(s=>'<button aria-label="'+(s.gold?'Golden bass':s.weight>.6?'Large fish':s.weight>.4?'Medium fish':'Small fish')+' ripple" id="spot'+s.i+'"></button>').join('')
 for(const s of spots)$('#spot'+s.i).onclick=()=>{if(phase==='aim'){choice=s.i;note(530,820);label(s.gold?'Golden bass! Release in gold.':'Hold Cast, then release in gold.');targetUI()}}
 setPhase('aim','Hold to cast','hook',prize?'Tap the gold ripple for a golden bass!':'Tap a ripple to aim, then hold Cast.')
 targetUI();updateFly()
}
function targetUI(){if(chase){updateTargets();return}spots.forEach(s=>{let b=$('#spot'+s.i);let a=spotPos(s.i);b.style.cssText='left:'+a.x+'px;top:'+a.y+'px;width:'+Math.max(66,a.r*2.4)+'px;height:'+Math.max(56,a.r*1.65)+'px';b.setAttribute('aria-pressed',s.i===choice)})}
function powerUI(){
 power=1-Math.abs((elapsed*1.02)%2-1)
 $('.meter i').style.left=power*100+'%';$('#metric').textContent=power>=.6&&power<=.82?'Release!':'Aim for gold'
}
function press(){
 if(paused)return
 audio()
 if(phase==='aim'&&chase){hookMoving(spots[choice]);return}
 if(phase==='aim'){setPhase('power','Release in gold','hook','Release when the marker hits gold.');powerUI();note(300,610,.45)}
 else if(phase==='strike'){
 beginFight();return
 }else if(phase==='fight'){tapReel();return}
 else return
 hold=true;act.classList.add('down')
}
function release(){
 hold=false;act.classList.remove('down')
 if(phase!=='power'||paused)return
 powerWind=ease(power)*.32;quality=power>=.60&&power<=.82?2:power>.36&&power<.96?1:0
 const s=spots[choice],pool=fly===0?[0,3]:fly===1?[1,2,4]:[0,1,2,3,4],id=s.gold?5:pool[Math.floor(rand(0,pool.length))]
 s.taken=true
 const [name,min,max]=species[id],sizeFactor=clamp(.53*s.weight+quality*.13+rand(.01,.22)+(fly===2?.15:0),0,1)
 fish={id,name,kg:+(min+(max-min)*sizeFactor).toFixed(2),level:clamp(sizeFactor*.58+(id===5?.4:0)+(fly===2?.12:0),.1,1)}
 drift=rand(1.5,3.1);delay=1.65+quality*.22-fish.level*.34
 setPhase('cast','Casting…','',''+['Short cast','Good cast!','Perfect cast!'][quality],true);cue('whip')||fizz(3400,.7)
}
const combo=$('#combo'), timer=$('#timer'), strain=$('#strain')
const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const commands=[{name:'left',x:-1,y:0},{name:'right',x:1,y:0},{name:'up',x:0,y:-1}]
let run=null,drag=null,levels=[],streak=0,hot=0,impact=0,bonus=0,bestChain=0,turns=0,misses=0,turn=0,beat=0,glow=0,subtitle='',notice=0,dir=1,shoal=[],bias=0,shake=0,previous=-1
function clearDuel(){
 telegraph=null;staging=0;water.classList.remove('warning','bossDuel')
 $('#marks').innerHTML='';$('#marks').hidden=true
 water.classList.remove('duel','hooked','pulling','tight','landing','opening')
 combo.hidden=strain.hidden=true;run=null;drag=null
 act.style.removeProperty('--turn')
}
function beginFight(){
 const shot=new Image()
 shot.src=fish.id<6?'f'+fish.id+'.webp':'prize'+(fish.id-6)+'.webp'
 chaseX=W>H&&H<=550?.335:.5;chaseY=.42;velocity=0
 deepZoom=1.28;turnPhase=chase&&choiceLock?.heading<0?PI:0
 dir=turnPhase?-1:1;lineAnchor=chase?clamp(choiceLock.x/W,.15,.85):.38
 recoilX=recoilY=attackAge=staging=groupStep=runCount=0;telegraph=null
 mirrored=stage>0&&Math.random()<.5
 fish.quick=!chase&&elapsed<.53
 dist=0;stress=.42;grace=0;lastClick=-1;turn=streak=turns=misses=bonus=hot=impact=glow=bestChain=beat=bias=shake=notice=0
 run=null;drag=null;previous=-1;face=dir;finPhase=0;shoal=[]
 levels=fish.id===5?[.19,.4,.61,.82]:fish.level>.52?[.25,.53,.79]:[.32,.72]
 if(chase)levels=fish.id>=6?bossMarks[stage].slice():landed?[.31,.7]:[.48]
 const boss=fish.id>=6
 water.classList.toggle('bossDuel',boss)
 $('#marks').hidden=false
 $('#marks').innerHTML=levels.map((v,i)=>'<i style="left:'+v*100+'%">'+(boss&&bossMoves[stage][i].length>1?bossMoves[stage][i].length:'')+'</i>').join('')
  setPhase('fight','Tap to reel','reel','Fish on! Tap to reel.')
 water.classList.add('duel');water.classList.toggle('hooked',fish.id===5)
 fightUI();jingle([440,660,880]);cue('dive',.92,.84)||fizz(2600,.75);navigator.vibrate?.(32)
}
function flash(text,time=.8){
 subtitle=text;notice=time
 combo.innerHTML=text;combo.hidden=false
 if(!reduced)combo.animate?.([{scale:.85,opacity:.4},{scale:1.1,opacity:1,offset:.4},{scale:1,opacity:1}],{duration:200})
}
// Each group is a single run. A follow-up changes the direction without
// requiring an intervening burst of reel taps.
const bossMoves=[
 [[0],[1],[2]],
 [[2],[0],[2],[1]],
 [[0,1],[1,0],[2]],
 [[2],[1,0],[2,0,1]]
]
const bossMarks=[[.26,.56,.8],[.17,.4,.62,.83],[.22,.53,.81],[.17,.45,.76]]
let incomingCam=null,deepZoom=1,telegraph=null,groupStep=0,runCount=0,staging=0,counterSide=0,lineAnchor=.2
let recoilX=0,recoilY=0,attackAge=0,turnPhase=0,turnFrom=1,mirrored=0
function nextMove(){
 const group=bossMoves[stage][runCount]
 let pick=group[groupStep]
 if(mirrored&&pick!==2)pick=1-pick
 return {pick,count:group.length}
}
function warnBoss(){
 water.classList.remove('tight');combo.hidden=true;fightUI()
 const {pick}=nextMove()
 telegraph={...commands[pick],time:0,duration:[.58,.74,.43,.47][stage]}
 water.classList.add('warning')
 label(waters[stage].move+' coming!')
 act.firstElementChild.innerHTML='Get ready'
 note(158,84,.27,0,.13,'triangle')
 if(!reduced)navigator.vibrate?.(16)
}
function pullPrompt(){
 if(fish.id<6)return 'Fish running! Swipe '+run.name+'!'
 return waters[stage].move+(run.count>1?' · '+(groupStep+1)+' / '+run.count:'')+'!'
}
function unitPull(){
 const boss=fish.id>=6
 const {pick,count}=boss?nextMove():{pick:previous<0?Math.floor(rand(0,2)):(previous+1+Math.floor(rand(0,2)))%3,count:1}
 water.classList.remove('warning')
 telegraph=null;previous=pick
 const duration=(turns+misses===0?2.65:boss?[2.15,1.92,1.67,1.51][stage]:2.3-.6*fish.level)+(groupStep?.18:0)
 run={...commands[pick],duration,left:duration,drag:0,wrong:0,count}
 if(run.x)dir=run.x
 attackAge=0;staging=0;drag=null;stress=.46;grace=0
 water.classList.add('pulling');water.classList.remove('tight')
 strain.hidden=false;timer.style.transform='scaleX(1)'
 act.firstElementChild.innerHTML='Swipe '+run.name+'!'
 label(pullPrompt())
 combo.hidden=true
 note(185,650,.27,0,.13);cue('brake',.93,.78,-run.x*.63)||fizz(2400,.4)
 navigator.vibrate?.([20,30,20]);shake=.44
}
function handlePull(ok){
 if(!run)return
 const perfect=run.left>run.duration*.55
 const next=ok&&groupStep+1<run.count
 counterSide=run.x
 recoilX=run.x*(ok?.066:-.052);recoilY=(run.y||-.15)*(ok?.06:-.05)
 run=drag=null;strain.hidden=true;water.classList.remove('pulling')
 act.firstElementChild.innerHTML=icon('reel')+'Tap to reel'
 lastClick=elapsed;stress=.41;grace=0
 if(ok){
  turns++;bonus+=perfect?100:50;impact=1;glow=1;shake=.43
  cue('plop',1.2,.41,counterSide*.48)
  navigator.vibrate?.(32)
  if(next){
   groupStep++;staging=.32
   flash(perfect?'Perfect! <b>+100</b>':'Great! <b>+50</b>',.31)
   label('Pull again!');act.firstElementChild.innerHTML='Get ready'
   jingle([587,880]);fightUI();return
  }
  if(fish.id>=6)runCount++
  groupStep=0;levels.shift();dist+=.044;hot=1.25
  flash(perfect?'Perfect pull! <b>+100</b>':'Great pull! <b>+50</b>',.8)
  jingle([659,988,1318])
 }else{
  misses++;streak=0;dist=Math.max(0,dist-.13);shake=.76;hot=0
  note(370,98,.35);flash('Lost ground!',.8)
  if(misses>=2){result(false,'It got away!','Swipe in the arrow’s direction when the fish runs. Start anywhere on the water.');return}
 }
 fightUI()
}
function tapReel(){
 if(run||telegraph||staging>0||paused||phase!=='fight'||elapsed-lastClick<.072)return
 if(stress>=.94&&chase&&landed===0){stress=.82;flash('Slow down!',.36);return}
 if(stress>=.94){cue('snap');result(false,'Line snapped!','Slow your taps when the tension marker gets close to red.');return}
 const cadence=elapsed-lastClick
 lastClick=elapsed;turn+=104;act.style.setProperty('--turn',turn+'deg')
 const inGreen=stress>=greenLow&&stress<=greenHigh
 streak=inGreen?(cadence<.62?streak+1:1):0;bestChain=Math.max(bestChain,streak)
 stress=Math.min(1,stress+(hot>0?.058:.078+fish.level*.014))
 dist+=((inGreen?1:.59)+(hot>0?.46:0)+Math.min(.18,streak*.02))/(chase?(fish.id>=6?40+stage*7:landed?24:18):18+fish.level*23+(fish.id===5?11:0))
 impact=1
 if(!cue('ratchet',.88+stress*.35+rand(-.04,.04),.92))note(350+stress*600,136,.055,0,.13,'triangle')
 if(streak>0&&streak%5===0){bonus+=25;note(980,1450,.16);flash(streak+' chain! <b>+25</b>',.53)}
 if(stress>greenHigh){label('Easy! Let the tension drop.');water.classList.add('tight');act.firstElementChild.innerHTML='Ease off';navigator.vibrate?.(12);note(150,65,.12,0,.095)}
 if(levels.length&&dist>=levels[0]){if(fish.id>=6)warnBoss();else unitPull()}
 else if(dist>=1){dist=1;fightUI();phase='land';elapsed=0;water.classList.remove('tight');act.disabled=true;act.firstElementChild.innerHTML='Landed!';flash('Fish landed!',.65);label('In the net!');navigator.vibrate?.([27,25,45])}
}
function beginPointer(e){
 if(paused||e.button!==0||!e.isPrimary||e.target.closest('#pauseBtn'))return
 if(phase!=='fight'&&phase!=='strike'&&!act.contains(e.target))return
 if(!['strike','fight','aim'].includes(phase))return
 e.preventDefault()
 const root=act.contains(e.target)?act:water
 root.setPointerCapture(e.pointerId)
 drag={x:e.clientX,y:e.clientY,id:e.pointerId}
 if(phase==='fight'&&run)return
 press()
}
water.onpointerdown=beginPointer
water.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId||paused)return
 if(telegraph&&telegraph.time>telegraph.duration-.16&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>28){
  const held=drag;unitPull();drag=held
 }
 if(!run)return
 let dx=e.clientX-drag.x,dy=e.clientY-drag.y
 let target=clamp(U*.135,39,72),along=dx*run.x+dy*run.y,cross=Math.abs(dx*run.y-dy*run.x)
 run.drag=clamp(along/target,0,1)
 if(along>=target&&along>cross*.72){handlePull(true);return}
 if(along<-target*.7||cross>target*1.3){
  run.wrong=.45;drag.x=e.clientX;drag.y=e.clientY;note(155,80,.1)
 }
}
water.onpointerup=e=>{if(e.isPrimary){drag=null;if(run)run.drag=0;release()}}
water.onpointercancel=()=>{drag=null;if(phase==='power')setPhase('aim','Hold to cast','hook','Hold Cast, then release in gold.');else release()}
water.oncontextmenu=e=>e.preventDefault()
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if(paused)$('#close')?.click();else pause()}
 if(paused||phase==='menu')return
 if(e.code==='Space'){e.preventDefault();if(!e.repeat)press()}
 if(phase==='aim'&&['1','2','3'].includes(e.key)&&spots[+e.key-1])$('#spot'+(+e.key-1)).click()
 if(phase==='fight'&&telegraph&&!e.repeat&&e.key.startsWith('Arrow')&&telegraph.time>telegraph.duration-.16)unitPull()
 if(phase==='fight'&&run&&!e.repeat&&e.key.startsWith('Arrow')){
 e.preventDefault()
 if(e.key.toLowerCase()==='arrow'+run.name)handlePull(true)
 else run.wrong=.45
 }
})
document.addEventListener('keyup',e=>{if(e.code==='Space'&&!paused)release()})
function fightStep(dt){
 impact=Math.max(0,impact-dt*6);hot=Math.max(0,hot-dt);notice-=dt;glow=Math.max(0,glow-dt*2.9);shake=Math.max(0,shake-dt*4)
 if(phase==='land'){
  if(elapsed>.49&&water.classList.contains('duel')){
   water.classList.remove('duel');water.classList.add('landing');cue('spray',.94,.87)||fizz(4200,.53);jingle([660,990,1320])
  }
  if(elapsed>(reduced?.69:1.34)){water.classList.remove('landing');result(true)}
  return
 }
 if(phase!=='fight')return
 if(elapsed>.82)water.classList.remove('hooked')
 if(playing!==stage&&beat<=elapsed&&!songRequest)playBeat()
 recoilX*=Math.exp(-dt*5);recoilY*=Math.exp(-dt*5)
 if(telegraph){
  telegraph.time+=dt
  if(telegraph.time>=telegraph.duration){const held=drag;unitPull();drag=held}
  return
 }
 if(staging>0){staging=Math.max(0,staging-dt);if(staging===0)unitPull();return}
 attackAge+=dt
 if(run){
 run.left-=dt;run.wrong-=dt
 timer.style.transform='scaleX('+clamp(run.left/run.duration,0,1)+')'
 label(run.wrong>0?'Swipe '+run.name+'!': pullPrompt() )
 if(run.left<=0)handlePull(false)
 return
 }
 if(elapsed>(chase&&landed===0?1.5:.82)){
 stress-=dt*(stress>.76?.44:stress>.28?.254:elapsed-lastClick>.75?.19:.09)
 if(stress<0){stress=0;grace+=dt}else grace=0
 if(grace>.52){result(false,'Slack line!','Keep tapping to take in line. Holding the button only reels once.');return}
 }
 if(elapsed-lastClick>.78)streak=0
 if(notice<=0){
 if(streak>=3&&stress<=greenHigh){combo.hidden=false;combo.innerHTML='<b>×'+streak+'</b> chain'}
 else combo.hidden=true
 }
 const red=stress>greenHigh
 if(water.classList.contains('tight')!==red)act.firstElementChild.innerHTML=red?'Ease off':icon('reel')+'Tap to reel'
 water.classList.toggle('tight',red)
 label(red?'Easy! Let the tension drop.':stress<greenLow?'Slack! Tap faster!':hot>0?'Fish stunned! Tap fast!':elapsed<1.5?'Fish on! Tap to reel.':'Keep tapping. Stay in green.')
 fightUI()
}
function fightUI(){
 $('.meter i').style.left=clamp(stress*100,0,100)+'%';$('#progress div').style.width=100*dist+'%';$('#marks').style.setProperty('--distance',100*dist+'%')
 $('#metric').textContent=(Math.max(0,1-dist)*(9+fish.level*7)).toFixed(1)+' m left'
}
function update(dt){
 elapsed+=dt
 if(chase&&phase==='aim'){sceneTime+=dt;updateTargets()
 if(sceneTime>1.45){$('#intro').hidden=true;water.classList.remove('opening')}}
 if(chase&&phase==='cast'){sceneTime+=dt*.42;choiceLock=swimmer(choice)}
 if(chase&&phase==='cast'&&elapsed>.92&&flair===0){splash(32);flair=1;cue('plop',fish.id>=6?.77:1)||fizz(2300,.38)}
 if(chase&&phase==='cast'&&elapsed>1.03){beginFight();return}
 if(phase==='power')powerUI()
 if(!chase&&phase==='cast'&&elapsed>=1.08){setPhase('drift','Waiting…','','Watch the fly. Wait for the strike.',true);splash(11);cue('plop')||fizz(1400,.42);note(490,150,.2)}
 if(phase==='drift'&&elapsed>drift){setPhase('strike','Hook!','hook','STRIKE!');splash(32);cue('plop',.78,.85)||fizz(3500,.5);jingle([740,1109,1480]);navigator.vibrate?.([50,45,55])}
 if(phase==='strike'&&elapsed>delay){result(false,'Missed bite','Tap Hook as soon as STRIKE appears.')}
 if(phase==='fight'||phase==='land')fightStep(dt)
}
function result(won,titleText,tip){
 clearDuel()
 if(chase)return chaseResult(won,titleText,tip)
 phase='result';hold=false;hint.style.color=''
 let body=''
 if(won){
 const gain=Math.round(fish.kg*100)+quality*75+(fish.quick?100:0)+(fish.id===5?300:0)+bonus
 points+=gain;landed++;save.caught++;takePrint(gain)
 let record=fish.kg>save.log[fish.id],first=!save.log[fish.id]
 if(record)save.log[fish.id]=fish.kg
 if(!biggest||biggest.kg<fish.kg)biggest=fish
 save.best=Math.max(points,save.best);persist();$('#score').textContent=points.toLocaleString()
 jingle([587,784,988])
 const details=[bonus?'Pulls & chains +'+bonus:'',quality===2?'Perfect cast +150':quality?'Good cast +75':'',fish.quick?'Fast hook +100':'',fish.id===5?'Golden bass +300':''].filter(Boolean).join(' · ')
 body=receipt(save.prints[0],first?'New in your catch log':record?'New personal best':'Catch & release','<div class="detail">'+details+'</div>',button('next',cast===5?'See results':'Next cast'))
 }else{note(360,110,.45);body='<div class="kicker">Cast '+cast+' / 5</div><h2>'+titleText+'</h2><p>'+tip+'</p>'}
 show(won?body:body+button('next',cast===5?'See results':'Next cast'),{next:()=>cast===5?finish():nextCast()})
}
function finish(early=false){
 clearDuel()
 phase='summary'
 show('<div class="kicker">'+(early?'Round ended':'Five casts complete')+'</div><h2>'+(points>roundBest?'New high score!':landed===5?'Perfect round!':landed?'Tight lines!':'One more try?')+'</h2>'+(biggest?'<img class="preview" src="f'+biggest.id+'.webp" alt=""><p>Biggest catch<br><b>'+biggest.name+' · '+biggest.kg.toFixed(2)+' kg</b></p>':'')+'<div class="prize">'+points.toLocaleString()+' pts</div><div class="detail">'+landed+' landed &nbsp; · &nbsp; Best '+save.best.toLocaleString()+' pts</div>'+button('again','Fish again')+'<button id="home" class="plain">Main menu</button>',{again:start,home:title})
}

let leanMode=false,slowFrames=0,finPhase=0,face=1
let W=0,H=0,U=0,tall=false,last=performance.now()
const PI=Math.PI,TAU=PI*2
function size(){
 W=water.clientWidth;H=water.clientHeight;U=Math.min(W,H);tall=W<=H
 const ratio=Math.min(devicePixelRatio||1,leanMode?1.26:2,Math.sqrt(2950000/Math.max(1,W*H)))
 cv.width=W*ratio;cv.height=H*ratio;ctx.setTransform(ratio,0,0,ratio,0,0)
 if(phase==='aim'&&spots.length&&$('#spot0'))targetUI()
}
window.addEventListener('resize',()=>{if(!water.hidden)size()})
function spotPos(i){
 if(chase)return choiceLock||swimmer(i)
 let s=spots[i],x=tall?[.22,.53,.79][i]:[.385,.62,.84][i]
 let y=tall?[.425,.56,.39][i]:[.48,.4,.56][i]
 return{x:(x+s.shift)*W,y:(y+s.shift)*H,r:clamp(U*(tall?.105:.085),32,82)}
}
function fishPos(){
 let {x,y,r}=spotPos(choice)
 if(phase==='cast')return{x,y,r}
 if(phase==='drift')x+=W*.022*elapsed
 if(phase==='strike')x+=W*.022*drift
 return{x,y,r}
}
function splash(n){
 let {x,y}=chase&&choiceLock?surfaceJaw(choiceLock,fish.id):fishPos()
 for(let i=0;i<n;i++)particles.push({x,y,vx:rand(-.32,.32)*U,vy:rand(-.56,-.14)*U,r:rand(1.1,3.8)*Math.max(1,U/560),life:rand(.28,.72)})
}
function ellipse(x,y,a,b,c,width=0,start=0,end=TAU){
 ctx.beginPath();ctx.ellipse(x,y,a,b,0,start,end)
 if(width){ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke()}else{ctx.fillStyle=c;ctx.fill()}
}
function line(color,w){ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke()}
function ripples(x,y,r,shift=0){
 for(let i=0;i<3;i++){
 const t=(clock*.69+i/3+shift)%1
 ellipse(x,y,r*(.32+1.14*t),r*(.09+t*.35),'rgba(211,255,253,'+((1-t)*.85)+')',1.6)
 }
}
function shadow(x,y,r,i){
 ctx.save();ctx.translate(x,y);ctx.rotate(.13*Math.sin(clock*2+i)-.12);ctx.scale(r,r)
 ctx.fillStyle='#002a3b99';ctx.beginPath()
 ctx.moveTo(-.83,0);ctx.bezierCurveTo(-.58,-.32,.1,-.29,.52,-.06);ctx.lineTo(.82,-.21+.12*Math.sin(clock*5+i));ctx.lineTo(.8,.19+.12*Math.sin(clock*5+i));ctx.lineTo(.49,.045);ctx.bezierCurveTo(.07,.24,-.62,.3,-.83,0);ctx.fill();ctx.restore()
}
function target(s){
 let {x,y,r}=spotPos(s.i),sel=s.i===choice
 shadow(x+Math.sin(clock*1.6+s.i)*r*.15,y,r*(.45+s.weight*.68),s.i)
 ripples(x,y,r*1.24,s.i*.43)
 ctx.save();ctx.shadowColor='#001d36';ctx.shadowBlur=5
 const c=s.gold?'#ffe142':sel?'#99ffff':'#f3ffff'
 ellipse(x,y,r,r*.47,c,sel?3:2)
 if(sel||s.gold){
 ellipse(x,y,r*1.12,r*.56,c,1.5)
 ctx.translate(x,y-r*.65-7+Math.sin(clock*4)*3)
 ctx.beginPath()
 if(s.gold){ctx.moveTo(-13,-13);ctx.lineTo(-6,-7);ctx.lineTo(0,-17);ctx.lineTo(6,-7);ctx.lineTo(13,-13);ctx.lineTo(10,-1);ctx.lineTo(-10,-1)}
 else{ctx.moveTo(-10,-11);ctx.lineTo(0,1);ctx.lineTo(10,-11)}
 ctx.closePath();line('#041d36',4);ctx.fillStyle=c;ctx.fill()
 }
 ctx.restore()
}
function drawFish(){
 const {x,y,r}=fishPos()
 ripples(x,y,r*.93)
 shadow(x+(phase==='drift'?Math.max(0,drift-elapsed)*U*.22:0),y+6,r,3)
}
let chaseX=.5,chaseY=.4,velocity=0
// A burst trails the tail, with elements matched to each water.
function trailEffect(x,y,w,yaw,slope,force,prep){
 if(reduced)return
 const dir=Math.cos(yaw),energy=.24+prep*.54+force*.74+glow*.35
 const tailX=x+.375*w*dir*Math.cos(slope),tailY=y+.37*w*dir*Math.sin(slope)
 ctx.save();ctx.globalCompositeOperation='lighter'
 const bloom=ctx.createRadialGradient(x,y,0,x,y,.67*w)
 bloom.addColorStop(0,bossColors[stage]+'6b');bloom.addColorStop(1,bossColors[stage]+'00')
 ctx.globalAlpha=energy;ctx.fillStyle=bloom;ctx.fillRect(x-w,y-w,2*w,2*w)
 for(let j=0;j<32;j++){
  const f=(clock*(.65+(j%3)*.13)+j*.618)%1,side=Math.sin(j*53.19)
  const xx=tailX+w*f*(dir*.46+side*.14),yy=tailY+w*(side*(.081+.23*f)-f*.115)
  const r=U*(.003+.006*(1-f))
  ctx.globalAlpha=clamp(energy*(1-f)*1.45,0,1)
  ctx.beginPath();ctx.moveTo(xx,yy)
  if(stage===0){
   ctx.quadraticCurveTo(xx+side*r*3,yy-r,xx+r*dir*2,yy-r*3)
   line(j%2?'#ffc340':'#f54a0b',r*.83)
  }else if(stage===1){
   ctx.lineTo(xx+r,yy-r);ctx.lineTo(xx,yy-r*3);ctx.lineTo(xx-r,yy-r);ctx.closePath()
   ctx.fillStyle='#81f4ff';ctx.fill()
  }else if(stage===2){
   ctx.lineTo(xx+3*r,yy-2*r);ctx.lineTo(xx+r,yy-3*r);ctx.lineTo(xx+4*r,yy-5*r);line('#dab0ff',1.4)
  }else{
   ctx.moveTo(xx-r*1.72,yy);ctx.lineTo(xx+r*1.72,yy);ctx.moveTo(xx,yy-2*r);ctx.lineTo(xx,yy+2*r);line('#ffdb71',1.7)
  }
 }
 ctx.restore()
}

function underwater(dt){
 diveCamera(dt);sunbeams()
 const wide=H<=550&&!tall,finish=phase==='land'
 const pulse=run?1-run.left/run.duration:0,fade=finish?ease(elapsed/.64):0
 const prep=telegraph?ease(telegraph.time/telegraph.duration):0
 const amount=run?ease(Math.min(1,attackAge/.48))*(1-.74*run.drag):0
 const force=amount*(.85+.15*Math.sin(pulse*PI*3))
 const special=fish.id>=6&&!finish
 const drift=clock*(special?[1.73,1.19,2.26,1.96][stage]:1.59)+fish.id*2.37
 const pathX=Math.sin(drift+.29*Math.sin(drift*1.4))+.17*Math.sin(clock*4.19)
 const pathY=(special?.049:.037)*Math.sin(1.47*drift+.9)+.013*Math.cos(3.17*drift)
 const reach=wide?.114:.144
 const currentX=(wide?.055:.077)*pathX
 const goalX=(wide?.335:.5)+currentX*(1-force)-(run?.x||0)*reach*force+(telegraph?.x||0)*.047*prep+recoilX
 const goalY=(wide?.425:.41)+pathY*(1-force)-(run?.y||0)*.079*force+(telegraph?.y||0)*.045*prep-.39*fade+recoilY
 velocity+=((goalX-chaseX)*90-velocity*13)*dt
 chaseX=clamp(chaseX+velocity*dt,.135,.865)
 chaseY+=(goalY-chaseY)*(1-Math.exp(-dt*10.5))
 const x=W*chaseX,y=H*chaseY
 finPhase+=dt*(run?12.4:5.55+impact*3+1.78*Math.sin(drift*1.1)+prep*4)
 const desired=finish?0:dir<0?PI:0
 turnPhase+=clamp(desired-turnPhase,-dt*7.1,dt*7.1)
 const yaw=turnPhase+Math.cos(turnPhase)*(.13*Math.sin(clock*1.86)+.07*Math.sin(finPhase*.51))
 const bank=Math.sin(turnPhase)
 const fw=U*(tall?.542:.618)*(fish.id>=6?1.09:1)*(1+.244*dist+.021*impact-.08*force+.099*fade+.022*Math.sin(drift))
 const fh=fw*(fish.id>=6?.666:.575)
 const slope=(.086+.088*Math.sin(drift*2)+.034*Math.sin(finPhase)+.069*impact+.071*bank+(run?run.y*.39*force:0))*Math.cos(yaw)+.59*fade
 ctx.save()
 if(!reduced&&shake>0)ctx.translate(Math.sin(clock*104)*shake*5,Math.sin(clock*95)*shake*6)
 for(let i=0;i<60;i++){
 const bx=(.5+Math.sin(i*82.32)*.51)*W+Math.sin(clock*1.8+i)*9
 const by=(1-(clock*(.023+i%5*.017)+i*.382)%1)*H
 const r=(1+i%4)*.49
 ellipse(bx,by,r,r,'#d0ffff65')
 }
 if(run&&!reduced){
 for(let i=0;i<20;i++){
 let bx=((i*.38+attackAge*run.x*.92)%1+1)%1*W,by=H*(.27+.35*((i*.61+attackAge*-run.y*1.4)%1))
 ctx.beginPath();ctx.moveTo(bx,by);ctx.lineTo(bx+run.x*U*.09,by+run.y*U*.09-2);line('#adffff58',1.3)
 }
 }
 const {x:mx,y:my}=jaw(fish.id,x,y,fw,fh,yaw,slope)
 if(fish.id>=6)trailEffect(x,y,fw,yaw,slope,force,prep)
 const rodTarget=run?.x?(.5+run.x*.34):.5-.21*Math.cos(yaw)
 lineAnchor+=(rodTarget-lineAnchor)*(1-Math.exp(-dt*6.9))
 const anchor=W*lineAnchor
 ctx.beginPath();ctx.moveTo(anchor,-10);ctx.quadraticCurveTo((mx+anchor)*.5+Math.cos(yaw)*(1-stress)*U*.115,my*.4,mx,my)
 line('#0027448c',3.2);line(stress>greenHigh?'#ff964f':'#fff6bc',1.65)
 ctx.save();ctx.translate(x,y);ctx.rotate(slope)
 const img=images[fish.id+1]
 if(img.naturalWidth){
 ctx.shadowColor=fish.id>=6?bossColors[stage]:fish.id===5?'#ffd236bb':'#001934bc';ctx.shadowBlur=fish.id>=5?28:12;ctx.shadowOffsetY=7
 swimImage(fish.id,fw,fh,finPhase,yaw)
 }
 ctx.restore()
 ellipse(mx,my,6,3,flies[fly][2]);ellipse(mx-1,my-3,3,1.6,'#fff1c4')
 if(Math.random()<dt*(run?46:15))shoal.push({x:mx,y:my,dx:rand(-24,24),speed:rand(45,126),r:rand(1.2,5),age:0})
 for(let bubble of shoal){
 bubble.age+=dt;bubble.y-=dt*bubble.speed;bubble.x+=dt*(bubble.dx+Math.cos(clock*7+bubble.r)*15)
 ellipse(bubble.x,bubble.y,bubble.r,bubble.r,'#92f4ff99',1)
 ellipse(bubble.x-bubble.r*.2,bubble.y-bubble.r*.43,bubble.r*.32,bubble.r*.16,'#f4ffff')
 }
 shoal=shoal.filter(b=>b.y>0&&b.age<2.3)
 if((glow>0||prep>0)&&!reduced){
  const k=glow||prep,rad=U*(glow?.23+.44*(1-glow):.38+.19*(1-prep))
  ctx.save();ctx.globalAlpha=k*.84;ctx.lineWidth=2
  ellipse(x,y,rad,rad*.83,glow?'#fff4ac':bossColors[stage],2.3)
  ctx.globalAlpha=k*.28;ellipse(x,y,rad+9,rad*.83+9,'#c3feff',1.4);ctx.restore()
 }
 if(run){
 const span=Math.min(U*.236,128,H*.135),cx=wide?W*.77:W*.5
 const cy=wide?H*.365:Math.min(H*.637,H-(H<=700?184:219)-(run.y?span*.68:0))
 const progress=reduced?.3:ease(clamp((attackAge*1.48)%1/.81,0,1))
 ctx.translate(cx,cy);ctx.rotate(Math.atan2(run.y,run.x))
 ctx.beginPath();ctx.moveTo(-span*.75,0);ctx.lineTo(span*.75,0);line('#021124ed',34);line('#75effe',28);line('#0d395f',25)
 ctx.beginPath();ctx.moveTo(-span*.75,0);ctx.lineTo(span*(run.drag*1.5-.75),0);line('#59e5f4',21)
 for(let i=0;i<3;i++){
 let a=span*(.22*i+.28)
 ctx.beginPath();ctx.moveTo(a-8,-9);ctx.lineTo(a,0);ctx.lineTo(a-8,9);line('#bcffff',3.5)
 }
 let handle=span*(-.75+1.5*(run.drag||progress*.86))
 ellipse(handle,0,17,17,'#062744');ellipse(handle,0,14,14,run.wrong>0?'#ff9658':'#49fafd');ellipse(handle,0,9,9,'#faffff',2)
 }
 ctx.restore()
}

// Skin a curved fish flank to a chain of bones, with most motion in the caudal region.
let reef
function createSchool(){
 const screen=document.createElement('canvas')
 screen.width=640;screen.height=420
 const gl=screen.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:false})
 if(!gl||!gl.createShader)return null
 const prog=gl.createProgram()
 function attach(type,source){
 const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader)
 if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
 gl.attachShader(prog,shader)
 }
 attach(gl.VERTEX_SHADER,`
 attribute vec2 uv;
 varying vec2 tex;
 varying float sunlight;
 uniform float clock, yaw, side;
 void main(){
   tex=uv;
   float u=uv.x,h=.5-uv.y;
   // A paired flank mesh around a flexing central spine. The leading
   // vertebrae hold steady while the stroke travels out to the tail.
   float body=smoothstep(.045,.245,u)*(1.-smoothstep(.36,.89,u));
   float girth=.146*sqrt(body)*sqrt(max(0.,1.-h*h*12.5));
   vec3 p=vec3(-.5,h,0.);
   float angle=0.;
   for(int k=0;k<12;k++){
     float f=float(k)/12.;
     angle=f*f*1.12*sin(clock-f*4.65);
     float bone=clamp(u-f,0.,1./12.);
     p+=bone*vec3(cos(angle),.265*f*f*sin(clock-f*4.15),sin(angle));
   }
   float fin=smoothstep(.15,.31,abs(h))*sin(clock*.73+u*9.);
   p.y+=.008*body*sin(clock*.7)+.019*fin;
   p.x+=.017*fin*u;
   p.z+=girth*side;
   float lateral=p.x*cos(yaw)+p.z*sin(yaw);
   float depth=-p.x*sin(yaw)+p.z*cos(yaw);
   float w=1.-.19*depth;
   sunlight=.94+.08*cos(u*5.+angle-1.)+.065*h+.05*sin(u*11.+clock*.4)
       +.07*side*cos(yaw)+.09*depth;
   gl_Position=vec4(lateral*1.666667,p.y*1.63934,-depth,w);
 }`)
 attach(gl.FRAGMENT_SHADER,`
 precision mediump float;
 varying vec2 tex;
 varying float sunlight;
 uniform sampler2D skin;
 void main(){vec4 c=texture2D(skin,tex);if(c.a<.11)discard;gl_FragColor=vec4(c.rgb*sunlight,c.a);}
 `)
 gl.linkProgram(prog)
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))return null
 gl.useProgram(prog);gl.enable(gl.DEPTH_TEST)
 const flank=gl.getUniformLocation(prog,'side')
 const verts=[]
 for(let i=0;i<32;i++)for(let j=0;j<14;j++){
 const x=i/32,y=j/14,a=x+1/32,b=y+1/14
 verts.push(x,y,a,y,x,b,x,b,a,y,a,b)
 }
 const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW)
 const attr=gl.getAttribLocation(prog,'uv');gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(attr)
 const bones=gl.getUniformLocation(prog,'clock'),angle=gl.getUniformLocation(prog,'yaw'),skins=[]
 return function(id,t,yaw){
 if(gl.isContextLost())return null
 if(!skins[id]){
 skins[id]=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,skins[id])
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,images[id+1])
 }else gl.bindTexture(gl.TEXTURE_2D,skins[id])
 gl.viewport(0,0,640,420);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
 gl.uniform1f(bones,t);gl.uniform1f(angle,yaw)
 gl.uniform1f(flank,Math.cos(yaw)<0?-1:1)
 gl.drawArrays(gl.TRIANGLES,0,verts.length/2)
 if(Math.abs(Math.cos(yaw))<.87){
  gl.uniform1f(flank,Math.cos(yaw)<0?1:-1)
  gl.drawArrays(gl.TRIANGLES,0,verts.length/2)
 }
 return screen
 }
}
function swimImage(id,w,h,t,yaw){
 const img=images[id+1]
 if(!img.naturalWidth)return
 let model
 try{
  if(reef===undefined)reef=reduced?null:createSchool()
  if(reef&&(!leanMode||phase==='fight'||id>=5))model=reef(id,t,yaw)
 }catch{reef=null}
 if(model){ctx.drawImage(model,-w*.6,-h*.61,w*1.2,h*1.22);return}
 // No WebGL: project the head and tail from separate overlapping
 // sections and taper the wake during tight turns.
 const c=Math.cos(yaw),front=Math.abs(Math.sin(yaw))
 ctx.save()
 ctx.scale(c<0?-1:1,1)
 if(reduced)ctx.drawImage(img,-w*.5,-h*.5,w,h)
 else{
  ctx.shadowBlur=0;ctx.shadowOffsetY=0
  const n=leanMode?12:24
  for(let j=n-1;j>=0;j--){
   const u=j/n,k=(j+1)/n
   const px=v=>(v-.5)*w*Math.abs(c)+w*front*.124*Math.sin(Math.min(1,v*2.5)*PI)
   const left=px(u),right=px(k),off=h*.073*u*u*Math.sin(t-4.1*u)
   const scale=1+(.5-u)*front*.18
   ctx.drawImage(img,u*img.width,0,img.width/n,img.height,Math.min(left,right),off-h*.5*scale,Math.abs(right-left)+.5,h*scale)
   if(front>.92&&u<.4) {
    ctx.save();ctx.scale(-1,1)
    ctx.globalAlpha*=ease((front-.92)/.08)
    ctx.drawImage(img,u*img.width,0,img.width/n,img.height,Math.min(left,right),off-h*.5*scale,Math.abs(right-left)+.5,h*scale)
    ctx.restore()
   }
  }
 }
 ctx.restore()
}
// Per-species mouth positions, in normalized side-view coordinates.
const lips=[[.442,-.056],[.468,.014],[.466,.022],[.462,-.039],[.471,.019],[.474,-.084],[.451,-.016],[.468,.025],[.408,-.057],[.47,-.045]]
function jaw(id,x,y,w,h,yaw,slope){
 const [nose,drop]=lips[id],perspective=1-.19*nose*Math.sin(yaw)
 const a=-nose*w*Math.cos(yaw)/perspective,b=h*drop/perspective
 return {x:x+a*Math.cos(slope)-b*Math.sin(slope),y:y+a*Math.sin(slope)+b*Math.cos(slope)}
}
function surfaceJaw(a,id){
 return jaw(id,a.x,a.y,a.r*2,a.r*(id>=6?1.33:1.12),a.yaw,a.pitch*Math.cos(a.yaw))
}
'use strict'
// Art coordinates are in the first 397 × 494 cell of caster.webp.
// Local pivots follow the sleeve, glove cuff and cork grip, in that order.
const clamp01=v=>clamp(v,0,1)
function ease(v){v=clamp01(v);return v*v*(3-2*v)}
function track(keys,t){
 let i=1
 while(i<keys.length-1&&t>keys[i][0])i++
 const a=keys[i-1],b=keys[i],u=clamp01((t-a[0])/(b[0]-a[0]))
 return a.slice(1).map((v,k)=>{
  k++
  const prev=keys[i-2]||a,next=keys[i+1]||b
  const m=(b[k]-prev[k])*(b[0]-a[0])/(b[0]-prev[0])
  const n=(next[k]-a[k])*(b[0]-a[0])/(next[0]-a[0])
  return v+(b[k]-v)*ease(u)+u*(1-u)*((1-u)*m-u*n)
 })
}
const windUp=[
 // time, spine, gaze, upper arm, forearm, grip, line hand
 [0,0,0,0,0,0,0],
 [.12,.035,.03,-.13,-.12,-.06,.1],
 [.34,-.09,-.13,-1.24,-1.04,-.92,-.26],
 [.47,-.105,-.14,-1.8,-1.38,-1.18,-.33],
 [.59,.02,-.03,-1.78,-.65,-.59,-.12],
 [.73,.18,.09,-1.17,.13,.43,.32],
 [.87,.16,.08,-1.01,.27,.65,.24],
 [1,.13,.05,-1.08,.19,.54,.16]
]
let parts
function splitRig(img){
 function layer(path){
  const sheet=document.createElement('canvas')
  sheet.width=397;sheet.height=494
  const c=sheet.getContext('2d')
  c.beginPath()
  for(let k=0;k<path.length;k+=2)c.lineTo(path[k],path[k+1])
  c.closePath();c.clip();c.drawImage(img,0,0)
  return sheet
 }
 return {
  chest:layer([0,0,100,0,100,162,141,172,209,166,252,218,275,244,287,278,260,302,235,371,284,389,324,392,340,415,310,443,308,494,0,494]),
  face:layer([100,0,302,0,302,196,243,218,236,230,204,204,168,184,140,175,100,157]),
  free:layer([322,396,386,391,386,494,323,494,319,463,312,453,320,427]),
  upper:layer([73,307,89,261,110,233,138,219,171,226,196,253,207,283,212,330,205,337,188,352,173,399,185,421,208,412,202,423,171,440,146,438,112,417,88,365]),
  lower:layer([172,385,181,355,196,334,227,324,260,304,279,311,288,337,261,372,218,407,183,420,174,405]),
  glove:layer([258,303,282,291,315,244,345,239,372,195,389,195,369,273,323,333,346,357,331,384,313,393,279,382,277,343,284,339]),
  wheel:layer([310,344,325,348,333,364,325,381,310,388,295,383,288,366,293,352])
 }
}
function castPose(t,casting){
 const load=phase==='power'?ease(power)*.32:0
 const landedNow=phase==='land',active=casting||load||landedNow||phase==='drift'||phase==='strike'
 const wind=casting?(powerWind||0):0
 const pull=landedNow?ease((elapsed-.49)/.48):0
 const v=active?track(windUp,casting?wind+(1-wind)*t:load|| (landedNow?.78-.48*pull:1)):Array(6).fill(0)
 if(landedNow){
  // Keep the wrist ahead of the chest. Transfer the load to the elbow
  // while the left hand takes up slack during the breach.
  const recoil=Math.sin(PI*pull)
  v[0]=.096-.108*pull
  v[1]=.04-.13*pull
  v[2]=-.62-.19*pull-.078*recoil
  v[3]=.08-.66*pull-.055*recoil
  v[4]=.41-.81*pull-.078*recoil
  v[5]=.18-.18*pull
 }
 const idle=active?.2:1,breath=Math.sin(clock*2.7)
 const watch=chase&&phase==='aim'?swimmer(choice).y/H-.45:0
 const strip=Math.max(0,Math.sin(clock*1.83))**4
 const lean=v[0]+.018*breath*idle-.068*pull
 const head=v[1]+idle*(.046*Math.sin(clock*1.6)+.055+watch*.32)+.082*pull
 const a=v[2]+idle*.05*breath,b=v[3]+idle*(.085*Math.sin(clock*2.7-.5)-.11*strip)
 const palm=v[4]+idle*(.095*Math.sin(clock*2.7-.82)-.14*strip),free=v[5]+.08*breath-.33*strip-.24*pull
 const sc=Math.min(H*(tall?.345:.50),W*(tall?.618:.34))/494
 const hipX=tall?Math.max(.16*W,157*sc):Math.max(.112*W,161*sc)
 const hipY=H-28*sc+breath*2+sc*(casting?10*Math.sin(t*2*PI):3*strip)
 function pivot(x,y,dx,dy,r){return [x+dx*Math.cos(r)-dy*Math.sin(r),y+dx*Math.sin(r)+dy*Math.cos(r)]}
 const [ex,ey]=pivot(140,269,25,108,a),[wx,wy]=pivot(ex,ey,111,-61,b)
 const [rx,ry]=pivot(wx,wy,101,-116,palm)
 const [baseX,baseY]=pivot(hipX,hipY,(rx-189)*sc,(ry-444)*sc,lean)
 return {baseX,baseY,angle:.51+palm+lean,scale:sc,paint(){
  if(!images[0].naturalWidth)return
  parts??=splitRig(images[0])
  function piece(key,x,y,r,ox=x,oy=y){
   ctx.save();ctx.translate(x,y);ctx.rotate(r)
   ctx.drawImage(parts[key],-ox,-oy);ctx.restore()
  }
  ctx.save();ctx.translate(hipX,hipY);ctx.scale(sc,sc);ctx.rotate(lean);ctx.translate(-189,-444)
  piece('free',327,400,free)
  piece('chest',0,0,0)
  // Continuous vest behind the lifted arm.
  ctx.beginPath();ctx.moveTo(93,268);ctx.quadraticCurveTo(178,230,264,277)
  ctx.lineTo(295,312);ctx.lineTo(316,386);ctx.lineTo(313,439);ctx.lineTo(81,444);ctx.closePath()
  ctx.fillStyle='#342918';ctx.fill();line('#140f0b',4)
  for(let x of [91,218]){
   ctx.save();ctx.translate(x,350);ctx.rotate(x===91?-.16:.035)
   const w=x===91?107:87
   ctx.fillStyle='#70603b';ctx.strokeStyle='#1f190f';ctx.lineWidth=5
   ctx.fillRect(0,0,w,82);ctx.strokeRect(0,0,w,82)
   ctx.fillStyle='#514529';ctx.fillRect(0,3,w,39);ctx.strokeRect(0,3,w,39)
   ctx.fillStyle='#b1985b';ctx.fillRect(3,4,w-8,3);ctx.fillRect(3,45,3,31)
   ellipse(w/2,31,5,5,'#201d12');ellipse(w/2,29,3,3,'#b49455')
   ctx.globalAlpha=.86
   ctx.drawImage(images[0],243,385,59,48,0,0,w,82)
   ctx.restore()
  }
  piece('face',177,177,head-lean*.45)
  piece('upper',140,269,a)
  ellipse(ex,ey,23,21,'#942810')
  piece('lower',ex,ey,b,165,377)
  const [spoolX,spoolY]=pivot(wx,wy,34,49,palm)
  const [pinchX,pinchY]=pivot(327,400,1,53,free)
  ctx.beginPath();ctx.moveTo(spoolX,spoolY)
  ctx.quadraticCurveTo((spoolX+pinchX)/2+14,pinchY+18*Math.sin(t*PI),pinchX,pinchY)
  line('#1d1712d9',4);line('#f4d571',2)
  ctx.translate(wx,wy);ctx.rotate(palm);ctx.translate(-276,-316)
  piece('glove',0,0,0)
  piece('wheel',310,365,casting?-t*9:landedNow?pull*6:clock*.19+strip*1.65)
  ctx.restore()
 }}
}
let powerWind=0

const lakes=[]
const waters=[
 {wind:.047,color:'#ff7c36',sky:.302,root:110,interval:.214,bass:[0,3,5,-2],lead:[12,19,22,19,15,17],move:'Fire rush'},
 {wind:.024,color:'#affeef',sky:.265,root:130.81,interval:.236,bass:[0,-5,3,7],lead:[19,24,22,26,27,19],move:'Ice current'},
 {wind:.17,color:'#dfafff',sky:.312,root:98,interval:.187,bass:[0,1,-5,0],lead:[12,13,19,24,19,13],move:'Thunder roll'},
 {wind:.053,color:'#ffe678',sky:.265,root:146.83,interval:.178,bass:[0,5,7,3],lead:[24,19,22,27,29,31],move:'Solar flare'}
]
function loadLake(i){
 if(i>=4||lakes[i])return
 const img=new Image();lakes[i]=img;img.src='lake'+i+'.webp'
}
loadLake(0)
function surfaceCamera(){
 const big=chase&&landed===2,castNow=phase==='cast'
 let zoom=1,cx=.5,cy=.5
 if(!reduced){
  if(chase&&phase==='aim'){
   const reveal=(1-ease(sceneTime/1.45))*(cast===1||big?1:0)
   zoom+=reveal*(big?.21:.09)
   cy=big?.44:.23
   cx=big?swimmer(0).x/W:.5
  }else if(castNow){
   const t=clamp01(elapsed/(chase?1.03:1.08)),toFish=ease((t-.37)/.63),s=fishPos()
   zoom+=.21*Math.sin(t*PI)+toFish*(chase?.86:.13)
   cx=.2+(s.x/W-.2)*toFish;cy=.76+(s.y/H-.76)*toFish
  }else if(phase==='drift'){
   zoom+=.13*(1-ease(elapsed/.64))
   const s=fishPos();cx=s.x/W;cy=s.y/H
  }else if(phase==='land'){zoom+=.11*(1-ease((elapsed-.5)/.9));cy=.66}
 }
 const cam={zoom,x:W*cx*(1-zoom),y:H*cy*(1-zoom)}
 if(castNow&&chase&&incomingCam&&elapsed<.32){
  const f=ease(elapsed/.32)
  for(const p of ['zoom','x','y'])cam[p]=incomingCam[p]*(1-f)+cam[p]*f
 }
 return cam
}
function paintLake(){
 const lake=chase?lakes[stage]:null
 const img=lake?.naturalWidth?lake:images[11]
 if(!img.naturalWidth)return
 const theme=chase?waters[stage]:null
 const split=img.height*(lake?.naturalWidth?theme.sky:.313)
 // Preserve the horizon in wide and portrait framing.
 const sw=Math.min(img.width,W/H*img.height*(tall?1.36:1.04))
 const crop=(img.width-sw)*.5
 const drift=reduced?0:Math.min(crop,sw*.013)*Math.sin(clock*.32)
 const sx=crop+drift
 const horizon=H*(tall?.315:.305)
 ctx.drawImage(img,sx,0,sw,split,0,0,W,horizon+1)
 ctx.drawImage(img,sx,split,sw,img.height-split,0,horizon,W,H-horizon)
 if(reduced)return
 ctx.save()
 ctx.globalAlpha=.47
 const rows=leanMode?34:68
 for(let k=0;k<rows;k++){
  const u=k/rows,dx=(1+4*u)*Math.sin(clock*2.2+k*1.58)+Math.sin(k*.7-clock*2)
  ctx.drawImage(img,sx,split+(img.height-split)*u,sw,(img.height-split)/rows,dx,horizon+(H-horizon)*u,W,(H-horizon)/rows+.6)
 }
 ctx.restore()
 if(!theme)return
 if(lake?.naturalWidth)airAndWater(img,sw,sx,horizon)
 if(stage===0&&lake?.naturalWidth){
  // Spray along the foot of the falls.
  ctx.save()
  for(let k=0;k<69;k++){
   const u=(clock*.91+k*.235)%1
   const x=W*(.5+((k*.618%1)-.5)*.235*img.width/sw-drift/sw)
   ellipse(x,horizon-H*.038*Math.sin(PI*u),U*(.002+.009*u),U*(.003+.005*u),'rgba(255,245,214,'+(1-u)*.38+')')
  }
  ctx.restore()
 }
 for(let k=0;k<(stage===2?90:37);k++){
  const d=(k*.79%1),u=(clock*(stage===2?1.23:.048)*(d+.58)+k*.134)%1
  const x=W*((k*.618+theme.wind*clock+Math.sin(k+clock)*.014)%1)
  const y=u*H,r=U*(.003+d*.006)
  if(stage===2){
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-r,y+r*4);line('#cec8ff5c',1)
   if(k%3===0){
    const t=(clock*2.1+k*.74)%1
    ellipse(((k*.347)%1)*W,H*(.34+.64*(k*.412%1)),r*(.5+t*2.7),r*(.16+t*.53),'rgba(198,219,255,'+(.52*(1-t))+')',1)
   }
  }else{
   ctx.save();ctx.translate(x,y);ctx.rotate(k+clock*(1+d))
   ctx.globalAlpha=.34+.57*d
   if(stage!==1){ctx.rotate(Math.sin(clock*1.9+k));ctx.scale(1,.3+.7*Math.abs(Math.sin(clock*2+k)))}
   ellipse(0,0,r,r*(stage===1?.96:.44),['#ff752a','#eaffff','','#ffb5cd'][stage]);ctx.restore()
  }
 }
}
function airAndWater(img,sw,sx,horizon){
 const unit=W/sw,center=(img.width*.5-sx)*unit
 ctx.save()
 if(stage===0){
  // Accelerating ribbons descend only inside the rock lip.
  ctx.beginPath()
  ctx.moveTo(center-.073*img.width*unit,horizon*.34)
  ctx.lineTo(center+.072*img.width*unit,horizon*.34)
  ctx.lineTo(center+.118*img.width*unit,horizon)
  ctx.lineTo(center-.12*img.width*unit,horizon);ctx.closePath();ctx.clip()
  for(let j=0;j<86;j++){
   const seed=(j*.618%1)-.5,u=(clock*(.64+.037*(j%9))+j*.381)%1
   const x=center+seed*img.width*unit*(.13+u*.014)
   const y=horizon*(.35+u*u*.64)
   ctx.beginPath();ctx.moveTo(x,y)
   ctx.quadraticCurveTo(x+1,y+horizon*.043,x+seed*6,y+horizon*(.056+.14*u))
   line('rgba(255,247,219,'+(.30*Math.sin(PI*u))+')',.9+U*.004*(j%4))
  }
 }else if(stage===1){
  ctx.globalCompositeOperation='lighter'
  for(let j=0;j<72;j++){
   const x=j*W/71,top=horizon*(.096+.065*Math.sin(.13*j+clock*.51)+.021*Math.cos(j*.42-clock*.48))
   const g=ctx.createLinearGradient(x,0,x,top+1)
   g.addColorStop(0,'#00edc32a');g.addColorStop(1,'#00f4ff00')
   ctx.fillStyle=g;ctx.fillRect(x,0,W/70,top)
  }
 }else if(stage===2){
  const t=clock%10.4
  if(t<1.2){
   ctx.fillStyle='rgba(204,183,255,'+(.23*Math.sin(PI*t/1.2)**4)+')'
   ctx.fillRect(0,0,W,horizon)
  }
 }else{
  const glare=ctx.createRadialGradient(center,horizon*.32,0,center,horizon*.32,U*.62)
  glare.addColorStop(0,'#ffdd7888');glare.addColorStop(1,'#f5872300')
  ctx.globalAlpha=.68+.26*Math.sin(clock*.76)
  ctx.fillStyle=glare;ctx.fillRect(0,0,W,H)
 }
 ctx.restore()
}
function sunbeams(){
 if(reduced)return
 ctx.save()
 ctx.globalCompositeOperation='lighter'
 const g=ctx.createLinearGradient(0,0,0,H*.77)
 g.addColorStop(0,['#ffcc8452','#a4eaff70','#ae8dff55','#faf69965'][stage])
 g.addColorStop(1,'#75fff800');ctx.fillStyle=g
 for(let j=0;j<13;j++){
  const x=W*((j*.69)%1+.057*Math.sin(clock*.37+j*7))
  const dx=H*(.19+.039*Math.cos(j*6+clock*.43))
  ctx.globalAlpha=.23+.16*Math.sin(clock*1.22+j)
  ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+W*.015,0)
  ctx.lineTo(x+dx+W*.088,H*.79);ctx.lineTo(x+dx,H*.79);ctx.fill()
 }
 ctx.restore()
 // Distant shoal with a common current and offset tail beats.
 ctx.save();ctx.globalAlpha=.48
 for(let j=0;j<7;j++){
  const x=W*(1.4-1.85*((clock*.038)%1)+.069*j)
  const y=H*(.285+.074*Math.sin(j*7+clock*.81)+.024*Math.cos(clock*1.6+j))
  shadow(x,y,U*(.033+.007*(j%3)),j)
 }
 ctx.restore()
}
function catchArc(){
 const u=clamp01((elapsed-.49)/.94)
 const r=U*(fish.id>=5?.316:.246)
 const x=W*(.69-.24*u),y=H*(.64-.235*4*u*(1-u))
 const angle=.73-1.14*u+.06*Math.sin(clock*12)
 const point=jaw(fish.id,x,y,r*2,r*1.22,.23*Math.sin(u*PI),angle)
 return {x,y,r,angle,u,lipX:point.x,lipY:point.y}
}

function breach(){
 const {x,y,r,u,angle}=catchArc()
 const burst=ease(u*7)
 ctx.save()
 ctx.globalAlpha=burst
 ripples(x,H*.63,r*1.12)
 for(let i=0;i<62;i++){
  const p=(u*1.35+i*.003)%1,k=i*.618%1
  ellipse(x+Math.sin(i*44)*r*1.7*p,H*.63-r*(.55+k)*Math.sin(p*PI),1+3*k,2+k*4,'#e0ffffcc')
 }
 ctx.translate(x,y);ctx.rotate(angle)
 ctx.shadowBlur=26;ctx.shadowColor=fish.id>=6?bossColors[stage]:'#98f4ff'
 swimImage(fish.id,r*2,r*1.22,clock*9,.23*Math.sin(u*PI))
 ctx.restore()
}
function diveCamera(dt){
 const x=chaseX-.5,y=chaseY-.42
 const surge=run?ease(1-run.left/run.duration):0
 const target=1.105+.21*(1-ease(elapsed/.86))+.065*dist+.027*impact+.135*surge
 deepZoom+=(target-deepZoom)*(1-Math.exp(-dt*8))
 const z=reduced?1:deepZoom
 $('#deep').style.transform='translate('+(-x*6)+'%,'+(-y*5)+'%) scale('+z+')'
 if(!reduced){
  const k=(phase==='land'?ease(elapsed/.5):1-ease(elapsed/.57))
  ctx.save();ctx.globalAlpha=k*.77
  ctx.fillStyle='#cefafa';ctx.fillRect(0,0,W,H);ctx.restore()
 }
}
// Independent bass patterns for each lake, with a second voice at the boss.
function playBeat(){
 const song=waters[chase?stage:0],tick=chase?song.interval:.23
 const k=Math.round(beat/tick)%16,n=song.root*2**(song.bass[Math.floor(k/4)]/12)
 if(k%2===0){note(122,38,.16,0,.19);note(n,n,.23,0,.108,'triangle')}
 if(k%4===2)note(430,90,.082,0,.08,'triangle')
 const index=[0,3,6,10,12,15].indexOf(k)
 if(index>=0){
  const melody=song.root*2**(song.lead[index]/12)
  note(melody,melody,.31,0,.081,'triangle')
  if(fish.id>=6)note(melody*1.5,melody*1.5,.29,tick*.5,.047)
 }
 beat+=tick
}

function scene(dt){
 ctx.clearRect(0,0,W,H)
 ctx.lineCap='round';ctx.lineJoin='round'
 if(phase==='fight'||(phase==='land'&&elapsed<=.49)){underwater(dt);return}
 if(phase==='result'||phase==='summary')return
 
 const cam=surfaceCamera()
 ctx.save();ctx.translate(cam.x,cam.y);ctx.scale(cam.zoom,cam.zoom)
 paintLake()
 for(let i=0;i<88;i++){
 let x=(i*.618*W+clock*(5+i%7))%W,y=(.325+(i*.754%1)*.65)*H
 let a=(.5+.5*Math.sin(i+clock*(1+i%5)))**6
 if(a>.08){
  const w=(1+U*.012)*a
  ctx.beginPath();ctx.moveTo(x-w,y);ctx.lineTo(x+w*.37,y-.69);ctx.lineTo(x+w*1.2,y)
  line('rgba(224,255,255,'+a*.66+')',.5+a)
 }
 }
 const aiming=phase==='aim'||phase==='power'
 if(aiming){for(let s of spots)if(phase==='aim'||s.i===choice)chase?newTarget(s):target(s)}
 const casting=phase==='cast'
 if(chase&&casting){
 choiceLock=swimmer(choice)
 for(const s of spots){
 if(s.i===choice){newTarget(s);continue}
 if(elapsed<.43){let goal=choiceLock;choiceLock=null;ctx.save();ctx.globalAlpha=1-elapsed/.43;ctx.translate((s.i>choice?1:-1)*elapsed*W*.45,elapsed*elapsed*U);newTarget(s);ctx.restore();choiceLock=goal}
 }
 if(elapsed>.91){
  const lip=surfaceJaw(choiceLock,fish.id)
  ripples(lip.x,lip.y,choiceLock.r*1.22,.5)
 }
 }
 if(phase==='drift'||phase==='strike')drawFish()
 let t=casting?Math.min(1,elapsed/(chase?1.03:1.08)):0
 const pose=castPose(t,casting),{baseX,baseY,angle}=pose
 let length=tall?Math.min(.29*H,.49*W):.326*H
 if(tall&&chase)length*=.83+.17*(casting?ease(t*3):aiming?0:1)
 let flex=phase==='land'?-.37+.085*Math.sin(clock*12):casting?-.86*Math.sin(t*3*PI):.08+.05*Math.sin(clock*2.7)
 // Integrate the rod along a curve, with increasing flex toward the tip.
 let x=baseX,y=baseY
 for(let j=0;j<24;j++){
 const a=angle+flex*(j/24)**2,dx=Math.sin(a)*length/24,dy=-Math.cos(a)*length/24
 ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx,y+dy);line('#041428',Math.max(1.3,(1-j/30)*pose.scale*7.4))
 if(j%5===1)line('#ed9b28',Math.max(1,U*.004))
 x+=dx;y+=dy
 }
 let pos=casting&&chase?surfaceJaw(choiceLock,fish.id):fishPos(),endX=pos.x,endY=pos.y
 if(aiming){endX=x+U*.056*Math.sin(clock*2.6-.44);endY=y+U*(.204+.012*Math.sin(clock*5))}
 if(phase==='land'){const arc=catchArc();endX=arc.lipX;endY=arc.lipY}

 if(casting){let p=ease((t-.43)/.48);endX=x+(pos.x-x)*p;endY=y+(pos.y-y)*p+U*(.21*(1-p)-.17*Math.sin(p*PI))}
 ctx.beginPath();ctx.moveTo(x,y)
 if(casting){
 const loop=U*.23*Math.sin(PI*t)
 ctx.bezierCurveTo(x+loop,y-loop*1.5,endX-loop,endY-loop*1.8,endX,endY)
 }
 else{ctx.quadraticCurveTo((x+endX)*.5+U*.02,(y+endY)*.5+(aiming?0:phase==='land'?U*.024:U*.095),endX,endY)}
 line('#08243877',3);line('#fff2a1',1.65)
 {
 ctx.save();ctx.translate(endX,endY);ctx.rotate(-.4)
 ellipse(0,0,8,4,flies[fly][2]);ellipse(0,0,8,4,'#09253a',1.6);ellipse(-3,-4,5,2,'white');ellipse(5,0,2,2,'#031b2c');ctx.restore()
 }
 pose.paint()
 if(phase==='land')breach()
 for(let p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=U*dt;p.life-=dt;ellipse(p.x,p.y,p.r,p.r*1.4,'rgba(224,255,255,'+clamp(3*p.life,0,1)+')')}
 particles=particles.filter(p=>p.life>0)
 ctx.restore()
}
function frame(now){
 const dt=clamp((now-last)/1000,0,.05);last=now
 if(!paused&&phase!=='menu'){
  if(!leanMode&&!reduced){
   slowFrames=dt>.024?slowFrames+1:Math.max(0,slowFrames-2)
   if(slowFrames>=36){leanMode=true;size()}
  }
  clock+=dt;update(dt);if(!paused)scene(dt)}
 mix();requestAnimationFrame(frame)
}
requestAnimationFrame(frame)