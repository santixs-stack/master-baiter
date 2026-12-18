'use strict'
const TAU=Math.PI*2,{sin,cos,abs,min,max,sqrt,PI}=Math
const clamp=(n,a=0,b=1)=>min(b,max(a,n)),lerp=(a,b,p)=>a+(b-a)*p
function randomFor(n){return ()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296)}
const waters=[
 ['Lake Fork, TX','#405273','#e49c85','#ffdc99','#ffe7ab','#967977','#637276','#364a48','#1e3439','#9f993e','#444f38'],
 ['Amistad Reservoir, TX','#235381','#7fc3de','#fff2cc','#ffdf9e','#b49687','#58878a','#386573','#183c4c','#c48250','#994e39'],
 ['Lake Okeechobee, FL','#483c6d','#eb8d86','#ffc688','#ffd783','#a58070','#816775','#4e5159','#272d44','#988044','#5c5835'],
 ['Lake Ida, FL','#1b597d','#69c6d5','#ffe6b0','#ffdd8c','#9ba990','#538c82','#265551','#102f42','#82aa58','#42704c']
]
function poly(ctx,color,...a){
 ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)ctx.lineTo(a[i],a[i+1]);ctx.closePath();ctx.fill()
}
function disk(ctx,color,x,y,r){
 ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=color;ctx.fill()
}
function buildLake(w,h,d,zone){
 // A collapsed panel has no drawable area. Never step a loop by zero.
 if(!(w>0&&h>0&&d>0&&Number.isFinite(w+h+d)))return null
 const [,sky,rose,day,glow,haze,mid,bank,pine,leaf,shadow]=waters[zone],u=min(w,h*.94)
 const bg=document.createElement('canvas')
 bg.width=Math.round(w*d);bg.height=Math.ceil(h*d)
 const c=bg.getContext('2d'),R=randomFor(799+zone*816)
 c.scale(d,d)
 let horizon=h*(w>h?.445:.432)
 const sx=w*(w>h?.573:.626),sy=horizon-u*.193
 const wash=c.createLinearGradient(0,0,0,horizon)
 ;[[0,sky],[.37,rose],[.87,day],[1,glow]].forEach(([k,v])=>wash.addColorStop(k,v))
 c.fillStyle=wash;c.fillRect(0,0,w,horizon+2)
 function light(rad,strength){
  let g=c.createRadialGradient(sx,sy,0,sx,sy,u*rad)
  g.addColorStop(0,glow+strength);g.addColorStop(1,glow+'00');c.fillStyle=g;c.fillRect(0,0,w,horizon+2)
 }
 light(.56,'e0');light(.16,'db')
 const wide=w>h
 for(let i=0;i<24;i++){
  const x=R()*w,y=sy-u*(R()*.17-.045),a=u*(.08+R()*.2)
  if(abs(sx-x)<a*.9)continue
  poly(c,i%3?'#fff2c537':haze+'30',x-a,y,x-a*.3,y-a*.038,x+a*.28,y-a*.031,x+a,y+a*.021,x+a*.18,y+a*.022)
 }
 disk(c,'#fff8cd',sx,sy,u*.057)
 // Profile the shoreline in layers. Keep a channel open under the sun.
 function canopy(x,y,r,col){
  const k=.8+R()*.6
  poly(c,col,x-r*k,y,x-r*k*.7,y-r*.68,x-r*.15,y-r,x+r*.82,y-r*.7,x+r*k,y,x,y+r*.3)
  poly(c,'#ffdb8528',x-r*.15,y-r,x+r*.82,y-r*.7,x+r*.26,y-r*.36,x-r*.7,y-r*.68)
 }
 function palm(x,y,a){
  const lean=(R()-.5)*a*.49
  poly(c,pine,x-a*.033,y,x+lean-a*.015,y-a,x+lean+a*.015,y-a,x+a*.033,y)
  x+=lean;y-=a
  for(let j=-5;j<=5;j++){
   let b=a*j*.096,d=a*(.11-.016*j*j+.16*R())
   poly(c,j%2?shadow:pine,x,y,x+b*.4,y-d*.5-a*.136,x+b*.85,y-d*.85-a*.081,x+b,y-d+a*.099,x+b*.58,y-d*.6-a*.052)
  }
 }
 for(let row=0;row<3;row++){
  const col=[haze,bank,pine][row]
  const step=max(1,w/360,u*.014)
  for(let x=-step;x<w+step;x+=step){
   const t=abs(x/w-.56),reach=clamp((t-row*.09)*3)
   const r=u*(.016+R()*.017)*(.4+reach),y=horizon-u*(.007+.019*reach+.008*(2-row))
   c.fillStyle=col;c.fillRect(x,y,step+1,horizon-y+1)
   if(zone===1){
    const cliff=clamp((abs(x/w-.61)-.072*row)*4.1,0,1)
    const height=u*(.035+(2-row)*.035+cliff*.048+.024*sin(18*x/w+row)*cliff)*(.32+.68*cliff)*(x/w<.61?1.05:.71)
    const cap=y-height+u*R()*.007
    c.fillStyle=[haze,'#cc905e','#a96145'][row];c.fillRect(x,cap,step+1,height+u*.012)
    for(let i=0;i<4;i++){
     c.fillStyle=i===0?'#ffe2a580':'#6c443557'
     c.fillRect(x,cap+i*height*.23,step+1,height*.065)
    }
    poly(c,R()>.4?'#f0c08355':'#451c3a46',x,cap,x+step*.8,cap,x+step*1.3,y,x,y)
    if(R()<.72)canopy(x,cap,r*.21,shadow)
   }else if(zone===2){
    if(R()<.14)canopy(x,y,r*.43,col)
   }else canopy(x,y,r*(zone===0?1.32:.97),col)
  }
 }
 for(const side of [1,-1]){
  const len=(side===1?.43:.249)*w
  for(let i=0;i<len;i+=max(1,w/510,u*.005)){
   const a=1-i/len,x=side===1?i:w-i,y=horizon+u*(side===1?.088:.094)*a**.8
   const size=u*(.01+R()*.12*a)
   c.fillStyle=zone===1?shadow:pine;c.fillRect(x,horizon-1,max(w/510,u*.005)+2,y-horizon+3)
   if(zone===1){
    poly(c,R()>.55?'#c19267':'#965237',x-size*.42,y,x-size*.35,y-size*.38,x,y-size*.48,x+size*.34,y)
    poly(c,'#f0d19399',x-size*.35,y-size*.38,x,y-size*.48,x+size*.14,y-size*.27)
    if(R()<.13)canopy(x,y-size*.38,size*.3,'#5c593f')
   }else if(zone===2){
    for(let j=-2;j<=2;j++){
     const v=size*R()
     poly(c,j%2?shadow:leaf,x-2,y,x+j*v*.22,y-v,x+1,y)
    }
   }else if(zone===3){
    canopy(x,y-size*.12,size*.4,R()>.5?shadow:leaf)
    if(i>len*.2&&R()<.04)palm(x,y-u*.012,size+u*.075)
   }else{
    if(R()<.25){
     c.fillStyle=pine;c.fillRect(x,y-size,2,size)
     canopy(x,y-size,size*.63,R()<.5?bank:shadow)
    }
    canopy(x,y-size*.07,size*.36,R()<.6?shadow:leaf)
   }
  }
 }
 if(zone===0){
  // Low boathouse, jetty and flooded timber at Lake Fork.
  const x=w*.18,y=horizon+.026*u,r=u*.095
  c.fillStyle='#472e34'
  for(let j=0;j<7;j++)c.fillRect(x+r*(j*.26-.37),y-r*(j<4?.42:.02),r*.047,r*(j<4?.56:.19))
  c.fillRect(x-r*.48,y-r*.07,r*1.86,r*.09)
  poly(c,'#813e2b',x-r*.6,y-r*.39,x-r*.24,y-r*.65,x+r*.34,y-r*.65,x+r*.61,y-r*.39)
  poly(c,'#402b33',x-r*.6,y-r*.39,x-r*.24,y-r*.65,x+r*.06,y-r*.39)
 }
 // Only the sky and distant ridge layer reflect into the main water plane.
 light(.27,'59')
 const reflection=document.createElement('canvas')
 reflection.width=bg.width;reflection.height=bg.height
 const rc=reflection.getContext('2d')
 rc.translate(0,2*horizon*d);rc.scale(1,-1);rc.drawImage(bg,0,0)
 const tint=c.createLinearGradient(0,horizon,0,h)
 tint.addColorStop(0,mid);tint.addColorStop(.45,mid);tint.addColorStop(1,pine)
 c.fillStyle=tint;c.fillRect(0,horizon,w,h)
 c.save();c.beginPath();c.moveTo(0,horizon+.077*u);c.lineTo(w*.28,horizon+.05*u);c.lineTo(w*.43,horizon+2);c.lineTo(w*.751,horizon+2);c.lineTo(w*.838,horizon+.05*u);c.lineTo(w,horizon+.077*u);c.lineTo(w,0);c.lineTo(0,0);c.clip()
 c.translate(0,horizon*2);c.scale(1,-1);c.drawImage(reflection,0,0,w,h);c.restore()
 const gleam=c.createRadialGradient(sx,horizon,0,sx,horizon,u*.47)
 gleam.addColorStop(0,glow+'a5');gleam.addColorStop(1,glow+'00')
 const fade=c.createLinearGradient(0,horizon,0,h);fade.addColorStop(0,bank+'29');fade.addColorStop(.55,bank+'a4');fade.addColorStop(1,pine)
 let ripples=Array.from({length:425},()=>[R(),R()**1.45,R()*7,R()])
 function lake(ctx,t,wind){
  ctx.drawImage(bg,0,0,w,h)
  ctx.save()
  const start=horizon+1
  const waterline=x=>horizon+max(0,.43-x/w,x/w-.751)*u*.15
  ctx.beginPath();ctx.moveTo(0,waterline(0));ctx.lineTo(.29*w,horizon+.05*u);ctx.lineTo(.43*w,start);ctx.lineTo(.751*w,start);ctx.lineTo(.837*w,horizon+.05*u);ctx.lineTo(w,waterline(w));ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.closePath();ctx.clip()
  ctx.globalAlpha=.87
  for(let y=start;y<horizon*2;y+=max(1,(y-horizon)*.022)){
   let a=1+(y-horizon)*.025,k=max(1,(y-horizon)*.022)
   let s=a*(sin(y*.74+t)+sin(y*.25-t*1.27))
   let iy=max(start,y-4+a*.58*sin(y*.387+t*.97))
   ctx.drawImage(reflection,0,iy*d,w*d,max(1,k*d),s-7,y,w+14,k+.68)
  }
  ctx.globalAlpha=1;ctx.fillStyle=fade;ctx.fillRect(0,horizon,w,h)
  ctx.fillStyle=gleam;ctx.fillRect(0,horizon,w,h)
  for(let [rx,ry,p,q] of ripples){
   let x=rx*w+u*.017*sin(t*.8+p),y=horizon+ry*(h-horizon)+2*sin(t*1.1+p),a=(.004+q*.068)*u*(.32+ry)
   let sun=abs(x-sx)<u*(.01+.16*ry)*q
   poly(ctx,sun?'#ffe5accc':p<3?'#ffedca2a':'#28325122',x-a,y,x+.38*a,y-1-ry,x+a,y,x+.22*a,y+.4+ry)
  }
  for(let i=0;i<81;i++){
   const q=i/81,y=start+q*q*u*.45,x=sx+u*(.016+.106*q)*sin(i*3.7+sin(t+i)*.9),a=u*(.001+.029*(.5+.5*cos(11*i+t*2)))
   ctx.fillStyle=i%3?'#fff4bcd4':'#ffdb84';ctx.fillRect(x-a,y,a*2,.55+q*1.1)
  }
  ctx.restore()
  for(let i=0;i<5;i++){
   let x=((t*.013+i*.037+.17)%1.4-.18)*w,y=sy-u*.068+sin(t*.21+i)*u*.027
   let a=u*(.006+i*.001),v=sin(t*3+i)*a*.4
   poly(ctx,'#403452be',x-a,y-v,x,y+1,x+a,y-v,x,y-v*.32)
  }
  const seed=randomFor(729)
  if(zone===0)for(let i=0;i<15;i++){
   const x=(i%2?.13:.88)*w+u*(seed()-.5)*.2,y=horizon+u*(.079+seed()*.15),r=u*(.028+seed()*.114)
   poly(ctx,'#392b32',x-r*.052,y,x-r*.14,y-r,x-r*.06,y-r*.97,x+r*.054,y)
   poly(ctx,'#392b32',x,y-r*.43,x+r*.24,y-r*.73,x-r*.03,y-r*.31)
   poly(ctx,'#42353f88',x-r*.04,y,x+r*.04,y,x+r*.16,y+r*.63)
  }
  if(zone===2||zone===3)for(let i=0;i<82;i++){
   const x=(i%2?.045:.951)*w+u*(seed()-.5)*.22,y=horizon+u*(.085+seed()*.34)+1.1*sin(t+i)
   const r=u*(.008+seed()*.026)
   ctx.fillStyle=i%3?shadow:leaf
   ctx.beginPath();ctx.ellipse(x,y,r,r*.31,0,.3,6.18);ctx.lineTo(x,y);ctx.fill()
   if(i%16===0)disk(ctx,'#fff5c9',x,y-r*.3,r*.29)
  }
 }
 lake.release=()=>{bg.width=reflection.width=0;bg.height=reflection.height=0}
 return lake
}
