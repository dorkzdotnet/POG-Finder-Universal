/* Shared offline floorplan viewer; canvas and gesture state are isolated from planograms. */
(function(root){
'use strict';
// Rasterize once, then animate just the selected segment and its feathered spill.
const active=new WeakMap();
function stop(canvas){const cancel=active.get(canvas);if(cancel)cancel();}
const makeCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
function hue(ms){
 // Same 12-second RGB cycle (with a raised minimum channel) as the product spotlight.
 const k=((ms+6000)%12000+12000)%12000/2000,i=Math.floor(k),f=k-i;
 return [[1,f,0],[1-f,1,0],[0,1,f],[0,1-f,1],[f,0,1],[1,0,1-f]][i].map(x=>Math.round(45+210*x));
}
async function render(doc,index,match,canvas,style='hybrid',motion=true,isActive=()=>true){
 stop(canvas);
 let cancelled=false,raf=0;
 const cancel=()=>{cancelled=true;cancelAnimationFrame(raf);if(active.get(canvas)===cancel)active.delete(canvas);};
 active.set(canvas,cancel);
 const live=()=>!cancelled&&isActive();
 try{
  const page=await doc.getPage(1),r=index.crop,s=Math.min(3,2400/(r[2]-r[0]));
  const original=makeCanvas(Math.ceil((r[2]-r[0])*s),Math.ceil((r[3]-r[1])*s));
  const originalCtx=original.getContext('2d',{alpha:false});
  originalCtx.fillStyle='#fff';originalCtx.fillRect(0,0,original.width,original.height);
  try{await page.render({canvasContext:originalCtx,canvas:original,viewport:page.getViewport({scale:s}),transform:[1,0,0,1,-r[0]*s,-r[1]*s]}).promise;}finally{page.cleanup();}
  if(!live()){cancel();return;}
  const b=match.r,x=(b[0]-r[0])*s,y=(b[1]-r[1])*s,w=(b[2]-b[0])*s,h=(b[3]-b[1])*s;
  canvas.width=original.width;canvas.height=original.height;
  const ctx=canvas.getContext('2d',{alpha:false});ctx.drawImage(original,0,0);
  if(style==='off'){
   ctx.strokeStyle='#efbd39';ctx.lineWidth=Math.max(2,1.4*s);ctx.strokeRect(x,y,w,h);cancel();return;
  }
  // Keep the map itself readable: darken the surroundings, preserve the
  // PDF's text/geometry under a tinted light, feather only the lamp's spill.
  ctx.fillStyle='rgba(8,11,22,.64)';ctx.fillRect(0,0,canvas.width,canvas.height);
  const blur=Math.max(8,Math.min(35,Math.max(Math.min(w,h)*.65,canvas.width*.011)));
  const stroke=Math.max(2.6,Math.min(7,canvas.width*.002));
  const pad=Math.ceil(blur*3+stroke*3),l=Math.max(0,Math.floor(x-pad)),t=Math.max(0,Math.floor(y-pad));
  const pw=Math.min(canvas.width,Math.ceil(x+w+pad))-l,ph=Math.min(canvas.height,Math.ceil(y+h+pad))-t;
  if(!(pw>0&&ph>0&&w>0&&h>0)){cancel();return;}
  const u=x-l,v=y-t,source=makeCanvas(pw,ph),dark=makeCanvas(pw,ph),mask=makeCanvas(pw,ph),lamp=makeCanvas(pw,ph);
  source.getContext('2d').drawImage(original,l,t,pw,ph,0,0,pw,ph);
  dark.getContext('2d').drawImage(canvas,l,t,pw,ph,0,0,pw,ph);
  original.width=original.height=1;
  const m=mask.getContext('2d');m.fillStyle='#fff';m.shadowColor='rgba(255,255,255,.9)';m.shadowBlur=blur;m.fillRect(u,v,w,h);
  const light=lamp.getContext('2d');
  function paint(c){
   const color='rgb('+c.join(',')+')',tint='rgb('+c.map(n=>Math.round(255*.25+n*.75)).join(',')+')';
   light.clearRect(0,0,pw,ph);light.drawImage(source,0,0);
   light.globalCompositeOperation='multiply';light.fillStyle=tint;light.fillRect(0,0,pw,ph);
   light.globalCompositeOperation='destination-in';light.drawImage(mask,0,0);light.globalCompositeOperation='source-over';
   ctx.drawImage(dark,l,t);ctx.drawImage(lamp,l,t);
   ctx.save();ctx.beginPath();ctx.rect(l,t,pw,ph);ctx.clip();
   ctx.strokeStyle=color;ctx.shadowColor=color;ctx.shadowBlur=blur*.75;ctx.lineWidth=stroke*1.8;ctx.strokeRect(x,y,w,h);
   ctx.shadowBlur=0;ctx.lineWidth=stroke;ctx.strokeRect(x,y,w,h);
   ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(1,stroke*.31);ctx.strokeRect(x,y,w,h);ctx.restore();
  }
  const animate=motion&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const began=performance.now();let last=began;paint(animate?hue(0):[255,59,66]);
  if(animate){const frame=now=>{if(!live()){cancel();return;}if(now-last>=40){last=now;paint(hue(now-began));}raf=requestAnimationFrame(frame);};raf=requestAnimationFrame(frame);}
 }catch(e){cancel();throw e;}
}
function gestures(host,canvas,flipped=false){
 let zoom=1,fit=1,dx=0,dy=0,points=new Map(),previous=null,dragging=false;
 const TAP_SLOP=10;
 function redraw(){const w=canvas.width*fit*zoom,h=canvas.height*fit*zoom;const maxX=Math.max(0,(w-host.clientWidth)/2),maxY=Math.max(0,(h-host.clientHeight)/2);dx=Math.max(-maxX,Math.min(maxX,dx));dy=Math.max(-maxY,Math.min(maxY,dy));canvas.style.transform='translate(-50%,-50%) translate('+dx+'px,'+dy+'px) scale('+fit*zoom+') rotate('+(flipped?180:0)+'deg)';}
 function reset(){fit=Math.min(host.clientWidth/canvas.width,host.clientHeight/canvas.height);if(!(fit>0))return;zoom=1;dx=dy=0;points.clear();previous=null;dragging=false;redraw();}
 // A resize can be caused by a selection label or a new product detail strip.
 // Preserve the scale and the map point at the centre instead of resetting.
 function snapshot(){return {zoom,scale:fit*zoom,dx,dy}}
 function restore(saved){
  const next=Math.min(host.clientWidth/canvas.width,host.clientHeight/canvas.height);if(!(next>0))return;
  fit=next;zoom=saved.zoom>1?Math.max(1,Math.min(10,saved.scale/fit)):1;
  const ratio=saved.scale>0?fit*zoom/saved.scale:1;dx=saved.dx*ratio;dy=saved.dy*ratio;redraw();
 }
 function refit(){restore(snapshot())}
 function change(f,x=host.clientWidth/2,y=host.clientHeight/2){const z=Math.max(1,Math.min(10,zoom*f)),ratio=z/zoom;dx=(dx-(x-host.clientWidth/2))*ratio+x-host.clientWidth/2;dy=(dy-(y-host.clientHeight/2))*ratio+y-host.clientHeight/2;zoom=z;redraw();}
 function state(){const a=[...points.values()];if(!a.length)return null;return a.length===1?{x:a[0][0],y:a[0][1],d:0}:{x:(a[0][0]+a[1][0])/2,y:(a[0][1]+a[1][1])/2,d:Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1])};}

 host.addEventListener('pointerdown',e=>{if(points.size>=2)return;host.setPointerCapture(e.pointerId);points.set(e.pointerId,[e.clientX,e.clientY]);previous=state();dragging=points.size===2;});
 host.addEventListener('pointermove',e=>{
  if(!points.has(e.pointerId))return;points.set(e.pointerId,[e.clientX,e.clientY]);const s=state();
  // Keep the view completely stationary for taps and long presses. Use the
  // original down position until the cumulative single-pointer motion exceeds
  // the very same slop used by the selection handlers; pinches remain immediate.
  if(previous&&points.size===1&&!dragging){if(Math.hypot(s.x-previous.x,s.y-previous.y)<=TAP_SLOP)return;dragging=true;}
  if(previous){dx+=s.x-previous.x;dy+=s.y-previous.y;if(s.d&&previous.d){const b=host.getBoundingClientRect();change(s.d/previous.d,s.x-b.left,s.y-b.top);}redraw();}previous=s;
 });
 const up=e=>{if(!points.delete(e.pointerId))return;previous=state();dragging=points.size===2;};host.addEventListener('pointerup',up);host.addEventListener('pointercancel',up);host.addEventListener('lostpointercapture',up);
 host.addEventListener('wheel',e=>{e.preventDefault();const b=host.getBoundingClientRect();change(Math.exp(-e.deltaY*.002),e.clientX-b.left,e.clientY-b.top);},{passive:false});
 // Rotate the entire rendered PDF and spotlight as a unit. Keep the same map
 // point at the centre of the viewport (including after panning while zoomed).
 function flip(){flipped=!flipped;dx=-dx;dy=-dy;points.clear();previous=null;dragging=false;redraw();return flipped;}
 return {reset,refit,snapshot,restore,in:()=>change(1.4),out:()=>change(1/1.4),flip};
}
root.PogFloorplanView={render,gestures,stop};
})(globalThis);
