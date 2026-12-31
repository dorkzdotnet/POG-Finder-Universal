/* Shared offline floorplan viewer; canvas and gesture state are isolated from planograms. */
(function(root){
'use strict';
async function render(doc,index,match,canvas,style='hybrid'){
 const page=await doc.getPage(1),s=Math.min(3,2400/(index.crop[2]-index.crop[0])),r=index.crop;
 canvas.width=Math.ceil((r[2]-r[0])*s);canvas.height=Math.ceil((r[3]-r[1])*s);
 const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 await page.render({canvasContext:ctx,canvas,viewport:page.getViewport({scale:s}),transform:[1,0,0,1,-r[0]*s,-r[1]*s]}).promise;
 ctx.save();ctx.scale(s,s);ctx.translate(-r[0],-r[1]);
 const b=match.r, x=b[0],y=b[1],w=b[2]-x,h=b[3]-y;
 if(style!=='off'){
  ctx.fillStyle=style==='classic'?'rgba(0,0,0,.52)':'rgba(0,0,0,.62)';
  ctx.beginPath();ctx.rect(r[0],r[1],r[2]-r[0],r[3]-r[1]);ctx.rect(x,y,w,h);ctx.fill('evenodd');
  }
 {ctx.strokeStyle=style==='classic'||style==='off'?'#bb8100':'#36ffdb';ctx.lineWidth=1.5;
  if(style!=='classic'){ctx.shadowColor='#22ffdd';ctx.shadowBlur=7*s;}
  ctx.strokeRect(x-.6,y-.6,w+1.2,h+1.2);ctx.shadowBlur=0;
 }
 ctx.font='bold 8px system-ui,sans-serif';ctx.textBaseline='middle';ctx.textAlign='center';
 for(const m of index.markers){const label='Aisle '+m.aisle,tw=ctx.measureText(label).width+5,[mx,my]=m.p;
  ctx.fillStyle='#fff';ctx.fillRect(mx-tw/2,my-5,tw,10);ctx.fillStyle=m.aisle===match.aisle?'#006b58':'#b41733';ctx.fillText(label,mx,my);}
 ctx.restore();page.cleanup();
}
function gestures(host,canvas){
 let zoom=1,fit=1,dx=0,dy=0,points=new Map(),previous=null;
 function redraw(){const w=canvas.width*fit*zoom,h=canvas.height*fit*zoom;const maxX=Math.max(0,(w-host.clientWidth)/2),maxY=Math.max(0,(h-host.clientHeight)/2);dx=Math.max(-maxX,Math.min(maxX,dx));dy=Math.max(-maxY,Math.min(maxY,dy));canvas.style.transform='translate(-50%,-50%) translate('+dx+'px,'+dy+'px) scale('+fit*zoom+')';}
 function reset(){fit=Math.min(host.clientWidth/canvas.width,host.clientHeight/canvas.height);if(!(fit>0))return;zoom=1;dx=dy=0;points.clear();previous=null;redraw();}
 function change(f,x=host.clientWidth/2,y=host.clientHeight/2){const z=Math.max(1,Math.min(10,zoom*f)),ratio=z/zoom;dx=(dx-(x-host.clientWidth/2))*ratio+x-host.clientWidth/2;dy=(dy-(y-host.clientHeight/2))*ratio+y-host.clientHeight/2;zoom=z;redraw();}
 function state(){const a=[...points.values()];if(!a.length)return null;return a.length===1?{x:a[0][0],y:a[0][1],d:0}:{x:(a[0][0]+a[1][0])/2,y:(a[0][1]+a[1][1])/2,d:Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1])};}
 host.addEventListener('pointerdown',e=>{if(points.size>=2)return;host.setPointerCapture(e.pointerId);points.set(e.pointerId,[e.clientX,e.clientY]);previous=state();});
 host.addEventListener('pointermove',e=>{if(!points.has(e.pointerId))return;points.set(e.pointerId,[e.clientX,e.clientY]);const s=state();if(previous){dx+=s.x-previous.x;dy+=s.y-previous.y;if(s.d&&previous.d){const b=host.getBoundingClientRect();change(s.d/previous.d,s.x-b.left,s.y-b.top);}redraw();}previous=s;});
 const up=e=>{points.delete(e.pointerId);previous=state();};host.addEventListener('pointerup',up);host.addEventListener('pointercancel',up);host.addEventListener('lostpointercapture',up);
 host.addEventListener('wheel',e=>{e.preventDefault();const b=host.getBoundingClientRect();change(Math.exp(-e.deltaY*.002),e.clientX-b.left,e.clientY-b.top);},{passive:false});
 return {reset,in:()=>change(1.4),out:()=>change(1/1.4)};
}
root.PogFloorplanView={render,gestures};
})(globalThis);
