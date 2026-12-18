'use strict'
const $=id=>document.getElementById(id)
// Pre-trip saves retain their original captions in the archive.
const archiveFish=['Largemouth bass','Rainbow trout','Brown trout','Smallmouth bass','Brook trout','Golden bass','Emberjaw','Glacier Fang','Thunderbelly','Sunscale']
const archiveWaters=['Cinder Falls','Frost Lake','Storm Hollow','Sunrise Peak']
const tripSize=4
function speciesName(c){
 if(!c.trip)return archiveFish[c.id]
 return c.id===5?'Peacock bass':c.id===3?'Smallmouth bass':c.zone>=2?'Florida bass':'Largemouth bass'
}
const key='mb-dawn-1',reel=$('reel'),paper=$('paper'),play=$('play')
const log={zone:0,catches:[],mute:false}
let storage=true,offline=false
try{Object.assign(log,JSON.parse(localStorage.getItem(key)||'{}'))}catch{storage=false}
function save(){try{localStorage.setItem(key,JSON.stringify(log))}catch{storage=false}}
function status(){
 $('ready').textContent=!storage?'Progress stays in this session':offline?'Saved on device · Offline ready':'Saved on device'
}
if('serviceWorker' in navigator){
 navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(async reg=>{
  const base=new URL('./',location.href)
  if(reg.scope!==base.href)return
  const current=new URL(location.pathname,base)
  if(await caches.match(current.href)){offline=true;status()}
 }).catch(()=>{})
}
const cues={"whip":[0,22560],"plop":[22560,20480],"ratchet":[43040,4320],"brake":[47360,41600],"dive":[88960,42080],"spray":[131040,41536],"snap":[172576,11712],"camera":[184288,48960]}
let audio,bank,bed,score,scoreZone=-1,scoreRequest=0
const raw=fetch('../tackle.wav').then(r=>r.arrayBuffer()).catch(()=>null)
// An uneven wash at the hull. Leave long gaps between the small breaking waves.
function lakeSound(){
 const rate=audio.sampleRate,n=rate*13,buffer=audio.createBuffer(1,n,rate)
 const out=buffer.getChannelData(0),rand=randomFor(981)
 let bass=0,spray=0
 for(let i=0;i<n;i++){
  const a=i/rate,noise=rand()*2-1
  bass+=.029*(noise-bass);spray+=.18*(noise-spray)
  const wake=(.5+.5*sin(a*3.35+1.2*sin(a*1.9)+.35*sin(a*8)))**4
  out[i]=(.095*bass+(.006+.036*wake)*spray)*min(1,a*5,(13-a)*5)
 }
 bed=audio.createBufferSource();bed.loop=true;bed.buffer=buffer;bed.connect(audio.destination);bed.start()
}
function soundOn(){
 if(log.mute)return
 if(!audio){
  const AudioAPI=window.AudioContext||window.webkitAudioContext
  if(!AudioAPI)return
  audio=new AudioAPI()
  raw.then(data=>data&&audio.decodeAudioData(data)).then(b=>bank=b).catch(()=>{})
  if(audio.createBuffer)lakeSound()
 }
 if(audio.state==='suspended'||audio.state==='interrupted')audio.resume().catch(()=>{})
 cueLake()
}
// Slow grains of the lake's own Lyria theme stretch the opening chords.
// Overlap raised-cosine windows across the loop seam to wash out the beat.
function stillWater(track){
 const rate=24000,hop=2400,n=hop*240,size=hop*5
 const buf=audio.createBuffer(1,n,rate),out=buf.getChannelData(0)
 const samples=track.getChannelData(0),rng=randomFor(9701)
 const win=new Float32Array(size)
 for(let i=0;i<size;i++)win[i]=.5-.5*cos(TAU*i/size)
 let sum=0
 for(let j=0;j<n/hop;j++){
  let start=track.sampleRate*(2.1+.023*j+.096*rng())
  const speed=(.692+.008*rng())*track.sampleRate/rate
  for(let i=0;i<size;i++,start+=speed){
   const k=Math.floor(start)
   out[(j*hop+i)%n]+=win[i]*lerp(samples[k],samples[k+1],start-k)
  }
 }
 for(let i=0;i<n;i++)sum+=out[i]*out[i]
 const gain=.046/max(.015,sqrt(sum/n))
 for(let i=0;i<n;i++)out[i]*=gain
 return buf
}
function fadeMusic(layer,to,decay){
 const g=layer.fader.gain
 g.setTargetAtTime(to,audio.currentTime,decay)
}
function layer(buffer,rate,offset,cutoff){
 const source=audio.createBufferSource(),fader=audio.createGain()
 const filter=audio.createBiquadFilter()
 filter.type='lowpass';filter.frequency.value=cutoff
 fader.gain.value=0;source.playbackRate.value=rate;source.loop=true;source.buffer=buffer
 source.connect(filter);filter.connect(fader);fader.connect(audio.destination)
 source.start(0,offset)
 return {source,fader}
}
function retire(layer){
 if(!layer)return
 fadeMusic(layer,0,.16)
 layer.source.stop(audio.currentTime+1)
}
function mixScore(){
 if(!score)return
 const hooked=mode==='fight'
 if(hooked===score.hooked)return
 score.hooked=hooked
 fadeMusic(score.calm,hooked?.034:.47,hooked?.11:.52)
 if(hooked){
  score.action=layer(score.track,.90,score.fallback?0:7+count%4*9,7450)
  fadeMusic(score.action,.19,.14)
 }else{
  retire(score.action);score.action=null
 }
}
function cueLake(){
 if(!audio||log.mute||scoreZone===log.zone)return
 const z=scoreZone=log.zone,request=++scoreRequest
 if(score){retire(score.calm);retire(score.action);score=null}
 fetch('../lake'+z+'.m4a').then(r=>r.arrayBuffer()).then(bytes=>{
  if(request===scoreRequest)return audio.decodeAudioData(bytes)
 }).then(track=>{
  if(request!==scoreRequest)return
  score={track,calm:layer(stillWater(track),1,0,1350)}
  mixScore()
 }).catch(()=>{
  if(request!==scoreRequest)return
  // Some browsers lack AAC. Use the original game's offline instruments.
  try{
   const worker=new Worker('../score.js')
   worker.onmessage=({data:{tracks,rate}})=>{
    worker.terminate()
    if(request!==scoreRequest)return
    const buffer=(a,b)=>{
     const v=audio.createBuffer(2,a.length,rate)
     v.copyToChannel(a,0);v.copyToChannel(b,1);return v
    }
    score={track:buffer(tracks[2],tracks[3]),calm:layer(buffer(tracks[0],tracks[1]),.72,0,1650),fallback:true}
    mixScore()
   }
   worker.onerror=()=>{worker.terminate();if(request===scoreRequest)scoreZone=-1}
   worker.postMessage(z)
  }catch{scoreZone=-1}
 })
}
function fx(name,volume=.6,speed=1){
 if(log.mute||!bank||!audio)return
 let s=audio.createBufferSource(),g=audio.createGain(),[start,len]=cues[name]
 s.buffer=bank;s.connect(g);g.connect(audio.destination);g.gain.value=volume
 s.playbackRate.value=speed
 s.start(0,start/32000,len/32000)
}
function soundIcon(){
 $('sound').setAttribute('aria-label',log.mute?'Unmute':'Mute')
 $('waves').setAttribute('d',log.mute?'M21 12L29 20M29 12L21 20':'M21 11Q26 16 21 21M25 7Q33 16 25 25')
}
$('sound').onclick=()=>{
 log.mute=!log.mute;save();soundIcon()
 if(log.mute){audio?.suspend()}else soundOn()
}
soundIcon()
const low=.28,high=.70
function arc(id,start,end){
 const point=p=>[78*sin((p-.5)*3.8),-78*cos((p-.5)*3.8)].join(' ')
 $(id).setAttribute('d','M'+point(start)+'A78 78 0 '+(end-start>.827?1:0)+' 1 '+point(end))
}
arc('track',0,1);arc('green',low,high);arc('danger',.887,1)
let mode='dock',t=0,age=0,progress=0,stroke=0,spin=0,target=0,stress=.42,
 left=0,length=0,id=0,kg=0,heavy=false,run=0,runs=0,slack=0,jump=1,lastTap=-10,count=0,grace=0
// Decode only the current catch. The offline worker stores the other files on disk.
const art=[]
function selectFish(i){
 if(art[i])return
 art.length=0
 const img=new Image()
 img.decoding='async';img.src='../f'+i+'.webp';art[i]=img
}
const bg=$('lake').getContext('2d'),front=$('surface').getContext('2d')
let model,lake,w=0,h=0,u,d,activeZone=-1,sized=false,resizeAt=0
let lite=typeof location!=='undefined'&&location.search.includes('lite=1')
function startModel(){
 let canvas=$('boat')
 try{model=scene3(canvas,lite)}
 catch(error){
  // A WebGL canvas can't be switched to 2D after a failed shader.
  const next=canvas.cloneNode(false)
  canvas.replaceWith(next);canvas=next;lite=true
  model=scene3(canvas,true)
 }
 canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();pause()
  const next=canvas.cloneNode(false)
  canvas.replaceWith(next);model=null;lite=true;sized=false
 })
}
function resize(){
 const width=play.clientWidth,height=play.clientHeight
 if($('location').textContent!==waters[log.zone][0])$('location').textContent=waters[log.zone][0]
 if(document.hidden||width<64||height<64||!Number.isFinite(width+height)){
  sized=false;return false
 }
 // Bound total pixels as well as each edge on high-density displays.
 const ratio=min(lite?1:2,devicePixelRatio||1,(lite?1100:1760)/max(width,height),sqrt((lite?550000:1260000)/(width*height)))
 if(model&&lake&&w===width&&h===height&&d===ratio&&activeZone===log.zone)return sized=true
 if(!model)startModel()
 w=width;h=height;u=min(w,h*.95);d=ratio
 if(lake)lake.release()
 for(let id of ['lake','boat','surface']){
  const canvas=$(id),cw=max(1,Math.round(w*d)),ch=max(1,Math.round(h*d))
  if(canvas.width!==cw)canvas.width=cw
  if(canvas.height!==ch)canvas.height=ch
 }
 bg.setTransform(d,0,0,d,0,0);front.setTransform(d,0,0,d,0,0)
 lake=buildLake(w,h,d,log.zone)
 activeZone=log.zone
 return sized=!!lake
}
function queueResize(){
 resizeAt=performance.now()+95
}
window.addEventListener('resize',queueResize)
window.addEventListener('pageshow',queueResize)
if(typeof ResizeObserver==='function')new ResizeObserver(queueResize).observe(play)
function zone(delta){
 log.zone=(log.zone+delta+waters.length)%waters.length
 save();resize();tripStatus();soundOn()
}
$('prev').onclick=()=>zone(-1);$('next').onclick=()=>zone(1)
// All distances are metres. A direct-drive spool winds about 25 cm per turn.
const circumference=.25
let start=null,aimX=.64,aimY=.062,small=false,stripSet=false,waitTime=0,
    hooked=0,loose=0,runAge=0,pressure=0,dragClick=0,hand=0,pull=0,lift=0,
    steer=0,pose=0,wind=0,fishX=.6,fishV=0,tipEcho=0,badSet=0,brakeTime=0
let drawback=null,castGrade='',personality=0,kidTime=0,clean=false,controlled=true,strips=0,maxLoss=0,runStart=0
const kid={look:0,reach:0,cheer:0,pop:0,track:0}
let castTime=2,reelFinger=null,breach='leap',nextBreak=0,nearBreak=false
const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches||false
function change(next){
 drawback=null;reelFinger=null
 mode=play.dataset.mode=next;age=0;mixScore()
 const home=mode==='dock'
 if(home)tripStatus()
 $('home').hidden=$('book').hidden=!home;$('hud').hidden=home
 if(mode==='landing'){$('hud').hidden=true;reel.disabled=true;return}
 reel.disabled=mode==='cast'||mode==='wait'||mode==='result'
 guide()
}
function guide(){
 let title='',hint='',cue='',label=''
 if(mode==='dock'){label='Aim cast';cue='ready'}
 if(mode==='aim'){
  const b=drawback,elapsed=b&&b.at!=null?(t-b.at)/b.delay:0
  title=aimX<.46?'Short cast':'Long cast'
  hint='Pull down from a ripple'
  if(b?.pull>0){
   title=b.at===null?'Draw back':elapsed<.87?'Hold':elapsed<=1.84?'Flick up':'Too late'
   hint=b.at===null?'Keep pulling':elapsed<.87?'Let the line straighten':elapsed<=1.84?'Send the fly forward':b.keyboard?'Press ↓ to reset':'Release to reset'
  }
  label='Cast here'
 }else if(mode==='cast'||mode==='wait'){
  title=mode==='cast'?castGrade:'Watch the fly'
  hint=mode==='cast'?'':stripSet?'On the bite, swipe down':'On the bite, swipe up'
  label='Watch the fly'
 }else if(mode==='bite'){
  title='Strike!';label='Set hook'
  hint=(badSet>0?'Other way! ':'')+(stripSet?'↓ Strip down now':'↑ Lift the rod now')
 }else if(mode==='fight'){
  title=max(.1,left).toFixed(1)+' m'
  if(!small&&!runs){hint='Hook set';label='Hold steady'}
  else if(run){
   label=loose>0?'Line clearing':'Let it run'
   hint=brakeTime>0?'Release the handle':loose>0?'Let the line run':run>0?'← Pull left and hold':'Pull right and hold →'
   cue='free'
  }else if(stress>high){hint=label='Ease off';cue='stop'}
  else if(small){hint='Pull down to strip line';label='Strip down'}
  else{
   hint=stress<low?'Pick up slack':grace>0?'Tap or rub the reel':'Keep the needle in green'
   label='Tap or rub';cue='wind'
  }
 }
 if(play.dataset.cue!==cue)play.dataset.cue=cue
 if(reel.getAttribute?.('aria-label')!==label){
  reel.setAttribute('aria-label',label)
  reel.setAttribute('aria-disabled',String(reel.disabled||mode==='fight'&&(small||!!run||!runs)))
 }
 if($('hint').textContent!==hint)$('hint').textContent=hint
 if($('meters').textContent!==title)$('meters').textContent=title
}
function aim(){
 soundOn()
 count=atLake().length
 heavy=false
 run=runs=steer=pull=lift=hand=wind=0;stress=.4;target=spin
 aimX=.65;aimY=.058;change('aim')
}
function point(x,y){
 aimX=clamp(x/w,.145,.855)
 aimY=clamp((y-h*.432)/u,.043,.15)
}
function cast(grade=''){
 if(mode!=='aim')return
 // Near rise is a short hand retrieve. Far rise puts the fish onto the reel.
 small=aimX<.46
 const spot=small?.30:.65
 const accurate=Math.hypot((aimX-spot)*w/u,(aimY-(small?.112:.058))*1.8)<.115
 clean=grade==='Clean cast'&&accurate
 castGrade=clean?'Clean cast':grade==='Clean cast'?'Wide cast':grade||'Watch the fly'
 controlled=true;strips=maxLoss=0;personality=Math.random()
 id=log.zone===1&&Math.random()<(small?.84:.42)?3:log.zone===3&&Math.random()<.76?5:0
 // A precise cast improves the odds. The fish's mass drives its fight.
 const cap=id===5?3.1:id===3?2.36:[6.45,5.82,5.92,4.7][log.zone]
 const roll=Math.random()**(clean?.86:accurate&&!grade?1.62:2.35)
 kg=Number((small?.29+roll*1.11:.98+roll*(cap-.98)).toFixed(2))
 heavy=kg>=3.6
 stripSet=!small
 selectFish(id)
 length=left=(small?2.75:4.3+.44*kg)+(.15-aimY)*9
 waitTime=(clean?.93:accurate&&!grade?1.46:2.32)+Math.random()*.78
 loose=small?1.5:.55+(stripSet?.22:0)
 stress=.4;slack=0;jump=1;lastTap=-10;grace=1.35;fishX=aimX;fishV=0
 castTime=1.71+length*.056
 badSet=0;change('cast')
 if(grade)age=castTime*.428
 else fx('whip',.31,.84)
}
function setHook(direction){
 if(mode!=='bite')return
 if(direction!==(stripSet?1:-1)){badSet=.48;return}
 hand=stripSet?1:0;stroke=stripSet?.16:1;hooked=0;jump=0;tipEcho=1
 stress=.42;start=null
 breach=small?'roll':Math.random()<.24?'head':'leap'
 nextBreak=length*(.51+.14*Math.random());nearBreak=false
 change('fight');fx('spray',.52)
}
function burst(){
 runStart=left;runs++;run=runs===1&&personality<.4?1:fishX>.53?-1:1;runAge=pressure=dragClick=brakeTime=0
 reelFinger=null
 if(runs>1){jump=0;breach='leap'}
 grace=0;target=spin;fx('dive',.39)
}
function retrieve(metres,manual){
 const gain=min(left,metres)
 left=max(0,left-gain)
 if(manual){hand=1;loose+=gain;fx('whip',.16,1.32)}
 else{target+=360*gain/circumference;fx('ratchet',.72,.87+stress*.29)}
 if(stress>high||stress<low)controlled=false
 tipEcho=.54
 if(left<.001){left=0;land();return}
 if(jump===1&&!run&&left<nextBreak){
  jump=0
  breach=nearBreak?'head':small?'roll':Math.random()<.33?'head':'leap'
  nextBreak=nearBreak?0:1.22;nearBreak=true
  fx('spray',breach==='leap'?.51:.26,1.07)
 }
 
}
function tap(){
 if(paper.open)return
 if(mode==='dock'){aim();return}
 if(mode==='aim'){if(!drawback?.pull)cast();return}
 if(mode==='bite'){setHook(stripSet?1:-1);return}
 if(mode!=='fight'||small||t-lastTap<.09)return
 lastTap=t
 if(run||!runs){
  // Grabbing a direct-drive handle during the run stops the slipping clutch.
  if(run&&loose<=0){
   brakeTime=.17;stress+=.17;tipEcho=.5;fx('ratchet',.24,.71)
   if(stress>=1)lose('Line snapped','Let the handle spin freely when the fish runs. Pull the rod sideways to turn the fish.')
  }
  return
 }
 grace=0;stress+=heavy?.054:.049
 if(stress>=1){lose('Line snapped','Let the needle fall back into green between turns.');return}
 retrieve(stress>=low&&stress<=high?.192:.064,false)
}
function strip(distance){
 if(!small||mode!=='fight'||t-lastTap<.18)return
 lastTap=t;strips++;grace=0;stress+=.105
 if(stress>=1){lose('Line snapped','Pause briefly between strips.');return}
 retrieve(.24+.45*clamp(distance/(u*.3)),true)
}
// A stroke may reverse or circle. Only motion on the reel takes in line.
function windStart(e){
 if(reelFinger)return
 const r=reel.getBoundingClientRect(),radius=r.width/2
 const cx=r.left+radius,cy=r.top+r.height/2
 if(Math.hypot(e.clientX-cx,e.clientY-cy)>radius)return
 tap()
 if(mode!=='fight'||!runs)return
 reelFinger={id:e.pointerId,cx,cy,radius,x:e.clientX,y:e.clientY,travel:0,inside:true}
 play.setPointerCapture(e.pointerId)
}
function windMove(e){
 const f=reelFinger
 if(!f||f.id!==e.pointerId)return false
 if(mode!=='fight'||run||paper.open){reelFinger=null;return true}
 const inside=Math.hypot(e.clientX-f.cx,e.clientY-f.cy)<=f.radius*1.08
 const step=Math.hypot(e.clientX-f.x,e.clientY-f.y)
 if(!inside||!f.inside)f.travel=0
 else if(step>=2)f.travel+=step
 if(step>=2||!inside){f.x=e.clientX;f.y=e.clientY}
 f.inside=inside
 const click=f.radius*.66
 if(f.travel>=click&&t-lastTap>=.095){
  f.travel%=click;tap()
 }
 return true
}
play.addEventListener('pointerdown',e=>{
 if(e.button!==0||paper.open||!sized||mode==='landing')return
 const onReel=e.target===reel||e.target.closest('#reel')
 if(!onReel&&e.target.closest('button,nav'))return
 if(onReel&&mode==='fight'&&!small&&!run){e.preventDefault();windStart(e);return}
 if(start||mode==='cast'||mode==='wait'||mode==='result')return
 e.preventDefault()
 const recast=mode==='aim'
 if(mode==='dock')aim()
 start={recast,x:e.clientX,y:e.clientY,id:e.pointerId,onReel,phase:mode,moved:false}
 play.setPointerCapture(e.pointerId)
 if(mode==='aim'&&!onReel){
  point(e.clientX,e.clientY)
  if(e.clientY>h*.432-u*.11&&e.clientY<h*.432+u*.19+28){
   const tx=aimX<.46?.30:.65,ty=aimX<.46?.112:.058
   if(abs(aimX-tx)*w<u*.076&&abs(e.clientY-h*.432-u*ty-34)<21)aimY=ty
   drawback={x:e.clientX,y:e.clientY,travel:clamp(.18*u,38,91),pull:0,at:null,delay:aimX<.46?.33:.46}
  }
 }
})
function motion(e){
 if(windMove(e))return
 if(!start||e.pointerId!==start.id)return
 const dx=e.clientX-start.x,dy=e.clientY-start.y
 if(Math.hypot(dx,dy)>8)start.moved=true
 if(mode==='aim'&&start.moved){
  if(drawback&&(drawback.pull>0||dy>4&&dy>abs(dx)*.62))backStroke(e)
  else{drawback=null;point(e.clientX,e.clientY)}
 }
 if(mode==='bite'&&abs(dy)>max(22,.6*abs(dx)))setHook(Math.sign(dy))
 else if(mode==='fight'){
  pull=clamp(dx/(u*.22),-1,1);lift=clamp(-dy/(u*.23),-.48,1)
  if(small)hand=clamp(dy/(u*.27))
 }
}
play.addEventListener('pointermove',motion)
function release(){drawback=null;start=null;pull=lift=0;reelFinger=null}
function cancelFinger(e){
 if(reelFinger?.id===e.pointerId)reelFinger=null
 if(start?.id===e.pointerId){drawback=null;start=null;pull=lift=0}
}
play.addEventListener('pointercancel',cancelFinger)
play.addEventListener('lostpointercapture',e=>{if(e.target===play)cancelFinger(e)})
play.addEventListener('pointerup',e=>{
 if(windMove(e)){reelFinger=null;return}
 if(!start||start.id!==e.pointerId)return
 const a=start
 motion(e)
 if(a.phase==='fight'&&mode==='fight'&&run&&a.onReel&&!a.moved)tap()
 else if(a.phase==='aim'&&mode==='aim'&&!drawback?.pull&&(a.moved||!a.onReel||a.recast))cast()
 else if(a.phase==='bite'&&mode==='bite'&&a.onReel&&!a.moved)tap()
 else if(a.phase==='fight'&&mode==='fight'&&small&&e.clientY-a.y>25)strip(e.clientY-a.y)
 cancelFinger(e)
})
reel.addEventListener('click',e=>{if(e.detail===0)tap()})
reel.addEventListener('keydown',e=>{if(e.repeat)e.preventDefault()})
window.addEventListener('keydown',e=>{
 if(paper.open||e.repeat||mode==='landing')return
 const k=e.key
 if(k==='Escape'){pause();return}
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(k))return
 if(k===' '&&e.target!==reel&&e.target.closest?.('button'))return
 e.preventDefault()
 if(k===' '){if(!drawback?.pull)tap();return}
 const side=k==='ArrowLeft'?-1:k==='ArrowRight'?1:0
 if(mode==='aim'&&!start){if(k==='ArrowDown'){drawback={keyboard:true,at:t,delay:aimX<.46?.33:.46,pull:1,x:w*aimX,y:h*.432+u*aimY,travel:.18*u};fx('whip',.37,.87);return}
  if(k==='ArrowUp'&&drawback){const q=(t-drawback.at)/drawback.delay;cast(q<.87?'Too early':q>1.84?'Too late':'Clean cast');return}
  if(side)drawback=null
  if(side)aimX=side<0?.30:.65;aimY=aimX<.46?.112:.058}
 if(mode==='bite'&&!side)setHook(k==='ArrowDown'?1:-1)
 else if(mode==='fight'){
  if(side)pull=side
  else if(k==='ArrowDown')strip(u*.3)
  else lift=1
 }
})
window.addEventListener('keyup',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight')pull=0;if(e.key==='ArrowUp')lift=0})
function modal(label,title,content,primary,action,secondary='',other=null){
 paper.dataset.view='plain';albumBack=null
 $('kicker').textContent=label;$('heading').textContent=title;$('detail').innerHTML=content
 $('mainAction').textContent=primary;$('mainAction').onclick=action
 $('back').hidden=!secondary;$('back').textContent=secondary;$('back').onclick=other
 status();if(!paper.open)paper.showModal()
 paper.scrollTop=0
}
function close(){paper.close();release();last=performance.now()}
function dock(){run=0;change('dock');close();if(audio)soundOn()}
function again(){close();aim()}
function pause(){
 if(mode==='dock'||mode==='landing'||paper.open)return
 release();audio?.suspend()
 modal(waters[log.zone][0],'Paused','<p>Pull down from a ripple, hold until the ring closes, then flick up. Or tap a ripple for a quick cast.</p><p>Use ↓ then ↑ on a keyboard. Follow the arrows on a strike. Let the fish run, then tap or rub the reel.</p>','Resume',resume,'End cast',dock)
}
function resume(){close();soundOn()}
$('pause').onclick=pause
$('close').onclick=()=>{if(albumBack)albumBack();else if(mode!=='dock'&&mode!=='result')resume();else dock()}
paper.oncancel=e=>{e.preventDefault();$('close').click()}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){audio?.suspend();pause()}
 else if(!paper.open&&audio)soundOn()
})
function lose(reason,lesson){
 if(mode==='fight')fx('snap');release();change('result')
 modal('Got away',reason,'<p>'+lesson+'</p>','Cast again',again,'Back',dock)
}
function land(){
 const trip=1+Math.floor(count/tripSize)
 const shots=[['family','net','junior','jump'],['junior','jump','family','net'],['family','jump','junior','net'],['junior','net','family','jump']]
 const shot=shots[(trip-1)%shots.length][count%tripSize]
 log.catches.unshift({zone:log.zone,id,kg:kg.toFixed(2),when:Date.now(),trip,shot,clean,controlled,small,strips,turned:!small&&runs>0&&maxLoss<=2.35})
 release();save();change('landing');fx('spray',.52,.92)
}
$('book').onclick=()=>entry()
function update(dt){
 age+=dt;t+=dt;badSet=max(0,badSet-dt)
 if(mode==='dock'&&Math.floor(age/30)!==Math.floor((age-dt)/30))tripStatus()
 if(mode==='aim'&&drawback){
  const b=drawback,delay=b.at===null?0:clamp((t-b.at)/b.delay)
  b.phase=min(.22*b.pull+.207*delay,(b.phase||0)+dt*1.39)
 }
 const fight=mode==='fight'
 if(mode==='landing'){
  if(age>=.86&&age-dt<.86)fx('plop',.43,.74)
  if(age>=1.19&&age-dt<1.19){fx('spray',.42,.83)}
  if(age>=2.48){change('result');fx('camera',.45);if(atLake().length%tripSize===0)spread(log.catches[0]);else entry(0,true);return}
  progress=1;stress=lerp(.43,.11,ease(.7,1.5,age));pose=0;steer*=Math.exp(-dt*6)
  spin+=clamp(target-spin,-1900*dt,1900*dt)
  return
 }
 stroke*=Math.exp(-dt*5.6);tipEcho*=Math.exp(-dt*5)
 if(!start||!small)hand*=Math.exp(-dt*4.7)
 const rotate=clamp(target-spin,-1900*dt,1900*dt)
 spin+=rotate
 wind=lerp(wind,rotate>0?1:0,1-Math.exp(-dt*15))
 const want=mode==='aim'||mode==='cast'||mode==='wait'||mode==='bite'?clamp((aimX-.55)*2,-.9,.8):
 fight?pull:0
 steer=lerp(steer,want,1-Math.exp(-dt*17))
 pose=lerp(pose,lift,1-Math.exp(-dt*15))
 progress=lerp(progress,fight?1:mode==='bite'?.19:0,1-Math.exp(-dt*4.8))
 if(mode==='cast'&&age>=castTime*.43&&age-dt<castTime*.43)fx('whip',.5,1.05)
 if(mode==='cast'&&age>=castTime){fx('plop',.46);change('wait')}
 else if(mode==='wait'&&age>=waitTime){change('bite');fx('plop',.86,.79)}
 else if(mode==='bite'&&age>(count===0?2.35:heavy?1.2:1.8)){
  lose('Missed the take',stripSet?'When the bass takes the fly, swipe down to pull the line tight.':'When the fly disappears, swipe up to lift the rod.');return
 }
 if(fight){
  hooked+=dt
  const prior=jump
  jump=min(1,jump+dt/(breach==='leap'?.94:1.13))
  if(prior<.84&&jump>=.84&&breach==='leap'){fx('plop',.48,.89);tipEcho=.76}
  if(!small&&!runs&&hooked>.42)burst()
  if(heavy&&runs===1&&!run&&left<length*.39&&spin===target)burst()
  if(run){
   runAge+=dt
   // Pay out the coils in the line hand first. Only then can drag turn the spool.
   const resistance=clamp(-run*steer),wrong=clamp(run*steer)
   const pace=(heavy?1.37:1.08)*(.85+.15*cos(runAge*4))*(1-.44*resistance+.15*wrong)
   brakeTime=max(0,brakeTime-dt)
   const out=brakeTime>0?0:pace*dt,fromHand=min(out,loose),fromReel=out-fromHand
   loose-=fromHand;left+=out;maxLoss=max(maxLoss,left-runStart)
   if(fromReel>0){
    const degrees=fromReel*360/circumference
    spin-=degrees;target=spin;dragClick+=degrees
    if(dragClick>96){dragClick%=96;fx('ratchet',.31,.92+.45*pace)}
    pressure+=dt*resistance
   }
   stress=clamp(stress+(.61+.12*wrong+.08*abs(pose)-stress)*dt*2.9,.1,1)
   if(!brakeTime&&loose<=0&&(pressure>(heavy?.88:.52)||runAge>(heavy?4.4:3.45))){
    run=0;stress=.4;grace=1.3;slack=0;tipEcho=1;fx('spray',.33)
   }
  }else if(small||runs){
   if(stress>high||stress<low)controlled=false
   if(grace>0)grace-=dt
   else{
    // Recoveries alternate with shorter, harder surges. Watch the rod and needle.
    const surge=sin(hooked*2.26+personality*TAU)
    stress=max(0,stress-dt*((small?.123:heavy?.225:.197)-.051*pose-(small?.036:.089)*surge))
   }
   slack=stress<=0?slack+dt:0
   if(slack>1.35){lose('Hook slipped',small?'Pull line down in short strips to stay tight.':'Wind in the loose line before the hook slips.');return}
  }
  const goal=run?.55+run*.24:.56+.095*sin(t*1.86)+.12*steer
  fishV+=((goal-fishX)*13-fishV*5.5)*dt
  fishX=clamp(fishX+fishV*dt,.16,.84)
 }
 if(mode!=='dock'&&mode!=='result')guide()
}
function rise(x,y,r,lit){
 const c=front
 c.save()
 for(let i=0;i<3;i++){
  const q=(t*.68+i/3)%1
  c.beginPath();c.ellipse(x,y,r*(.4+.83*q),r*(.11+.24*q),0,0,TAU)
  c.strokeStyle=lit?'#fff7cc':'#fff9e6';c.globalAlpha=(1-q)*.95;c.lineWidth=lit?3:1.75;c.stroke()
 }
 c.globalAlpha=1
 disk(c,'#193c49b0',x,y,4.4);disk(c,lit?'#f99c44':'#ffefc2',x,y,2.6)
 c.restore()
}
function aimGuide(tip){
 const x=w*aimX,y=h*.432+u*aimY,c=front
 rise(.65*w,h*.432+u*.058,u*.088,aimX>=.46)
 rise(.30*w,h*.432+u*.112,u*.081,aimX<.46)
 c.save()
 c.beginPath();c.moveTo(tip[0],tip[1]);c.quadraticCurveTo(x,tip[1]-u*.1,x,y)
 c.setLineDash([3,6]);c.strokeStyle='#fff9d3cc';c.lineWidth=1.5;c.stroke()
 c.setLineDash([]);c.beginPath();c.ellipse(x,y,u*.06,u*.026,0,0,TAU)
 c.lineWidth=4;c.strokeStyle='#34212b99';c.stroke()
 c.lineWidth=2;c.strokeStyle='#ffefbb';c.stroke();c.restore()
}
function surface(tip,x,y,flick){
 const c=front,a=mode!=='fight'
 const p=fishPose(x,y),leap=a?0:p.a,sz=p.sz
 const contact=leap>0?clamp((y-p.mouthY)/max(2,.06*sz)):0
 const nx=lerp(x,p.mouthX,contact),ny=lerp(y,p.mouthY,contact)
 c.save()
 c.beginPath();c.moveTo(tip[0],tip[1])
 c.quadraticCurveTo((tip[0]+nx)*.5+flick*u*.21,(tip[1]+ny)*.5+u*(.1*(a?.8:1-stress)+flick*.09),nx,ny)
 c.strokeStyle='#312a265e';c.lineWidth=2.35;c.stroke()
 c.strokeStyle='#fff2c8';c.lineWidth=1.15;c.stroke()
 c.restore()
 const force=a?clamp(1-age*2):min(1,leap+stroke*.6+(run?.4:.18))
 for(let i=0;i<4;i++){
  let q=(age*1.13+i/4)%1,rr=u*(.023+q*(.05+force*.104))
  c.beginPath();c.ellipse(x,y,rr,rr*.17,0,0,TAU)
  c.strokeStyle='rgba(255,243,206,'+(.95-q*.94)+')';c.lineWidth=1+(1-q)*1.5;c.stroke()
 }
 if(!a){
  c.save()
  c.translate(x,y+3);c.rotate(.07*sin(t*5))
  c.globalAlpha=.59-.46*leap
  let tail=sz*.066*sin(t*11),r=sz*.40
  c.scale(fishV>0?-1:1,1)
  poly(c,'#163340',-r,0,-r*.62,-r*.125,-r*.16,-r*.17,r*.64,tail*.6-r*.04,r,tail-r*.17,r*.95,tail+r*.17,r*.64,tail*.6+r*.04,-r*.16,r*.17,-r*.66,r*.11)
  c.restore()
 }
 if(leap>0){
  fishSkin(p.cx,p.cy,p.sz,p.angle,t*23,.96,y+1)
  spray(c,x,y,jump,sz*.75,97)
 }
 if(!a&&jump>.82&&jump<1)spray(c,x,y,(jump-.82)*3,sz*.6,51)
 for(let i=0;i<49;i++){
  const q=(i*.241+age*1.94)%1,s=sin(i*327)*force
  let px=x+u*q*s*.151,py=y-u*q*(1-q)*(.18+.41*cos(i*3.2)**2)*force
  disk(c,i%3?'#fff8ddda':'#c6dae7be',px,py,u*.0065*(1-q)*force)
 }
 if(run&&loose<=0){
  c.save();c.beginPath();c.arc(x,y,23,-PI/2,-PI/2+TAU*clamp(pressure/(heavy?.88:.52)))
  c.strokeStyle='#caff91';c.lineWidth=3;c.stroke();c.restore()
 }
 if(a&&mode!=='bite'){disk(c,'#803319',x,y,4);disk(c,'#ff8844',x,y-1,3)}
}
function render(){
 lake(bg,t)
 const landing=mode==='landing',fight=mode==='fight'||landing
 const motion=['aim','cast','wait','bite'].includes(mode)?castingPose():null,flick=motion?.arm||0
 // Keep the action on open water when the camera is close to the shoulders.
 const x=w*(fight?lerp(fishX,.56+(fishX-.55)*(w>h?.76:.69),progress):aimX)
 const y=h*.432+u*(fight?(.06+.096*clamp(1-left/(length+1))+.009*sin(t*3.2)):aimY)
 const bend=progress*(clamp((x-w*.53)/u,-.7,.7)*1.14+.105*sin(t*5)+.18)
 const load=clamp(stress+.06*tipEcho*sin(t*36)+.11*abs(steer))
 const pump=.49*stroke+.59*pose+.047*tipEcho*sin(t*32)+(landing?.73*ease(0,.53,age):0)
 let tip=model(w,h,t,progress,pump,flick,bend,steer,1,motion?.haul||hand,spin*PI/180,wind,load,fight?min(1,loose):0,motion,log.zone,sonPose())
 front.clearRect(0,0,w,h)
 if(mode==='aim'&&drawback?.pull)drawCast(tip,x,y)
 else if(mode==='aim')aimGuide(tip)
 else if(landing)netCatch(tip,x,y)
 else if(mode==='cast')drawCast(tip,x,y)
 else if(fight||mode==='wait'||mode==='bite')surface(tip,x,y,flick)
 lakeCues(x,y)
 $('spool').setAttribute('transform','rotate('+spin.toFixed(1)+')')
 if(fight)$('needle').setAttribute('transform','rotate('+((stress-.5)*3.8*180/PI).toFixed(2)+')')
}
let last=performance.now()
function frame(now){
 requestAnimationFrame(frame)
 if(document.hidden){sized=false;last=now;return}
 if(!sized||resizeAt&&now>=resizeAt){
  resizeAt=0
  if(!resize()){last=now;return}
  render();last=now;return
 }
 if(paper.open){last=now;return}
 if(now-last<(lite?40:mode==='dock'?32:15))return
 let dt=min(.085,(now-last)/1000);last=now
 update(dt);render()
}
change('dock');if(resize())render();requestAnimationFrame(frame)
