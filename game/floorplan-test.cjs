const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),core=require('./floorplan-core'),{makeFloorplan,profile}=require('./floorplan-fixture.cjs');
(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pog-floorplan-'));let doc;
 try{
 const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 for(const [id,name] of [['pdf-library','pdf.mjs'],['pdf-worker','pdf.worker.mjs']]){const data=html.match(new RegExp('id="'+id+'">([\\s\\S]*?)</script>'))[1];fs.writeFileSync(path.join(tmp,name),Buffer.from(data,'base64'));}
 global.DOMMatrix=class{};global.ImageData=class{};global.Path2D=class{};
 const pdf=await import(pathToFileURL(path.join(tmp,'pdf.mjs')));pdf.GlobalWorkerOptions.workerSrc=pathToFileURL(path.join(tmp,'pdf.worker.mjs')).href;
 async function parse(moved,prof=profile){doc=await pdf.getDocument({data:new Uint8Array(makeFloorplan(moved)),verbosity:0}).promise;const p=await doc.getPage(1),t=await p.getTextContent(),ops=await p.getOperatorList(),v=p.getViewport({scale:1}),g=core.geometry(t.items,ops,pdf.OPS,v);try{return core.build(g,prof);}finally{await doc.destroy();doc=null;}}
 const ix=await parse(false);assert.equal(ix.storeId,'9999');assert.equal(ix.date,'2026-12-01');assert.equal(ix.markers.length,2);
 const first=core.locate(ix,{code:'TEST',segment:'1 of 4',month:'December 2026'}),second=core.locate(ix,{code:'TEST',segment:'4 of 4',month:'January 2027'});
 assert.equal(first.aisle,41);assert.equal(second.aisle,52);assert.equal(second.outdated,true);assert.equal(first.precise,true);assert.equal(second.precise,true);assert.ok(first.r[2]-first.r[0]<40);assert.equal(core.locate(ix,{code:'TEST',segment:'5 of 4'}),null);
 assert.equal(core.locate(ix,{code:'WALL',segment:'1 of 1'}).aisle,null);
 assert.equal(core.locate(ix,{code:'BBBB',segment:'1 of 1'}).aisle,41);
 assert.equal(core.locate(await parse(true),{code:'BBBB',segment:'1 of 1'}).aisle,52);
 assert.equal(core.locate(ix,{code:'ZZZZ'}),null);assert.equal(core.locate(null,{code:'TEST'}),null);
 await assert.rejects(()=>parse(false,{...profile,storeId:'other'}),/different store/);
 assert.throws(()=>core.validProfile({...profile,aisles:{A01A:1,A02A:1}}),/Invalid aisle/);
 assert.equal(core.locate({...ix,placements:[...ix.placements,{...ix.placements.find(z=>z.code==='BBBB')}]},{code:'BBBB'}).ambiguous,true);
 console.log('Floorplan: real embedded PDF.js vector parsing, aisle profile validation, moved POG, segment boundaries, unnumbered fixture, map age, no map, ambiguity passed.');
 }finally{if(doc)await doc.destroy();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
