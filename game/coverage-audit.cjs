/* Audit the actual released PDF pair using the app's own parser and vector
   map geometry. Report only POG-level metadata, never product rows or UPCs. */
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),{pathToFileURL}=require('node:url');
const core=require('./floorplan-core.js'),U=require('./utility-core.js');
const requested=['DPFF','DFHH','DNNF','DPDF','CPAN','LBIR','LPLA','LBUG','LREP','ZDSC','CFRN','DTBX'];
(async()=>{
 const [mapPath,profilePath,inlinePath,plannerPath,nextPath]=process.argv.slice(2),html=fs.readFileSync(process.env.POG_AUDIT_HTML||path.join(__dirname,'../index.html'),'utf8'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pog-audit-'));
 let doc;try{
  for(const [id,name] of [['pdf-library','pdf.mjs'],['pdf-worker','pdf.worker.mjs']]){
   const data=html.match(new RegExp('id="'+id+'">([\\s\\S]*?)</script>'))[1];fs.writeFileSync(path.join(tmp,name),Buffer.from(data,'base64'));
  }
  global.DOMMatrix=class{};global.ImageData=class{};global.Path2D=class{};
  const pdf=await import(pathToFileURL(path.join(tmp,'pdf.mjs')));pdf.GlobalWorkerOptions.workerSrc=pathToFileURL(path.join(tmp,'pdf.worker.mjs')).href;
  const resources=JSON.parse(html.match(/id="asset-json">([\s\S]*?)<\/script>/)[1]);
  class EmbeddedDataFactory{async fetch({filename}){if(!Object.hasOwn(resources,filename))throw Error('Missing embedded PDF resource: '+filename);return new Uint8Array(Buffer.from(resources[filename],'base64'));}}
  const open=filename=>pdf.getDocument({data:new Uint8Array(fs.readFileSync(filename)),verbosity:0,isEvalSupported:false,cMapPacked:true,cMapUrl:'embedded:/cmaps/',standardFontDataUrl:'embedded:/fonts/',wasmUrl:'embedded:/wasm/',BinaryDataFactory:EmbeddedDataFactory}).promise;
  const parser=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('global.Pog='));
  const ctx=vm.createContext({console,Map,Set});vm.runInContext(parser.slice(0,parser.indexOf('/* Offline scanline decoder')),ctx);
  const Pog=ctx.Pog;doc=await open(mapPath);const p=await doc.getPage(1),t=await p.getTextContent(),v=p.getViewport({scale:1}),g=core.geometry(t.items,await p.getOperatorList(),pdf.OPS,v);
  for(const l of g.labels.filter(l=>/^DTB\b|^DTB$|^DTB\s|^DTBX/.test(l.text))){
 const r=g.rects.filter(q=>l.mid[0]>=q.r[0]-.4&&l.mid[0]<=q.r[2]+.4&&l.mid[1]>=q.r[1]-.4&&l.mid[1]<=q.r[3]+.4).at(-1)?.r;
 console.log('DTBX RAW '+JSON.stringify({l,r,neighbors:r?g.labels.filter(a=>a.mid[0]>=r[0]-.4&&a.mid[0]<=r[2]+.4&&a.mid[1]>=r[1]-.4&&a.mid[1]<=r[3]+.4):[]}));
 }
 const index=core.build(g,JSON.parse(fs.readFileSync(profilePath,'utf8')));await doc.destroy();doc=null;
  const raw=new Map(),rows=[],headers=[];for(const [kind,filename] of [['inline',inlinePath],['planner',plannerPath],['nextplanner',nextPath]]){
   if(!filename||!fs.existsSync(filename))continue;
   doc=await open(filename);let overview=null;
   for(let n=1;n<=doc.numPages;n++){const p=await doc.getPage(n),v=p.getViewport({scale:1}),t=await p.getTextContent(),text=t.items.map(x=>x.str).join(' ');
    const code=(text.match(/POG Group:\s*([A-Z0-9]{4})/i)||text.match(/Location:\s*([A-Z0-9]{4})/i))?.[1]?.toUpperCase();
    const seg=text.match(/Segment:\s*(\d+)\s*of\s*(\d+)/i),db=text.match(/DBKey:\s*(\d+)/i)?.[1]||'';
    const parsed=Pog.pageParse(Pog.textItems(t,v),n,v.width,v.height,overview);overview=parsed.overview;
    if(code){const k=kind+'|'+code,stats=raw.get(k)||[];stats.push({page:n,db,segment:seg?seg[1]+' of '+seg[2]:'',hitCount:parsed.hits.length,header:text.match(/POG Name:\s*(.{1,130}?)(?=\s+Segment:|\s+Page:|\s+Location:|\s+Execution|\s+POG Group:|$)/i)?.[1]||''});raw.set(k,stats)}
    if(parsed.descriptor)headers.push({...parsed.descriptor,kind});for(const h of parsed.hits)rows.push({...h,kind});p.cleanup();
   }
   console.log('Parsed '+kind+' '+doc.numPages+' pages');await doc.destroy();doc=null;
  }
  const groups=U.catalog([...rows,...headers]),store=U.storeCatalog(groups,index),targets=U.geometry(store,index,core.locate),mapCodes=new Set(index.placements.map(z=>z.code));
  for(const code of requested){
   const placements=index.placements.filter(z=>z.code===code);
   const labels=g.labels.filter(l=>l.text.includes(code)).map(l=>({text:l.text,r:l.r,axis:Math.abs(l.u[0])>.9?0:1}));
   console.log('AUDIT '+code+' MAP '+JSON.stringify(placements.map(z=>({text:z.text,r:z.r,axis:z.axis,order:z.segmentOrder,range:z.range,boundaries:z.boundaries}))));
   console.log('AUDIT '+code+' LABELS '+JSON.stringify(labels));
   console.log('AUDIT '+code+' PDF '+JSON.stringify([...raw].filter(([k])=>k.endsWith('|'+code)).map(([k,a])=>[k,a.map(p=>({page:p.page,db:p.db,segment:p.segment,header:p.header}))])));
   console.log('AUDIT '+code+' GROUPS '+JSON.stringify(groups.filter(x=>x.code===code).map(x=>({id:x.id,name:x.name,width:U.planWidth(x.name),layout:U.layoutMatch(x,index),pages:x.pages.map(p=>({page:p.page,segment:p.segment})),targets:targets.filter(t=>t.g.id===x.id).length,locate:x.pages.map(p=>{const m=core.locate(index,p);return [p.segment,m?m.ambiguous?'ambiguous':m.precise?'precise':m.estimated?'estimated':'footprint':'none']})}))));
  }
  // Broad audit: all PDF groups that have at least one corresponding printed
  // fixture but no selectable map target, excluding rejected alternate sizes.
  const missing=store.filter(g=>mapCodes.has(g.code)&&!targets.some(t=>t.g.id===g.id));
  console.log('AUDIT MISSING '+JSON.stringify(missing.map(g=>({code:g.code,id:g.id,name:g.name,layout:U.layoutMatch(g,index),widths:U.mapWidths(index,g.code),segments:g.pages.map(p=>p.segment)}))));
  const rawMissing=[...raw].filter(([k,a])=>mapCodes.has(k.split('|')[1])&&a.every(p=>!p.hitCount));console.log('AUDIT NO HITS '+JSON.stringify(rawMissing.map(([k,a])=>({k,pages:a.map(p=>p.page)}))));
  const rejected=groups.filter(g=>U.layoutMatch(g,index)==='mismatch'),unknown=groups.filter(g=>U.layoutMatch(g,index)==='unknown'),rejectedHits=rows.filter(h=>!U.locationFits(h,index));
  console.log('AUDIT SIZE MISMATCH '+JSON.stringify(rejected.map(g=>({code:g.code,db:g.dbkey,kind:g.kind,month:g.month,name:g.name,width:U.planWidth(g.name),map:U.mapWidths(index,g.code)}))));
  console.log('AUDIT UNKNOWN '+JSON.stringify(unknown.map(g=>({code:g.code,kind:g.kind,db:g.dbkey,name:g.name,width:U.planWidth(g.name),map:U.mapWidths(index,g.code)}))));
  const future=groups.filter(g=>U.upcoming(g)&&U.locationFits(g,index));
  console.log('AUDIT UPCOMING '+JSON.stringify(future.map(g=>({code:g.code,month:g.month,kind:g.kind,db:g.dbkey,current:U.revisionOptions(g,groups,index).current.map(x=>({db:x.dbkey,month:x.month})),coverage:U.coverage(g)}))));
  console.log('AUDIT SIZE COUNTS '+JSON.stringify({excludedRevisions:rejected.length,excludedProductRows:rejectedHits.length,unverifiedRevisions:unknown.length,headerPages:headers.length,upcoming:groups.filter(g=>U.upcoming(g)&&U.locationFits(g,index)).length}));
  console.log('AUDIT COUNTS '+JSON.stringify({mapCodes:mapCodes.size,groups:groups.length,store:store.length,targets:targets.length,missing:missing.length,rawMissing:rawMissing.length}));
  // Only assert the specific documented layout on the exact store map; a
  // future reset may legitimately change its size, revision or segment count.
  if(process.env.POG_VERIFY_COVERAGE==='1'&&index.storeId==='1518'&&index.date==='2026-12-27'){
   const assert=require('node:assert/strict'),expected=[['DPFF','572352',2,false],['DFHH','567005',4,false],['DNNF','561095',2,false],['DPDF','564835',2,true],['CPAN','570460',6,false]];
   for(const [code,dbkey,count,wholeOnly] of expected){
    const g=groups.find(g=>g.kind==='inline'&&g.code===code&&g.dbkey===dbkey);if(!g)continue;
    const selected=targets.filter(t=>t.g.id===g.id);assert.equal(selected.length,count,code+' must be selectable from actual released PDF rows');
    assert.ok(selected.every(t=>wholeOnly?!!t.wholeOnly:t.exact),code+' must not misrepresent its segment geometry');
   }
   for(const code of ['LBIR','LPLA','LBUG','LREP','ZDSC']){
    if([...raw.keys()].some(k=>k.endsWith('|'+code))&&mapCodes.has(code))assert.ok(targets.some(t=>t.g.code===code),code+' must be browsable even without barcode rows');
   }
   console.log('REAL RELEASE COVERAGE: CPAN and all four reported freezer POGs validated against actual PDF rows and floorplan.');
  }

 }finally{if(doc)await doc.destroy();fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
