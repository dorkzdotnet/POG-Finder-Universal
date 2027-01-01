/* Shared interactive picker; adapters provide locally stored PDFs and rows. */
(function(root){
'use strict';
const C=PogPlacement,colors=['#4be0ff','#ff73d0','#ffe16a','#73f7a4','#a994ff','#ff915f'];
async function raster(doc,pageNo,crop,canvas){
 const page=await doc.getPage(pageNo),r=C.rect(crop),scale=Math.min(3,2200/Math.max(r[2]-r[0],r[3]-r[1]));
 canvas.width=Math.ceil((r[2]-r[0])*scale);canvas.height=Math.ceil((r[3]-r[1])*scale);
 const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 try{await page.render({canvas,canvasContext:ctx,viewport:page.getViewport({scale}),transform:[1,0,0,1,-r[0]*scale,-r[1]*scale],background:'#fff'}).promise;}finally{page.cleanup()}
 return {r,scale};
}
function mount(node,a){
 node.replaceChildren();const div=document.createElement('div');div.className='pl-picker';node.append(div);
 // All external strings are assigned via textContent, never interpolated into HTML.
 div.innerHTML='<div class="pl-head"><div class="pl-title"></div><button class="pl-cancel" type="button" aria-label="Cancel placement">×</button></div><div class="pl-readout" role="status"></div><input class="pl-sku" aria-label="Optional product SKU" inputmode="numeric" placeholder="New product SKU (optional)" maxlength="7" style="flex:none"><div class="pl-shelf"><input inputmode="numeric" placeholder="Existing shelf UPC / SKU" aria-label="Existing shelf UPC or SKU"><button type="button">Find</button></div><select class="pl-options" aria-label="Choose exact planogram" hidden></select><div class="pl-view"><canvas></canvas></div><div class="pl-tools"><button type="button">−</button><button type="button">Fit</button><button type="button">+</button><button type="button" class="pl-flip" aria-pressed="false">Flip</button></div><div class="pl-actions"><button class="pl-back" type="button">Back</button><button class="pl-confirm" type="button" disabled>Confirm segment</button></div>';
 const $=s=>div.querySelector(s),canvas=$('canvas'),host=$('.pl-view'),base=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false}),title=$('.pl-title'),status=$('.pl-readout'),confirm=$('.pl-confirm'),back=$('.pl-back'),options=$('.pl-options'),flip=$('.pl-flip'),sku=$('.pl-sku'),shelf=$('.pl-shelf'),shelfInput=shelf.querySelector('input');
 let stage='map',target=null,selected=null,items=[],mapTargets=[],mapping=null,disposed=false,working=false,seq=0,flipped=!!a.flipped,down=null;
 const say=s=>status.textContent=s;
 const guards=()=>!disposed&&!working;
 function toggleFlipUI(){flip.hidden=stage!=='map';flip.setAttribute('aria-pressed',String(stage==='map'&&flipped))}
 // Same pan and zoom implementation as normal floorplan. On map/segment changes,
 // replace the host/canvas transform state by resetting and toggling orientation.
 const g=PogFloorplanView.gestures(host,canvas,flipped);
 function point(b){const r=C.rect(b);return [(r[0]-mapping.r[0])*mapping.scale,(r[1]-mapping.r[1])*mapping.scale,(r[2]-mapping.r[0])*mapping.scale,(r[3]-mapping.r[1])*mapping.scale]}
 function paint(){
  if(!mapping||!base.width)return;ctx.drawImage(base,0,0);
  if(stage==='map'){
   mapTargets.forEach((t,i)=>{const b=point(t.r),col=colors[i%colors.length];ctx.fillStyle=col+(t===target?'70':'28');ctx.fillRect(b[0],b[1],b[2]-b[0],b[3]-b[1]);ctx.strokeStyle=t===target?'#fff':col;ctx.lineWidth=t===target?5:2;ctx.strokeRect(b[0],b[1],b[2]-b[0],b[3]-b[1]);if(t===target){ctx.strokeStyle='#2ce6ce';ctx.lineWidth=2;ctx.strokeRect(b[0]-1,b[1]-1,b[2]-b[0]+2,b[3]-b[1]+2)}});
  }else for(const h of items)for(const mark of h.marks||[]){const b=point(mark),x=(b[0]+b[2])/2,y=(b[1]+b[3])/2,chosen=selected===h,r=Math.max(7,Math.hypot(b[2]-b[0],b[3]-b[1])*.55);ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.strokeStyle=chosen?'#2ce6ce':'#2f94c090';ctx.lineWidth=chosen?4:1;if(chosen){ctx.fillStyle='#2ce6ce44';ctx.fill();ctx.shadowColor='#2ce6ce';ctx.shadowBlur=16;}ctx.stroke();ctx.shadowBlur=0;}
 }
 function selectTarget(t){
  target=t;selected=null;confirm.disabled=!t;options.replaceChildren();
  if(t){for(const [i,d] of t.options.entries()){const o=document.createElement('option');o.value=String(i);o.textContent=d.code+' · '+d.segment+' · '+d.kind+(d.month?' · '+d.month:'');options.append(o)}}
  options.hidden=!(t&&t.options.length>1);
  say(t?'Aisle '+(t.aisle??'unverified')+' · '+t.code+' · '+t.options[0].segment+(t.estimated?' (estimated)':'')+(t.options.length>1?' · Choose the exact planogram.':''):'Zoom in and tap a colored POG segment.');paint();
 }
 function selectAnchor(h){selected=h;confirm.disabled=!h;say(h?'Location '+h.location+' · Shared with '+h.name+' (SKU '+h.sku+')':'Tap the numbered location on the segment.');paint()}
 function hit(e){
  if(!mapping||working)return;const r=canvas.getBoundingClientRect();let x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  if(stage==='map'&&flipped){x=1-x;y=1-y;}x=mapping.r[0]+x*canvas.width/mapping.scale;y=mapping.r[1]+y*canvas.height/mapping.scale;
  if(stage==='map'){const found=mapTargets.filter(t=>x>=t.r[0]&&x<=t.r[2]&&y>=t.r[1]&&y<=t.r[3]).sort((a,b)=>(a.r[2]-a.r[0])*(a.r[3]-a.r[1])-(b.r[2]-b.r[0])*(b.r[3]-b.r[1]));if(found.length)selectTarget(found[0]);}
  else{let best=null,dist=Infinity;for(const h of items)for(const b of h.marks){const z=C.rect(b),dx=x-(z[0]+z[2])/2,dy=y-(z[1]+z[3])/2,d=Math.hypot(dx,dy),tol=Math.max(12,24*canvas.width/r.width/mapping.scale);if(d<dist&&d<tol){best=h;dist=d}}if(best)selectAnchor(best)}
 }
 // Observe taps without intercepting the pan/pinch gestures; a drag/pinch is not a selection.
 host.addEventListener('pointerdown',e=>{if(down){down.cancel=true;return}down={id:e.pointerId,x:e.clientX,y:e.clientY,cancel:false}});
 host.addEventListener('pointermove',e=>{if(down&&down.id===e.pointerId&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>8)down.cancel=true});
 host.addEventListener('pointercancel',()=>down=null);
 host.addEventListener('pointerup',e=>{if(down?.id===e.pointerId){if(!down.cancel)hit(e);down=null}});
 let renderedFlip=flipped;
 function orientation(on){if(renderedFlip!==on){g.flip();renderedFlip=on}toggleFlipUI()}
 async function image(docPromise,p,crop,token){let doc;try{doc=await docPromise;const temp=document.createElement('canvas'),m=await raster(doc,p,crop,temp);if(disposed||token!==seq)return false;base.width=temp.width;base.height=temp.height;base.getContext('2d',{alpha:false}).drawImage(temp,0,0);canvas.width=base.width;canvas.height=base.height;mapping=m;g.reset();paint();return true}finally{if(doc)await doc.destroy()}}
 async function showMap(){
  stage='map';working=true;const token=++seq;title.textContent='Choose floorplan segment';back.disabled=true;confirm.textContent='Confirm segment';confirm.disabled=true;options.hidden=true;shelf.hidden=false;sku.hidden=false;target=null;selected=null;orientation(flipped);mapTargets=C.targets(a.index,a.descriptors);
  say('Opening floorplan…');try{if(await image(a.mapDoc(),1,a.index.crop,token)){selectTarget(null);if(!mapTargets.length)say('No mapped segments available. Find a known shelf label instead.')}}catch(e){if(!disposed&&seq===token)say('Unable to display map. Find a known shelf label instead.')}finally{if(seq===token)working=false}
 }
 async function showSegment(d,preset=null){
  if(!d)return;stage='segment';working=true;const token=++seq;title.textContent=d.code+' · Segment '+d.segment;back.disabled=false;confirm.textContent='Confirm location';confirm.disabled=true;options.hidden=true;shelf.hidden=true;sku.hidden=false;selected=null;orientation(false);say('Opening planogram…');
  try{items=await a.anchors(d);if(await image(a.segmentDoc(d),d.page,d.crop,token)){selectAnchor(preset?items.find(h=>C.rowKey(h)===C.rowKey(preset))||null:null);if(!items.length)say('No selectable diagram locations in this segment. Go back and choose another.')}}catch(e){if(!disposed&&seq===token)say('Unable to display this segment. Go back and try another.')}finally{if(seq===token)working=false}
 }
 async function findShelf(){if(!guards())return;const raw=shelfInput.value.trim();if(!raw){say('Enter or scan an existing shelf UPC or SKU.');return}working=true;try{const hs=await a.findShelf(raw);if(disposed)return;if(!hs.length){say('No indexed diagram location for that shelf label.');return}if(hs.length===1){await showSegment(hs[0],hs[0]);return}
  // Never automatically choose between multiple home locations.
  options.replaceChildren();for(const [i,h] of hs.entries()){const o=document.createElement('option');o.value=String(i);o.textContent=h.code+' · '+h.segment+' · Location '+h.location+' · '+h.kind;options.append(o)}options.hidden=false;
  target={options:hs,shortcut:true};confirm.disabled=false;say('Multiple homes found. Select the matching location, then confirm segment.');
 }catch(e){say(e.message||'Shelf search failed.')}finally{working=false}}
 const [minus,fit,plus]=div.querySelectorAll('.pl-tools button');minus.onclick=g.out;fit.onclick=g.reset;plus.onclick=g.in;
 flip.onclick=()=>{if(stage!=='map'||working)return;flipped=g.flip();renderedFlip=flipped;toggleFlipUI();a.onFlip?.(flipped)};
 shelf.querySelector('button').onclick=findShelf;
 if(a.scanShelf){const cam=document.createElement('button');cam.type='button';cam.textContent='Camera';cam.onclick=()=>a.scanShelf(raw=>{if(disposed)return;shelfInput.value=raw;void findShelf()});shelf.append(cam)}
shelfInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();findShelf()}});
 back.onclick=()=>{if(!working)void showMap()};$('.pl-cancel').onclick=()=>{disposed=true;++seq;a.close()};
 confirm.onclick=async()=>{if(!guards())return;if(stage==='map'){const d=target?.options[+options.value||0];if(d)void showSegment(d,target.shortcut?d:null);return}
  if(!selected)return;let payload;try{payload=C.request(a.raw,sku.value,selected,a.index)}catch(e){say(e.message);return}
  working=true;confirm.disabled=true;back.disabled=true;say('Submitting request…');try{const msg=await a.submit(payload);if(disposed)return;disposed=true;++seq;a.done(msg)}catch(e){say(e.message||'Could not send. Check your connection and retry.');confirm.disabled=false;back.disabled=false}finally{working=false}
 };
 const ro=new ResizeObserver(()=>{if(!disposed)g.reset()});ro.observe(host);
 const dispose=()=>{disposed=true;++seq;ro.disconnect()};sku.value=a.sku||'';void showMap();return {dispose};
}
root.PogPlacementPicker={mount,raster};
})(globalThis);
