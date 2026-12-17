'use strict'
const $=s=>document.querySelector(s), menu=$('#menu'), water=$('#water'), overlay=$('#overlay'), panel=$('article'), act=$('#action'), flyBtn=$('#fly'), meter=$('.meters'), hint=$('#hint'), cv=$('canvas'), ctx=cv.getContext('2d')
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>', clamp=(v,l,h)=>Math.max(l,Math.min(h,v)), rand=(lo,hi)=>lo+Math.random()*(hi-lo)
const species=[['Largemouth bass',1.2,4.9],['Rainbow trout',.52,2.6],['Brown trout',.65,3.7],['Smallmouth bass',.6,2.9],['Brook trout',.25,1.6],['Golden bass',4.8,7.5]]
const flies=[['Bass popper','Draws bass to the surface.','#ff6638'],['Elk hair caddis','A dry fly for rising trout.','#ffe098'],['Woolly bugger','A streamer for larger fish. Harder to reel in.','#a7d761']]
const flyArt=i=>'<svg viewBox="0 0 56 36" style="width:46px;height:32px"><path stroke="#cee9fc" d="M47 19H22C6 19 11 35 22 32L29 28L24 27"/><path fill="'+flies[i][2]+'" stroke="#07192c" d="'+['M4 4L29 16L9 8L25 19L6 17L27 23L41 23L46 26V11L40 14L29 14Z','M4 18L34 23L45 18L21 5L13 3L24 14L3 9L17 16Z','M3 12L32 15L34 10L37 14L44 12L47 20L34 26L29 22L3 23L13 18Z'][i]+'"/><circle cx="43" cy="17" r="2.4" fill="white" stroke="#091e31"/></svg>'
let save={best:0,caught:0,log:[0,0,0,0,0,0],sound:true}
try{Object.assign(save,JSON.parse(localStorage.getItem('mb-river-1')))}catch{}
function persist(){try{localStorage.setItem('mb-river-1',JSON.stringify(save))}catch{}}
let ac,bus,noise
function audio(){
 if(!save.sound)return
 try{
 if(!ac){
 ac=new(window.AudioContext||window.webkitAudioContext)()
 bus=ac.createGain();bus.connect(ac.destination);bus.gain.value=.55
 noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate)
 const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1
 const src=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain()
 src.buffer=noise;src.loop=true;f.frequency.value=630;g.gain.value=.082;src.connect(f).connect(g).connect(bus);src.start()
 }
 ac.resume()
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
function toggleSound(){save.sound=!save.sound;persist();if(save.sound)audio();if(bus)bus.gain.value=save.sound?.55:0;soundUI();note(530,820)}
soundUI()
document.addEventListener('click',e=>{if(e.target.closest('.sound'))toggleSound()})
for(let i=0;i<44;i++){let b=document.createElement('i');let w=rand(1,4);b.style.cssText='width:'+w+'px;height:'+w+'px;left:'+rand(0,99)+'%;top:'+rand(66,110)+'%;animation-delay:-'+rand(0,4)+'s;animation-duration:'+rand(1.4,4)+'s';$('#foam').append(b)}
const images=['hero','f0','f1','f2','f3','f4','f5'].map(name=>{let i=new Image();i.src=name+'.webp';return i})
let phase='menu',paused=false,cast=0,points=0,landed=0,biggest=null,fly=0,choice=0,spots=[],quality=0,power=0,elapsed=0,clock=0,hold=false,fish,dist,stress,lastClick,delay,drift,roundBest,particles=[],jump=0,grace=0
const show=(html,handlers={},cancel=null)=>{
 paused=true;drag=null;hold=false;act.classList.remove('down')
 panel.innerHTML=(cancel?'<button class="circle" id="close" aria-label="Close">'+icon('cross')+'</button>':'')+html
 panel.scrollTop=0;overlay.hidden=false;menu.inert=true;water.inert=true
 for(let [key,fn] of Object.entries(handlers))$('#'+key).onclick=fn
 if(cancel)$('#close').onclick=cancel
 panel.querySelector('button')?.focus({preventScroll:true})
}
function close(){overlay.hidden=true;menu.inert=false;water.inert=false;paused=false;last=performance.now()}
function title(){close();phase='menu';water.hidden=true;menu.hidden=false;$('#start').focus({preventScroll:true})}
const button=(id,caption)=>'<button class="gold" id="'+id+'"><span>'+caption+'</span></button>'
function info(back=close){
 show('<h2>How to play</h2><p>Five casts. Score points for weight, accurate casting and quick hooks.</p><div class="list">'+[
 ['hook','Pick a ripple','Tap a ring to aim. Tap your fly to switch between bass and trout flies.'],
 ['play','Cast','Hold Cast and release in the gold zone for a bigger catch.'],
 ['help','Wait for the bite','Let the fly drift. Tap Hook as soon as you see STRIKE!'],
 ['reel','Reel and pull','Tap to reel. Slow down near red. When the fish runs, swipe as shown anywhere on the screen. Miss two pulls and it escapes.']
 ].map(([i,h,t])=>'<div class="entry">'+icon(i)+'<div><strong>'+h+'</strong><div class="detail">'+t+'</div></div></div>').join('')+'</div>'+button('ok','Got it'),{ok:back},back)
}
function journal(back=close){
 show('<h2>Catch log</h2><p><b>'+save.log.filter(Boolean).length+' / 6</b> collected &nbsp; · &nbsp; <b>'+save.caught+'</b> landed</p><div class="list catchlist">'+species.map(([s],i)=>'<div class="entry"><img class="'+(!save.log[i]?'unknown':'')+'" src="f'+i+'.webp" alt=""><div><strong>'+s+'</strong><div class="detail">'+(save.log[i]?'Best '+save.log[i].toFixed(2)+' kg':i===5?'Land two fish in one round.':i===0||i===3?'Try the popper.':'Try the caddis.')+'</div></div></div>').join('')+'</div><p>'+icon('trophy')+' Best round &nbsp;<b>'+save.best.toLocaleString()+' pts</b></p>',{},back)
}
function pause(){
 if(phase==='menu'||paused)return
 if(phase==='power')setPhase('aim','Hold to cast','hook','Hold Cast, then release in gold.')
 show('<h2>Paused</h2><p>Cast '+cast+' of 5 &nbsp; · &nbsp; '+points+' pts</p>'+button('resume','Resume')+'<button class="plain sound"></button><button class="plain" id="guide">How to play</button><button class="plain" id="exit">End round</button>',{resume:close,guide:()=>info(()=>{close();pause()}),exit:()=>finish(true)},close)
 soundUI()
}
function pickFly(){
 show('<h2>Fly box</h2><div class="list">'+flies.map(([s,t],i)=>'<button id="pick'+i+'" class="entry '+(i===fly?'active':'')+'">'+flyArt(i)+'<div><strong>'+s+'</strong><div class="detail">'+t+'</div></div></button>').join('')+'</div><p class="detail">Gold ripples attract the golden bass with any fly.</p>',Object.fromEntries(flies.map((_,i)=>['pick'+i,()=>{fly=i;close();updateFly();note(700,980)}])),close)
}
function updateFly(){flyBtn.innerHTML=flyArt(fly)+'<div>'+flies[fly][0]+'<br><small>Change fly</small></div>'}
$('#start').onclick=start
$('#journal').onclick=()=>journal()
$('#how').onclick=()=>info()
$('#pauseBtn').onclick=pause
flyBtn.onclick=pickFly
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();ac?.suspend()}else if(save.sound)ac?.resume()})
function start(){
 audio();jingle([392,494,587,784]);close();menu.hidden=true;water.hidden=false
 points=landed=cast=0;biggest=null;roundBest=save.best;size();nextCast()
}
function label(s,bite=false){if(hint.innerHTML!==s)hint.innerHTML=s;hint.classList.toggle('bite',bite)}
function setPhase(p,caption,ico,msg,disabled=false){
 phase=p;elapsed=0;label(msg,p==='strike');act.disabled=disabled;act.firstElementChild.innerHTML=(ico?icon(ico):'')+caption
 act.classList.remove('down');hold=false
 $('#spots').hidden=p!=='aim';flyBtn.hidden=p!=='aim';meter.hidden=!['power','fight'].includes(p);meter.classList.toggle('fight',p==='fight')
 $('#progress').hidden=p!=='fight';$('#meterLabel').textContent=p==='power'?'Cast accuracy':'Tension'
}
function nextCast(){
 clearDuel()
 close();cast++;particles=[];jump=0;choice=1
 $('#round').textContent=cast+' / 5';$('#score').textContent=points.toLocaleString()
 const prize=landed>=2&&(!spots.some(s=>s.gold&&s.taken)||cast===5)
 spots=[0,1,2].map((i)=>({i,weight:[.25,.53,.83][(i+cast+1)%3],gold:prize&&i===cast%3,shift:rand(-.024,.024)}))
 $('#spots').innerHTML=spots.map(s=>'<button aria-label="'+(s.gold?'Golden bass':s.weight>.6?'Large fish':s.weight>.4?'Medium fish':'Small fish')+' ripple" id="spot'+s.i+'"></button>').join('')
 for(const s of spots)$('#spot'+s.i).onclick=()=>{if(phase==='aim'){choice=s.i;note(530,820);label(s.gold?'Golden bass! Release in gold.':'Hold Cast, then release in gold.');targetUI()}}
 setPhase('aim','Hold to cast','hook',prize?'Tap the gold ripple for a golden bass!':'Tap a ripple to aim, then hold Cast.')
 targetUI();updateFly()
}
function targetUI(){spots.forEach(s=>{let b=$('#spot'+s.i);let a=spotPos(s.i);b.style.cssText='left:'+a.x+'px;top:'+a.y+'px;width:'+Math.max(66,a.r*2.4)+'px;height:'+Math.max(56,a.r*1.65)+'px';b.setAttribute('aria-pressed',s.i===choice)})}
function powerUI(){
 power=1-Math.abs((elapsed*1.02)%2-1)
 $('.meter i').style.left=power*100+'%';$('#metric').textContent=power>=.6&&power<=.82?'Release!':'Aim for gold'
}
function press(){
 if(paused)return
 audio()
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
 quality=power>=.60&&power<=.82?2:power>.36&&power<.96?1:0
 const s=spots[choice],pool=fly===0?[0,3]:fly===1?[1,2,4]:[0,1,2,3,4],id=s.gold?5:pool[Math.floor(rand(0,pool.length))]
 s.taken=true
 const [name,min,max]=species[id],sizeFactor=clamp(.53*s.weight+quality*.13+rand(.01,.22)+(fly===2?.15:0),0,1)
 fish={id,name,kg:+(min+(max-min)*sizeFactor).toFixed(2),level:clamp(sizeFactor*.58+(id===5?.4:0)+(fly===2?.12:0),.1,1)}
 drift=rand(1.5,3.1);delay=1.65+quality*.22-fish.level*.34
 setPhase('cast','Casting…','',''+['Short cast','Good cast!','Perfect cast!'][quality],true);fizz(3400,.7)
}
const combo=$('#combo'), timer=$('#timer'), strain=$('#strain')
const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const commands=[{name:'left',x:-1,y:0},{name:'right',x:1,y:0},{name:'up',x:0,y:-1}]
let run=null,drag=null,levels=[],streak=0,hot=0,impact=0,bonus=0,bestChain=0,turns=0,misses=0,turn=0,beat=0,glow=0,subtitle='',notice=0,dir=1,shoal=[],bias=0,shake=0,previous=-1
function clearDuel(){
 water.classList.remove('duel','hooked','pulling','tight')
 combo.hidden=strain.hidden=true;run=null;drag=null
 act.style.removeProperty('--turn')
}
function beginFight(){
 chaseX=W>H&&H<=550?.335:.5;chaseY=.42;velocity=0
 fish.quick=elapsed<.53
 dist=0;stress=.42;grace=0;lastClick=-1;turn=streak=turns=misses=bonus=hot=impact=glow=bestChain=beat=bias=shake=notice=0
 run=null;drag=null;previous=-1;dir=1;shoal=[]
 levels=fish.id===5?[.19,.4,.61,.82]:fish.level>.52?[.25,.53,.79]:[.32,.72]
 setPhase('fight','Tap to reel','reel','Fish on! Tap to reel.')
 water.classList.add('duel','hooked')
 fightUI();jingle([440,660,880]);fizz(2600,.75);navigator.vibrate?.(32)
}
function flash(text,time=.8){
 subtitle=text;notice=time
 combo.innerHTML=text;combo.hidden=false
 if(!reduced)combo.animate?.([{scale:.85,opacity:.4},{scale:1.1,opacity:1,offset:.4},{scale:1,opacity:1}],{duration:200})
}
function unitPull(){
 const pick=previous<0?Math.floor(rand(0,2)):(previous+1+Math.floor(rand(0,2)))%3
 previous=pick
 const duration=turns+misses===0?2.6:2.2-.6*fish.level
 run={...commands[pick],duration,left:duration,drag:0,wrong:0}
 if(run.x)dir=run.x
 water.classList.add('pulling');water.classList.remove('tight')
 strain.hidden=false;timer.style.transform='scaleX(1)'
 act.firstElementChild.innerHTML='Swipe '+run.name+'!'
 label('Fish running! Swipe '+run.name+'!')
 flash('Pull '+run.name+'!',duration)
 note(185,650,.39);fizz(2400,.4);navigator.vibrate?.([20,30,20]);shake=1
}
function handlePull(ok){
 if(!run)return
 const perfect=run.left>run.duration*.55
 run=drag=null;strain.hidden=true;water.classList.remove('pulling')
 act.firstElementChild.innerHTML=icon('reel')+'Tap to reel'
 lastClick=elapsed;stress=.41;grace=0
 if(ok){
 turns++;levels.shift();dist+=.044;bonus+=perfect?100:50;hot=1.25;impact=1;glow=1;shake=.9
 flash(perfect?'Perfect pull! <b>+100</b>':'Great pull! <b>+50</b>',.8)
 jingle([659,988,1318]);fizz(3100,.36);navigator.vibrate?.(42)
 }else{
 misses++;streak=0;dist=Math.max(0,dist-.13);shake=1;hot=0
 note(370,98,.35);flash('Lost ground!',.8)
 if(misses>=2){result(false,'It got away!','When the fish runs, swipe in the direction shown. You can start anywhere on the water.');return}
 }
 fightUI()
}
function tapReel(){
 if(run||paused||phase!=='fight'||elapsed-lastClick<.072)return
 if(stress>=.94){result(false,'Line snapped!','Slow your taps when the tension marker gets close to red.');return}
 const cadence=elapsed-lastClick
 lastClick=elapsed;turn+=104;act.style.setProperty('--turn',turn+'deg')
 const inGreen=stress>=.21&&stress<=.77
 streak=inGreen?(cadence<.62?streak+1:1):0;bestChain=Math.max(bestChain,streak)
 stress=Math.min(1,stress+(hot>0?.058:.078+fish.level*.014))
 dist+=((inGreen?1:.59)+(hot>0?.46:0)+Math.min(.18,streak*.02))/(18+fish.level*23+(fish.id===5?11:0))
 impact=1
 note(350+stress*600,136,.055,0,.19,'triangle');note(760+streak*27,510,.06,.035,.069)
 if(streak>0&&streak%5===0){bonus+=25;note(980,1450,.16);flash(streak+' chain! <b>+25</b>',.53)}
 if(stress>.77){navigator.vibrate?.(12);note(150,65,.12)}
 if(levels.length&&dist>=levels[0])unitPull()
 else if(dist>=1){dist=1;fightUI();phase='land';elapsed=0;water.classList.remove('tight');act.disabled=true;act.firstElementChild.innerHTML='Landed!';flash('Fish landed!',.65);label('In the net!');fizz(2900,.51);navigator.vibrate?.([27,25,45])}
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
 if(!drag||drag.id!==e.pointerId||paused||!run)return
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
 if(phase==='aim'&&['1','2','3'].includes(e.key))$('#spot'+(+e.key-1)).click()
 if(phase==='fight'&&run&&!e.repeat&&e.key.startsWith('Arrow')){
 e.preventDefault()
 if(e.key.toLowerCase()==='arrow'+run.name)handlePull(true)
 else run.wrong=.45
 }
})
document.addEventListener('keyup',e=>{if(e.code==='Space'&&!paused)release()})
function fightStep(dt){
 impact=Math.max(0,impact-dt*6);hot=Math.max(0,hot-dt);notice-=dt;glow=Math.max(0,glow-dt*2.9);shake=Math.max(0,shake-dt*4)
 if(phase==='land'){if(elapsed>.68)result(true);return}
 if(phase!=='fight')return
 if(elapsed>.82)water.classList.remove('hooked')
 if(beat<=elapsed){
 const k=Math.floor(beat/.23+.01)%16,bass=[110,110,146.83,164.81][Math.floor(k/4)]
 if(k%2===0){note(122,38,.16,0,.23);note(bass,bass,.22,0,.115,'triangle')}
 if(k%4===2)note(430,90,.082,0,.08,'triangle')
 if([0,3,6,10,12,15].includes(k))note(bass*(k%3===0?4:3),bass*(k%3===0?4:3),.22,0,.062,'triangle')
 beat+=.23
 }
 if(run){
 run.left-=dt;run.wrong-=dt
 timer.style.transform='scaleX('+clamp(run.left/run.duration,0,1)+')'
 label(run.wrong>0?'Swipe '+run.name+'!': 'Fish running! Swipe '+run.name+'!')
 if(run.left<=0)handlePull(false)
 return
 }
 if(elapsed>.82){
 stress-=dt*(stress>.76?.44:stress>.28?.254:elapsed-lastClick>.75?.19:.09)
 if(stress<0){stress=0;grace+=dt}else grace=0
 if(grace>.52){result(false,'Slack line!','Keep tapping to take in line. Holding the button only reels once.');return}
 }
 if(elapsed-lastClick>.78)streak=0
 if(notice<=0){
 if(streak>=3&&stress<.78){combo.hidden=false;combo.innerHTML='<b>×'+streak+'</b> chain'}
 else combo.hidden=true
 }
 const red=stress>.78
 water.classList.toggle('tight',red)
 label(red?'Easy! Let the tension drop.':stress<.2?'Slack! Tap faster!':hot>0?'Fish stunned! Tap fast!':elapsed<1.5?'Fish on! Tap to reel.':'Keep tapping. Stay in green.')
 fightUI()
}
function fightUI(){
 $('.meter i').style.left=clamp(stress*100,0,100)+'%';$('#progress div').style.width=100*dist+'%'
 $('#metric').textContent=(Math.max(0,1-dist)*(9+fish.level*7)).toFixed(1)+' m left'
}
function update(dt){
 elapsed+=dt
 if(phase==='power')powerUI()
 if(phase==='cast'&&elapsed>=.87){setPhase('drift','Waiting…','','Watch the fly. Wait for the strike.',true);splash(11);fizz(1400,.42);note(490,150,.2)}
 if(phase==='drift'&&elapsed>drift){setPhase('strike','Hook!','hook','STRIKE!');splash(32);fizz(3500,.5);jingle([740,1109,1480]);navigator.vibrate?.([50,45,55])}
 if(phase==='strike'&&elapsed>delay){result(false,'Missed bite','Tap Hook as soon as STRIKE appears.')}
 if(phase==='fight'||phase==='land')fightStep(dt)
}
function result(won,titleText,tip){
 clearDuel()
 phase='result';hold=false;hint.style.color=''
 let body=''
 if(won){
 const gain=Math.round(fish.kg*100)+quality*75+(fish.quick?100:0)+(fish.id===5?300:0)+bonus
 points+=gain;landed++;save.caught++
 let record=fish.kg>save.log[fish.id],first=!save.log[fish.id]
 if(record)save.log[fish.id]=fish.kg
 if(!biggest||biggest.kg<fish.kg)biggest=fish
 save.best=Math.max(points,save.best);persist();$('#score').textContent=points.toLocaleString()
 jingle([392,494,587,784,988,1175]);fizz(1700,.48)
 body='<div class="kicker">'+(first?'New in your catch log':record?'New personal best':'Catch & release')+'</div><h2>'+fish.name+'</h2><img class="preview" src="f'+fish.id+'.webp" alt="'+fish.name+'"><h3>'+fish.kg.toFixed(2)+' kg</h3><div class="prize">+'+gain+' pts</div><div class="detail">'+[bonus?'Pulls & chains +'+bonus:'',quality===2?'Perfect cast +150':quality?'Good cast +75':'',fish.quick?'Fast hook +100':'',fish.id===5?'Golden bass +300':''].filter(Boolean).join(' · ')+'</div>'
 }else{note(360,110,.45);body='<div class="kicker">Cast '+cast+' / 5</div><h2>'+titleText+'</h2><p>'+tip+'</p>'}
 show(body+button('next',cast===5?'See results':'Next cast'),{next:()=>cast===5?finish():nextCast()})
}
function finish(early=false){
 clearDuel()
 phase='summary'
 show('<div class="kicker">'+(early?'Round ended':'Five casts complete')+'</div><h2>'+(points>roundBest?'New high score!':landed===5?'Perfect round!':landed?'Tight lines!':'One more try?')+'</h2>'+(biggest?'<img class="preview" src="f'+biggest.id+'.webp" alt=""><p>Biggest catch<br><b>'+biggest.name+' · '+biggest.kg.toFixed(2)+' kg</b></p>':'')+'<div class="prize">'+points.toLocaleString()+' pts</div><div class="detail">'+landed+' landed &nbsp; · &nbsp; Best '+save.best.toLocaleString()+' pts</div>'+button('again','Fish again')+'<button id="home" class="plain">Main menu</button>',{again:start,home:title})
}

let W=0,H=0,U=0,tall=false,last=performance.now()
const PI=Math.PI,TAU=PI*2
function size(){
 W=water.clientWidth;H=water.clientHeight;U=Math.min(W,H);tall=W<=H
 const ratio=Math.min(devicePixelRatio||1,2)
 cv.width=W*ratio;cv.height=H*ratio;ctx.setTransform(ratio,0,0,ratio,0,0)
 if(phase==='aim')targetUI()
}
window.addEventListener('resize',()=>{if(!water.hidden)size()})
function spotPos(i){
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
 let {x,y}=fishPos()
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
function underwater(dt){
 const wide=H<=550&&!tall,finish=phase==='land'
 const pulse=run?1-run.left/run.duration:0,fade=finish?Math.min(1,elapsed/.6):0
 const force=run?Math.min(1,pulse*3)*(1-run.drag):0
 const goalX=(wide?.335:.5)+(run?-run.x*(wide?.13:.165)*force:(wide?.07:.09)*Math.sin(2.3*clock))+dir*impact*.018
 const goalY=(wide?.455:.423)+(run?.094*-run.y*force:.036*Math.sin(clock*3.2))-.48*fade*fade
 velocity+=((goalX-chaseX)*94-velocity*14)*dt
 chaseX=clamp(chaseX+velocity*dt,.14,.86)
 chaseY+=(goalY-chaseY)*Math.min(1,dt*12)
 const x=W*chaseX,y=H*chaseY
 const fw=U*(tall?.54:.65)*(1+.28*dist+.055*impact-.12*force+.4*fade)
 const fh=fw*360/627
 const slope=.12+.08*Math.sin(clock*4)+.055*Math.sin(clock*10)+.4*fade+.16*impact+(run?run.y*.49*force:0)
 ctx.save()
 if(!reduced&&shake>0)ctx.translate(Math.sin(clock*104)*shake*5,Math.sin(clock*95)*shake*6)
 for(let i=0;i<60;i++){
 const bx=(.5+Math.sin(i*82.32)*.51)*W+Math.sin(clock*1.8+i)*9
 const by=(1-(clock*(.023+i%5*.017)+i*.382)%1)*H
 const r=(1+i%4)*.49
 ellipse(bx,by,r,r,'#d0ffff65')
 }
 if(run){
 for(let i=0;i<20;i++){
 let bx=((i*.38+clock*dir*1.1)%1+1)%1*W,by=H*(.27+.35*((i*.61)%1))
 ctx.beginPath();ctx.moveTo(bx,by);ctx.lineTo(bx+dir*U*.09,by-2);line('#adffff58',1.3)
 }
 }
 const mx=x-dir*fw*.47*Math.cos(slope),my=y-fw*.47*Math.sin(slope)
 const anchor=run?W*(.5+run.x*.43):W*(.5-dir*.3)
 ctx.beginPath();ctx.moveTo(anchor,-10);ctx.quadraticCurveTo(mx+dir*(1-stress)*U*.08,my*.4,mx,my)
 line('#0027448c',3.2);line(stress>.78?'#ff964f':'#fff6bc',1.65)
 ctx.save();ctx.translate(x,y);ctx.scale(dir,1);ctx.rotate(slope)
 const img=images[fish.id+1]
 if(img.naturalWidth){
 ctx.shadowColor=fish.id===5?'#ffd236bb':'#001934bc';ctx.shadowBlur=fish.id===5?28:12;ctx.shadowOffsetY=7
 ctx.drawImage(img,-fw/2,-fh/2,fw,fh)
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
 if(glow>0&&!reduced){ctx.fillStyle='rgba(255,241,153,'+(glow*.32)+')';ctx.fillRect(0,0,W,H)}
 if(run){
 const span=Math.min(U*.23,124),cx=wide?W*.77:W*.5,cy=wide?H*.385:H*(H<700?.56:.62)
 const progress=(clock*1.7)%1
 ctx.translate(cx,cy);ctx.rotate(Math.atan2(run.y,run.x))
 ctx.beginPath();ctx.moveTo(-span*.75,0);ctx.lineTo(span*.75,0);line('#031529dc',30);line('#2b6682',24)
 ctx.beginPath();ctx.moveTo(-span*.75,0);ctx.lineTo(span*(run.drag*1.5-.75),0);line('#4cf2fb',22)
 for(let i=0;i<3;i++){
 let a=span*(.22*i+.28)
 ctx.beginPath();ctx.moveTo(a-8,-9);ctx.lineTo(a,0);ctx.lineTo(a-8,9);line('#bcffff',3.5)
 }
 let handle=span*(-.75+1.5*(run.drag||progress*.64))
 ellipse(handle,0,17,17,'#062744');ellipse(handle,0,14,14,run.wrong>0?'#ff9658':'#49fafd');ellipse(handle,0,9,9,'#faffff',2)
 }
 ctx.restore()
}

function scene(dt){
 ctx.clearRect(0,0,W,H)
 ctx.lineCap='round';ctx.lineJoin='round'
 if(phase==='fight'||phase==='land'){underwater(dt);return}
 for(let i=0;i<88;i++){
 let x=(i*.618*W+clock*(5+i%7))%W,y=(.325+(i*.754%1)*.65)*H
 let a=(.5+.5*Math.sin(i+clock*(1+i%5)))**4
 ellipse(x,y,(2+U*.013)*a+.25,.45+a,'rgba(224,255,255,'+a*.89+')')
 }
 const aiming=phase==='aim'||phase==='power'
 if(aiming){for(let s of spots)if(phase==='aim'||s.i===choice)target(s)}
 const casting=phase==='cast'
 if(phase==='drift'||phase==='strike')drawFish()
 let w=tall?Math.min(.53*W,.49*H):Math.min(.355*W,.525*H),h=w*1520/1035
 let left=-w*.1,top=H-h*.86+Math.sin(clock*2)*2
 let t=casting?Math.min(1,elapsed/.87):0
 let load=phase==='power'?power:casting?power*Math.max(0,1-t*3):0
 let baseX=left+w*.776,baseY=top+h*.286
 let length=tall?Math.min(.37*H,.69*W):.43*H
 let angle=(aiming?.82:1.03)-load*.95+Math.sin(clock*1.8)*.026
 if(casting)angle+=-1.25*Math.sin(Math.min(t*2.3,1)*PI)+.28*Math.sin(t*PI)
 let flex=casting?.5*Math.sin(t*4*PI):.23

 // Integrate the rod along a curve, with increasing flex toward the tip.
 let x=baseX,y=baseY
 for(let j=0;j<24;j++){
 const a=angle+flex*(j/24)**2,dx=Math.sin(a)*length/24,dy=-Math.cos(a)*length/24
 ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx,y+dy);line('#041428',Math.max(2,(1-j/30)*U*.011))
 if(j%5===1)line('#ed9b28',Math.max(1,U*.004))
 x+=dx;y+=dy
 }
 let pos=fishPos(),endX=pos.x,endY=pos.y
 if(aiming){endX=x+U*.045*Math.sin(clock*2.6);endY=y+U*.21}

 if(casting){let p=clamp((t-.28)/.72,0,1);endX=x+(pos.x-x)*p;endY=y+(pos.y-y)*p+U*(.21*(1-p)-.17*Math.sin(p*PI))}
 ctx.beginPath();ctx.moveTo(x,y)
 if(casting){
 const loop=U*.23*Math.sin(PI*t)
 ctx.bezierCurveTo(x+loop,y-loop*1.5,endX-loop,endY-loop*1.8,endX,endY)
 }
 else{ctx.quadraticCurveTo((x+endX)*.5+U*.02,(y+endY)*.5+(aiming?0:U*.095),endX,endY)}
 line('#08243877',3);line('#fff2a1',1.65)
 {
 ctx.save();ctx.translate(endX,endY);ctx.rotate(-.4)
 ellipse(0,0,8,4,flies[fly][2]);ellipse(0,0,8,4,'#09253a',1.6);ellipse(-3,-4,5,2,'white');ellipse(5,0,2,2,'#031b2c');ctx.restore()
 }
 if(images[0].naturalWidth)ctx.drawImage(images[0],left,top,w,h)
 for(let p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=U*dt;p.life-=dt;ellipse(p.x,p.y,p.r,p.r*1.4,'rgba(224,255,255,'+clamp(3*p.life,0,1)+')')}
 particles=particles.filter(p=>p.life>0)
}
function frame(now){
 const dt=clamp((now-last)/1000,0,.05);last=now
 if(!paused&&phase!=='menu'){clock+=dt;update(dt);if(!paused)scene(dt)}
 requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
