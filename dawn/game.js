'use strict'
const $=id=>document.getElementById(id)
const species=[['Largemouth bass',1.2,4.9],['Rainbow trout',.52,2.6],['Brown trout',.65,3.7],['Smallmouth bass',.6,2.9],['Brook trout',.25,1.6],['Golden bass',4.8,7.5]]
;['Emberjaw','Glacier Fang','Thunderbelly','Sunscale'].forEach((s,i)=>species.push([s,7+2*i,12+3*i]))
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
let audio,bank,bed,score,scoreZone=-1,chord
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
 if(audio.state==='suspended')audio.resume().catch(()=>{})
}
// No backing track during a cast or fight. Blend three short overlapping
// windows of the lake's Lyria recording into a single soft landing swell.
function cueLake(){
 if(!audio||log.mute||scoreZone===log.zone)return
 const z=scoreZone=log.zone
 score=null
 fetch('../lake'+z+'.m4a').then(r=>r.arrayBuffer()).then(bytes=>audio.decodeAudioData(bytes))
 .then(b=>{if(scoreZone===z)score=b}).catch(()=>{if(scoreZone===z)scoreZone=-1})
}
function quiet(){
 if(chord){chord.gain.cancelScheduledValues(audio.currentTime);chord.gain.setTargetAtTime(0,audio.currentTime,.055);chord=null}
}
function landedSound(){
 if(log.mute||!score||!audio?.createBiquadFilter)return
 const now=audio.currentTime,filter=audio.createBiquadFilter()
 filter.type='lowpass';filter.frequency.value=1150
 chord=audio.createGain();filter.connect(chord);chord.connect(audio.destination)
 chord.gain.value=.19
 for(let j=0;j<3;j++){
  const s=audio.createBufferSource(),env=audio.createGain(),at=now+.23+j*.81
  s.buffer=score;s.playbackRate.value=.68
  env.gain.setValueAtTime(0,at);env.gain.linearRampToValueAtTime(.7,at+.61);env.gain.linearRampToValueAtTime(0,at+2.06)
  s.connect(env);env.connect(filter);s.start(at,2.1+j*.14);s.stop(at+2.08)
 }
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
 if(log.mute){quiet();audio?.suspend()}else soundOn()
}
soundIcon()
const low=.28,high=.70
function arc(id,start,end){
 const point=p=>[78*sin((p-.5)*3.8),-78*cos((p-.5)*3.8)].join(' ')
 $(id).setAttribute('d','M'+point(start)+'A78 78 0 '+(end-start>.827?1:0)+' 1 '+point(end))
}
arc('track',0,1);arc('green',low,high);arc('danger',.887,1)
let mode='dock',t=0,age=0,progress=0,stroke=0,spin=0,target=0,stress=.42,
 left=0,length=0,id=0,boss=false,run=0,runs=0,slack=0,jump=1,lastTap=-10,count=0,grace=0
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
 save();resize();soundOn()
}
$('prev').onclick=()=>zone(-1);$('next').onclick=()=>zone(1)
// All distances are metres. A direct-drive spool winds about 25 cm per turn.
const circumference=.25
let start=null,aimX=.64,aimY=.062,small=false,stripSet=false,waitTime=0,
    hooked=0,loose=0,runAge=0,pressure=0,dragClick=0,hand=0,pull=0,lift=0,
    steer=0,pose=0,wind=0,fishX=.6,fishV=0,tipEcho=0,badSet=0,brakeTime=0
function change(next){
 mode=play.dataset.mode=next;age=0
 const home=mode==='dock'
 $('home').hidden=$('book').hidden=!home;$('hud').hidden=home
 reel.disabled=mode==='cast'||mode==='wait'||mode==='result'
 guide()
}
function guide(){
 const label=mode==='dock'?'Aim cast':mode==='aim'?'Cast here':mode==='bite'?'Set hook':
 mode!=='fight'?'Watch the fly':!small&&!runs?'Hold steady':run?loose>0?'Line clearing':'Let it run':small?'Strip ↓':'Tap to reel'
 const hint=mode==='aim'?'Drag to a ripple and release':mode==='cast'?'Watch the fly':
 mode==='wait'?(stripSet?'On the bite, swipe down':'On the bite, swipe up'):
 mode==='bite'?(badSet>0?'Other way! ':'')+(stripSet?'↓ Strip down now':'↑ Lift the rod now'):
 !small&&!runs?'Hook set':run?(brakeTime>0?'Release the handle':loose>0?'Let line slip through your fingers':(run>0?'← Pull left and hold':'Pull right and hold →')):
 stress>high?'Ease off':small?'Pull down to strip line':stress<low?'Pick up slack':grace>0?'Tap the reel':'Keep the needle in green'
 const title=mode==='aim'?(boss?'Big rise':aimX<.46?'Short cast':'Long cast'):mode==='bite'?'Strike!':mode==='wait'||mode==='cast'?(stripSet?'Bass bug':'Dry fly'):max(.1,left).toFixed(1)+' m'
 if($('verb').textContent!==label){
  $('verb').textContent=label;reel.setAttribute('aria-label',label)
  reel.setAttribute('aria-disabled',String(reel.disabled||!!run||mode==='fight'&&small))
 }
 if($('hint').textContent!==hint)$('hint').textContent=hint
 if($('meters').textContent!==title)$('meters').textContent=title
}
function aim(){
 soundOn();quiet();cueLake()
 count=log.catches.filter(c=>c.zone===log.zone).length
 boss=count%3===2
 run=runs=steer=pull=lift=hand=wind=0;stress=.4;target=spin
 aimX=.65;aimY=.058;change('aim')
}
function point(x,y){
 aimX=clamp(x/w,.145,.855)
 aimY=clamp((y-h*.432)/u,.043,.15)
}
function cast(){
 if(mode!=='aim')return
 // Near rise is a short hand retrieve. Far rise puts the fish onto the reel.
 small=!boss&&aimX<.46
 const spot=small?.30:.65
 const accurate=Math.hypot((aimX-spot)*w/u,(aimY-(small?.112:.058))*1.8)<.115
 id=boss?6+log.zone:small?[4,4,1,4][log.zone]:[[0,3],[1,2],[2,3],[5,1]][log.zone][count%2]
 stripSet=id===0||id===3||id===5||boss&&log.zone%2===0
 selectFish(id)
 length=left=(boss?7.1:small?2.75:4.8)+(.15-aimY)*9
 waitTime=(accurate?.94:2.25)+Math.random()*.78
 loose=small?1.5:.55+(stripSet?.22:0)
 stress=.4;slack=0;jump=1;lastTap=-10;grace=1.35;fishX=aimX;fishV=0
 badSet=0;change('cast');fx('whip',.54)
}
function setHook(direction){
 if(mode!=='bite')return
 if(direction!==(stripSet?1:-1)){badSet=.48;return}
 hand=stripSet?1:0;stroke=stripSet?.16:1;hooked=0;jump=0;tipEcho=1
 stress=.42;start=null
 change('fight');fx('spray',.52)
}
function burst(){
 runs++;run=fishX>.53?-1:1;runAge=pressure=dragClick=brakeTime=0
 if(runs>1)jump=0;grace=0;target=spin;fx('dive',.39)
}
function retrieve(metres,manual){
 const gain=min(left,metres)
 left=max(0,left-gain)
 if(manual){hand=1;loose+=gain;fx('whip',.16,1.32)}
 else{target+=360*gain/circumference;fx('ratchet',.72,.87+stress*.29)}
 tipEcho=.54
 if(left<.001){left=0;land();return}
 
}
function tap(){
 if(paper.open)return
 if(mode==='dock'){aim();return}
 if(mode==='aim'){cast();return}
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
 grace=0;stress+=boss?.087:.079
 if(stress>=1){lose('Line snapped','Let the needle fall back into green between turns.');return}
 retrieve(stress>=low&&stress<=high?.315:.105,false)
}
function strip(distance){
 if(!small||mode!=='fight'||t-lastTap<.18)return
 lastTap=t;grace=0;stress+=.105
 if(stress>=1){lose('Line snapped','Pause briefly between strips.');return}
 retrieve(.24+.45*clamp(distance/(u*.3)),true)
}
// Dragging out from the reel aims the cast. While winding, only a tap on the reel counts.
play.addEventListener('pointerdown',e=>{
 if(e.button!==0||paper.open||!sized)return
 const onReel=e.target===reel||e.target.closest('#reel')
 if(!onReel&&e.target.closest('button,nav'))return
 if(onReel&&mode==='fight'&&!small&&!run){e.preventDefault();tap();return}
 if(start||mode==='cast'||mode==='wait'||mode==='result')return
 e.preventDefault()
 const recast=mode==='aim'
 if(mode==='dock')aim()
 start={recast,x:e.clientX,y:e.clientY,id:e.pointerId,onReel,phase:mode,moved:false}
 play.setPointerCapture(e.pointerId)
 if(mode==='aim'&&!onReel)point(e.clientX,e.clientY)
})
function motion(e){
 if(!start||e.pointerId!==start.id)return
 const dx=e.clientX-start.x,dy=e.clientY-start.y
 if(Math.hypot(dx,dy)>8)start.moved=true
 if(mode==='aim'&&start.moved)point(e.clientX,e.clientY)
 if(mode==='bite'&&abs(dy)>max(22,.6*abs(dx)))setHook(Math.sign(dy))
 else if(mode==='fight'){
  pull=clamp(dx/(u*.22),-1,1);lift=clamp(-dy/(u*.23),-.48,1)
  if(small)hand=clamp(dy/(u*.27))
 }
}
play.addEventListener('pointermove',motion)
function release(){start=null;pull=lift=0}
play.addEventListener('pointercancel',release)
play.addEventListener('lostpointercapture',e=>{if(start?.id===e.pointerId)release()})
play.addEventListener('pointerup',e=>{
 if(!start||start.id!==e.pointerId)return
 const a=start
 motion(e)
 if(a.phase==='fight'&&mode==='fight'&&run&&a.onReel&&!a.moved)tap()
 else if(a.phase==='aim'&&mode==='aim'&&(a.moved||!a.onReel||a.recast))cast()
 else if(a.phase==='bite'&&mode==='bite'&&a.onReel&&!a.moved)tap()
 else if(a.phase==='fight'&&mode==='fight'&&small&&e.clientY-a.y>25)strip(e.clientY-a.y)
 release()
})
reel.addEventListener('click',e=>{if(e.detail===0)tap()})
reel.addEventListener('keydown',e=>{if(e.repeat)e.preventDefault()})
window.addEventListener('keydown',e=>{
 if(paper.open||e.repeat)return
 const k=e.key
 if(k==='Escape'){pause();return}
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(k))return
 if(k===' '&&e.target!==reel&&e.target.closest?.('button'))return
 e.preventDefault()
 if(k===' '){tap();return}
 const side=k==='ArrowLeft'?-1:k==='ArrowRight'?1:0
 if(mode==='aim'){if(side)aimX=side<0?.30:.65;aimY=aimX<.46?.112:.058}
 if(mode==='bite'&&!side)setHook(k==='ArrowDown'?1:-1)
 else if(mode==='fight'){
  if(side)pull=side
  else if(k==='ArrowDown')strip(u*.3)
  else lift=1
 }
})
window.addEventListener('keyup',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight')pull=0;if(e.key==='ArrowUp')lift=0})
function modal(label,title,content,primary,action,secondary='',other=null){
 $('kicker').textContent=label;$('heading').textContent=title;$('detail').innerHTML=content
 $('mainAction').textContent=primary;$('mainAction').onclick=action
 $('back').hidden=!secondary;$('back').textContent=secondary;$('back').onclick=other
 status();if(!paper.open)paper.showModal()
}
function close(){paper.close();release();quiet();last=performance.now()}
function dock(){run=0;change('dock');close();if(audio)soundOn()}
function again(){close();aim()}
function pause(){
 if(mode==='dock'||paper.open)return
 release();audio?.suspend()
 modal(waters[log.zone][0],'Paused','<p>Drag toward a ripple to cast. Swipe when the fly disappears. Let the fish run, then tap the reel. Pull down by hand for a small fish.</p>','Resume',resume,'End cast',dock)
}
function resume(){close();soundOn()}
$('pause').onclick=pause
$('close').onclick=()=>{if(mode!=='dock'&&mode!=='result')resume();else dock()}
paper.oncancel=e=>{e.preventDefault();$('close').click()}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){quiet();audio?.suspend();pause()}
 else if(!paper.open&&audio)soundOn()
})
function lose(reason,lesson){
 if(mode==='fight')fx('snap');release();change('result')
 modal('Got away',reason,'<p>'+lesson+'</p>','Cast again',again,'Back',dock)
}
function land(){
 const [,a,b]=species[id]
 log.catches.unshift({zone:log.zone,id,kg:(a+(b-a)*(small?.3*Math.random():.31+.69*Math.random())).toFixed(2),when:Date.now()})
 release();save();change('result');fx('camera',.45);landedSound();entry(0,true)
}
function entry(i=0,newFish=false){
 const n=log.catches.length
 if(!n){modal('Field notes','First light','<p>Drag the reel to a ripple and release. Try the right ripple for a reel fight or the left for hand stripping.</p><p>Your catches will appear here.</p>','Cast a line',again);return}
 let c=log.catches[i],name=species[c.id][0],day=new Date(c.when).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})
 modal(newFish?(c.id>5?'Boss landed':'Fish landed'):'Field notes · '+(n-i)+' / '+n,name,
 '<figure><img src="../f'+c.id+'.webp" alt=""><figcaption>'+waters[c.zone][0]+' · '+c.kg+' kg<br><span>'+day+'</span></figcaption></figure>',
 newFish?'Cast again':'Back to lake',newFish?again:dock,newFish?'Field notes':n>1?(i===n-1?'Latest':'Older'):'',()=>entry(newFish?0:(i+1)%n))
}
$('book').onclick=()=>entry()
function update(dt){
 age+=dt;t+=dt;badSet=max(0,badSet-dt)
 const fight=mode==='fight'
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
 if(mode==='cast'&&age>=.78){fx('plop',.46);change('wait')}
 else if(mode==='wait'&&age>=waitTime){change('bite');fx('plop',.86,.79)}
 else if(mode==='bite'&&age>(count===0?2.35:boss?1.2:1.8)){
  lose('Missed the take',stripSet?'When the bass takes the fly, swipe down to pull the line tight.':'When the fly disappears, swipe up to lift the rod.');return
 }
 if(fight){
  hooked+=dt;jump=min(1,jump+dt/1.13)
  if(!small&&!runs&&hooked>.42)burst()
  if(boss&&runs===1&&!run&&left<length*.39&&spin===target)burst()
  if(run){
   runAge+=dt
   // Pay out the coils in the line hand first. Only then can drag turn the spool.
   const resistance=clamp(-run*steer),wrong=clamp(run*steer)
   const pace=(boss?1.37:1.08)*(.85+.15*cos(runAge*4))*(1-.44*resistance+.15*wrong)
   brakeTime=max(0,brakeTime-dt)
   const out=brakeTime>0?0:pace*dt,fromHand=min(out,loose),fromReel=out-fromHand
   loose-=fromHand;left+=out
   if(fromReel>0){
    const degrees=fromReel*360/circumference
    spin-=degrees;target=spin;dragClick+=degrees
    if(dragClick>96){dragClick%=96;fx('ratchet',.31,.92+.45*pace)}
    pressure+=dt*resistance
   }
   stress=clamp(stress+(.61+.12*wrong+.08*abs(pose)-stress)*dt*2.9,.1,1)
   if(!brakeTime&&loose<=0&&(pressure>(boss?.88:.52)||runAge>(boss?4.4:3.45))){
    run=0;stress=.4;grace=1.3;slack=0;tipEcho=1;fx('spray',.33)
   }
  }else if(small||runs){
   if(grace>0)grace-=dt
   else stress=max(0,stress-dt*((small?.123:boss?.225:.197)-.051*pose))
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
 if(!boss)rise(.30*w,h*.432+u*.112,u*.081,aimX<.46)
 c.save()
 c.beginPath();c.moveTo(tip[0],tip[1]);c.quadraticCurveTo(x,tip[1]-u*.1,x,y)
 c.setLineDash([3,6]);c.strokeStyle='#fff9d3cc';c.lineWidth=1.5;c.stroke()
 c.setLineDash([]);c.beginPath();c.ellipse(x,y,u*.06,u*.026,0,0,TAU)
 c.lineWidth=4;c.strokeStyle='#34212b99';c.stroke()
 c.lineWidth=2;c.strokeStyle='#ffefbb';c.stroke();c.restore()
}
function surface(tip,x,y,flick){
 const c=front,a=mode!=='fight',flight=mode==='cast'?clamp((age-.14)/.64):1
 let nx=lerp(tip[0],x,flight),ny=lerp(tip[1],y,flight)-sin(flight*PI)*u*.31
 let leap=a?0:4*jump*(1-jump)
 const sz=u*(boss?.38:.27),angle=lerp(.96,-.66,jump)
 let fy=y-u*.238*leap,fx=x+sz*.48*(.5-jump)
 if(leap>0){
  nx=fx-sz*.44*cos(angle);ny=fy-sz*.44*sin(angle)
 }
 c.save()
 c.beginPath();c.moveTo(tip[0],tip[1])
 c.quadraticCurveTo((tip[0]+nx)*.5+flick*u*.21,(tip[1]+ny)*.5+u*(.1*(a?.8:1-stress)+flick*.09),nx,ny)
 c.strokeStyle='#312a265e';c.lineWidth=2.35;c.stroke()
 c.strokeStyle='#fff2c8';c.lineWidth=1.15;c.stroke()
 c.restore()
 if(flight<1)return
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
 if(leap>0&&art[id].naturalWidth){
  c.save();c.beginPath();c.rect(0,0,w,y+4);c.clip()
  c.translate(fx,fy);c.rotate(angle)
  let fh=sz*art[id].naturalHeight/art[id].naturalWidth
  c.drawImage(art[id],-sz/2,-fh/2,sz,fh);c.restore()
 }
 for(let i=0;i<49;i++){
  const q=(i*.241+age*1.94)%1,s=sin(i*327)*force
  let px=x+u*q*s*.151,py=y-u*q*(1-q)*(.18+.41*cos(i*3.2)**2)*force
  disk(c,i%3?'#fff8ddda':'#c6dae7be',px,py,u*.0065*(1-q)*force)
 }
 if(run&&loose<=0){
  c.save();c.beginPath();c.arc(x,y,23,-PI/2,-PI/2+TAU*clamp(pressure/(boss?.88:.52)))
  c.strokeStyle='#caff91';c.lineWidth=3;c.stroke();c.restore()
 }
 if(a&&mode!=='bite'){disk(c,'#803319',x,y,4);disk(c,'#ff8844',x,y-1,3)}
}
function render(){
 lake(bg,t)
 const fight=mode==='fight',flick=mode==='aim'?.68:mode==='cast'?.68*(1-clamp(age/.24)):0
 const x=w*(fight?fishX:aimX)
 const y=h*.432+u*(fight?(.06+.096*clamp(1-left/(length+1))+.009*sin(t*3.2)):aimY)
 const bend=progress*(clamp((x-w*.53)/u,-.7,.7)*1.14+.105*sin(t*5)+.18)
 const load=clamp(stress+.06*tipEcho*sin(t*36)+.11*abs(steer))
 const pump=.49*stroke+.59*pose+.047*tipEcho*sin(t*32)+(stripSet&&!fight&&mode!=='aim'?-.44:0)
 let tip=model(w,h,t,progress,pump,flick,bend,steer,1,hand,spin*PI/180,wind,load,fight?min(1,loose):0)
 front.clearRect(0,0,w,h)
 if(mode==='aim')aimGuide(tip)
 else if(fight||['cast','wait','bite'].includes(mode))surface(tip,x,y,flick)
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
