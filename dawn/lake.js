'use strict'
const TAU=Math.PI*2,{sin,cos,abs,min,max,sqrt,PI}=Math
const clamp=(n,a=0,b=1)=>min(b,max(a,n)),lerp=(a,b,p)=>a+(b-a)*p
function randomFor(n){return ()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296)}
const waters=[
 ['Cinder Falls','#344965','#dc9290','#ffdc99','#ffe29c','#a17180','#544461','#292f45','#22273a','#c05f34','#983e26'],
 ['Frost Lake','#233f69','#91badd','#fff3da','#ffeeca','#91a8be','#536c8c','#243c59','#183144','#a7c7ca','#336481'],
 ['Storm Hollow','#1c2345','#9c81a4','#ffb699','#f2a590','#75628a','#484665','#2c2949','#171d33','#574466','#313956'],
 ['Sunrise Peak','#325766','#87b5a8','#ffedb3','#ffc661','#9aa98e','#48747a','#224851','#142f39','#d98a39','#407469']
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
 // Compressed mountain faces and exposed ridgelines, with an open pass under the sun.
 for(let j=0;j<4;j++){
  let top=[],dx=max(1,w/256,u*[.19,.124,.105,.068][j])
  const col=[haze,mid,bank,pine][j],y0=horizon+u*(j-3)*.004
  for(let x=-dx;x<w+dx*1.5;x+=dx){
   let t=abs(x-sx)/u
   let b=(.6+R()*.65)*min(.5,t)*[.37,.30,.22,.1][j]+[.065,.039,.024,.006][j]
   if(j>=2)b*=clamp((t-.09)/.24,.09,1)
   top.push([x,y0-u*b])
  }
  for(let i=1;i<top.length;i++){
   let [x,y]=top[i-1],[xx,yy]=top[i],k=x+(xx-x)*R()
   poly(c,col,x,y,xx,yy,xx,y0,x,y0)
   poly(c,(yy<y)===(x<sx)?'#201d4029':'#ffcb9e25',x,y,xx,yy,k,y0,x,y0)
   poly(c,'#ffdfba13',xx,yy,k,y0,xx,y0)
   if((j===0&&y<yy&&y<y0-u*.125)||zone===1&&j===1&&y<yy)poly(c,'#fff3de90',x,y,x+dx*.42,lerp(y,yy,.42),x+dx*.12,y+u*.032,x+dx*.045,y+u*.016,x-dx*.22,lerp(y,top[max(i-2,0)][1],.22))
  }
 }
 function fir(x,y,r,col){
  c.fillStyle=col;c.fillRect(x-r*.018,y-r*.62,r*.04,r*.7)
  for(let i=0;i<3;i++){
   let a=r*(.097+.037*i),b=y-r*(1-.215*i)
   poly(c,col,x,b,x+a,b+r*.426,x-a,b+r*.395)
   poly(c,'#ffd89c25',x,b,x+(x<sx?a:-a),b+r*.413,x,b+r*.39)
  }
 }
 for(let side of [1,-1]){
  const len=(side===1?.43:.249)*w
  for(let n=0;n<2;n++){
   let y=horizon+u*(.006+n*.044)
   let l=len*(1-n*.35)
   for(let i=0;i<l+2;i+=max(1,w/768,u*.006)){
    let t=1-i/l,x=side===1?i:w-i
    const bottom=y+u*t*.026,high=horizon-u*(.006+t*(.066+.015*n))
    c.fillStyle=n?pine:bank;c.fillRect(x,high,u*.007+2,bottom-high)
    let size=u*(.009+R()**2*t*(.113+.157*n))
    if(n&&R()<.52){
     const a=size*.5,cy=high-a*.25
     poly(c,R()<.48?leaf:shadow,x-a,cy,x-a*.27,cy-a*1.15,x+a*.59,cy-a*.64,x+a,cy,x,cy+a)
     poly(c,'#ffbe6f43',x-a,cy,x-a*.27,cy-a*1.15,x+a*.59,cy-a*.64)
    }else fir(x,high+size*.1,size,n?pine:bank)
    if(R()<.37){
     let a=u*(.002+t*.019*R())
     poly(c,'#523e4c',x-a,bottom,x-a*.67,bottom-a*.83,x+.1*a,bottom-a,x+a,bottom)
     poly(c,'#edab795c',x-a*.67,bottom-a*.83,x+.1*a,bottom-a,x+a,bottom)
    }
   }
  }
 }
 // Only the sky and distant ridge layer reflect into the main water plane.
 light(.27,'59')
 const reflection=document.createElement('canvas')
 reflection.width=bg.width;reflection.height=bg.height
 const rc=reflection.getContext('2d')
 rc.translate(0,2*horizon*d);rc.scale(1,-1);rc.drawImage(bg,0,0)
 const tint=c.createLinearGradient(0,horizon,0,h)
 tint.addColorStop(0,rose);tint.addColorStop(.45,mid);tint.addColorStop(1,pine)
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
  if(zone===1||zone===2){
   ctx.fillStyle='#fff9'
   for(let i=0;i<90;i++)ctx.fillRect((i*157+sin(t+i)*12)%w,(i*43+t*(zone===1?19:290))%h,1,zone===1?2:8)
  }
 }
 lake.release=()=>{bg.width=reflection.width=0;bg.height=reflection.height=0}
 return lake
}