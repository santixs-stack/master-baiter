'use strict'
function ease(a,b,value){
 const q=clamp((value-a)/(b-a))
 return q*q*(3-2*q)
}
// The angler starts low and lifts into a back stop. A longer line needs
// more time to extend on each side of the stroke.
function castingPose(){
 const s=mode==='aim'?backPhase():mode==='cast'?age/castTime:1
 const back=ease(0,.22,s),drive=ease(.428,.584,s),lower=ease(.81,1,s)
 const recoil=(stop)=>s<stop?0:sin((s-stop)*72)*Math.exp(-24*(s-stop))
 const flex=-.92*sin(back*PI)+.36*recoil(.22)+.91*sin(drive*PI)-.42*recoil(.584)
 const angle=.36+1.59*back-1.06*drive-.53*lower
 const bearing=Math.atan((aimX-.5)*w/u*1.6)
 const windup=ease(0,.18,s),shift=ease(.408,.558,s),finish=ease(.65,1,s)
 const reach=ease(.448,.618,s)-finish
 return {angle,flex,bearing,back:back-drive,arm:back-.59*drive-.41*lower,
  haul:.86*sin(PI*drive)+.48*sin(PI*back),reach,twist:windup-1.54*shift+.54*finish,
  shoulder:windup-shift,look:ease(.085,.26,s)-ease(.382,.54,s),
  view:reduced?0:(ease(0,.17,s)-ease(.64,.99,s)),feed:ease(.56,.73,s)-lower}
}
function drawCast(tip,x,y){
 const c=front,s=mode==='aim'?backPhase():clamp(age/castTime),side=aimX>.5?-1:1
 // Perspective projection of two straight legs and a round loop nose.
 // The trailing leg gets shorter as the nose moves away from the rod.
 const A=[tip[0],tip[1]]
 const back=[w*.5+u*.73*side,h*.432-u*.33]
 const fore=[x,y-u*.15]
 const rear=s<.428,step=rear?ease(.14,.424,s):ease(.515,.888,s)
 const pickup=rear?ease(.012,.195,s):ease(.428,.57,s)
 const settle=ease(.82,1,s)
 const blend=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t)]
 const source=rear?[x,y]:back,goal=rear?back:fore
 const knee=blend(A,goal,step)
 const r=u*(rear?.043:.054)*sin(PI*clamp(step))**.54*pickup
 const out=(rear?1:-1)*side
 const top=[knee[0],knee[1]-2*r]
 const trailing=blend(source,[source[0],knee[1]-2*r],pickup)
 const end=blend(blend(trailing,top,step),[x,y],settle)
 c.save();c.lineCap='round';c.lineJoin='round'
 c.beginPath();c.moveTo(...A)
 c.quadraticCurveTo((A[0]+knee[0])*.5,(A[1]+knee[1])*.5+u*(.014+.02*settle),...knee)
 c.bezierCurveTo(knee[0]+out*r*1.35,knee[1],top[0]+out*r*1.35,top[1],...top)
 c.quadraticCurveTo((top[0]+end[0])*.5,(top[1]+end[1])*.5+.018*u*(1-pickup),...end)
 c.strokeStyle='#2b28377d';c.lineWidth=3.1;c.stroke()
 c.strokeStyle='#fff2bc';c.lineWidth=1.6;c.stroke()
 disk(c,'#642b1e',...end,2.6);disk(c,'#ffb560',end[0],end[1]-1,1.6)
 c.restore()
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
   gl_Position=vec4(lateral*1.67,p.y*1.76,-depth,w);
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
 const bones=gl.getUniformLocation(prog,'clock'),angle=gl.getUniformLocation(prog,'yaw'),skin=gl.createTexture()
 let uploaded=-1
 return function(id,t,yaw){
 if(gl.isContextLost())return null
 if(uploaded!==id){
 gl.bindTexture(gl.TEXTURE_2D,skin)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,art[id])
 uploaded=id
 }else gl.bindTexture(gl.TEXTURE_2D,skin)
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
function fishSkin(x,y,size,angle,phase,energy,waterY){
 const c=front,im=art[id]
 if(!im?.naturalWidth)return
 let mesh=null
 if(!lite){
  try{
   if(reef===undefined)reef=createSchool()
   if(reef)mesh=reef(id,phase,.21*sin(phase*.77)*energy)
  }catch{reef=null}
 }
 const aspect=im.naturalHeight/im.naturalWidth
 c.save()
 if(Number.isFinite(waterY)){
  c.beginPath();c.rect(0,0,w,waterY);c.clip()
 }
 c.translate(x,y);c.rotate(angle)
 if(mesh)c.drawImage(mesh,-size*.6,-size*aspect*.568,size*1.2,size*aspect*1.136)
 else{
  // Integrate the tail joints in depth on the software renderer.
  let px=-.5,py=0,z=0
  for(let j=0;j<22;j++){
   const f=j/22,a=f*f*sin(phase-4.6*f)*energy
   const width=cos(a)/22,scale=1+z*.32
   c.drawImage(im,f*im.naturalWidth,0,im.naturalWidth/22,im.naturalHeight,
    size*px,size*(py-.5*aspect*scale),width*size+.55,aspect*size*scale)
   px+=width;py+=.014*f*f*sin(phase-4*f)*energy;z+=sin(a)/22
  }
 }
 c.restore()
}
function spray(c,x,y,time,r,seed=10){
 if(time<0||time>1.15)return
 const next=randomFor(seed)
 c.save()
 for(let i=0;i<57;i++){
  const dx=(next()-.5)*1.6,k=.3+next()*.68,q=time/k
  const height=(.09+.42*next())*(1-abs(dx)*.45),radius=r*(.003+.010*next())
  if(q>=1)continue
  const px=x+r*dx*(.15+q),py=y-4*r*height*q*(1-q)
  c.globalAlpha=(1-q)*.89
  c.beginPath();c.ellipse(px,py,radius,radius*(1.08+abs(.5-q)*3),dx*(q>.5?-1:1),0,TAU)
  c.fillStyle=i%3?'#fffce9':'#ccedff';c.fill()
 }
 c.restore()
}
function fishPose(x,y){
 const a=4*jump*(1-jump),jumping=breach==='leap'
 const sz=u*(small?.205:heavy?.33:.26)*(1+.29*clamp(1-left/length))
 const angle=jumping?lerp(.99,-.82,jump)+.12*sin(jump*21):.65+.23*sin(jump*17)
 const dx=jumping?sz*(.5-jump)*.46:sz*.055*sin(jump*19)
 const cy=y+sz*(.48-a*(jumping?1.19:breach==='head'?.48:.38))
 const cx=x+dx
 return {a,sz,angle,cx,cy,mouthX:cx-.45*sz*cos(angle),mouthY:cy-.45*sz*sin(angle)}
}
// A wood hoop viewed obliquely. Wrap two families of cords down
// the basket so the weave narrows toward its bottom.
function hoop(c,x,y,r,lift,near){
 c.save();c.translate(x,y);c.rotate(-.17);c.scale(r,r)
 const b=.30+.24*lift
 c.lineJoin='round';c.lineCap='round'
 const rim=(color,size)=>{
  c.strokeStyle=color;c.lineWidth=size
  c.beginPath();c.ellipse(0,0,1,b,0,near?0:PI,near?PI:TAU);c.stroke()
 }
 if(!near){
  const handle=c.createLinearGradient(.64,.16,.95,-.21)
  handle.addColorStop(0,'#50291b');handle.addColorStop(.53,'#c88147');handle.addColorStop(.78,'#ffcc85');handle.addColorStop(1,'#642f23')
  c.save();c.translate(.72,b*.64);c.rotate(.92)
  c.fillStyle=handle;c.strokeStyle='#4c291f';c.lineWidth=.017
  c.beginPath();c.moveTo(-.09,-.13);c.lineTo(.32,-.065);c.lineTo(3,-.095);c.lineTo(3,.095);c.lineTo(.32,.065);c.lineTo(-.08,.12);c.closePath();c.fill();c.stroke()
  for(let i=0;i<5;i++){c.fillStyle=i===2?'#d2ad6c':'#263637';c.fillRect(.29+.024*i,-.077,.022,.155)}
  c.restore()
  c.fillStyle='#0a292df0'
  c.globalAlpha=.49
  c.beginPath();c.ellipse(0,.082,1,b+.092,0,0,TAU);c.fill()
  c.globalAlpha=1
  c.save();c.beginPath();c.ellipse(0,.082,.994,b+.083,0,0,TAU);c.clip()
  c.strokeStyle='#14242bcc';c.lineWidth=.006
  for(let k=-16;k<=16;k++){
   const a=k*.106
   c.beginPath();c.moveTo(a-1,-1);c.lineTo(a+1,1);c.moveTo(a+1,-1);c.lineTo(a-1,1);c.stroke()
  }
  c.restore()
 }else{
  c.beginPath()
  for(let j=0;j<45;j++)for(let side of [-1,1]){
   const a=PI*j/44
   c.moveTo(cos(a),b*sin(a))
   for(let n=1;n<=8;n++){
    const d=n/8,theta=a+side*d*.25
    c.lineTo(cos(theta)*(1-.42*d*d),b*sin(a)*(1-.45*d)+.24*d)
   }
  }
  c.strokeStyle='#1a3338bc';c.lineWidth=.007;c.stroke()
 }
 rim('#3f241c',.072);rim('#b96533',.052);rim('#f7b864',.027);rim('#ffdda2',.009)
 for(let n=0;n<31;n++){
  let a=(n+.5)*PI/31+(near?0:PI)
  disk(c,'#602b1e',cos(a),b*sin(a),.0084)
 }
 c.restore()
}
function netCatch(tip,x,y){
 const c=front,q=age,move=reduced?1:ease(.025,.83,q)
 const scoop=ease(.29,1.12,q),raise=ease(.97,1.76,q)
 const xc=lerp(x,w*.49,move),yc=lerp(y,h*.56,move)-raise*u*.098
 const r=u*(.302+.118*scoop)
 c.save()
 if(move>0){
  // Follow the line down toward the actual lake, keeping live reflections.
  const z=1+move*.94
  c.globalAlpha=move
  c.drawImage($('lake'),w*(1-z)*.55,-h*.81*move,w*z,h*z)
  c.globalAlpha=1
  const dusk=c.createLinearGradient(0,0,0,h)
  dusk.addColorStop(0,'#1237441a');dusk.addColorStop(1,'#1125348c')
  c.fillStyle=dusk;c.fillRect(0,0,w,h)
 }
 const nx=xc+(1-scoop)*u*.68,ny=yc+(1-scoop)*u*.46
 const rising=ease(0,.62,q),fatigue=1-ease(.68,2.27,q)
 const size=lerp(u*(heavy?.417:small?.27:.334),r*(small?1.16:heavy?1.81:1.60),move)
 const angle=lerp(.87,-.12,scoop)+(.12*fatigue+.016)*sin(q*19)
 const fy=yc+size*(.35*(1-rising)-.025+.036*sin(q*18)*fatigue)
 const fx=xc+size*(.058*sin(q*12)*fatigue-.045)
 const water=lerp(y,h*.57,move)
 if(scoop>.001){
  c.save();c.globalAlpha=.52*raise;c.fillStyle='#192538'
  c.beginPath();c.ellipse(nx+u*.023,water+.05*u,r*.95,r*.35,-.17,0,TAU);c.fill();c.restore()
  c.globalAlpha=scoop*(.45+.55*raise)
  hoop(c,nx,ny,r,raise,false)
 }
 c.globalAlpha=1
 const tx=lerp(tip[0],w*.18,move),ty=lerp(tip[1],-h*.16,move)
 c.strokeStyle='#fff8d6c4';c.lineWidth=1.25;c.globalAlpha=1-ease(1.06,1.38,q)
 c.beginPath();c.moveTo(tx,ty);c.quadraticCurveTo(tx+.014*u,fy-.21*u,fx-size*.45*cos(angle),min(water,fy-size*.45*sin(angle)));c.stroke()
 c.globalAlpha=1
 for(let j=0;j<5;j++){
  const f=(q*.83+j*.2)%1
  c.strokeStyle='rgba(255,244,214,'+((1-f)*.7)+')'
  c.lineWidth=(1-f)*2.8
  c.beginPath();c.ellipse(xc,water,(.12+f)*r*1.49,r*(.052+.36*f),0,0,TAU);c.stroke()
 }
 const line=water+u*raise*.38
 if(raise<1){c.save();c.globalAlpha=.38;fishSkin(fx,fy,size,angle,t*19,fatigue+.18);c.restore()}
 fishSkin(fx,fy,size,angle,t*19,fatigue+.18,line)
 if(scoop>.001){
  c.globalAlpha=scoop*(.55+.45*raise);hoop(c,nx,ny,r,raise,true);c.globalAlpha=1
 }
 spray(c,xc,water,q,u*.34,23)
 spray(c,xc,water,q-.96,r*.89,87)
 if(raise>0){
  const rand=randomFor(47)
  for(let k=0;k<39;k++){
   let a=rand()*PI,s=q-1.34-rand()*.77,dx=cos(a)*.87,dy=.17+.53*sin(a)
   if(s<0||s>.45)continue
   c.globalAlpha=.79*(1-s/.45)
   c.beginPath();c.ellipse(nx+r*dx,ny+r*(dy-.15*dx+s*s*2.1),r*.005,r*(.01+s*.035),0,0,TAU)
   c.fillStyle='#fff9de';c.fill()
  }
 }
 c.restore()
}

// Follow the line through the pickup, back stop and pause. Keep this clock
// independent of frame rate, and don't advance the forward cast on a hold.
function backPhase(){
 if(!drawback)return 0
 return drawback.phase||0
}
function backStroke(e){
 const b=drawback
 if(!b)return
 const dy=e.clientY-b.y
 if(b.at===null){
  b.pull=clamp(dy/b.travel)
  if(b.pull<1)return
  b.at=t;b.bottom=e.clientY;b.root=e.clientX;fx('whip',.37,.87)
 }
 if(e.clientY>b.bottom){b.bottom=e.clientY;b.root=e.clientX}
 if(b.flick==null&&b.bottom-e.clientY>10)b.flick=t
 if(b.bottom-e.clientY>=b.travel*.73){
  const timing=(b.flick-b.at)/b.delay
  const straight=abs(e.clientX-b.root)<b.travel*.63
  const quick=t-b.flick<.32
  const rating=timing<.87?'Too early':timing>1.84?'Too late':!straight?'Off line':!quick?'Slow stroke':'Clean cast'
  if(rating!=='Clean cast'){
   aimY=clamp(aimY+.05,.043,.15)
   aimX=clamp(aimX+(e.clientX>=b.root?1:-1)*.047*u/w,.145,.855)
  }
  start=null;cast(rating)
 }
}
function sonPose(){
 const idle=mode==='dock',ready=mode==='aim',watch=mode==='wait'||mode==='bite',fight=mode==='fight'
 const pulse=(q,a,b,c,d)=>ease(a,b,q)*(1-ease(c,d,q))
 const delay=.09+.16*personality
 const beat=hooked-delay
 const point=fight?pulse(jump,.045,.32,.69,1):0
 const turn=idle?pulse((age+1)%7.8,1.46,2.12,3.1,3.95):
  ready?.62*pulse(age,.11,.55,1.1,1.52)*(1-clamp(backPhase()*5)):
  watch&&mode==='wait'?pulse(age,0,.27,.45,.84):
  fight?pulse(beat,1.03+personality*.33,1.39+personality*.33,1.72+personality*.33,2.12+personality*.33)*(1-point):0
 const cheer=fight?pulse(beat,0,.23,.54,.96):0
 const pop=fight?cheer*(1+.24*sin(beat*16)):0
 const track=fight?clamp((fishX-.5)*2.5,-1,1):watch?(aimX-.5)*1.5:0
 const amount=reduced?.55:1
 const desired={look:turn,reach:point,cheer,pop,track}
 for(const k in desired)kid[k]=lerp(kid[k],desired[k]*amount,1-Math.exp(-min(.1,t-kidTime)*(k==='look'?12:18)))
 kidTime=t
 return kid
}
function directionCue(c,x,y,angle,glow=false){
 c.save();c.translate(x,y);c.rotate(angle)
 c.lineCap='round';c.lineJoin='round'
 for(let j=0;j<2;j++){
  const q=reduced?.65:(t*1.38+j*.5)%1
  c.globalAlpha=reduced?1:.38+.62*sin(PI*q)
  const dx=reduced?j*13-6:(q-.5)*31
  c.beginPath();c.moveTo(dx-6,-10);c.lineTo(dx+4,0);c.lineTo(dx-6,10)
  c.lineWidth=7;c.strokeStyle='#172c33ce';c.stroke()
  c.lineWidth=3.6;c.strokeStyle=glow?'#c6ffa6':'#ffe4a6';c.stroke()
 }
 c.restore()
}
function lakeCues(x,y){
 const c=front,b=drawback
 if(mode==='dock'||mode==='aim'){
  if(!b||b.pull===0){
   if(mode==='dock'){rise(.30*w,h*.432+u*.112,u*.081,false);rise(.65*w,h*.432+u*.058,u*.088,true)}
   const far=mode==='dock'||aimX>=.46
   directionCue(c,far?w*.65:w*.30,h*.432+u*(far?.058:.112)+36,PI/2)
  }else{
   const r=clamp(u*.061,20,31),cx=clamp(b.x+(b.x<w/2?1:-1)*(r+35),r+6,w-r-6),cy=clamp(b.y-18,r+6,h-r-6)
   const timer=b.at===null?0:(t-b.at)/b.delay,go=timer>=.87&&timer<=1.84
   c.save()
   c.beginPath();c.arc(cx,cy,r,0,TAU);c.fillStyle='#112e38ab';c.fill()
   c.strokeStyle='#f5e3b77a';c.lineWidth=3;c.stroke()
   c.beginPath();c.arc(cx,cy,r,-PI/2,-PI/2+TAU*clamp(timer))
   c.strokeStyle=go?'#caff91':timer>1.84?'#ff916d':'#ffeab4';c.lineWidth=4;c.stroke()
   if(go||b.at===null)directionCue(c,cx,cy,go?-PI/2:PI/2,go)
   else disk(c,'#fff5d1',cx,cy,timer>1.84?4:4+8*(1-timer))
   c.restore()
  }
 }else if(mode==='bite'||mode==='fight'&&small&&stress<=high){
  directionCue(c,x,y+(stripSet||mode==='fight'?40:-39),stripSet||mode==='fight'?PI/2:-PI/2)
 }else if(mode==='fight'&&run&&loose<=0){
  directionCue(c,clamp(x-51*run,26,w-26),y,run>0?PI:0,pressure>.1)
 }
}
