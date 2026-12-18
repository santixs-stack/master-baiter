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
let audio,bank,theme,playing=-1
const raw=fetch('../tackle.wav').then(r=>r.arrayBuffer()).catch(()=>null)
function soundOn(){
 if(log.mute)return
 if(!audio){
  const AudioAPI=window.AudioContext||window.webkitAudioContext
  if(!AudioAPI)return
  audio=new AudioAPI()
  raw.then(data=>data&&audio.decodeAudioData(data)).then(b=>bank=b).catch(()=>{})
 }
 if(audio.state==='suspended')audio.resume().catch(()=>{})
 if(playing!==log.zone){
  if(theme)theme.pause()
  theme=new Audio('../lake'+log.zone+'.m4a');theme.loop=true;theme.volume=.28;playing=log.zone
 }
 if(theme.paused&&!document.hidden)theme.play().catch(()=>{})
}
function fx(name,volume=.6){
 if(log.mute||!bank||!audio)return
 let s=audio.createBufferSource(),g=audio.createGain(),[start,len]=cues[name]
 s.buffer=bank;s.connect(g);g.connect(audio.destination);g.gain.value=volume
 if(name==='ratchet')s.playbackRate.value=.925+stress*.23
 s.start(0,start/32000,len/32000)
}
function soundIcon(){
 $('sound').setAttribute('aria-label',log.mute?'Unmute':'Mute')
 $('waves').setAttribute('d',log.mute?'M21 12L29 20M29 12L21 20':'M21 11Q26 16 21 21M25 7Q33 16 25 25')
}
$('sound').onclick=()=>{
 log.mute=!log.mute;save();soundIcon()
 if(log.mute){theme?.pause();audio?.suspend()}else soundOn()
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
function change(next){
 mode=play.dataset.mode=next;age=0
 let home=mode==='dock'
 $('home').hidden=$('book').hidden=!home;$('hud').hidden=home
 reel.disabled=mode==='cast'
 reel.setAttribute('aria-disabled',String(reel.disabled))
 $('verb').textContent=home?'Cast a line':mode==='cast'?'Casting…':'Tap to reel'
 reel.setAttribute('aria-label',$('verb').textContent)
}
function cast(){
 soundOn()
 count=log.catches.filter(c=>c.zone===log.zone).length
 boss=count%3===2
 id=boss?6+log.zone:count===0?[0,1,2,4][log.zone]:Math.floor(Math.random()*6)
 selectFish(id)
 length=left=boss?11.2:6.2+min(count,4)*.5
 stress=.42;run=0;runs=0;slack=0;jump=1;lastTap=-10;grace=1.7
 change('cast');fx('whip');target-=215
}
function tap(){
 if(paper.open)return
 if(mode==='dock'){cast();return}
 if(mode!=='fight'||run||t-lastTap<.065)return
 lastTap=t;grace=0
 target+=54;stroke=1;stress+=boss?.083:.077
 fx('ratchet',.9)
 if(stress>=1){lose('Line snapped','Give the reel a rest when the needle passes the green.');return}
 let good=stress>=low&&stress<=high
 left=max(0,left-(good?.46:.115))
 if(!left){$('meters').textContent='0.0 m';land();return}
 if((runs===0&&left<length*.61)||(boss&&runs===1&&left<length*.29)){
  runs++;run=Math.random()<.5?-1:1;jump=0;fx('brake',.48)
 }else if(good&&Math.random()<.16&&jump>=1){jump=0;fx('spray',.3)}
}
// Only the round button winds the spool. A hold never auto-repeats.
reel.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0||run)return
 e.preventDefault();tap()
})
reel.addEventListener('click',e=>{if(e.detail===0)tap()})
reel.addEventListener('keydown',e=>{if(e.repeat)e.preventDefault()})
let start=null
play.addEventListener('pointerdown',e=>{
 if(!run||mode!=='fight'||!e.isPrimary||e.target.closest('#pause,#sound'))return
 start=[e.clientX,e.clientY,e.pointerId];play.setPointerCapture(e.pointerId)
})
play.addEventListener('pointercancel',()=>start=null)
play.addEventListener('pointerup',e=>{
 if(!start||start[2]!==e.pointerId)return
 let [x,y]=start;start=null
 if(run*(e.clientX-x)>max(32,.75*abs(e.clientY-y)))counter()
})
function counter(){
 if(!run||mode!=='fight'||paper.open)return
 run=0;stress=.39;stroke=1;grace=1;slack=0;fx('dive',.35)
}
window.addEventListener('keydown',e=>{
 if(e.repeat||paper.open)return
 if((e.key==='ArrowLeft'&&run<0)||(e.key==='ArrowRight'&&run>0))counter()
 if(e.key==='Escape')pause()
})
function modal(label,title,content,primary,action,secondary='',other=null){
 $('kicker').textContent=label;$('heading').textContent=title;$('detail').innerHTML=content
 $('mainAction').textContent=primary;$('mainAction').onclick=action
 $('back').hidden=!secondary;$('back').textContent=secondary;$('back').onclick=other
 status();if(!paper.open)paper.showModal()
}
function close(){paper.close();start=null;last=performance.now()}
function dock(){run=0;change('dock');close();if(theme)soundOn()}
function again(){close();cast()}
function pause(){
 if(mode==='dock'||paper.open)return
 theme?.pause()
 modal(waters[log.zone][0],'Paused','<p>Tap the reel to take in line. Keep the needle in the green. Swipe across the water when the fish runs.</p>','Resume',resume,'End cast',dock)
}
function resume(){close();soundOn()}
$('pause').onclick=pause
$('close').onclick=()=>{if(mode==='fight'||mode==='cast')resume();else dock()}
paper.oncancel=e=>{e.preventDefault();$('close').click()}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){theme?.pause();pause()}
 else if(!paper.open&&theme)soundOn()
})
function lose(reason,lesson){
 fx('snap');change('result')
 modal('Got away',reason,'<p>'+lesson+'</p>','Cast again',again,'Back',dock)
}
function land(){
 const [,a,b]=species[id]
 log.catches.unshift({zone:log.zone,id,kg:(a+(b-a)*Math.random()).toFixed(2),when:Date.now()})
 save();change('result');fx('camera');entry(0,true)
}
function entry(i=0,newFish=false){
 const n=log.catches.length
 if(!n){modal('Field notes','First light','<p>Tap the reel to cast. Once you get a bite, tap it in rhythm to keep the needle in the green.</p><p>Your catches will appear here.</p>','Cast a line',again);return}
 let c=log.catches[i],name=species[c.id][0],day=new Date(c.when).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})
 modal(newFish?(c.id>5?'Boss landed':'Fish landed'):'Field notes · '+(n-i)+' / '+n,name,
 '<figure><img src="../f'+c.id+'.webp" alt=""><figcaption>'+waters[c.zone][0]+' · '+c.kg+' kg<br><span>'+day+'</span></figcaption></figure>',
 newFish?'Cast again':'Back to lake',newFish?again:dock,newFish?'Field notes':n>1?(i===n-1?'Latest':'Older'):'',()=>entry(newFish?0:(i+1)%n))
}
$('book').onclick=()=>entry()
function update(dt){
 age+=dt;t+=dt
 stroke*=Math.exp(-dt*7)
 spin=lerp(spin,target,1-Math.exp(-dt*22))
 if(abs(spin-target)<.03)spin=target
 progress=lerp(progress,mode==='fight'?1:0,1-Math.exp(-dt*3.5))
 if(mode==='cast'){
  if(age>=.9&&age-dt<.9)fx('plop')
  if(age>1.67){jump=0;change('fight');fx('spray')}
 }else if(mode==='fight'){
  jump=min(1,jump+dt/1.22)
  if(!run){
   if(grace>0)grace-=dt
   else stress=max(0,stress-dt*(boss?.244:.212))
   slack=stress<=0?slack+dt:0
   if(slack>1.25){lose('Hook slipped','Keep tapping the reel so the line stays tight.');return}
  }
 }
 if(mode==='fight'||mode==='cast'){
  const hint=mode==='cast'?(age<.9?'Casting…':'Watch the fly'):run?(run<0?'← Swipe left':'Swipe right →'):
    stress>high?'Ease off':stress<low?'Tap faster':grace>0?'Tap the reel':'Keep it in the green'
  if(mode==='fight'){
   const label=run?(run<0?'← Swipe left':'Swipe right →'):'Tap to reel'
   if($('verb').textContent!==label){
    $('verb').textContent=label;reel.setAttribute('aria-label',label);reel.setAttribute('aria-disabled',String(!!run))
   }
  }
  const distance=mode==='cast'?'':max(.1,left).toFixed(1)+' m'
  if($('hint').textContent!==hint)$('hint').textContent=hint
  if($('meters').textContent!==distance)$('meters').textContent=distance
 }
}
function surface(tip,x,y,flick){
 const c=front,a=mode==='cast',flight=a?clamp((age-.33)/.57):1
 let nx=lerp(tip[0],x,flight),ny=lerp(tip[1],y,flight)-sin(flight*PI)*u*.31
 let leap=a?0:4*jump*(1-jump)
 const sz=u*(boss?.38:.27),angle=lerp(.96,-.66,jump)
 let fy=y-u*.238*leap,fx=x+sz*.48*(.5-jump)
 if(leap>0){
  nx=fx-sz*.44*cos(angle);ny=fy-sz*.44*sin(angle)
 }
 c.save()
 c.beginPath();c.moveTo(tip[0],tip[1])
 c.quadraticCurveTo((tip[0]+nx)*.5+flick*u*.21,(tip[1]+ny)*.5+u*(.06*(1-stress)+flick*.09),nx,ny)
 c.strokeStyle='#312a265e';c.lineWidth=2.35;c.stroke()
 c.strokeStyle='#fff2c8';c.lineWidth=1.15;c.stroke()
 c.restore()
 if(flight<1)return
 const force=a?clamp(1-(age-.9)*2):min(1,leap+stroke*.6+(run?.4:.18))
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
  c.scale(cos(t*1.67)>0?-1:1,1)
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
 if(a){disk(c,'#803319',x,y,4);disk(c,'#ff8844',x,y-1,3)}
}
function render(){
 lake(bg,t)
 const pull=mode==='fight',flick=mode==='cast'&&age<.59?sin(PI*age/.59)**2:0
 let x=w*.59+u*(.143*sin(t*1.67)+.034*sin(t*3)-run*.09),y=h*.432+u*(.101+.054*(1-left/length||0)+.015*sin(t*3.2))
 if(mode==='cast'){x=w*.59;y=h*.432+u*.106}
 let bend=progress*((x-w*.55)/u*.95+.16*sin(t*2)+.19)
 let tip=model(w,h,t,progress,.44*stroke,flick,bend,bend*.57)
 front.clearRect(0,0,w,h)
 if(pull||mode==='cast')surface(tip,x,y,flick)
 $('spool').setAttribute('transform','rotate('+spin.toFixed(1)+')')
 if(pull)$('needle').setAttribute('transform','rotate('+((stress-.5)*3.8*180/PI).toFixed(2)+')')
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
