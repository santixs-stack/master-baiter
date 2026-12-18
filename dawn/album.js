'use strict'
let albumBack=null
const atLake=()=>log.catches.filter(c=>c.trip&&c.zone===log.zone)
const tripOf=c=>log.catches.filter(b=>c.trip===b.trip&&c.zone===b.zone)
const biggest=rows=>rows.reduce((a,b)=>+a.kg>=+b.kg?a:b)
function daily(zone,now=new Date()){
 const day=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000
 const [label,test]=[
  ['Land fish on clean casts',c=>c.clean],
  ['Limit runs to 2.35 m',c=>c.turned],
  ['Land fish by hand',c=>c.small],
  ['Stay in green while reeling',c=>c.controlled&&!c.small]
 ][(day+zone)%4]
 const done=log.catches.filter(c=>c.zone===zone&&c.trip&&new Date(c.when).toDateString()===now.toDateString()&&test(c)).length
 return {label,done}
}
function tripStatus(){
 const rows=atLake(),n=rows.length%tripSize
 const {label,done}=daily(log.zone)
 $('mission').textContent=(done>=2?'✓ ':done+'/2  ')+label
 $('mission').dataset.won=String(done>=2)
 $('tripStatus').textContent=(n?n+' of 4 landed':'Biggest fish · 4 catches')+(rows.length?'   /   Best '+biggest(rows).kg+' kg':'')
}
function printCard(c,i){
 const day=new Date(c.when).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})
 const place=(c.trip?waters[c.zone][0]:archiveWaters[c.zone])
 const title=speciesName(c)+' · '+c.kg+' kg'
 const image=c.shot==='family'?'<img src="../cast'+c.id+'.jpg" alt="Family catch portrait">':!c.trip?'<img src="../f'+c.id+'.webp" alt="">':'<canvas id="shot'+i+'" width="456" height="456" role="img" aria-label="'+title+'"></canvas>'
 return '<figure>'+image+'<figcaption>'+title+'<br><span>'+place+'<br>'+day+'</span></figcaption></figure>'
}
// Rebuild the saved shot from its lake, pose and species. No photo data in storage.
function expose(c,i){
 if(!c.trip||c.shot==='family')return
 const panel=$('shot'+i)
 if(!panel?.getContext)return
 const im=new Image()
 im.onload=()=>{
  if(!panel.isConnected)return
  const pen=panel.getContext('2d'),water=buildLake(456,456,1,c.zone)
  water(pen,c.when*.001);water.release()
  pen.save()
  const x=228,y=321
  if(c.shot==='junior'){
   const modelCanvas=document.createElement('canvas')
   modelCanvas.width=modelCanvas.height=456
   scene3(modelCanvas,true)(456,456,0,0,0,0,0,0,1,0,0,0,0,0,{portrait:c.id===5?'dad':'son'})
   pen.drawImage(modelCanvas,0,0)
  }else if(c.shot==='net'){
   pen.drawImage(panel,0,193,456,263,0,0,456,456)
   hoop(pen,x,220,216,1,false)
  }else{
   spray(pen,234,315,.31,356,184)
   for(let j=1;j<=6;j++){
    pen.strokeStyle='#fff4cfab';pen.lineWidth=2.5
    pen.beginPath();pen.ellipse(x,321,j*39,j*7,.04,0,TAU);pen.stroke()
   }
   pen.beginPath();pen.moveTo(0,5);pen.lineTo(118,95);pen.stroke()
  }
  const jump=c.shot==='jump',net=c.shot==='net'
  const size=net?351:jump?333:395
  pen.translate(x,net?219:jump?204:y-23);pen.rotate(net?-.155:jump?.77:.093)
  pen.shadowColor='#12213766';pen.shadowBlur=8;pen.shadowOffsetY=9
  const height=size*im.naturalHeight/im.naturalWidth
  pen.drawImage(im,-size/2,-height/2,size,height)
  pen.restore()
  if(net)hoop(pen,x,220,216,1,true)
  else if(jump)spray(pen,218,335,.21,253,661)
  else for(const j of [-1,1])for(let f=0;f<4;f++){
   const X=228+j*(86+f*12),Y=357+9*j+abs(f-1.5)*4
   pen.fillStyle='#a05437';pen.beginPath();pen.ellipse(X,Y,8,18,.16*j,0,TAU);pen.fill()
   pen.fillStyle='#ec9d67';pen.beginPath();pen.ellipse(X,Y-3,7,17,.16*j,0,TAU);pen.fill()
  }
  const edge=pen.createRadialGradient(228,192,110,228,228,328)
  edge.addColorStop(0,'#ffe4ac0a');edge.addColorStop(1,'#331c2f6b')
  pen.fillStyle=edge;pen.fillRect(0,0,456,456)
 }
 im.src='../f'+c.id+'.webp'
}
function entry(i=0,newFish=false,back=null){
 const n=log.catches.length
 if(!n){modal('Trip photos','First light','<p>Land four fish. Your heaviest catch wins the trip.</p><p>Cast left for a hand retrieve or right to work the reel.</p>','Cast a line',again);return}
 const c=log.catches[i],trip=c.trip?tripOf(c):[],complete=trip.length===tripSize
 const record=c.trip&&log.catches.slice(i+1).every(b=>!b.trip||b.zone!==c.zone||+b.kg<+c.kg)
 const caption=newFish?(record?'Lake best':'Catch')+' · '+trip.length+' of 4':!c.trip?'Archive':waters[c.zone][0]+' · Trip '+c.trip
 modal(caption,c.kg+' kg',printCard(c,0),
  back?'Back to trip':newFish?'Cast again':complete?'Trip photos':'Back to lake',
  back||(newFish?again:complete?()=>spread(c):dock),
  back?'':newFish?'End for now':n>1?i===n-1?'Latest':'Older':'',newFish?dock:()=>entry((i+1)%n))
 if(c.trip){
  const goal=daily(c.zone)
  const quality=[c.clean?'Clean cast':'',c.turned?'Quick turn':'',c.controlled?'Steady hand':''].filter(Boolean)
  if(newFish)quality.unshift(goal.done>=2?'Daily ✓':'Daily '+goal.done+'/2')
  if(quality.length)$('kicker').textContent=caption+' · '+quality.slice(0,2).join(' · ')
 }
 paper.dataset.view=c.trip?'photo':'plain'
 albumBack=back;expose(c,0)
}
function spread(c){
 const rows=tripOf(c).reverse(),winner=biggest(rows)
 const cards=rows.map((v,j)=>'<button type="button" id="print'+j+'" class="print'+(winner===v?' best':'')+'" aria-label="View '+speciesName(v)+', '+v.kg+' kg">'+printCard(v,j)+'</button>').join('')
 modal(waters[c.zone][0]+' · Trip '+c.trip,'Biggest fish · '+winner.kg+' kg',
  '<div class="prints">'+cards+'</div>', 'Fish again',()=>{log.zone=c.zone;save();resize();again()},'Back to lake',dock)
 paper.dataset.view='spread'
 const hits=rows.filter(v=>v.clean).length
 if(hits)$('kicker').textContent+=' · '+hits+' clean cast'+(hits===1?'':'s')
 rows.forEach((v,j)=>{
  $('print'+j).onclick=()=>entry(log.catches.indexOf(v),false,()=>spread(c))
  expose(v,j)
 })
}
