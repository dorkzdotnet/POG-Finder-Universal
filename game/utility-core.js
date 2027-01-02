/* Store 1518 reset planning: shared pure catalogue / geometry / date rules. */
(function(root){
'use strict';
const F=root.PogFloorplan??(typeof module==='object'&&module.exports?require('./floorplan-core.js'):null);
const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
const monthKey=s=>{const m=String(s||'').trim().match(/^([A-Za-z]+)\s+(\d{4})$/);if(!m)return '';const n=months.findIndex(v=>v.toLowerCase()===m[1].toLowerCase()||v.slice(0,3).toLowerCase()===m[1].toLowerCase());return n<0?'':m[2]+'-'+String(n+1).padStart(2,'0')};
const monthLabel=k=>months[+k.slice(5,7)-1]+' '+k.slice(0,4);
const monthChoices=(now=new Date())=>[0,1].map(i=>{const d=new Date(now.getFullYear(),now.getMonth()+i,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')});
const localDay=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const rect=b=>Array.isArray(b)?b:[b?.x0,b?.y0,b?.x1,b?.y1];
const segNum=s=>parseInt(s)||1;
const type=k=>k==='nextplanner'?'Upcoming planner':k==='planner'?'Planner':'Inline';
const palette=['#33eaff','#f79aff','#fff16d','#75a7ff','#ff9e5b','#b7f96b','#d69bff','#ff72ba','#4efcdd','#fbd069','#8edbff','#dfb6ff'];
function catalog(rows){
 const groups=new Map(),seen=new Set();
 const sorted=[...(rows||[])].sort((a,b)=>Number(!!a.pageOnly)-Number(!!b.pageOnly));
 for(const h of sorted){
  if(!['inline','planner','nextplanner'].includes(h.kind)||!h.code||!h.dbkey||!h.crop||!Number.isInteger(h.page)||h.page<1)continue;
  const box=rect(h.crop);if(box.some(v=>!Number.isFinite(v))||box[2]<=box[0]||box[3]<=box[1])continue;
  const date=monthKey(h.month),id=[h.kind,h.code,h.dbkey,date||h.month||''].join('|');
  if(!groups.has(id))groups.set(id,{id,kind:h.kind,code:h.code,dbkey:String(h.dbkey),name:h.pog||h.name||h.code,date,month:h.month||'',key:h.kind==='inline'&&date&&/^[A-Z0-9]{4}$/.test(h.code)&&/^\d{1,20}$/.test(h.dbkey)?h.code+':'+h.dbkey+':'+date:null,pages:[]});
  const g=groups.get(id);
  // Product crops take priority; header-only pages fill missing numbered
  // segments or provide every sheet of a POG with no indexed products.
  if(h.pageOnly&&g.pages.some(p=>!p.pageOnly&&(p.page===h.page||!h.segment||p.segment===h.segment)))continue;
  const d={kind:h.kind,code:h.code,dbkey:String(h.dbkey),pog:g.name,segment:h.segment||'',page:h.page,month:h.month||'',crop:box,...(h.pageOnly?{pageOnly:true}:{})};
  const k=[id,d.segment,d.page,box.join(',')].join('|');if(!seen.has(k)){seen.add(k);g.pages.push(d)}
 }
 return [...groups.values()].map(g=>({...g,pages:g.pages.sort((a,b)=>segNum(a.segment)-segNum(b.segment)||a.page-b.page)})).sort((a,b)=>a.code.localeCompare(b.code)||a.date.localeCompare(b.date)||a.dbkey.localeCompare(b.dbkey));
}
// POG PDFs contain alternate fixture sizes for other stores, often with
// the same four-letter code and effective month. Only explicit dimensions
// are used to disqualify a layout: never infer a nominal width from notch
// count, because notches may be absent, or segments may be unequal.
function planWidth(name){const m=String(name||'').match(/\b(\d+(?:\.\d+)?)\s*(?:ft|feet)\b/i);return m?Number(m[1]):null}
function mapWidths(index,code){
 const placements=(index?.placements||[]).filter(p=>p.code===code);
 if(!placements.length)return [];
 const widths=[];
 for(const p of placements){
  const text=String(p.text||'').split(/\bSegs?:/i)[0],width=F?.printedWidth(text);
  if(width==null)return []; // no reliable width for every placement: don't exclude layouts
  widths.push(width);
 }
 return [...new Set(widths)];
}
function layoutMatch(g,index){
 const width=planWidth(g.pog||g.name),widths=mapWidths(index,g.code);
 return width!==null&&widths.length?(widths.some(v=>Math.abs(v-width)<=.1000001)?'match':'mismatch'):'unknown';
}
function storeCatalog(groups,index){
 if(!index)return groups;
 const byCode=new Set(groups.filter(g=>layoutMatch(g,index)==='match').map(g=>[g.kind,g.code,g.date||g.month].join('|')));
 // A lone different-size future POG might be an upcoming fixture resize:
 // retain it in the list but don't paint an invented segment on today's map.
 return groups.filter(g=>layoutMatch(g,index)!=='mismatch'||!byCode.has([g.kind,g.code,g.date||g.month].join('|')));
}
function locationFits(hit,index){return layoutMatch(hit,index)!=='mismatch'}
function upcoming(g,now=new Date()){return g.kind==='nextplanner'||!!g.date&&g.date>monthChoices(now)[0]}
function revisionFamily(g){return g.kind==='inline'?'inline':'planner'}
function revisionKey(g){
 const date=g.date||monthKey(g.month||g.pogMonth);
 return g.kind==='inline'&&date&&/^[A-Z0-9]{4}$/.test(g.code)&&/^\d{1,20}$/.test(g.dbkey)?g.code+':'+g.dbkey+':'+date:null;
}
function sameLayout(a,b,index){
 if(a.code!==b.code||revisionFamily(a)!==revisionFamily(b)||!locationFits(b,index))return false;
 const x=planWidth(a.pog||a.name),y=planWidth(b.pog||b.name);
 return x===null||y===null||Math.abs(x-y)<=.1000001;
}
function revisionDate(g){return g.date||monthKey(g.month||g.pogMonth)}
function affects(g,segment){
 const c=coverage(g);if(!c?.partial)return true;
 const m=String(segment||'').match(/^(\d+) of (\d+)$/i);
 return !m?!segment:+m[2]===c.total&&c.numbers.includes(+m[1]);
}
function revisionPriority(g,groups,index,completed=new Set(),segment='',now=new Date()){
 if(g.kind==='nextplanner')return 2;
 if(g.kind!=='inline')return 0;
 const date=revisionDate(g);if(!date)return 1;
 const pool=groups.filter(x=>sameLayout(g,x,index)&&revisionDate(x));
 if(!pool.length)return upcoming({...g,date},now)?2:0;
 const base=pool.map(revisionDate).sort()[0];
 const effective=pool.filter(x=>completed.has(revisionKey(x))&&affects(x,segment)).sort((a,b)=>revisionDate(b).localeCompare(revisionDate(a)));
 const active=effective.length?revisionDate(effective[0]):base;
 if(date<active)return 3;
 if(date>active)return 2;
 if(effective.length&&date===active&&!completed.has(revisionKey(g)))return 2;
 if(!effective.length&&date>monthChoices(now)[0])return 2;
 return 0;
}
function revisionOptions(g,groups,index,now=new Date(),completed=new Set(),segment=''){
 const pool=groups.filter(x=>sameLayout(g,x,index));
 const current=pool.filter(x=>revisionPriority(x,groups,index,completed,segment,now)===0).sort((a,b)=>revisionDate(a).localeCompare(revisionDate(b))||a.dbkey.localeCompare(b.dbkey));
 const future=pool.filter(x=>revisionPriority(x,groups,index,completed,segment,now)===2).sort((a,b)=>revisionDate(a).localeCompare(revisionDate(b))||a.dbkey.localeCompare(b.dbkey));
 const prior=pool.filter(x=>!current.includes(x)&&!future.includes(x)).sort((a,b)=>revisionDate(b).localeCompare(revisionDate(a))||a.dbkey.localeCompare(b.dbkey));
 return {current,future,prior};
}
function prioritizeLocations(hits,groups,index,completed=new Set(),now=new Date()){
 const byId=new Map(groups.map(g=>[g.id,g]));
 const priority=h=>{
  const date=revisionDate(h),g=byId.get([h.kind,h.code,h.dbkey,date||h.month||''].join('|'))||{...h,date,pages:[h]};
  return revisionPriority(g,groups,index,completed,h.segment,now);
 };
 return hits.map((h,i)=>({...h,resetPriority:priority(h),_priorityOrder:i})).sort((a,b)=>a.resetPriority-b.resetPriority||a._priorityOrder-b._priorityOrder).map(({_priorityOrder,...h})=>h);
}
function dateOption(g,options=[]){
 const format=x=>revisionDate(x)?monthLabel(revisionDate(x)):x.month||'Date unknown',label=format(g),same=options.filter(x=>format(x)===label);
 return same.length>1?label+' · '+(same.findIndex(x=>x.id===g.id)+1):label;
}
function revisionSegment(group,segment){
 if(!segment)return null;
 return segments(group).find(s=>s.segment===segment.segment)||null;
}
function selectionLabel(g){return g.code+' · '+g.name+' · '+type(g.kind)+' · '+(g.month||'Date unknown')+' · DBKey '+g.dbkey}
function segments(g){const map=new Map();for(const d of g.pages){const key=d.segment||'Page '+d.page;if(!map.has(key))map.set(key,{segment:d.segment||key,pages:[]});map.get(key).pages.push(d)}return [...map.values()]}
function monthly(groups,month){return groups.filter(g=>g.kind==='inline'&&g.date===month)}
function status(record,day=localDay()){return record?.status==='completed'?'completed':record?.due_date&&record.due_date<day?'overdue':record?.status==='in_progress'?'in_progress':'not_started'}
function statusText(s){return {completed:'Completed',overdue:'OVERDUE',in_progress:'In progress',not_started:'Not started'}[s]||'Not started'}
function color(g,groups,records){const s=status(records?.get(g.key));return s==='completed'?'#4bf49a':s==='overdue'?'#ff435e':palette[Math.max(0,groups.indexOf(g))%palette.length]}
// A partial release has fewer distinct numbered segments than its printed total.
// Duplicate diagram crops/pages never inflate coverage; inconsistent labels
// are left unknown rather than asserting that a segment is unchanged.
function coverage(g){
 const numbers=new Set();let total=0;
 for(const d of g.pages){const m=String(d.segment).match(/^(\d+)\s+of\s+(\d+)$/i);if(!m)return null;const n=+m[1],t=+m[2];if(t<1||t>250||n<1||n>t||(total&&total!==t))return null;total=t;numbers.add(n)}
 return total?{count:numbers.size,total,partial:numbers.size<total,numbers:[...numbers].sort((a,b)=>a-b)}:null;
}
function coverageLabel(g){const c=coverage(g);return c?.partial?'Partial reset · '+c.count+' of '+c.total+' segments':''}
// Derive the entire fixture using the same shelf-facing segment geometry
// as barcode lookup. Never bridge a gap or guess an ambiguous fixture.
function fullBounds(g,index,locate=root.PogFloorplan?.locate){
 const c=coverage(g);if(!c?.partial||!index||!locate||layoutMatch(g,index)==='mismatch')return [];
 const result=[];
 for(let n=1;n<=c.total;n++){const m=locate(index,{...g.pages[0],segment:n+' of '+c.total});if(!m||m.ambiguous||!m.r||!(m.precise||m.estimated))return [];result.push(m.r)}
 return mergeBounds(result);
}
function mapHighlights(groups,targets,records,index,locate=root.PogFloorplan?.locate){
 const byCode=new Map();
 for(const g of groups){const ts=targets.filter(t=>t.g.id===g.id);if(!ts.length)continue;if(!byCode.has(g.code))byCode.set(g.code,{groups:[],rects:[],outline:[]});const entry=byCode.get(g.code);entry.groups.push(g);entry.rects.push(...ts.filter(t=>!t.wholeOnly).map(t=>t.r));entry.outline.push(...ts.filter(t=>t.wholeOnly).map(t=>t.r));if(ts.every(t=>t.exact))entry.outline.push(...fullBounds(g,index,locate));}
 return [...byCode.values()].map((e,i)=>{const states=e.groups.map(g=>status(records?.get(g.key))),rects=mergeBounds(e.rects),outline=mergeBounds(e.outline);
 const same=(a,b)=>a.length===b.length&&a.every(r=>b.some(s=>r.every((v,j)=>Math.abs(v-s[j])<=.5)));
 return {groups:e.groups,rects,outline:same(rects,outline)?[]:outline,color:states.includes('overdue')?'#ff435e':states.every(s=>s==='completed')?'#4bf49a':palette[i%palette.length]};});
}
function geometry(groups,index,locate=root.PogFloorplan?.locate){
 if(!index||!locate)return [];
 const out=[];
 for(const g of groups){
  if(layoutMatch(g,index)==='mismatch')continue;
  const before=out.length;let uncertain=false;
  for(const s of segments(g)){
   const d=s.pages[0],m=locate(index,d);if(m?.ambiguous)uncertain=true;if(!m||m.ambiguous||!m.r)continue;
   const exact=m.precise||m.estimated;out.push({g,s,r:m.r,aisle:m.aisle||null,estimated:!!m.estimated,exact:!!exact,old:!!m.outdated});
  }
  // Do not hide a printed POG just because its repeated footprints lack
  // reliable segment numbering. The user can open the full indexed revision
  // from any labelled block, without us claiming a particular segment is here.
  if(out.length===before&&(uncertain||g.pages.some(p=>p.pageOnly))){
   const footprints=(F?.matchingPlacements(index,{...g,pog:g.name})||[]).filter(z=>Array.isArray(z.r)&&z.r.length===4&&z.r.every(Number.isFinite)&&z.r[2]>z.r[0]&&z.r[3]>z.r[1]);
   for(const z of footprints)out.push({g,s:null,r:z.r,aisle:z.aisle||null,exact:false,estimated:false,wholeOnly:true});
  }
 }
 return out;
}
// Merge only edge-touching, collinear rectangles. Never span a gap or join
// across the aisle to a disconnected fixture.
function mergeBounds(rects){
 let a=rects.map(r=>r.slice()),change=true;
 while(change){change=false;outer:for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){
  const x=a[i],y=a[j],same=(v,w)=>Math.abs(v-w)<=.5,join=(l,r,L,R)=>Math.min(r,R)>=Math.max(l,L)-.5;
  if(same(x[1],y[1])&&same(x[3],y[3])&&join(x[0],x[2],y[0],y[2])||same(x[0],y[0])&&same(x[2],y[2])&&join(x[1],x[3],y[1],y[3])){
   a[i]=[Math.min(x[0],y[0]),Math.min(x[1],y[1]),Math.max(x[2],y[2]),Math.max(x[3],y[3])];a.splice(j,1);change=true;break outer
  }
 }}return a;
}
function groupBounds(g,targets){return mergeBounds(targets.filter(t=>t.g.id===g.id).map(t=>t.r))}
function aisles(g,targets){return [...new Set(targets.filter(t=>t.g.id===g.id&&t.aisle).map(t=>t.aisle))].sort((a,b)=>a-b)}
function pointTargets(targets,x,y,groups=null,index=null,completed=new Set()){const found=targets.filter(t=>x>=t.r[0]&&x<=t.r[2]&&y>=t.r[1]&&y<=t.r[3]);return found.sort((a,b)=>(groups?revisionPriority(a.g,groups,index,completed,a.s?.segment||'')-revisionPriority(b.g,groups,index,completed,b.s?.segment||''):Number(upcoming(a.g))-Number(upcoming(b.g)))||Number(b.exact)-Number(a.exact)||(a.r[2]-a.r[0])*(a.r[3]-a.r[1])-(b.r[2]-b.r[0])*(b.r[3]-b.r[1])||['inline','planner','nextplanner'].indexOf(a.g.kind)-['inline','planner','nextplanner'].indexOf(b.g.kind)||a.g.date.localeCompare(b.g.date))}
function mapLabel(g,targets,index){if(layoutMatch(g,index)==='mismatch')return 'Layout size differs from floorplan';const ts=targets.filter(t=>t.g.id===g.id),a=aisles(g,targets);return ts.length?(a.length?'Aisle '+a.join(', '):'Aisle not numbered')+(ts.some(t=>t.old)?' · Last known map':'')+(ts.some(t=>t.wholeOnly)?' · Segment positions unverified':''):'Not yet mapped'}
// Export exactly the source pages represented by the chosen revision / segment.
// The full source sheet is used (not the cropped, spotlighted diagram).
function exportPages(group,segment){
 const pages=segment?segment.pages:group.pages,seen=new Set();
 return pages.filter(d=>d.kind===group.kind&&d.code===group.code&&String(d.dbkey)===group.dbkey&&Number.isSafeInteger(d.page)&&d.page>0&&!seen.has(d.page)&&seen.add(d.page)).sort((a,b)=>a.page-b.page);
}
function exportFilename(group,segment){
 const suffix=segment?'-segment-'+segment.segment.replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,''):'';
 return ('POG-'+group.code+'-'+group.dbkey+'-'+(group.date||group.kind)+suffix).replace(/[^a-z0-9_-]/gi,'-')+'.pdf';
}
// A small dependency-free PDF writer: each high-resolution JPEG is embedded
// on a page at its original printed dimensions. Binary offsets are exact.
function imagePdf(pages){
 if(!pages.length)throw Error('No PDF pages to export.');
 const parts=[],offsets=[0];let size=0;
 function append(v){const b=typeof v==='string'?new TextEncoder().encode(v):v;parts.push(b);size+=b.size??b.byteLength}
 function obj(n,content){offsets[n]=size;append(n+' 0 obj\n');for(const part of content)append(part);append('\nendobj\n')}
 append('%PDF-1.4\n');obj(1,['<< /Type /Catalog /Pages 2 0 R >>']);
 obj(2,['<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+3*i)+' 0 R').join(' ')+'] >>']);
 for(const [i,p] of pages.entries()){
  const id=3+i*3,w=p.width.toFixed(4),h=p.height.toFixed(4),draw='q\n'+w+' 0 0 '+h+' 0 0 cm\n/Im0 Do\nQ\n';
  obj(id,['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /Im0 '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>']);
  obj(id+1,['<< /Type /XObject /Subtype /Image /Width '+p.pixelsWide+' /Height '+p.pixelsHigh+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+p.jpeg.size+' >>\nstream\n',p.jpeg,'\nendstream']);
  obj(id+2,['<< /Length '+draw.length+' >>\nstream\n'+draw+'endstream']);
 }
 const xref=size;append('xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(parts,{type:'application/pdf'});
}
async function renderPdf(doc,pages,progress=()=>{},active=()=>true){
 if(!pages.length||pages.length>250)throw Error('Choose a POG with 1–250 pages.');
 const images=[];let bytes=0;const canvas=document.createElement('canvas');
 try{for(const [i,d] of pages.entries()){
  if(!active())throw Error('Download cancelled.');
  progress(i+1,pages.length);
  const p=await doc.getPage(d.page);
  try{const v=p.getViewport({scale:1}),scale=Math.min(240/72,Math.sqrt(9000000/(v.width*v.height))),r=p.getViewport({scale});
   canvas.width=Math.ceil(r.width);canvas.height=Math.ceil(r.height);
   await p.render({canvas,canvasContext:canvas.getContext('2d',{alpha:false}),viewport:r,background:'#ffffff'}).promise;
   if(!active())throw Error('Download cancelled.');
   const jpeg=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Could not encode PDF page.')),'image/jpeg',.97));
   bytes+=jpeg.size;if(bytes>100*1024*1024)throw Error('Export is too large for this device. Try a single segment.');
   images.push({width:v.width,height:v.height,pixelsWide:canvas.width,pixelsHigh:canvas.height,jpeg});
  }finally{p.cleanup();canvas.width=canvas.height=1}
 }
 if(!active())throw Error('Download cancelled.');
 return imagePdf(images);
 }finally{canvas.width=canvas.height=1}
}
const defaultRow={due_date:null,status:'not_started',completed_by:null,completed_at:null};
async function list(month,api=root.PogPlacement.api){
 if(!/^\d{4}-\d{2}$/.test(month))throw Error('Invalid month');
 const rows=[];for(let offset=0;offset<5000;offset+=300){const r=await api(root.PogPlacement.BASE+'/rest/v1/pog_reset_schedule?store_id=eq.1518&revision_key=like.*:'+month+'&select=*&order=revision_key&limit=300&offset='+offset);if(!Array.isArray(r))throw Error('Invalid reset schedule');rows.push(...r);if(r.length<300)return new Map(rows.map(v=>[v.revision_key,v]))}throw Error('Schedule too large');
}
async function completedKeys(api=root.PogPlacement.api){
 const keys=new Set();
 for(let offset=0;offset<10000;offset+=300){
  const rows=await api(root.PogPlacement.BASE+'/rest/v1/pog_reset_schedule?store_id=eq.1518&status=eq.completed&select=revision_key,status&order=revision_key&limit=300&offset='+offset);
  if(!Array.isArray(rows))throw Error('Invalid completed POG list');
  for(const r of rows)if(r.status==='completed'&&/^[A-Z0-9]{4}:\d{1,20}:20\d{2}-(?:0[1-9]|1[0-2])$/.test(r.revision_key))keys.add(r.revision_key);
  if(rows.length<300)return keys;
 }
 throw Error('Completed POG list too large');
}
async function save(g,field,value,old,api=root.PogPlacement.api){
 if(!g.key)throw Error('POG revision unavailable');const r=old||defaultRow;
 const due=field==='due';
 const body=due?{p_key:g.key,p_due:value||null,p_expected:r.due_date||null}:{p_key:g.key,p_status:value.status,p_name:value.name||null,p_expected_status:r.status,p_expected_name:r.completed_by||null};
 const result=await api(root.PogPlacement.BASE+'/rest/v1/rpc/pog_reset_'+(due?'due':'status'),{method:'POST',body:JSON.stringify(body)});
 if(!Array.isArray(result)||result.length!==1)throw Error('Someone changed this POG. Refresh and try again.');
 return result[0];
}
// Use the scanner's exact-SKU validation and no-store relay on both platforms.
let quoteBackoffUntil=0;
async function quotePrice(sku,signal,{priceUrl,exactPrice,freshPriceResponse}){
 const url=priceUrl(sku);if(!url||Date.now()<quoteBackoffUntil)return null;
 const controller=new AbortController(),abort=()=>controller.abort();
 if(signal?.aborted)return null;signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,10000);
 try{
  const res=await fetch(url,{credentials:'omit',signal:controller.signal,cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',headers:{Accept:'application/json'}});
  if(controller.signal.aborted)return null;
  if(!res.ok){
   if(res.status===429||res.status===403){const now=Date.now(),retry=res.headers.get('retry-after'),indicated=retry==null?NaN:/^\d+$/.test(retry)?now+Number(retry)*1000:Date.parse(retry);
    quoteBackoffUntil=Math.max(now+(res.status===429?60000:300000),Number.isFinite(indicated)?indicated:0)}
   return null;
  }
  if(!freshPriceResponse(res))return null;
  const text=await res.text();if(controller.signal.aborted||text.length>1000000)return null;
  return exactPrice(JSON.parse(text),sku);
 }catch(e){return null}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}
const exports={quotePrice,monthKey,monthLabel,monthChoices,localDay,type,palette,catalog,planWidth,mapWidths,layoutMatch,storeCatalog,locationFits,upcoming,revisionKey,revisionDate,revisionPriority,prioritizeLocations,dateOption,completedKeys,revisionOptions,revisionSegment,selectionLabel,mapHighlights,coverage,coverageLabel,fullBounds,exportPages,exportFilename,imagePdf,renderPdf,segments,monthly,status,statusText,color,geometry,mergeBounds,groupBounds,aisles,pointTargets,mapLabel,defaultRow,list,save,rect};
if(typeof module==='object'&&module.exports)module.exports=exports;else root.PogUtility=exports;
})(globalThis);
