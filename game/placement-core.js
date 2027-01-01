/* Store-specific supplemental placements. Never changes the official PDF index. */
(function(root){
'use strict';
const STORE='1518',KEY='sb_publishable_ZJcBvJAQyjtC18nR4mM4TQ_dPj3gAjS',BASE='https://sypbbocvdbqjkzdpbdty.supabase.co',TABLE=BASE+'/rest/v1/pog_placement_requests';
const digits=(raw)=>String(raw??'').trim().replace(/[\s-]/g,''),validUpc=raw=>/^[0-9]{8,14}$/.test(digits(raw)),validSku=raw=>/^[0-9]{7}$/.test(String(raw??'').trim());
const validSegment=v=>{const m=String(v??'').match(/^(\d+) of (\d+)$/);return !!m&&+m[1]>0&&+m[1]<=+m[2]&&+m[2]<=250};
const rect=b=>Array.isArray(b)?b:[b.x0,b.y0,b.x1,b.y1];
const boxKey=b=>rect(b).join(',');
const descriptorKey=h=>[h.kind,h.code,h.dbkey,h.segment,h.page,boxKey(h.crop)].join('|');
const rowKey=h=>[descriptorKey(h),h.sku,h.upc,h.location].join('|');
// A POG segment can have multiple table pages repeating the same diagram.
// Only candidate pages with identical revision and crop geometry are compared.
const segmentKey=h=>[h.kind,h.code,h.dbkey,h.segment,h.month||'',boxKey(h.crop)].join('|');
function segmentPages(ds,d){const key=segmentKey(d),seen=new Set(),out=[];for(const p of [descriptor(d),...ds])if(segmentKey(p)===key&&!seen.has(descriptorKey(p))){seen.add(descriptorKey(p));out.push(p)}return out}
function groupSegments(ds){const seen=new Set();return ds.filter(d=>{const k=segmentKey(d);if(seen.has(k))return false;seen.add(k);return true})}
function uniqueAnchors(rows){const seen=new Set();return rows.filter(h=>{const key=[h.sku,h.upc,h.location,...h.marks.map(boxKey).sort()].join('|');if(seen.has(key))return false;seen.add(key);return true})}
// PDF text often stores a vertical location label as separate glyphs. Recover
// complete labels without asking users to rebuild the existing barcode index.
function stackedGlyphs(content,viewport,crop){
 const [l,t,r,b]=rect(crop),m=viewport.transform,seen=new Set(),glyphs=[];
 for(const it of content.items||[]){
  if(!/^\d$/.test(it.str?.trim())||!it.transform)continue;
  const [a,z,c,d,e,f]=it.transform,h=(Math.abs(it.height)||Math.hypot(c,d))*.93,w=it.width;
  if(!(h>=1.6&&w>=.5)||Math.abs(m[1]*a+m[3]*z)>=Math.max(.1,Math.abs(m[0]*a+m[2]*z)*.12))continue;
  const x=m[0]*e+m[2]*f+m[4],y=m[1]*e+m[3]*f+m[5],top=y-h*.83/.93,bot=y+h*.10/.93;
  if(x+w/2<l||x+w/2>r||(top+bot)/2<t||(top+bot)/2>b)continue;
  const key=it.str.trim()+'|'+Math.round(x*5)+'|'+Math.round(top*5);if(seen.has(key))continue;seen.add(key);
  glyphs.push({label:it.str.trim(),x,y:top,w,h,r:[x,top,x+w,bot]});
 }
 const adjacent=(a,dir)=>{
  let best=null,gap=Infinity;
  for(const z of glyphs){if(z===a)continue;const dy=(z.y-a.y)*dir;if(z.w<a.w*.8||z.w>a.w*1.25||z.h<a.h*.8||z.h>a.h*1.25||Math.abs(z.x-a.x)>Math.max(.5,a.w*.2)||dy<a.h*.8||dy>a.h*1.65)continue;if(dy<gap){best=z;gap=dy}}
  return best;
 };
 const next=new Map(),prev=new Map();for(const g of glyphs){next.set(g,adjacent(g,1));prev.set(g,adjacent(g,-1))}
 const out=[];
 for(const g of glyphs){if(prev.get(g)&&next.get(prev.get(g))===g)continue;const chain=[g];let cur=g;
  while(next.get(cur)&&prev.get(next.get(cur))===cur&&chain.length<5){cur=next.get(cur);chain.push(cur)}
  if(chain.length<2||chain.length>4)continue;
  out.push({label:chain.map(a=>a.label).join(''),r:[Math.min(...chain.map(a=>a.r[0])),g.r[1],Math.max(...chain.map(a=>a.r[2])),cur.r[3]],w:g.w,h:g.h,pitch:(cur.y-g.y)/(chain.length-1)});
 }
 return out;
}
function restoreStackedLocations(rows,stacks=[]){
 const matches=(a,b)=>{const x=rect(a),y=rect(b);return x.every((v,i)=>Math.abs(v-y[i])<=Math.max(1.1,(y[2]-y[0])*.23))};
 const byLabel=new Map();for(const h of rows){const k=String(h.location);if(!byLabel.has(k))byLabel.set(k,[]);byLabel.get(k).push(...h.marks)}
 const confirmed=stacks.filter(s=>byLabel.get(s.label)?.some(m=>matches(m,s.r)));
 if(confirmed.length<2)return rows;
 const verified=stacks.filter(s=>confirmed.includes(s)||confirmed.some(v=>{
  const dx=Math.abs(s.r[0]-v.r[0]);
  return Math.abs(s.w/v.w-1)<.2&&Math.abs(s.h/v.h-1)<.2&&Math.abs(s.pitch/v.pitch-1)<.2&&Math.abs(s.r[1]-v.r[1])<Math.max(1.4,v.h*.23)&&dx>v.w*.75&&dx<v.w*12&&Math.abs(+s.label- +v.label)<=8;
 }));
 return rows.map(h=>{const recovered=verified.filter(s=>s.label===String(h.location)).map(s=>s.r);
  return recovered.length?{...h,marks:[...recovered,...h.marks.filter(m=>!recovered.some(r=>matches(m,r)))]}:h});
}
// Older PDF indexes can associate each text glyph of a stacked label with
// an unrelated single-digit product (e.g. 5 and 2 inside the true 52).
// Once identical diagram pages have been combined, suppress the fragments
// using the full indexed label's geometry. Never compare distinct diagrams.
// Keep true standalone labels and separate facings for the same location.
function completeLocationAnchors(rows){
 const full=[];
 for(const h of rows){const label=String(h.location);if(!/^\d{2,4}$/.test(label))continue;for(const mark of h.marks||[])full.push({label,r:rect(mark)})}
 const fragment=(label,r,p)=>{
  if(!/^\d{1,3}$/.test(label)||p.label.length<=label.length||!p.label.includes(label))return false;
  const [x0,y0,x1,y1]=r,[a,b,c,d]=p.r,w=x1-x0,h=y1-y0,pw=c-a,ph=d-b;
  if(!(w>0&&h>0&&pw>0&&ph>0))return false;
  // Vertical (not merely overlapping) labels: same narrow column, full
  // box contains the fragment, and extends by at least half a glyph.
  const tol=Math.max(.35,Math.min(1.1,w*.18)),overlap=Math.min(x1,c)-Math.max(x0,a);
  return ph>=h*1.5&&pw>=w*.75&&pw<=w*1.5&&overlap>=w*.79&&x0>=a-tol&&x1<=c+tol&&y0>=b-tol&&y1<=d+tol;
 };
 return rows.map(h=>({...h,marks:(h.marks||[]).filter(mark=>!full.some(p=>fragment(String(h.location),rect(mark),p)))})).filter(h=>h.marks.length);
}
const descriptor=h=>({kind:h.kind,code:h.code,dbkey:h.dbkey,segment:h.segment,month:h.month||'',page:h.page,crop:h.crop});
function descriptors(rows){
 const d=new Map();
 for(const h of rows)if(validSegment(h.segment)&&h.marks?.length&&validSku(h.sku)&&h.crop&&!d.has(descriptorKey(h)))d.set(descriptorKey(h),descriptor(h));
 return [...d.values()];
}
function anchors(rows,d){return rows.filter(h=>descriptorKey(h)===descriptorKey(d)&&h.marks?.length&&validSku(h.sku)&&/^[0-9]{7,14}$/.test(h.upc));}
function targets(index,ds,core=root.PogFloorplan){
 const by=new Map();
 for(const d of ds){const m=core.locate(index,d);if(!m||m.ambiguous)continue;
  const key=[d.code,m.r.join(','),m.precise||m.estimated?d.segment:'unconfirmed'].join('|');
  let t=by.get(key);if(!t){t={r:m.r,code:d.code,aisle:m.aisle||null,fixture:m.fixture||null,estimated:m.estimated,options:[]};by.set(key,t);}
  if(!t.options.some(o=>descriptorKey(o)===descriptorKey(d)))t.options.push(d);
 }
 return [...by.values()].map(t=>({...t,options:groupSegments(t.options)}));
}
function request(raw,sku,h,index,core=root.PogFloorplan){
 raw=digits(raw);sku=String(sku??'').trim();
 if(!validUpc(raw)||sku&&!validSku(sku)||!validSku(h.sku)||!validSegment(h.segment)||!h.marks?.length)throw Error('Select a valid product location and enter a valid UPC.');
 if(index?.storeId!==STORE)throw Error('Placements are enabled only for store 1518.');
 const m=core.locate(index,h);
 return {store_id:STORE,upc:raw,sku:sku||null,anchor_sku:h.sku,anchor_upc:h.upc,anchor_name:String(h.name||'Existing POG product').slice(0,160),code:h.code,kind:h.kind,dbkey:h.dbkey,segment:h.segment,location:h.location,month:h.month||'',aisle:m&&!m.ambiguous?m.aisle||null:null,fixture:m&&!m.ambiguous?m.fixture||null:null,map_date:index.date||''};
}
function matching(rows,raw,format,parser=root.Pog){
 const cleaned=digits(raw),exact=rows.filter(p=>digits(p.upc)===cleaned);
 if(exact.length)return exact;
 const keys=new Set(parser.keysFromScan(cleaned,format));if(!keys.size)return [];
 const candidates=rows.filter(p=>parser.keysFromScan(p.upc,'').some(k=>keys.has(k)));
 // A compressed/padded alias must never select between different submitted barcodes.
 return new Set(candidates.map(p=>digits(p.upc))).size===1?candidates:[];
}
function resolve(p,rows){
 const candidates=rows.filter(h=>h.kind===p.kind&&h.code===p.code&&h.sku===p.anchor_sku&&h.marks?.length&&validSegment(h.segment));
 const unique=list=>{const grouped=new Map();for(const h of list)grouped.set(rowKey(h),h);return [...grouped.values()]};
 const exact=unique(candidates.filter(h=>h.dbkey===p.dbkey&&h.segment===p.segment&&String(h.location)===p.location&&h.upc===p.anchor_upc));
 if(exact.length===1)return exact[0];if(exact.length>1)return null;
 const same=unique(candidates.filter(h=>h.segment===p.segment&&String(h.location)===p.location&&h.upc===p.anchor_upc));
 if(same.length===1)return same[0];if(same.length>1)return null;
 const moved=unique(candidates.filter(h=>h.upc===p.anchor_upc));
 return moved.length===1?moved[0]:null;
}
function supplemental(records,raw,format,rows,parser=root.Pog,skuMode=false){
 const chosen=skuMode?records.filter(p=>p.sku===String(raw).trim()):matching(records,raw,format,parser);
 const out=[],seen=new Set();for(const p of chosen){
  const h=resolve(p,rows);if(!h)continue;
  const id=[rowKey(h),p.upc,p.sku].join('|');if(seen.has(id))continue;seen.add(id);
  out.push({...h,sku:p.sku||'',upc:p.upc,name:'Associate-added product',note:'Approved placement · Shared with '+h.name,locations:[h.location],rows:[h.row],marks:[...h.marks],associatePlacement:true,sharedProduct:{name:h.name,sku:h.sku,upc:h.upc}});
 }
 return out;
}
// Keep the scanned identity separate from the verified planogram product.
// All public product links and prices on a result card use this reference.
function referenceProduct(h){return !h?null:h.associatePlacement?h.sharedProduct||null:h;}
function referenceSku(h){return String(referenceProduct(h)?.sku||'');}
function resultDetails(h){
 const planogram=[h.pog,h.kind.toUpperCase()+' · '+(h.month||'Date not listed'),'Segment '+h.segment,'DBKey '+h.dbkey,'Page '+h.page,'Locations '+h.locations.join(', ')];
 if(!h.associatePlacement)return [h.name,h.pog,h.kind.toUpperCase()+' · '+(h.month||'Date not listed'),'Segment '+h.segment,'SKU '+h.sku,'UPC '+h.upc,'DBKey '+h.dbkey,'Page '+h.page,'Locations '+h.locations.join(', ')];
 const shared=referenceProduct(h);
 return ['Associate-added product','Scanned UPC '+h.upc,'Scanned SKU '+(h.sku||'Not provided'),'','Shared planogram product',shared?.name||'Unknown','Shared SKU '+(shared?.sku||'Not available'),'POG UPC '+(shared?.upc||'Not available'),'',...planogram];
}
async function api(path,opts={},token=''){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
 try{const res=await fetch(path,{...opts,signal:controller.signal,cache:'no-store',credentials:'omit',redirect:'error',headers:{apikey:KEY,...token&&{Authorization:'Bearer '+token},'Content-Type':'application/json',...opts.headers}});
 const body=await res.text();let data;try{data=body?JSON.parse(body):null}catch{data=null}
 if(!res.ok){const err=Error(data?.message||data?.msg||data?.error_description||data?.error||'Server unavailable ('+res.status+')');err.status=res.status;err.code=data?.code;throw err}return data;
 }finally{clearTimeout(timer)}
}
async function list(status='approved',token=''){
 const out=[];for(let offset=0;offset<10000;offset+=500){const chunk=await api(TABLE+'?store_id=eq.'+STORE+(status?'&status=eq.'+status:'')+'&select=*&order=created_at.desc&limit=500&offset='+offset,{},token);if(!Array.isArray(chunk))throw Error('Invalid placement list');out.push(...chunk);if(chunk.length<500)return out;}throw Error('Too many placement records');
}
async function submit(p){try{await api(TABLE,{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify(p)});return 'Placement request sent to Brennan.'}catch(e){if(e.code==='23505')return 'A request for this UPC and location already exists.';throw e}}
const exports={STORE,KEY,BASE,TABLE,digits,validUpc,validSku,validSegment,descriptorKey,rowKey,segmentKey,segmentPages,groupSegments,uniqueAnchors,stackedGlyphs,restoreStackedLocations,completeLocationAnchors,descriptors,anchors,targets,request,matching,resolve,supplemental,referenceProduct,referenceSku,resultDetails,api,list,submit,rect};
if(typeof module==='object'&&module.exports)module.exports=exports;else root.PogPlacement=exports;
})(globalThis);
