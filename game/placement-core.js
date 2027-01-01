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
  out.push({...h,sku:p.sku||'',upc:p.upc,name:'Associate-added product',note:'Approved placement · Shared with '+h.name,locations:[h.location],rows:[h.row],marks:[...h.marks],associatePlacement:true});
 }
 return out;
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
const exports={STORE,KEY,BASE,TABLE,digits,validUpc,validSku,validSegment,descriptorKey,rowKey,segmentKey,segmentPages,groupSegments,uniqueAnchors,completeLocationAnchors,descriptors,anchors,targets,request,matching,resolve,supplemental,api,list,submit,rect};
if(typeof module==='object'&&module.exports)module.exports=exports;else root.PogPlacement=exports;
})(globalThis);
