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
 // First row has a left arrow; second row has a right arrow. Assert actual coordinates,
 // including the offsets of split ranges, rather than just the 'precise' flag.
 assert.equal(first.dir,-1);assert.equal(second.dir,1);
 assert.deepEqual(first.r,[first.boundaries[0],first.r[1],first.boundaries[1],first.r[3]]);
 assert.deepEqual(second.r,[second.boundaries[0],second.r[1],second.boundaries[1],second.r[3]]);
 for(const [segment,expected] of [['2 of 4',1],['3 of 4',1]]){const m=core.locate(ix,{code:'TEST',segment});assert.equal(m.r[0],m.boundaries[expected]);assert.equal(m.r[2],m.boundaries[expected+1]);}
 // DTPL regression: eight 4-foot sections, raw left-pointing arrow from the cached v1 index.
 // Segment 7 belongs to the seventh physical section, not the second.
 const fixture={code:'DTPL',r:[100,200,260,210],axis:0,dir:-1,range:null,aisle:5,boundaries:[100,120,140,160,180,200,220,240,260]};
 const cached={version:1,date:'2026-12-27',placements:[fixture]};
 for(const dir of [-1,1])for(let n=1;n<=8;n++){const z={...fixture,dir};
  const found=core.locate({...cached,placements:[z]},{code:'DTPL',segment:n+' of 8',month:'May 2026'});
  const expected=dir<0?n-1:8-n;assert.equal(found.aisle,5);assert.equal(found.precise,true);assert.deepEqual(found.r,[z.boundaries[expected],200,z.boundaries[expected+1],210]);
 }
 assert.deepEqual(core.locate(cached,{code:'DTPL',segment:'7 of 8'}).r,[220,200,240,210]);
 // No reliable direction or incomplete notches: show entire footprint instead of guessing.
 for(const z of [{...fixture,dir:0},{...fixture,boundaries:[100,260]}]){const m=core.locate({...cached,placements:[z]},{code:'DTPL',segment:'7 of 8'});assert.equal(m.precise,false);assert.deepEqual(m.r,fixture.r);}
 // Vertical fixtures use the same raw arrow convention along the y axis.
 for(const dir of [-1,1]){const z={...fixture,r:[50,100,60,260],axis:1,dir};const m=core.locate({...cached,placements:[z]},{code:'DTPL',segment:'7 of 8'});assert.deepEqual(m.r,dir<0?[50,220,60,240]:[50,120,60,140]);}
 assert.equal(first.aisle,41);assert.equal(second.aisle,52);assert.equal(second.outdated,true);assert.equal(first.precise,true);assert.equal(second.precise,true);assert.ok(first.r[2]-first.r[0]<40);assert.equal(core.locate(ix,{code:'TEST',segment:'5 of 4'}),null);
 assert.equal(core.locate(ix,{code:'WALL',segment:'1 of 1'}).aisle,null);
 assert.equal(core.locate(ix,{code:'BBBB',segment:'1 of 1'}).aisle,41);
 assert.equal(core.locate(await parse(true),{code:'BBBB',segment:'1 of 1'}).aisle,52);
 assert.equal(core.locate(ix,{code:'ZZZZ'}),null);assert.equal(core.locate(null,{code:'TEST'}),null);
 await assert.rejects(()=>parse(false,{...profile,storeId:'other'}),/different store/);
 assert.throws(()=>core.validProfile({...profile,aisles:{A01A:1,A02A:1}}),/Invalid aisle/);
 assert.equal(core.locate({...ix,placements:[...ix.placements,{...ix.placements.find(z=>z.code==='BBBB')}]},{code:'BBBB'}).ambiguous,true);
 console.log('Floorplan: real embedded PDF.js vector parsing, aisle profile validation, moved POG, exact coordinates for both arrow directions, split ranges, vertical and cached maps, unnumbered fixture, map age, no map, ambiguity passed.');
 if(process.argv[2]&&process.argv[3]){
  const resources=JSON.parse(html.match(/id="asset-json">([\s\S]*?)<\/script>/)[1]);
  class EmbeddedDataFactory{async fetch({filename}){if(!Object.hasOwn(resources,filename))throw Error('Missing embedded PDF resource: '+filename);return new Uint8Array(Buffer.from(resources[filename],'base64'));}}
  doc=await pdf.getDocument({data:new Uint8Array(fs.readFileSync(process.argv[2])),verbosity:0,isEvalSupported:false,useWorkerFetch:false,cMapPacked:true,cMapUrl:'embedded:/cmaps/',standardFontDataUrl:'embedded:/fonts/',wasmUrl:'embedded:/wasm/',BinaryDataFactory:EmbeddedDataFactory}).promise;
  try{
   const p=await doc.getPage(1),t=await p.getTextContent(),ops=await p.getOperatorList(),v=p.getViewport({scale:1});
   const actual=core.build(core.geometry(t.items,ops,pdf.OPS,v),JSON.parse(fs.readFileSync(process.argv[3],'utf8')));
   if(actual.storeId==='1518'&&actual.date==='2026-12-27'){
    const m=core.locate(actual,{code:'DTPL',segment:'7 of 8',month:'May 2026'});
    assert.ok(m&&m.precise,'DTPL segment 7 should be identifiable on reported map');
    assert.equal(m.aisle,5);assert.equal(m.axis,0);assert.equal(m.dir,-1);assert.equal(m.boundaries.length,9);
    assert.equal(m.r[0],m.boundaries[6]);assert.equal(m.r[2],m.boundaries[7]);
    console.log('Real release regression: DTPL / aisle 5 / 7 of 8 selects seventh section from left, not second.');
   }
   console.log('Release floorplan indexed; '+actual.markers.length+' numbered fixtures, '+actual.placements.length+' placements (directional coordinates covered by synthetic tests).');
  }finally{await doc.destroy();doc=null;}
 }
 }finally{if(doc)await doc.destroy();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
