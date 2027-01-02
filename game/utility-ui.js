/* Shared native/Web utility. All POG and floorplan imagery remains device-local. */
(function(root){
'use strict';
const U=PogUtility,C=PogPlacement;
const make=(tag,cls='',str='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(str)n.textContent=str;return n};
const btn=(label,fn,cls='')=>{const b=make('button',cls,label);b.type='button';b.onclick=fn;return b};
function mount(node,a){
 node.replaceChildren();const shell=make('div','ut'),head=make('div','ut-head'),title=make('h2'),close=btn('×',()=>{dispose();a.close()});close.setAttribute('aria-label','Close utility');head.append(title,close);const body=make('div','ut-grow'),note=make('div','ut-note');body.style.cssText='display:flex;flex-direction:column;min-height:0;gap:8px';shell.append(head,note,body);node.append(shell);
 const groups=U.storeCatalog(U.catalog(a.descriptors),a.index),allTargets=U.geometry(groups,a.index);
 const store=a.index?.storeId==='1518',records=new Map();
 let completed=new Set(store?a.completed||[]:[]),completionEpoch=0,completionBusy=false;
 function publishCompleted(keys){completed=new Set(keys);a.onCompletion?.([...completed])}
 async function refreshCompletion(){if(!store||disposed||completionBusy||document.hidden)return;const epoch=completionEpoch;completionBusy=true;try{const next=await U.completedKeys(a.api);if(!disposed&&epoch===completionEpoch)publishCompleted(next)}catch{}finally{completionBusy=false}}
 let mode='months',month='',filter='all',sort='due',disposed=false,syncing=false,loaded=false,message='',renderId=0,timer=0,editing=false,viewCleanup=()=>{},redrawMap=null,mapReturn='home',flipped=!!a.flipped,selection=null,selectionOptions=[],showFull=false;
 const status=s=>note.textContent=s;
 function cleanup(){viewCleanup();viewCleanup=()=>{};redrawMap=null;++renderId}
 function dispose(){if(disposed)return;disposed=true;cleanup();clearInterval(timer);root.removeEventListener('online',onOnline);document.removeEventListener('visibilitychange',onVisible)}
 function onOnline(){void refreshCompletion();if(month)void refresh()}
 function onVisible(){if(!document.hidden){void refreshCompletion();if(month)void refresh()}}
 root.addEventListener('online',onOnline);document.addEventListener('visibilitychange',onVisible);
 function screen(name,heading){cleanup();shell.classList.remove('ut-expanded');mode=name;title.textContent=heading;body.replaceChildren();status('');}
 const monthGroups=()=>U.monthly(groups,month);
 const chosenGroups=()=>monthGroups().filter(g=>filter==='all'||(filter==='completed')===(U.status(records.get(g.key))==='completed'));
 function record(g){return records.get(g.key)||U.defaultRow}
 function showMonths(){
  month='';loaded=false;records.clear();screen('months','Recent & upcoming POGs');
  if(!groups.some(g=>g.kind==='inline')){status('Import the inline PDF to browse dated POGs.');return}
  status('Inline planograms only');
  for(const [i,k] of U.monthChoices().entries()){const count=U.monthly(groups,k).length,b=btn((i?'Upcoming month':'Current month')+' · '+U.monthLabel(k)+' · '+count+' POG'+(count===1?'':'s'),()=>{month=k;filter='all';sort='due';records.clear();loaded=false;message='Loading shared schedule…';showList();void refresh()},'ut-month');body.append(b)}
 }
 async function refresh(){
  if(syncing||!month||disposed||!store||document.hidden)return;
  const key=month;syncing=true;try{
   const next=await U.list(key,a.api);if(disposed||month!==key)return;
   const signature=JSON.stringify([...next]),old=JSON.stringify([...records]);records.clear();for(const [k,r] of next)records.set(k,r);
   const changed=signature!==old||!loaded;loaded=true;message='Shared schedule · Updated '+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
   if(!editing){if(mode==='list'&&changed)renderList();else if(mode==='map'&&redrawMap)redrawMap();if(mode==='list')status(message)}
  }catch(e){if(month===key&&!disposed){loaded=false;message='Shared schedule unavailable. Reconnect to edit.';if(!editing&&mode==='list')renderList();if(mode==='list')status(message)}}
  finally{syncing=false;if(!disposed&&month&&month!==key)void refresh()}
 }
 function popup(heading,paragraph,fields,action,onSave,warning=false){
  if(editing)return;editing=true;const overlay=make('div','ut-overlay'),dialog=make('div','ut-dialog');dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
  const h=make('h2','',heading);if(!warning)h.style.color='#78e8d5';const p=make('p','',paragraph),response=make('small');response.setAttribute('role','status');dialog.append(h,p,...fields,response);
  const row=make('div','ut-tools'),cancel=btn('Cancel',hide),confirm=btn(action,async()=>{confirm.disabled=cancel.disabled=true;response.textContent='Saving…';try{await onSave();hide();message='Saved for everyone.';if(mode==='list')renderList();else redrawMap?.();void refresh()}catch(e){response.textContent=e.message||'Could not save. Retry.';confirm.disabled=cancel.disabled=false;void refresh()}},warning?'ut-warn':'ut-primary');
  function hide(){overlay.remove();editing=false;if(mode==='list')renderList();else redrawMap?.()}
  row.append(cancel,confirm);dialog.append(row);overlay.append(dialog);shell.append(overlay);confirm.focus();
 }
 function dueEdit(g){
  const old={...record(g)},input=make('input');input.type='date';input.min='2000-01-01';input.max='2100-12-31';input.value=old.due_date||'';input.setAttribute('aria-label','New due date');
  const current=make('small','','Current due date: '+(old.due_date||'Not assigned')+' · Leave blank to clear.');
  popup('WARNING','This updates the due date for EVERYONE\nOnly confirm if you are sure!',[make('strong','',g.code+' · '+g.name),current,input],'Confirm',async()=>{
   if(input.value&&!input.validity.valid)throw Error('Choose a valid date.');if(input.value===(old.due_date||''))return;
   const r=await U.save(g,'due',input.value,old,a.api);records.set(g.key,r)
  },true)
 }
 function complete(g){
  const old={...record(g)},sel=make('select');sel.setAttribute('aria-label','Completion status');for(const k of ['not_started','in_progress','completed'])sel.append(new Option(U.statusText(k),k));sel.value=old.status==='completed'?'completed':'completed';
  const name=make('input');name.maxLength=48;name.placeholder='Your first name or initials';name.autocomplete='given-name';name.setAttribute('aria-label','Completed by');
  try{name.value=old.completed_by||localStorage.getItem('pog.utility.display-name')||''}catch{}
  const label=make('small','','Completion name is self-reported and visible to everyone using the app.');sel.onchange=()=>{name.hidden=label.hidden=sel.value!=='completed'};
  popup('Update POG status',g.code+' · '+g.name+'\nThis status is shared with everyone.',[sel,name,label],'Confirm',async()=>{
   const display=name.value.trim();if(sel.value==='completed'&&!display)throw Error('Enter your first name or initials.');
   if(display.length>48||/[\x00-\x1f\x7f]/.test(display))throw Error('Enter a valid display name.');
   const r=await U.save(g,'status',{status:sel.value,name:display},old,a.api);records.set(g.key,r);completionEpoch++;if(r.status==='completed')completed.add(g.key);else completed.delete(g.key);publishCompleted(completed);if(sel.value==='completed')try{localStorage.setItem('pog.utility.display-name',display)}catch{}
  })
 }
 function showList(){screen('list',U.monthLabel(month));renderList()}
 function renderList(){
  if(disposed||mode!=='list'||editing)return;const scroll=body.querySelector('.ut-list')?.scrollTop||0;body.replaceChildren();
  const all=monthGroups(),done=all.filter(g=>U.status(record(g))==='completed').length,ratio=all.length?Math.round(done*100/all.length):0;
  status(!store?'Store 1518 floorplan is required to edit the shared schedule.':message||'Loading shared schedule…');
  const line=make('div','ut-row');line.append(btn('‹ Months',showMonths),make('strong','ut-grow',done+' / '+all.length+' completed · '+ratio+'%'),btn('Refresh',()=>void refresh()));body.append(line);
  const progress=make('div','ut-progress'),fill=make('div');fill.style.width=ratio+'%';progress.append(fill);body.append(progress);
  const mapBtn=btn('View on floorplan',()=>{mapReturn='list';selection=null;showMap(true)},'ut-primary');mapBtn.disabled=!a.index||!a.mapDoc;body.append(mapBtn);
  const ctl=make('div','ut-tools'),f=make('select'),s=make('select');f.setAttribute('aria-label','Filter status');s.setAttribute('aria-label','Sort POGs');
  for(const [k,v] of [['all','All POGs'],['outstanding','Outstanding'],['completed','Completed']])f.append(new Option(v,k));
  for(const [k,v] of [['due','Due date'],['aisle','Aisle'],['status','Status']])s.append(new Option('Sort: '+v,k));
  f.value=filter;s.value=sort;f.onchange=()=>{filter=f.value;renderList()};s.onchange=()=>{sort=s.value;renderList()};ctl.append(f,s);body.append(ctl);
  const list=make('div','ut-list'),entries=chosenGroups();
  const rank={overdue:0,in_progress:1,not_started:2,completed:3};
  entries.sort((a,b)=>sort==='aisle'?(U.aisles(a,allTargets)[0]||999)-(U.aisles(b,allTargets)[0]||999):sort==='status'?rank[U.status(record(a))]-rank[U.status(record(b))]:(record(a).due_date||'9999').localeCompare(record(b).due_date||'9999'));
  if(!entries.length)list.append(make('p','ut-note','No '+(filter==='all'?'inline POGs dated this month.':'POGs in this filter.')));
  for(const g of entries){const r=record(g),state=U.status(r),card=make('article','ut-card '+state),line=make('div','ut-row'),name=make('strong','ut-grow',g.code);line.append(name,make('small','',U.mapLabel(g,allTargets,a.index)));card.append(line,make('h3','',g.name),...(U.coverageLabel(g)?[make('small','',U.coverageLabel(g))]:[]),make('div','ut-state '+state,U.statusText(state)+(state==='overdue'?' · Past due '+r.due_date:'')),make('small','','Due: '+(r.due_date||'Not assigned')+(r.completed_by?' · Completed by '+r.completed_by+' · '+(r.completed_at?new Date(r.completed_at).toLocaleDateString():'') :'')));
   const row=make('div','ut-tools'),v=btn('View POG',()=>showDiagram(g,null,showList)),d=btn('Due date',()=>dueEdit(g)),c=btn(r.status==='completed'?'Edit status':'Complete / status',()=>complete(g));
   d.disabled=c.disabled=!loaded||!store||!g.key;row.append(v,d,c);card.append(row);list.append(card)
  }body.append(list);list.scrollTop=scroll;
 }
 function neon(ctx,r,col,base,selected=false){
  const [x,y,w,h]=[r[0],r[1],r[2]-r[0],r[3]-r[1]];if(w<=0||h<=0)return;
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.drawImage(base,0,0);ctx.fillStyle=col+(selected?'48':'37');ctx.fillRect(x,y,w,h);ctx.restore();
  const width=Math.max(2.6,Math.min(6,base.width*.0028));ctx.save();ctx.strokeStyle=col;ctx.shadowColor=col;ctx.shadowBlur=Math.max(7,Math.min(28,Math.min(w,h)*.54));ctx.lineWidth=width*(selected?2.6:1.5);ctx.strokeRect(x,y,w,h);ctx.shadowBlur=0;ctx.lineWidth=width;ctx.strokeRect(x,y,w,h);if(selected){ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(1,width*.32);ctx.strokeRect(x,y,w,h)}ctx.restore()
 }
 function outline(ctx,r,col,base,selected=false){
  const [x,y,w,h]=[r[0],r[1],r[2]-r[0],r[3]-r[1]];if(w<=0||h<=0)return;
  ctx.save();ctx.strokeStyle=col;ctx.lineWidth=Math.max(1.2,Math.min(2.8,base.width*.00095));ctx.shadowColor=col;ctx.shadowBlur=selected?5:2;ctx.strokeRect(x,y,w,h);ctx.restore();
 }
 function viewTools(host,canvas,flipMap=false){
  const g=PogFloorplanView.gestures(host,canvas,flipMap&&flipped),tools=make('div','ut-tools');
  tools.append(btn('−',g.out),btn('Fit',g.reset),btn('+',g.in));
  if(flipMap){const b=btn('Flip',()=>{flipped=g.flip();b.setAttribute('aria-pressed',String(flipped));a.onFlip?.(flipped)});b.setAttribute('aria-pressed',String(flipped));tools.append(b)}
  const ro=new ResizeObserver(()=>g.refit());ro.observe(host);viewCleanup=()=>ro.disconnect();return {g,tools}
 }
 async function showMap(monthly=false,resume=null){
  screen('map',monthly?U.monthLabel(month)+' · Floorplan':'View floorplan');if(!a.index||!a.mapDoc){status('Download or import a floorplan first.');body.append(btn('Back',monthly?showList:()=>{dispose();a.close()}));return}
  const sequence=renderId,groupsOnMap=monthly?chosenGroups():groups,ts=allTargets.filter(t=>groupsOnMap.includes(t.g));
  const details=make('div','ut-map-details'),desc=make('div','ut-note ut-map-description'),select=make('select'),host=make('div','ut-view'),canvas=make('canvas'),base=make('canvas');host.append(canvas);select.hidden=true;select.setAttribute('aria-label','Choose POG revision');details.append(desc,select);body.append(details,host);
  const {g,tools}=viewTools(host,canvas,true),back=btn('Back',monthly?showList:()=>{dispose();a.close()}),confirm=btn('Confirm',()=>{if(!selection)return;const item=selection,returnView={camera:g.snapshot(),item,options:[...selectionOptions]};showDiagram(item.g,item.s,()=>showMap(monthly,returnView))},'ut-primary');confirm.disabled=true;body.append(tools);const actions=make('div','ut-tools');actions.append(back,confirm);body.append(actions);
  let mapping,down=null,hold=0;const footprints=monthly?groupsOnMap.flatMap(g=>U.fullBounds(g,a.index).map(r=>({g,s:null,r,exact:false,estimated:false}))):[];
  const oldCleanup=viewCleanup;viewCleanup=()=>{oldCleanup();clearTimeout(hold)};
  const paint=()=>{if(!mapping||disposed||sequence!==renderId)return;const ctx=canvas.getContext('2d',{alpha:false});ctx.drawImage(base,0,0);ctx.fillStyle='rgba(8,11,22,.54)';ctx.fillRect(0,0,base.width,base.height);
   const pt=r=>[(r[0]-mapping.r[0])*mapping.scale,(r[1]-mapping.r[1])*mapping.scale,(r[2]-mapping.r[0])*mapping.scale,(r[3]-mapping.r[1])*mapping.scale];
   const highlights=monthly?U.mapHighlights(groupsOnMap,ts,records,a.index):[];
   if(monthly){for(const z of highlights){for(const r of z.rects)neon(ctx,pt(r),z.color,base,false);for(const r of z.outline)outline(ctx,pt(r),z.color,base)}}
   else{const seen=new Set();for(const t of ts){const r=pt(t.r),key=r.join(',');if(seen.has(key))continue;seen.add(key);ctx.strokeStyle=U.palette[groupsOnMap.indexOf(t.g)%U.palette.length]+'c0';ctx.lineWidth=Math.max(2,base.width*.0014);ctx.strokeRect(r[0],r[1],r[2]-r[0],r[3]-r[1])}}
   if(selection){const col=monthly?(highlights.find(z=>z.groups.includes(selection.g))?.color||'#4bf7e1'):'#4bf7e1';const b=selection.s?[selection.r]:U.groupBounds(selection.g,ts);for(const r of b)neon(ctx,pt(r),col,base,true);if(monthly&&!selection.s)for(const f of footprints.filter(f=>f.g===selection.g))outline(ctx,pt(f.r),col,base,true)}
  };
  function choose(item){selection=item;confirm.disabled=!item;
   if(!item){desc.textContent='Tap a segment · Hold to select the entire POG';desc.title='';paint();return}
   const seg=item.s?.segment||'',rank=monthly?Number(U.upcoming(item.g))*2:U.revisionPriority(item.g,groups,a.index,completed,seg),opts=U.revisionOptions(item.g,groups,a.index,new Date(),completed,seg);
   desc.textContent=item.g.code+' · '+(seg?'Segment '+seg:'Entire POG')+' · '+U.mapLabel(item.g,ts,a.index)+(rank===2?' · PENDING RESET':rank===3?' · PREVIOUS POG':opts.future.length?' · UPCOMING UPDATE AVAILABLE':'');
   desc.title=U.selectionLabel(item.g);desc.scrollTop=0;paint()
  }
  function optionLabel(t){return U.dateOption(t.g,selectionOptions.map(x=>x.g))}
  function pick(e,whole){if(!mapping)return;const b=canvas.getBoundingClientRect();let x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height;if(flipped){x=1-x;y=1-y}x=mapping.r[0]+x*base.width/mapping.scale;y=mapping.r[1]+y*base.height/mapping.scale;
   const hits=U.pointTargets(ts,x,y,monthly?null:groups,a.index,completed),seen=new Set();if(monthly&&!hits.length)hits.push(...U.pointTargets(footprints,x,y));selectionOptions=[];for(const t of hits){const sh=whole||monthly||!t.exact?null:t.s,k=t.g.id+'|'+(sh?.segment||'whole');if(seen.has(k))continue;seen.add(k);selectionOptions.push({...t,s:sh})}
   select.replaceChildren();for(const [i,t] of selectionOptions.entries())select.append(new Option(optionLabel(t),String(i)));select.hidden=selectionOptions.length<2;choose(selectionOptions[0]||null)
  }
  select.onchange=()=>choose(selectionOptions[+select.value]);
  function restoreSelection(){
   selectionOptions=resume?.options||[];select.replaceChildren();
   for(const [i,t] of selectionOptions.entries())select.append(new Option(optionLabel(t),String(i)));
   select.hidden=selectionOptions.length<2;
   if(resume?.item){const j=selectionOptions.indexOf(resume.item);select.value=String(Math.max(0,j))}
   choose(resume?.item||null);
  }
  host.addEventListener('contextmenu',e=>e.preventDefault());host.addEventListener('dblclick',()=>g.in());
  host.addEventListener('pointerdown',e=>{if(down){down.cancel=true;clearTimeout(hold);return}down={id:e.pointerId,x:e.clientX,y:e.clientY,cancel:false,held:false};hold=setTimeout(()=>{if(down&&!down.cancel){down.held=true;pick({clientX:down.x,clientY:down.y},true)}},550)});
  host.addEventListener('pointermove',e=>{if(down&&e.pointerId===down.id&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>10){down.cancel=true;clearTimeout(hold)}});
  for(const type of ['pointercancel','lostpointercapture'])host.addEventListener(type,e=>{if(down?.id===e.pointerId){down=null;clearTimeout(hold)}});
  host.addEventListener('pointerup',e=>{if(down?.id===e.pointerId){clearTimeout(hold);if(!down.cancel&&!down.held&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<=10)pick(e,false);down=null}});
  redrawMap=paint;status(monthly?'Glow: reset segments · Thin outline: full/uncertain reset footprint · Red overdue · Green completed':'');desc.textContent='Opening map…';
  let doc;try{doc=await a.mapDoc();mapping=await PogPlacementPicker.raster(doc,1,a.index.crop,base);if(disposed||sequence!==renderId)return;canvas.width=base.width;canvas.height=base.height;restoreSelection();if(!ts.length)desc.textContent='No mapped POGs in this view.';if(resume?.camera)g.restore(resume.camera);else g.reset()}catch(e){if(sequence===renderId)desc.textContent='Unable to open floorplan. Try importing it again.'}finally{if(doc)await doc.destroy()}
 }
 async function showDiagram(group,segment,back,context=null){
  context=context||{segment,options:U.revisionOptions(group,groups,a.index,new Date(),completed,segment?.segment||'')};
  const pages=segment?segment.pages:group.pages;let i=0,whole=false,task=0,currentDoc=null;
  const {current,future,prior}=context.options,revisions=[...current,...future,...prior],rank=U.revisionPriority(group,groups,a.index,completed,context.segment?.segment||'');
  screen('diagram',group.code+' · '+U.type(group.kind));
  status(group.name.split('/')[0]+(revisions.length<2?' · '+(group.month||'Date not listed'):''));
  note.title=group.name;
  if(revisions.length>1||rank===2||rank===3){
   const revision=make('div','ut-revision');
   const badge=make('strong',rank===2?'ut-upcoming':'',rank===2?'UPCOMING POG':rank===3?'PREVIOUS POG':'CURRENT POG');
   revision.append(badge);
   if(revisions.length>1){
    const switcher=make('select');switcher.setAttribute('aria-label','Switch current or upcoming POG');
    for(const r of revisions)switcher.append(new Option(U.dateOption(r,revisions),r.id));
    switcher.value=group.id;
    switcher.onchange=()=>{const next=revisions.find(r=>r.id===switcher.value);if(next&&next.id!==group.id)showDiagram(next,U.revisionSegment(next,context.segment),back,context)};
    revision.append(switcher);
   }
   body.append(revision);
   if(context.segment&&!segment)body.append(make('small','','This revision does not list the selected segment; showing its available POG pages.'));
  }
  const desc=make('div','ut-note ut-diagram-description'),host=make('div','ut-view'),canvas=make('canvas'),base=make('canvas');host.append(canvas);
  const product=make('div','ut-product unselected'),productName=make('strong','','No item selected'),productMeta=make('small','','Tap a product to see its details.'),productChoices=make('select'),clearProduct=btn('×',()=>selectProduct(null));clearProduct.setAttribute('aria-label','Clear selected product');productChoices.setAttribute('aria-label','Choose product at this location');productChoices.hidden=true;
  const info=make('div','ut-product-info');info.setAttribute('role','status');info.append(productName,productMeta,productChoices);
  const productTop=make('div','ut-product-top'),priceRow=make('div','ut-price-row'),price=btn('Checking…',()=>{if(picked)void priceFor(picked)}),website=make('a','ut-website','View on PetSmart.ca ↗');
  price.classList.add('ut-price');price.setAttribute('aria-live','polite');price.hidden=true;website.target='_blank';website.rel='noopener noreferrer';website.hidden=true;
  website.onclick=e=>{if(a.openProduct){e.preventDefault();if(picked&&/^\d{7}$/.test(picked.sku))a.openProduct(picked.sku)}};
  productTop.append(info,clearProduct);priceRow.append(price,website);product.append(productTop,priceRow);clearProduct.disabled=true;clearProduct.style.visibility='hidden';body.append(desc,host,product);
  let mapping=null,items=[],picked=null,mark=null,frame=0,lastFrame=0,choices=[],ready=false,priceController=null,priceGeneration=0;
  function abortPrice(){++priceGeneration;priceController?.abort();priceController=null;price.hidden=true;price.textContent='';price.title=''}
  async function priceFor(h){
   abortPrice();const sku=String(h?.sku||'');
   website.hidden=!/^\d{7}$/.test(sku);if(website.hidden)website.removeAttribute('href');else website.href='https://www.petsmart.ca/'+sku+'.html';
   if(website.hidden||!a.quotePrice||a.priceEnabled===false)return;
   const generation=priceGeneration,controller=new AbortController();priceController=controller;price.hidden=false;price.textContent='Checking…';price.title='Checking current online CAD price';
   let result;try{result=await a.quotePrice(sku,controller.signal)}catch{}
   if(generation!==priceGeneration||disposed||mode!=='diagram'||picked!==h)return;
   priceController=null;
   if(result){const money=n=>new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format(n);price.textContent=money(result.current)+(result.onSale?' · Sale CAD':' · Online CAD');price.title='Online price'+(result.onSale?' · Regular '+money(result.original):'')+' · Tap to refresh'}
   else{price.textContent='Price unavailable';price.title='Tap to retry online price'}
  }
  const P=PogPlacementPicker;
  function label(d,n){return (d.segment?'Segment '+d.segment:'PDF page '+d.page)+' · '+(n+1)+' of '+pages.length+(d.pageOnly?' POG pages':' diagram pages')}
  function draw(ms=performance.now()){
   if(!mapping||disposed)return;const ctx=canvas.getContext('2d',{alpha:false});ctx.drawImage(base,0,0);
   if(mark){ctx.fillStyle='rgba(8,11,22,.23)';ctx.fillRect(0,0,canvas.width,canvas.height);
    const r=C.rect(mark),b=[(r[0]-mapping.r[0])*mapping.scale,(r[1]-mapping.r[1])*mapping.scale,(r[2]-mapping.r[0])*mapping.scale,(r[3]-mapping.r[1])*mapping.scale];
    P.spotlight(ctx,base,b,ms)}
  }
  function stopMotion(){if(frame)cancelAnimationFrame(frame);frame=0}
  function animate(ms){frame=0;if(disposed||mode!=='diagram'||!mark)return;if(ms-lastFrame>=35){lastFrame=ms;draw(ms)}frame=requestAnimationFrame(animate)}
  function selectProduct(h,box=null,options=[]){
   stopMotion();picked=h;mark=box;choices=options;product.classList.toggle('unselected',!h);clearProduct.disabled=!h;clearProduct.style.visibility=h?'visible':'hidden';productChoices.replaceChildren();
   if(h){productName.textContent=h.name||'Indexed product';productMeta.textContent='Location '+h.location+' · SKU '+h.sku+' · UPC '+h.upc;
    if(options.length>1){for(const [j,o] of options.entries())productChoices.append(new Option(o.h.name+' · SKU '+o.h.sku,String(j)));productChoices.value=String(Math.max(0,options.findIndex(o=>o.h===h)))}
   }else{productName.textContent='No item selected';productMeta.textContent='Tap a product to see its details.'}
   productChoices.hidden=options.length<2;info.scrollTop=0;void priceFor(h);draw();if(mark&&!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches)frame=requestAnimationFrame(animate)
  }
  productChoices.onchange=()=>{const o=choices[+productChoices.value];if(o)selectProduct(o.h,o.mark,choices)};
  function hitProduct(e){
   if(!ready||!mapping)return;const b=canvas.getBoundingClientRect();if(!b.width||!b.height)return;
   const x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height;if(x<0||x>1||y<0||y>1)return;
   const px=mapping.r[0]+x*canvas.width/mapping.scale,py=mapping.r[1]+y*canvas.height/mapping.scale;
   const tolerance=Math.min(25,Math.max(7,30*canvas.width/b.width/mapping.scale)),best=P.nearestAnchor(items,px,py,tolerance);
   if(!best){selectProduct(null);return}
   // Conflicting rows at exactly the same printed marker must remain distinguishable.
   const r=C.rect(best.mark),same=C.uniqueAnchors(items.filter(h=>h.marks.some(m=>C.rect(m).every((v,k)=>Math.abs(v-r[k])<.8))));
   const options=same.map(h=>({h,mark:h.marks.find(m=>C.rect(m).every((v,k)=>Math.abs(v-r[k])<.8))}));
   selectProduct(best.h,best.mark,options.length>1?options:[]);
  }
  const {g,tools}=viewTools(host,canvas),prev=btn('‹',()=>open(i-1)),next=btn('›',()=>open(i+1)),pageBtn=btn('Page',()=>{whole=!whole;open(i)}),nav=make('div','ut-tools'),choose=make('select');choose.setAttribute('aria-label','Choose segment');
  for(const [j,d] of pages.entries())choose.append(new Option((d.segment?'Segment '+d.segment:'Page '+d.page)+' · PDF p. '+d.page,String(j)));
  choose.onchange=()=>open(+choose.value);nav.append(prev,choose,next);tools.append(pageBtn);
  const expand=btn('⛶',()=>toggleExpanded());expand.className='ut-expand';expand.setAttribute('aria-label','Expand diagram');expand.title='Double-tap diagram to expand';
  const exitExpand=btn('Exit fullscreen',()=>toggleExpanded(false),'ut-exit-expand');exitExpand.hidden=true;
  head.insertBefore(expand,close);head.insertBefore(exitExpand,close);
  function toggleExpanded(force){
   cancelTap();const on=force??!shell.classList.contains('ut-expanded');if(on===shell.classList.contains('ut-expanded'))return;
   shell.classList.toggle('ut-expanded',on);expand.hidden=on;exitExpand.hidden=!on;close.hidden=on;
   // Keep the selected item and the current camera; only the viewport changes.
   g.refit();
  }
  nav.classList.add('ut-diagram-nav');tools.classList.add('ut-diagram-tools');

  const scope=segment?'segment':'POG',downloads=U.exportPages(group,segment),filename=U.exportFilename(group,segment),downloadStatus=make('div','ut-note'),actions=make('div','ut-tools');
  downloadStatus.classList.add('ut-diagram-download-status');actions.classList.add('ut-diagram-actions');downloadStatus.hidden=true;downloadStatus.setAttribute('role','status');
  let exportActive=true,exportDoc=null,exportUrl=null,exporting=false;
  function saveLocal(){const link=make('a');link.href=exportUrl;link.download=filename;document.body.append(link);link.click();link.remove()}
  const download=btn('Download '+scope+' PDF',async()=>{
   if(exportUrl){saveLocal();return}if(exporting||!downloads.length)return;
   exporting=true;download.disabled=true;downloadStatus.hidden=false;downloadStatus.textContent='Preparing '+downloads.length+' PDF page'+(downloads.length===1?'':'s')+'…';
   try{
    if(a.exportPdf){const result=await a.exportPdf({kind:group.kind,code:group.code,dbkey:group.dbkey,month:group.month,pages:downloads.map(d=>d.page),filename});if(exportActive)downloadStatus.textContent=result||'PDF saved.'}
    else{
     exportDoc=await a.segmentDoc(downloads[0]);if(!exportActive)return;
     const blob=await U.renderPdf(exportDoc,downloads,(i,total)=>{if(exportActive)downloadStatus.textContent='Preparing PDF page '+i+' of '+total+'…'},()=>exportActive);
     if(!exportActive)return;exportUrl=URL.createObjectURL(blob);
     download.textContent='Save PDF again';downloadStatus.textContent='PDF ready · '+downloads.length+' full source page'+(downloads.length===1?'':'s');saveLocal();
    }
   }catch(e){if(exportActive)downloadStatus.textContent=e.message||'PDF export failed. Try again.'}
   finally{if(exportDoc){const doc=exportDoc;exportDoc=null;try{await doc.destroy()}catch{}}exporting=false;if(exportActive)download.disabled=false}
  },'ut-primary');
  download.disabled=!downloads.length;actions.append(btn('Back',back),download);body.append(nav,tools,downloadStatus,actions);
  const cleanup=viewCleanup;viewCleanup=()=>{cleanup();stopMotion();abortPrice();cancelTap();expand.remove();exitExpand.remove();close.hidden=false;shell.classList.remove('ut-expanded');base.width=base.height=1;++task;exportActive=false;if(currentDoc){void currentDoc.destroy().catch(()=>{});currentDoc=null}if(exportDoc){void exportDoc.destroy().catch(()=>{});exportDoc=null}if(exportUrl){const url=exportUrl;setTimeout(()=>URL.revokeObjectURL(url),60000);exportUrl=null}};
  // A tap is distinct from panning, pinching or swiping to another page.
  let down=null,pendingTap=null,tapTimer=0;
  function cancelTap(){clearTimeout(tapTimer);tapTimer=0;pendingTap=null}
  function tap(e){
   const point={clientX:e.clientX,clientY:e.clientY,time:performance.now()};
   if(pendingTap&&point.time-pendingTap.time<=320&&Math.hypot(point.clientX-pendingTap.clientX,point.clientY-pendingTap.clientY)<=26){cancelTap();toggleExpanded();return}
   if(pendingTap){const old=pendingTap;cancelTap();hitProduct(old)}
   pendingTap=point;tapTimer=setTimeout(()=>{const p=pendingTap;cancelTap();if(p)hitProduct(p)},320);
  }
  host.addEventListener('pointerdown',e=>{if(down){down.cancel=true;cancelTap();return}const b=canvas.getBoundingClientRect();down={x:e.clientX,y:e.clientY,id:e.pointerId,cancel:false,swipe:b.width<=host.clientWidth+3&&b.height<=host.clientHeight+3}});
  host.addEventListener('pointermove',e=>{if(down?.id===e.pointerId&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>10){down.moved=true;cancelTap()}});
  host.addEventListener('pointerup',e=>{if(down?.id!==e.pointerId)return;const d=down;down=null;if(d.cancel)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(d.swipe&&Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.4){cancelTap();open(i+(dx<0?1:-1))}else if(!d.moved&&Math.hypot(dx,dy)<=10)tap(e)});
  host.addEventListener('wheel',cancelTap);
  for(const event of ['pointercancel','lostpointercapture'])host.addEventListener(event,e=>{if(down?.id===e.pointerId)down=null});
  async function open(n){
   if(n<0||n>=pages.length||disposed)return;cancelTap();i=n;const token=++task,d=pages[n];ready=false;selectProduct(null);items=[];mapping=null;
   prev.disabled=n===0;next.disabled=n===pages.length-1;choose.value=String(n);pageBtn.textContent=whole?'Diagram':'Page';desc.textContent=label(d,n)+' · Loading…';
   if(currentDoc){void currentDoc.destroy().catch(()=>{});currentDoc=null}
   let doc,temp=make('canvas'),comparison=make('canvas');
   const active=()=>!disposed&&token===task&&mode==='diagram';
   try{
    doc=await a.segmentDoc(d);if(!active()){await doc.destroy();return}currentDoc=doc;
    const diagram=await P.raster(doc,d.page,d.crop,temp,true);if(!active())return;
    const related=C.segmentPages(group.pages,d),signature=related.length>1?await P.fingerprint(temp):null;
    if(!active())return;
    let displayed=diagram;
    if(whole){const p=await doc.getPage(d.page),v=p.getViewport({scale:1});p.cleanup();displayed=await P.raster(doc,d.page,[0,0,v.width,v.height],temp)}
    if(!active())return;mapping=displayed;base.width=temp.width;base.height=temp.height;base.getContext('2d',{alpha:false}).drawImage(temp,0,0);canvas.width=base.width;canvas.height=base.height;draw();g.reset();
    desc.textContent=label(d,n)+' · Reading product locations…';
    // Merge rows only from pages of the same revision whose cropped diagram is
    // pixel-identical. Repeated table pages can carry different item numbers.
    try{
     let rows=a.anchors?await a.anchors(d):C.anchors(a.descriptors,d);
     if(signature&&a.anchors)for(const other of related){if(!active())return;if(C.descriptorKey(other)===C.descriptorKey(d))continue;
      try{const extra=await a.anchors(other);if(!extra.length)continue;await P.raster(doc,other.page,other.crop,comparison);
       if(await P.fingerprint(comparison)===signature)rows=[...rows,...extra];
      }catch(e){if(!active())return;/* Keep the verified current-page rows. */}
     }
     if(!active())return;
     items=C.uniqueAnchors(C.completeLocationAnchors(C.restoreStackedLocations(rows,diagram.stacks)));
     ready=true;desc.textContent=label(d,n)+(items.length?' · Tap a product or location number · Double-tap to expand':' · No indexed item locations on this page');
    }catch(e){if(active()){ready=true;desc.textContent=label(d,n)+' · Item locations unavailable'}}
   }catch(e){if(active())desc.textContent='Unable to open diagram. Reimport the matching PDF.'}
   finally{temp.width=temp.height=comparison.width=comparison.height=1;if(doc&&currentDoc===doc){currentDoc=null;try{await doc.destroy()}catch{}}}
  }void open(0)
 }
 void refreshCompletion();timer=setInterval(()=>{if(!editing)void refreshCompletion();if(month&&!document.hidden&&!editing)void refresh()},15000);
 if(a.mode==='map'){mapReturn='home';void showMap(false)}else showMonths();return {dispose};
}
root.PogUtilityUI={mount};
})(globalThis);
