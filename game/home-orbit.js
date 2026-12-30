/* Interactive home showcase. All distances use CSS pixels; all velocities use radians/second. */
(function(root){
'use strict';
const TAU=Math.PI*2, IDLE=TAU/16, MAX_SPEED=7.5, FRICTION=1.12;
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const wrap=a=>((a%TAU)+TAU)%TAU;

function mount(scene,viewer){
 const cards=Array.from(scene.querySelectorAll('.home-card'));
 const reduced=root.matchMedia('(prefers-reduced-motion: reduce)');
 let enabled=false,auto=false,paused=true,angle=0,speed=IDLE,direction=1,raf=null,lastFrame=null,drag=null;
 scene.classList.add('home-orbit-interactive');
 // Identical continuous geometry to the original 16-second CSS keyframes.
 function paint(){
  for(let i=0;i<cards.length;i++){
   const a=angle+i*TAU/cards.length,s=Math.sin(a),c=Math.cos(a);
   cards[i].style.transform='translate(-50%,-50%) translate3d('+ (120*s).toFixed(3)+'%,'+(-18+38*c).toFixed(3)+'%,'+(-35+90*c).toFixed(3)+'px) rotateX('+(8*c).toFixed(3)+'deg) rotateY('+(-36*s).toFixed(3)+'deg) rotateZ('+(7*s).toFixed(3)+'deg)';
  }
 }
 function isMoving(){return enabled&&auto&&!paused&&!reduced.matches&&!drag;}
 function stopFrame(){
  if(raf!==null)root.cancelAnimationFrame(raf);
  raf=null;lastFrame=null;
 }
 function schedule(){if(isMoving()&&raf===null)raf=root.requestAnimationFrame(frame);}
 function frame(now){
  raf=null;if(!isMoving()){lastFrame=null;return;}
  if(lastFrame!==null){
   const dt=clamp((now-lastFrame)/1000,0,.05);
   const target=direction*IDLE,decay=Math.exp(-FRICTION*dt);
   angle=wrap(angle+target*dt+(speed-target)*(1-decay)/FRICTION);
   speed=target+(speed-target)*decay;
   paint();
  }
  lastFrame=now;schedule();
 }
 function clearDrag(){
  if(!drag)return;
  const id=drag.id;drag=null;scene.classList.remove('home-orbit-grabbing');
  try{if(scene.hasPointerCapture(id))scene.releasePointerCapture(id);}catch{}
 }
 function sync(nextEnabled,nextAuto,nextPaused){
  const wasMoving=isMoving(),wasEnabled=enabled;
  enabled=nextEnabled;auto=nextAuto;paused=nextPaused;
  const available=enabled&&!paused;
  viewer.classList.toggle('home-orbit-ready',available);
  scene.classList.toggle('home-orbit-ready',available);
  if(!available){
   clearDrag();stopFrame();speed=direction*IDLE;
   return;
  }
  if(!wasEnabled)paint();
  if(!isMoving())stopFrame();
  else if(!wasMoving){speed=direction*IDLE;schedule();}
  else schedule();
 }
 function begin(e){
  if(!enabled||paused||drag||!e.isPrimary||e.button!==0)return;
  const now=performance.now();
  // A grab immediately catches the carousel, without blurring the barcode input.
  stopFrame();speed=0;
  drag={id:e.pointerId,axis:null,startX:e.clientX,startY:e.clientY,x:e.clientX,
        radiansPerPixel:1/Math.max(36,(cards[0]?.offsetWidth||scene.clientWidth*.25)*1.2),
        lastMovement:now,lastDelta:0,samples:[{x:e.clientX,t:now}]};
  scene.classList.add('home-orbit-grabbing');
  try{scene.setPointerCapture(e.pointerId);}catch{}
  e.preventDefault();
 }
 function move(e){
  if(!drag||e.pointerId!==drag.id)return;
  const d=drag,now=performance.now(),x=e.clientX;
  if(d.axis===null){
   const dx=x-d.startX,dy=e.clientY-d.startY;
   if(Math.max(Math.abs(dx),Math.abs(dy))<5)return;
   d.axis=Math.abs(dx)>=Math.abs(dy)?'x':'y';
  }
  // Let a vertical touch gesture scroll rather than accidentally spin the sheets.
  if(d.axis!=='x')return;
  const delta=x-d.x;d.x=x;
  if(delta){
   angle=wrap(angle+delta*d.radiansPerPixel);paint();
   d.lastMovement=now;d.lastDelta=delta;
   d.samples.push({x,t:now});
   while(d.samples.length>2&&now-d.samples[0].t>115)d.samples.shift();
  }
  e.preventDefault();
 }
 function finish(e,fling){
  if(!drag||e.pointerId!==drag.id)return;
  const d=drag,now=performance.now();
  if(fling&&d.axis==='x'&&e.clientX!==d.x)move(e);
  let v=0;
  if(fling&&d.axis==='x'&&d.lastDelta){
   const first=d.samples[0],last=d.samples[d.samples.length-1];
   if(now-d.lastMovement<100&&last.t>first.t){
    v=clamp((last.x-first.x)*d.radiansPerPixel/(Math.max(12,last.t-first.t)/1000),-MAX_SPEED,MAX_SPEED);
   }
   direction=Math.sign(Math.abs(v)>.1?v:d.lastDelta)||direction;
  }
  clearDrag();
  // Motion disabled / reduced motion still permits direct dragging, but never a fling.
  speed=auto&&!reduced.matches?v:0;
  schedule();
 }
 function abort(){if(drag){clearDrag();speed=0;schedule();}}
 scene.addEventListener('pointerdown',begin);
 scene.addEventListener('pointermove',move);
 scene.addEventListener('pointerup',e=>finish(e,true));
 scene.addEventListener('pointercancel',e=>finish(e,false));
 scene.addEventListener('lostpointercapture',e=>finish(e,false));
 scene.addEventListener('contextmenu',e=>{if(drag)e.preventDefault();});
 root.addEventListener('blur',abort);
 reduced.addEventListener?.('change',()=>{stopFrame();speed=direction*IDLE;schedule();});
 return {sync};
}
root.PogHomeOrbit={mount};
})(globalThis);
