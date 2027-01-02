/* Shared interactive picker; adapters provide locally stored PDFs and rows. */
(function(root){
'use strict';
const C=PogPlacement,colors=['#4be0ff','#ff73d0','#ffe16a','#73f7a4','#a994ff','#ff915f'];
async function raster(doc,pageNo,crop,canvas,readStacks=false){
 const page=await doc.getPage(pageNo),r=C.rect(crop),scale=Math.min(3,2200/Math.max(r[2]-r[0],r[3]-r[1]));
 canvas.width=Math.ceil((r[2]-r[0])*scale);canvas.height=Math.ceil((r[3]-r[1])*scale);
 const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 let stacks=[];try{if(readStacks)try{stacks=C.stackedGlyphs(await page.getTextContent(),page.getViewport({scale:1}),crop)}catch{}await page.render({canvas,canvasContext:ctx,viewport:page.getViewport({scale}),transform:[1,0,0,1,-r[0]*scale,-r[1]*scale],background:'#fff'}).promise;}finally{page.cleanup()}
 return {r,scale,stacks};
}
// Exact raster digests ensure that rows are overlaid only on a genuinely
// identical diagram, not merely one with the same segment number.
async function fingerprint(canvas){
 if(!root.crypto?.subtle)return null;
 try{const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data,digest=await root.crypto.subtle.digest('SHA-256',data);return canvas.width+'x'+canvas.height+':'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')}catch{return null}
}
function nearestAnchor(items,x,y,tolerance){
 const all=[];
 for(const h of items)for(const mark of h.marks||[]){
  const z=C.rect(mark),dx=Math.max(z[0]-x,0,x-z[2]),dy=Math.max(z[1]-y,0,y-z[3]),edge=Math.hypot(dx,dy),center=Math.hypot(x-(z[0]+z[2])/2,y-(z[1]+z[3])/2);
  if(edge<=tolerance)all.push({h,mark,edge,center});
 }
 // Inside the printed number beats any nearby label, particularly for stacked digits.
 all.sort((a,b)=>a.edge-b.edge||a.center-b.center);
 return all[0]||null;
}
function spotlight(ctx,base,b,ms){
  const x=(b[0]+b[2])/2,y=(b[1]+b[3])/2,r=Math.max(9,Math.hypot(b[2]-b[0],b[3]-b[1])*.59),hue=(ms/28)%360,angle=ms/420;
  // Restore the original brightness inside the selected slot, with a soft neon spill.
  ctx.save();ctx.beginPath();ctx.arc(x,y,r*.98,0,Math.PI*2);ctx.clip();ctx.drawImage(base,0,0);ctx.restore();
  const glow=ctx.createRadialGradient(x,y,r*.18,x,y,r*2.4);glow.addColorStop(0,'hsla('+hue+',100%,63%,0.24)');glow.addColorStop(.45,'hsla('+hue+',100%,57%,0.23)');glow.addColorStop(1,'hsla('+hue+',100%,52%,0)');ctx.fillStyle=glow;ctx.fillRect(x-r*2.4,y-r*2.4,r*4.8,r*4.8);
  ctx.save();ctx.lineCap='round';ctx.shadowColor='hsl('+hue+',100%,60%)';ctx.shadowBlur=Math.max(8,r*.5);ctx.strokeStyle='hsl('+hue+',100%,66%)';ctx.lineWidth=Math.max(2.2,r*.095);ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.stroke();
  ctx.shadowBlur=0;ctx.strokeStyle='rgba(255,255,255,.92)';ctx.lineWidth=Math.max(1.2,r*.035);ctx.beginPath();ctx.arc(x,y,r,angle,angle+1.3);ctx.arc(x,y,r,angle+Math.PI,angle+Math.PI+1.3);ctx.stroke();
  ctx.lineWidth=Math.max(1.4,r*.055);ctx.strokeStyle='hsl('+((hue+60)%360)+',100%,77%)';ctx.beginPath();ctx.arc(x,y,r*1.18,-angle,-angle+.95);ctx.arc(x,y,r*1.18,-angle+Math.PI,-angle+Math.PI+.95);ctx.stroke();ctx.restore();
 }
function mount(node,a){
 node.replaceChildren();const div=document.createElement('div');div.className='pl-picker';node.append(div);
 // All external strings are assigned via textContent, never interpolated into HTML.
 div.innerHTML='<div class="pl-head"><div class="pl-title"></div><button class="pl-cancel" type="button" aria-label="Cancel placement">×</button></div><div class="pl-readout" role="status"></div><input class="pl-sku" aria-label="Optional product SKU" inputmode="numeric" placeholder="New product SKU (optional)" maxlength="7" style="flex:none"><div class="pl-shelf"><input inputmode="numeric" placeholder="Existing shelf UPC / SKU" aria-label="Existing shelf UPC or SKU"><button type="button">Find</button></div><select class="pl-options" aria-label="Choose exact planogram" hidden></select><select class="pl-location" aria-label="Choose location number" hidden></select><div class="pl-view"><canvas></canvas></div><div class="pl-tools"><button type="button">−</button><button type="button">Fit</button><button type="button">+</button><button type="button" class="pl-flip" aria-pressed="false">Flip</button></div><div class="pl-actions"><button class="pl-back" type="button">Back</button><button class="pl-confirm" type="button" disabled>Confirm segment</button></div>';
 const $=s=>div.querySelector(s),canvas=$('canvas'),host=$('.pl-view'),base=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false}),title=$('.pl-title'),status=$('.pl-readout'),confirm=$('.pl-confirm'),back=$('.pl-back'),options=$('.pl-options'),locSelect=$('.pl-location'),flip=$('.pl-flip'),sku=$('.pl-sku'),shelf=$('.pl-shelf'),shelfInput=shelf.querySelector('input');
 let stage='map',target=null,selected=null,selectedMark=null,items=[],mapTargets=[],mapping=null,variants=[],currentVariant=0,disposed=false,working=false,seq=0,flipped=!!a.flipped,down=null,frame=0,lastFrame=0;
 const say=s=>status.textContent=s;
 const guards=()=>!disposed&&!working;
 function toggleFlipUI(){flip.hidden=stage!=='map';flip.setAttribute('aria-pressed',String(stage==='map'&&flipped))}
 const g=PogFloorplanView.gestures(host,canvas,flipped);
 function point(b){const r=C.rect(b);return [(r[0]-mapping.r[0])*mapping.scale,(r[1]-mapping.r[1])*mapping.scale,(r[2]-mapping.r[0])*mapping.scale,(r[3]-mapping.r[1])*mapping.scale]}
 function stopMotion(){if(frame)cancelAnimationFrame(frame);frame=0}
 function paint(ms=performance.now()){
  if(!mapping||!base.width||disposed)return;ctx.drawImage(base,0,0);
  if(stage==='map'){
   // Leave the entire floorplan readable but dimmed, just like a product location.
   // The alternating outlines identify tappable segments without competing with the selection.
   ctx.fillStyle='rgba(8,11,22,.52)';ctx.fillRect(0,0,canvas.width,canvas.height);
   const outline=Math.max(1.8,Math.min(3,canvas.width*.0014));
   mapTargets.forEach((t,i)=>{if(t===target)return;const b=point(t.r),col=colors[i%colors.length];ctx.fillStyle=col+'18';ctx.fillRect(b[0],b[1],b[2]-b[0],b[3]-b[1]);ctx.strokeStyle=col+'d0';ctx.lineWidth=outline;ctx.strokeRect(b[0],b[1],b[2]-b[0],b[3]-b[1])});
   if(target&&!target.shortcut){
    // Paint the selected rectangle last, so adjacent segment outlines cannot
    // obscure its white-hot neon core. Keep the actual map geometry undistorted.
    const b=point(target.r),x=b[0],y=b[1],w=b[2]-x,h=b[3]-y,col=colors[mapTargets.indexOf(target)%colors.length]||colors[0];
    const width=Math.max(2.8,Math.min(6,canvas.width*.0025)),blur=Math.max(8,Math.min(32,Math.min(w,h)*.65));
    ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.drawImage(base,0,0);ctx.fillStyle=col+'36';ctx.fillRect(x,y,w,h);ctx.restore();
    ctx.save();ctx.shadowColor=col;ctx.shadowBlur=blur;ctx.strokeStyle=col;ctx.lineWidth=width*2.3;ctx.strokeRect(x,y,w,h);
    ctx.shadowBlur=blur*.55;ctx.lineWidth=width*1.6;ctx.strokeRect(x,y,w,h);
    ctx.shadowBlur=0;ctx.lineWidth=width;ctx.strokeRect(x,y,w,h);ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(1,width*.32);ctx.strokeRect(x,y,w,h);ctx.restore();
   }
  }else{
   ctx.fillStyle='rgba(8,11,22,.21)';ctx.fillRect(0,0,canvas.width,canvas.height);if(selectedMark)spotlight(ctx,base,point(selectedMark),ms);
  }
 }
 function animate(ms){frame=0;if(disposed||stage!=='segment'||!selectedMark)return;if(ms-lastFrame>=30){lastFrame=ms;paint(ms)}frame=requestAnimationFrame(animate)}
 function startMotion(){stopMotion();paint();if(selectedMark&&stage==='segment'&&!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches)frame=requestAnimationFrame(animate)}
 function selectTarget(t){
  target=t;selected=null;selectedMark=null;confirm.disabled=!t;options.replaceChildren();
  if(t){for(const [i,d] of t.options.entries()){const o=document.createElement('option');o.value=String(i);o.textContent=d.code+' · '+d.segment+' · '+d.kind+(d.month?' · '+d.month:'')+(t.options.length>1?' · PDF p. '+d.page:'');options.append(o)}}
  options.hidden=!(t&&t.options.length>1);
  say(t?'Aisle '+(t.aisle??'unverified')+' · '+t.code+' · '+t.options[0].segment+(t.estimated?' (estimated)':'')+(t.options.length>1?' · Choose the exact planogram.':''):'Zoom in and tap a colored POG segment.');paint();
 }
 function updateLocationMenu(){
  items.sort((a,b)=>String(a.location).localeCompare(String(b.location),undefined,{numeric:true})||String(a.sku).localeCompare(String(b.sku)));
  locSelect.replaceChildren(new Option('Or choose location number…',''));
  for(const [i,h] of items.entries())locSelect.append(new Option('Location '+h.location+' · '+h.name,String(i)));
  locSelect.hidden=!items.length;locSelect.value='';
 }
 function selectAnchor(h,mark=null){
  selected=h;selectedMark=h?(mark||h.marks[0]):null;confirm.disabled=!h;locSelect.value=h?String(items.indexOf(h)):'';
  say(h?'Location '+h.location+' · Shared with '+h.name+' (SKU '+h.sku+')':'Tap the numbered location on the segment.');
  startMotion();
 }
 function hit(e){
  if(!mapping||working)return;const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;
  let x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;if(x<0||x>1||y<0||y>1)return;
  if(stage==='map'&&flipped){x=1-x;y=1-y;}x=mapping.r[0]+x*canvas.width/mapping.scale;y=mapping.r[1]+y*canvas.height/mapping.scale;
  if(stage==='map'){const found=mapTargets.filter(t=>x>=t.r[0]&&x<=t.r[2]&&y>=t.r[1]&&y<=t.r[3]).sort((a,b)=>(a.r[2]-a.r[0])*(a.r[3]-a.r[1])-(b.r[2]-b.r[0])*(b.r[3]-b.r[1]));if(found.length)selectTarget(found[0]);}
  else{const best=nearestAnchor(items,x,y,Math.min(12,18*canvas.width/r.width/mapping.scale));if(best)selectAnchor(best.h,best.mark);else say('No indexed location at that point. Tap the number, zoom in, or choose a location from the list.')}
 }
 // Observe taps without intercepting pan/pinch. A second finger cancels selection.
 host.addEventListener('pointerdown',e=>{if(down){down.cancel=true;return}down={id:e.pointerId,x:e.clientX,y:e.clientY,cancel:false}});
 host.addEventListener('pointermove',e=>{if(down&&down.id===e.pointerId&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>10)down.cancel=true});
 host.addEventListener('pointercancel',e=>{if(down?.id===e.pointerId)down=null;else if(down)down.cancel=true});
 host.addEventListener('lostpointercapture',e=>{if(down?.id===e.pointerId)down=null});
 host.addEventListener('pointerup',e=>{if(down?.id===e.pointerId){if(!down.cancel)hit(e);down=null}});
 let renderedFlip=flipped;
 function orientation(on){if(renderedFlip!==on){g.flip();renderedFlip=on}toggleFlipUI()}
 function setImage(temp,m){base.width=temp.width;base.height=temp.height;base.getContext('2d',{alpha:false}).drawImage(temp,0,0);canvas.width=base.width;canvas.height=base.height;mapping=m;g.reset();paint()}
 async function image(docPromise,p,crop,token){let doc;const temp=document.createElement('canvas');try{doc=await docPromise;const m=await raster(doc,p,crop,temp);if(disposed||token!==seq)return false;setImage(temp,m);return true}finally{temp.width=temp.height=1;if(doc)await doc.destroy()}}
 async function showMap(){
  stopMotion();stage='map';working=true;const token=++seq;title.textContent='Choose floorplan segment';back.disabled=true;confirm.textContent='Confirm segment';confirm.disabled=true;options.hidden=true;locSelect.hidden=true;shelf.hidden=false;sku.hidden=false;target=null;selected=null;selectedMark=null;orientation(flipped);mapTargets=C.targets(a.index,a.descriptors);
  say('Opening floorplan…');try{if(await image(a.mapDoc(),1,a.index.crop,token)){selectTarget(null);if(!mapTargets.length)say('No mapped segments available. Find a known shelf label instead.')}}catch(e){if(!disposed&&seq===token)say('Unable to display map. Find a known shelf label instead.')}finally{if(seq===token)working=false}
 }
 function variantLabel(v,i){const nums=v.items.map(h=>Number(h.location)).filter(Number.isFinite);return 'Diagram '+(i+1)+' · PDF p. '+v.d.page+(nums.length?' · Locations '+Math.min(...nums)+'–'+Math.max(...nums):'')}
 async function selectVariant(i){
  if(!guards()||stage!=='segment'||i===currentVariant||!variants[i])return;
  stopMotion();selected=null;selectedMark=null;confirm.disabled=true;working=true;options.disabled=true;locSelect.disabled=true;const token=++seq,v=variants[i];say('Opening diagram…');
  try{if(await image(a.segmentDoc(v.d),v.d.page,v.d.crop,token)){currentVariant=i;items=v.items;updateLocationMenu();selectAnchor(null)}}catch(e){options.value=String(currentVariant);say('Unable to display that diagram. Choose another.')}finally{if(seq===token){working=false;options.disabled=false;locSelect.disabled=false}}
 }
 async function showSegment(d,preset=null){
  if(!d)return;stopMotion();stage='segment';working=true;const token=++seq;title.textContent=d.code+' · Segment '+d.segment;back.disabled=false;confirm.textContent='Confirm location';confirm.disabled=true;options.hidden=true;locSelect.hidden=true;shelf.hidden=true;sku.hidden=false;selected=null;selectedMark=null;items=[];variants=[];currentVariant=0;orientation(false);say('Opening planogram…');
  // Same segment can show the complete diagram on several pages, while each
  // page lists a different subset of products. Merge only raster-identical
  // diagrams; retain original page/row on every anchor for safe lookup.
  let doc;const temp=document.createElement('canvas');
  try{
   const pages=C.segmentPages(a.descriptors,d);doc=await a.segmentDoc(d);
   for(const [i,p] of pages.entries()){
    if(disposed||seq!==token)return;say('Reading segment locations… '+(i+1)+' / '+pages.length);
    const rows=await a.anchors(p);if(!rows.length)continue;
    const m=await raster(doc,p.page,p.crop,temp,true),sig=await fingerprint(temp);
    if(disposed||seq!==token)return;
    const v=sig?variants.find(v=>v.sig===sig):null;
    if(v)v.items.push(...rows);else{variants.push({d:p,sig,items:[...rows],stacks:m.stacks});if(variants.length===1)setImage(temp,m)}
   }
   if(!variants.length){say('No selectable diagram locations in this segment. Go back and choose another.');return}
   for(const v of variants)v.items=C.uniqueAnchors(C.completeLocationAnchors(C.restoreStackedLocations(v.items,v.stacks)));
   options.replaceChildren();for(const [i,v] of variants.entries())options.append(new Option(variantLabel(v,i),String(i)));options.hidden=variants.length<2;options.value='0';
   if(preset){const i=variants.findIndex(v=>v.items.some(h=>C.rowKey(h)===C.rowKey(preset)));if(i>0){const v=variants[i],m=await raster(doc,v.d.page,v.d.crop,temp);if(disposed||seq!==token)return;setImage(temp,m);currentVariant=i;options.value=String(i)}}
   items=variants[currentVariant].items;updateLocationMenu();selectAnchor(preset?items.find(h=>C.rowKey(h)===C.rowKey(preset))||items.find(h=>h.sku===preset.sku&&h.upc===preset.upc&&h.location===preset.location)||null:null);
  }catch(e){if(!disposed&&seq===token)say('Unable to load all segment locations. Go back and try another.')}finally{temp.width=temp.height=1;if(doc)try{await doc.destroy()}catch{}if(seq===token)working=false}
 }
 async function findShelf(){if(!guards())return;const raw=shelfInput.value.trim();if(!raw){say('Enter or scan an existing shelf UPC or SKU.');return}working=true;try{const hs=await a.findShelf(raw);if(disposed)return;if(!hs.length){say('No indexed diagram location for that shelf label.');return}if(hs.length===1){await showSegment(hs[0],hs[0]);return}
  options.replaceChildren();for(const [i,h] of hs.entries()){const o=document.createElement('option');o.value=String(i);o.textContent=h.code+' · '+h.segment+' · Location '+h.location+' · '+h.kind;options.append(o)}options.hidden=false;
  target={options:hs,shortcut:true};confirm.disabled=false;say('Multiple homes found. Select the matching location, then confirm segment.');
 }catch(e){say(e.message||'Shelf search failed.')}finally{working=false}}
 const [minus,fit,plus]=div.querySelectorAll('.pl-tools button');minus.onclick=g.out;fit.onclick=g.reset;plus.onclick=g.in;
 flip.onclick=()=>{if(stage!=='map'||working)return;flipped=g.flip();renderedFlip=flipped;toggleFlipUI();a.onFlip?.(flipped)};
 options.onchange=()=>{if(stage==='segment')void selectVariant(Number(options.value))};
 locSelect.onchange=()=>{if(guards()&&stage==='segment')selectAnchor(locSelect.value===''?null:items[Number(locSelect.value)]||null)};
 shelf.querySelector('button').onclick=findShelf;
 if(a.scanShelf){const cam=document.createElement('button');cam.type='button';cam.textContent='Camera';cam.onclick=()=>a.scanShelf(raw=>{if(disposed)return;shelfInput.value=raw;void findShelf()});shelf.append(cam)}
 shelfInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();findShelf()}});
 back.onclick=()=>{if(!working)void showMap()};$('.pl-cancel').onclick=()=>{dispose();a.close()};
 confirm.onclick=async()=>{if(!guards())return;if(stage==='map'){const d=target?.options[+options.value||0];if(d)void showSegment(d,target.shortcut?d:null);return}
  if(!selected)return;let payload;try{payload=C.request(a.raw,sku.value,selected,a.index)}catch(e){say(e.message);return}
  working=true;confirm.disabled=true;back.disabled=true;say('Submitting request…');try{const msg=await a.submit(payload);if(disposed)return;dispose();a.done(msg)}catch(e){say(e.message||'Could not send. Check your connection and retry.');confirm.disabled=false;back.disabled=false}finally{working=false}
 };
 const ro=new ResizeObserver(()=>{if(!disposed)g.reset()});ro.observe(host);
 const dispose=()=>{disposed=true;++seq;stopMotion();ro.disconnect()};sku.value=a.sku||'';void showMap();return {dispose};
}
root.PogPlacementPicker={mount,raster,fingerprint,nearestAnchor,spotlight};
})(globalThis);
