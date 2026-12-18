'use strict'
// Right is +x, height is +y, lake is +z. Meshes share one dynamic vertex buffer.
const minus=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const norm=a=>{let d=Math.hypot(...a)||1;return a.map(v=>v/d)}
const colors=new Map()
function rgb(hex){
 if(!colors.has(hex))colors.set(hex,[hex>>16&255,hex>>8&255,hex&255])
 return colors.get(hex)
}
function scene3(canvas,software=false){
 const g=!software&&canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,powerPreference:'low-power'})
 let vbo,loc,ctx,v=new Float32Array(180000),used,camX,camY,camZ,F,Y,W,H,faces=[],lift,roll,mark
 if(g){
  let program=g.createProgram()
  function shader(kind,code){
   let s=g.createShader(kind);g.shaderSource(s,code);g.compileShader(s)
   if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s))
   g.attachShader(program,s)
  }
  shader(g.VERTEX_SHADER,'attribute vec3 point,paint; varying lowp vec3 tint; uniform vec4 view; void main(){float z=point.z;gl_Position=vec4(point.x*view.x,point.y*view.y+view.z*z,z*1.001-.16,z);tint=paint/255.;}')
  shader(g.FRAGMENT_SHADER,'precision mediump float;varying lowp vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}')
  g.linkProgram(program)
  if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error('Graphics program failed')
  g.useProgram(program);loc=g.getUniformLocation(program,'view')
  vbo=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,vbo)
  ;['point','paint'].forEach((name,i)=>{let a=g.getAttribLocation(program,name);g.enableVertexAttribArray(a);g.vertexAttribPointer(a,3,g.FLOAT,false,24,i*12)})
  g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);g.clearColor(0,0,0,0)
 }else ctx=canvas.getContext('2d')
 function tri(a,b,c,color,light=1){
  let [r,m,n]=rgb(color)
  const x=light,y=.18+light*.82,z=.39+light*.61
  if(!g){
   const A=screen(a),B=screen(b),C=screen(c)
   if(min(A[2],B[2],C[2])>.1)faces.push([(A[2]+B[2]+C[2])/3,A,B,C,'rgb('+Math.round(x*r)+','+Math.round(y*m)+','+Math.round(z*n)+')'])
   return
  }
  for(let p of [a,b,c]){
   v[used++]=p[0]-camX;v[used++]=p[1]-camY;v[used++]=p[2]-camZ
   v[used++]=r*x;v[used++]=m*y;v[used++]=n*z
  }
 }
 function screen(p){const z=p[2]-camZ;return [W*.5+F*(p[0]-camX)/z,Y-F*(p[1]-camY)/z,z]}
 function quad(a,b,c,d,k,l=1){tri(a,b,c,k,l);tri(a,c,d,k,l*.97)}
 function box(x,y,z,w,h,d,k){
  let a=[x-w/2,y+h/2,z-d/2],b=[x+w/2,a[1],a[2]],c=[b[0],b[1],z+d/2],e=[a[0],a[1],c[2]]
  let [A,B,C,E]=[a,b,c,e].map(p=>[p[0],p[1]-h,p[2]])
  quad(a,b,c,e,k,1.32);quad(a,b,B,A,k,.82);quad(a,e,E,A,k,.56);quad(b,c,C,B,k,1.05);quad(c,e,E,C,k,.6);quad(A,B,C,E,k,.51)
 }
 function pipe(a,b,r,k,s=r,N=6){
  const u=norm(minus(b,a)),h=norm(cross(u,abs(u[1])<.93?[0,1,0]:[0,0,1])),j=cross(u,h)
  let p,q
  for(let i=0;i<=N;i++){
   let ang=TAU*i/N,t=cos(ang),m=sin(ang),x=h[0]*t+j[0]*m,y=h[1]*t+j[1]*m,z=h[2]*t+j[2]*m
   let P=[a[0]+r*x,a[1]+r*y,a[2]+r*z],Q=[b[0]+s*x,b[1]+s*y,b[2]+s*z]
   if(i){
    quad(p,q,Q,P,k,.91+.22*x+.29*y+.12*z)
    if(r>.022)tri(p,a,P,k,.72)
    if(s>.022)tri(q,b,Q,k,1.1)
   }
   p=P;q=Q
  }
 }
 function shape(rings,N,k){
  let prev
  for(let j=0;j<rings.length;j++){
   const [x,y,z,rx,rz,color=k]=rings[j]
   const row=[]
   for(let i=0;i<N;i++){
    let a=TAU*i/N
    row.push([x+sin(a)*rx,y,z-cos(a)*rz])
   }
   if(prev)for(let i=0;i<N;i++){
    let m=(i+1)%N,a=TAU*(i+.5)/N,up=(rings[j-1][3]-rx)/(abs(y-rings[j-1][1])+.004)
    const lit=.86+.27*sin(a)-.06*cos(a)+.36*clamp(up,-1,1)+.075*sin(i*46+j*13)
    quad(prev[i],prev[m],row[m],row[i],color,lit)
   }
   prev=row
  }
 }
 function egg(x,y,z,w,h,d,k,N=8){
  shape([[-1,.01],[-.58,.82],[.1,1],[.7,.73],[1,.01]].map(([t,r])=>[x,y+t*h,z,w*r,d*r]),N,k)
 }
 function boat(t,p,pump,cast,lean,bend,hand,turn,winding,load,coils){
  const oak=0x9e5634,light=0xe9a765,dark=0x452933
  const bob=lift
  function pt(x,y,z){return [x,y+bob+x*roll,z]}
  const widths=[1.21,1.16,.94,.52,.02]
  const depths=[-1.24,-.02,1.1,2.06,2.64]
  for(let s of [-1,1]){
   for(let j=0;j<4;j++){
    const a=s*widths[j],b=s*widths[j+1],z=depths[j],e=depths[j+1],y=.57+j*.024,h=y+.024
    quad(pt(a,y,z),pt(b,h,e),pt(b*.68,.02,e),pt(a*.68,.02,z),j%2?oak:0x834633,.7+s*.14)
    for(let v of [.1,.21,.32])pipe(pt(a*(1-v*.46),y-v,z),pt(b*(1-v*.46),h-v,e),.009,dark,.009,4)
    pipe(pt(a,y,z),pt(b,h,e),.059,light,.055,7)
    pipe(pt(a,y-.06,z),pt(b,h-.06,e),.027,oak,.023,5)
    if(j<3)pipe(pt(a*.96,y,z),pt(a*.68,.07,z),.043,0x603839)
   }
  }
  for(let i=-4;i<=4;i++)for(let j=0;j<6;j++)box(i*.19,.09+bob,-1.03+j*.44,.181,.055,.44,i%2?0x86513a:0x79503b)
  box(0,.46+bob,1.39,1.57,.105,.45,oak)
  box(0,.48+bob,-.01,2.32,.13,.56,oak)
  box(0,.529+bob,-.207,2.3,.036,.137,light)
  box(0,.42+bob,-.265,2.22,.061,.04,0x492933)
  box(0,.42+bob,-1.19,2.42,.46,.11,oak)
  box(0,.653+bob,-1.19,2.52,.074,.16,light)
  box(0,.435+bob,-1.253,2.4,.028,.01,0x754032)
  // A tin tackle box with leather handle.
  box(.09,.23+bob,-.68,.53,.25,.33,0x365755)
  box(.09,.367+bob,-.68,.565,.08,.35,0x82a39a)
  box(.09,.455+bob,-.68,.21,.03,.055,dark)
  for(let x of [0,.18]){box(x,.42+bob,-.68,.03,.07,.05,dark);box(x,.31+bob,-.86,.047,.11,.018,0xeeb373)}
  function person(child){
   const s=child?.755:1,x=child?.486:-.435,y=.54+bob+x*roll,z=child?.039:-.037
   const shirt=child?0xe66f2d:0x27639a,hood=child?0xe58746:0x5184ac
   const skin=0xc17c50,hair=0x332732,theta=child?-.28+.21*lean:.18+.46*lean
   const breath=.009*sin(t*2.32+(child?2:0))
   function P(a,b,c){
    return [x+s*(a*cos(theta)+c*sin(theta)+b*(.027*sin(t*1.31+(child?.7:0))+(child?.042:.13)*lean)),y+s*(b+breath),z+s*(c-a*sin(theta)+b*(child?.055*p:.105*p-.21*pump-.1*cast))]
   }
   function R(a,b,c,rx,rz,k){return [...P(a,b,c),rx*s,rz*s,k]}
   for(let side of [-1,1]){
    pipe(P(side*.13,.09,-.07),P(side*.17,.09,.42),.154*s,0x403744,.105*s)
    pipe(P(side*.17,.09,.42),P(side*.16,-.345,.52),.11*s,0x363445,.077*s)
   }
   shape([R(0,.025,0,.255,.18),R(0,.16,0,.267,.185),R(0,.29,.02,.234,.157),R(0,.44,.015,.263,.176),R(0,.561,.01,.283,.16),R(0,.635,.01,.184,.129),R(0,.638,.01,0,0)],10,shirt)
   const grip=P(.317+.087*lean,.413+.225*pump+.21*cast,.41-.32*cast)
   const aim=[.29-.48*p+.32*bend+.84*lean,1.48+.97*p+.87*cast+.56*pump-.31*abs(lean),.96-1.33*cast]
   const butt=grip.map((a,i)=>a-aim[i]*.096)
   const hub=butt.map((a,i)=>a+[-.018,-.067,.025][i])
   const knob=[hub[0]-.091,hub[1]+.069*cos(turn),hub[2]+.069*sin(turn)]
   for(let side of [-1,1]){
    let action=!child&&side===1
    let shoulder=P(.23*side,.512,0),elbow=P(side*(.314+(action?.068*cast+.08*lean:child?0:.14*hand)),.24+(action?.2*pump+.24*cast:child?0:.13*winding-.082*hand),.109-(action||child?0:.24*hand))
    let wrist=action?grip:child?P(side*.228,.315,.4):P(.064-.43*hand,.34-.14*hand,.435-.46*hand).map((v,i)=>lerp(v,knob[i],winding))
    if(!child&&side===-1&&coils>.003){
     const guide=grip.map((n,i)=>n+aim[i]*.24)
     pipe(guide,wrist,.005,0xffe7a2)
     let tail=wrist
     for(let n=1;n<=15;n++){
      const f=n/15
      const q=wrist.map((v,i)=>lerp(v,hub[i],f)+coils*sin(PI*f)*[.36*sin(t*2)*f,-.71,-.24][i])
      pipe(tail,q,.005,0xf6da90);tail=q
     }
    }
    pipe(shoulder,elbow,.118*s,shirt,.085*s,8);egg(...shoulder,.11*s,.101*s,.118*s,shirt,7)
    pipe(elbow,wrist,.089*s,shirt,.061*s,7);egg(...elbow,.091*s,.093*s,.092*s,shirt,6)
    egg(...wrist,.071*s,.09*s,.064*s,skin,6)
   }
   pipe(P(0,.58,0),P(0,.82,0),.12*s,skin,.108*s)
   shape([R(0,.394,-.127,.035,.04),R(0,.53,-.13,.202,.102),R(0,.61,-.074,.238,.158),R(0,.674,-.03,.174,.16),R(0,.655,.004,.11,.11)],9,hood)
   shape([R(0,.702,.04,.116,.126),R(0,.845,.042,.215,.211),R(0,1.002,.016,.224,.22),R(0,1.13,.01,.09,.12)],11,skin)
   for(let side of [-1,1]){
    egg(...P(side*.209,.854,.01),.046*s,.069*s,.042*s,skin,6)
    pipe(P(side*.216,.904,-.032),P(side*.216,.911,.148),.014*s,0x262333)
    egg(...P(side*.135,.906,.205),.103*s,.054*s,.04*s,0x264350,7)
   }
   const hat=child?0xc6985a:0x1c2d44
   shape([R(0,.743,-.053,.121,.117),R(0,.811,-.045,.187,.179),R(0,.949,-.024,.232,.222),R(0,1.077,-.014,.211,.215),R(0,1.16,0,.141,.144),R(0,1.176,0,0,0)],11,hair)
   if(child){
    shape([R(0,.927,0,.412,.398),R(0,.953,0,.424,.408),R(0,1.028,0,.259,.254),R(0,1.078,0,.249,.248,0x925331),R(0,1.21,0,.212,.21),R(0,1.246,0,.15,.158),R(0,1.25,0,0,0)],12,hat)
    for(let m of [-1,1])pipe(P(.239*m,.94,0),P(.137*m,.64,0),.006,0x3e2d30)
   }else{
    for(let j=0;j<11;j++){
     let a=TAU*j/11
     pipe(P(.159*sin(a),1.064,-.15*cos(a)),P(.214*sin(a)-.037,1.141+.046*cos(8*a),-.218*cos(a)),.075,0x352b35,.003,5)
    }
    shape([R(0,.922,0,.236,.255),R(0,.944,0,.243,.258,0xffda9b),R(0,1.032,0,.247,.26),R(0,1.041,0,.238,.254,0x7796a1)],14,hat)
    egg(...P(0,.949,.218),.262,.033,.224,hat)
    box(...P(0,.982,-.261),.082,.042,.014,0xb9905b)
    let prev=grip,tip
    pipe(butt,grip,.032,0xcd8e45,.029)
    pipe([hub[0]-.039,hub[1],hub[2]],[hub[0]+.04,hub[1],hub[2]],.089,0x1c3341,.089,12)
    pipe([knob[0]+.056,knob[1],knob[2]],knob,.016,0xc98539)
    for(let i=1;i<=15;i++){
     let q=i/15
     tip=[grip[0]+aim[0]*q+.58*q*q*bend+.35*p*q*q*q-.27*lean*q*q,grip[1]+aim[1]*q-(.32+(.18+load*.89)*p)*q*q*q+.024*sin(t*2)*q,grip[2]+aim[2]*q+q*.52]
     pipe(prev,tip,.015-.009*q,i%4===1?0xd9a659:0x362931,.015-.009*q,5);prev=tip
    }
    mark=screen(tip)
   }
  }
  person(false);person(true)
 }
 return function draw(w,h,time,progress,pump,cast,bend,lean,zoom=1,hand=0,turn=0,winding=0,load=.45,coils=0){
  W=w;H=h;Y=.432*h
  const landscape=w>h
  F=min(w*1.54,h*1.46)*zoom
  camX=progress*.175+lean*.057;camY=2.05+progress*.026;camZ=-3.39+progress*.83
  lift=.027*sin(time*1.55);roll=.027*sin(time*1.12+.5)
  used=0;faces=[]
  boat(time,progress,pump,cast,lean,bend,hand,turn,winding,load,coils)
  if(g){
   g.viewport(0,0,canvas.width,canvas.height)
   g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT)
   g.uniform4f(loc,F*2/W,F*2/H,1-2*Y/H,0)
   g.bufferData(g.ARRAY_BUFFER,v.subarray(0,used),g.DYNAMIC_DRAW)
   g.drawArrays(g.TRIANGLES,0,used/6)
  }else{
   ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);ctx.clearRect(0,0,w,h)
   faces.sort((a,b)=>b[0]-a[0])
   for(const [,a,b,c,k] of faces){
    poly(ctx,k,a[0],a[1],b[0],b[1],c[0],c[1]);ctx.lineWidth=.5;ctx.strokeStyle=k;ctx.stroke()
   }
  }
  return mark
 }
}