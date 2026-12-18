'use strict'
// Render the instruments off the animation thread. All layers share an exact
// eight-bar loop length. Notes and delay tails wrap into the next downbeat.
const rate=24000, tau=2*Math.PI, {sin,cos,exp,floor}=Math
let seed=19
function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
function emit(name,tracks,zone=-1){
 self.postMessage({name,zone,tracks,rate},tracks.map(x=>x.buffer))
}
function effect(name,len,render){
 const a=new Float32Array(Math.ceil(len*rate))
 let fast=0,slow=0,low=0
 for(let i=0;i<a.length;i++){
  const n=2*random()-1,t=i/rate
  fast+=(n-fast)*.48;slow+=(n-slow)*.105;low+=(n-low)*.03
  a[i]=render(t,n,fast-slow,slow-low,low)*Math.min(1,i/30,(a.length-i)/240)
 }
 emit(name,[a])
}
function effects(){
 effect('ratchet',.145,(t,n,h,m,l)=>{
  const u=t%.031
  return (h*.54+sin(10400*u)*.16+sin(17400*u)*.24+sin(4960*u)*.21)*exp(-u*345-t*13)+m*.32*exp(-t*20)
 })
 effect('whip',.91,(t,n,h,m,l)=>{
  const a=exp(-((t-.22)**2)*78),b=exp(-((t-.67)**2)*122)
  return (m*1.2+h*.14)*(a*.62+b)+(h*.44+sin(t*(900+2400*t))*.042)*b
 })
 effect('brake',.61,(t,n,h,m,l)=>{
  const a=(t*55-t*t*33)%1
  return (sin(a*141)*.18+h*.62+sin(6430*t)*.14)*exp(-6*a-2*t)+l*.65*sin(5*t)
 })
 for(const [id,count] of [['plop',34],['spray',142],['dive',215]]){
  const len=id==='plop'?.52:1.28
  const a=new Float32Array(Math.ceil(rate*len))
  let low=0,deep=0
  for(let i=0;i<a.length;i++){
   const t=i/rate,d=id==='dive'
   low+=(random()*2-1-low)*(d?.074:.29);deep+=(low-deep)*.024
   a[i]=((low-deep)*.52+deep*1.8+sin(330*t+6*sin(t*41))*.14)*(1-exp(-t*110))*exp(-t*6)
  }
  for(let i=0;i<count;i++){
   const f=(id==='dive'?95:255)*(1+8*random()**2)
   const begin=floor((len-.16)*random()**2*rate)
   for(let j=0;j<.16*rate;j++){
    const t=j/rate
    a[begin+j]+=.092*sin(tau*f*t*(1+3.5*t))*(1-exp(-t*850))*exp(-t*(52+f*.024)-begin/rate*2.9)
   }
  }
  emit(id,[a])
 }
}
const songs=[
 // tempo, tonic, bass degrees, melodic phrases
 [126,38,[0,5,3,4,0,2,3,4],[[7,9,11,9,7,4],[5,7,9,10,9,7],[6,7,10,9,7,6],[4,6,8,11,8,6]]],
 [108,40,[0,2,5,3,0,4,5,4],[[11,9,7,4,6,7],[9,11,13,11,9,6],[10,9,7,5,7,9],[8,7,6,4,6,8]]],
 [142,36,[0,0,5,4,0,3,5,4],[[7,4,7,9,7,4],[7,9,10,11,9,7],[12,9,7,5,7,9],[11,8,6,4,6,8]]],
 [152,38,[0,4,5,3,0,2,3,4],[[7,8,9,11,14,13],[11,13,11,8,6,8],[12,11,9,7,9,12],[10,9,7,6,8,11]]]
]
function compose(zone){
 const [bpm,key,roots,melody]=songs[zone],tick=60/bpm/4,N=Math.round(rate*tick*128)
 const scale=zone===3?[0,2,4,5,7,9,11]:[0,2,3,5,7,8,10]
 const Hz=deg=>440*2**((key+scale[deg%7]+12*floor(deg/7)-69)/12)
 const pads=[new Float32Array(N),new Float32Array(N)],band=[new Float32Array(N),new Float32Array(N)]
 const cache=new Map()
 function play(kind,at,deg,len,amp,pan=0){
  const id=kind+':'+deg+':'+len
  const pad=kind==='strings'||kind==='harp'
  const [L,R]=pad?pads:band
  let clip=cache.get(id)
  if(!clip){
   const f=Hz(deg),duration=len*tick
   clip=new Float32Array(Math.round(duration*rate))
   let lp=0
   for(let i=0;i<clip.length;i++){
    const t=i/rate,u=t/duration,p=tau*t*f,r=random()*2-1
    lp+=.37*(r-lp)
    let v=0
    switch(kind){
     case 'strings':
      v=(sin(p)+.61*sin(p*1.004)+.27*sin(2*p+.44*sin(t*11)))*sin(Math.PI*u)**1.4;break
     case 'harp':
      v=(sin(p+.27*sin(2*p)*exp(-7*t))+.27*sin(p*2.009)+.26*sin(3.01*p)*exp(-13*t))*exp(-4*u);break
     case 'lead':{
      const a=p+.13*sin(32*t)*Math.min(t*6,1)+.29*exp(-t*62)
      v=(sin(a+.57*sin(a)*exp(-9*t))+.37*sin(2.003*a)+.18*sin(3*a))*(.7+.3*cos(t*16))*exp(-2*u)
      if(zone===1)v=(sin(a+sin(a*3.01)*exp(-12*t))+.34*sin(4.02*a)*exp(-7*t))*exp(-3*u)
      if(zone===2)v=Math.tanh(1.88*v)*.86
      break}
     case 'bass':v=Math.tanh(1.6*sin(p)+.6*sin(p*2)+.35*sin(p*3)*exp(-t*25))*exp(-u*1.6);break
     case 'drum':v=(sin(317*t+9*(1-exp(-41*t)))+.26*sin(624*t)+lp*.63*exp(-t*88))*exp(-t*11);break
     case 'snare':v=(lp*1.5+sin(1150*t+1.7*sin(54*t))*.49*exp(-t*16))*exp(-t*16);break
     case 'hat':v=(r-lp)*exp(-t*44);break
    }
    clip[i]=v*Math.min(1,i/(kind==='strings'?600:kind==='lead'?155:34),(clip.length-i)/380)
   }
   cache.set(id,clip)
  }
  const off=Math.round(at*tick*rate)
  for(let i=0;i<clip.length;i++){
   const k=(off+i)%N,x=amp*clip[i];L[k]+=x*(1-pan);R[k]+=x*(1+pan)
  }
 }
 for(let b=0;b<8;b++){
  const s=b*16,root=roots[b]
  for(const [j,d] of [0,2,4].entries())play('strings',s,root+d+7,21,.077,(j-1)*.43)
  for(let j=0;j<8;j++){
   const d=[0,4,7,9,7,4,2,4][j]
   play('harp',s+j*2+(j%2?.063:0),root+d+7,6,.102,j%2?.41:-.37)
   play('hat',s+j*2,0,j===7?2:1,j%2?.098:.043,j%2?.34:-.24)
  }
  for(const at of (zone===1?[0,7,10]:zone===2?[0,3,6,8,11,14]:[0,6,8,11])){
   play('drum',s+at,0,4,at%4?.31:.45)
   play('bass',s+at,root+(at===11?4:0),at===0?5:2,.24)
  }
  for(const at of (zone===1?[8]:[4,12]))play('snare',s+at,0,3,.24,-.06)
  const rhythm=zone===2?[0,2,3,6,8,12]:zone===1?[0,3,6,8,11,14]:[0,3,5,8,10,13]
  rhythm.forEach((at,j)=>{
   if(b===7&&j>3)return
   let d=melody[b%4][j]+(b>=4&&j===3?2:0)+7
   play('lead',s+at,d,zone===1?7:4,.19)
   play('lead',s+at+3,d,4,.044,j%2?.69:-.69)
   if(b>=4&&j%2===0)play('harp',s+at,d+7,5,.045,.35)
  })
  if(b%4===3)for(let j=0;j<4;j++)play('snare',s+12+j,0,2,.08+.035*j,.13*j)
 }
 for(const pair of [pads,band])for(const a of pair){
  for(let i=0;i<N;i++)a[i]=.86*Math.tanh(1.13*a[i])
 }
 emit('score',[...pads,...band],zone)
}
self.onmessage=({data})=>{if(data==='effects')effects();else compose(data)}
