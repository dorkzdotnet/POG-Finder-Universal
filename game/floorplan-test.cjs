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
 // First label is below its row; second is above. Opposite shelf faces,
 // not the arrow direction, determine the highlighted coordinates.
 assert.equal(first.segmentOrder,1);assert.equal(second.segmentOrder,-1);
 assert.deepEqual(first.r,[first.boundaries[0],first.r[1],first.boundaries[1],first.r[3]]);
 assert.deepEqual(second.r,[second.boundaries[0],second.r[1],second.boundaries[1],second.r[3]]);
 for(const [segment,expected] of [['2 of 4',1],['3 of 4',1]]){const m=core.locate(ix,{code:'TEST',segment});assert.equal(m.r[0],m.boundaries[expected]);assert.equal(m.r[2],m.boundaries[expected+1]);}
 // Two user-reported cases: both label positions below the shelf, but opposite arrows.
 const fixture={code:'DTPL',fixture:'A03A',r:[100,200,260,210],axis:0,dir:-1,range:null,aisle:5,boundaries:[100,120,140,160,180,200,220,240,260]};
 const cached={version:1,date:'2026-12-27',width:792,placements:[fixture],markers:[{id:'A03A',feet:44,horizontal:true,p:[180,220],aisle:5}]};
 assert.deepEqual(core.locate(cached,{code:'DTPL',segment:'7 of 8'}).r,[220,200,240,210]);
 const cg={...fixture,code:'CG3Z',fixture:'A16A',aisle:16,dir:1,r:[100,200,180,210],boundaries:[100,120,140,160,180]};
 assert.deepEqual(core.locate({...cached,placements:[cg],markers:[{id:'A16A',feet:44,horizontal:true,p:[140,220],aisle:16}]},{code:'CG3Z',segment:'1 of 4'}).r,[100,200,120,210]);
 // Both arrows including none, both shelf sides, every segment (never screen-left
 // by default), first on new indexes and again on pre-update cached indexes.
 for(const dir of [-1,0,1])for(const side of [-1,1])for(let n=1;n<=8;n++){
  const marker={...cached.markers[0],p:[180,side===1?220:190]},expected=side===1?n-1:8-n;
  for(const fresh of [false,true]){
   const z={...fixture,dir,...(fresh?{segmentOrder:side}:{})};
   const found=core.locate({...cached,placements:[z],markers:[marker]},{code:'DTPL',segment:n+' of 8',month:'May 2026'});
   assert.equal(found.aisle,5);assert.equal(found.precise,true);assert.deepEqual(found.r,[z.boundaries[expected],200,z.boundaries[expected+1],210]);
  }
 }
 // No reliable shelf side, ambiguous markers, old unnumbered walls, or missing
 // notches: show the entire footprint instead of guessing.
 for(const index of [{...cached,markers:[]},{...cached,markers:[...cached.markers,{...cached.markers[0],p:[180,190]}]},{...cached,placements:[{...fixture,segmentOrder:0}]},{...cached,placements:[{...fixture,fixture:null}]},{...cached,markers:[{...cached.markers[0],p:[180,400]}]},{...cached,placements:[{...fixture,boundaries:[100,260]}]}]){
  const m=core.locate(index,{code:'DTPL',segment:'7 of 8'});assert.equal(m.precise,false);assert.deepEqual(m.r,fixture.r);
 }
 // Facing a vertical shelf from the map's left starts at its top; from the
 // map's right starts at its bottom. Raw arrow never establishes the order.
 for(const dir of [-1,0,1])for(const side of [-1,1]){
  const r=[50,100,60,260],p=[side===1?40:70,180],z={...fixture,r,axis:1,dir,segmentOrder:core.sideOrder(1,r,p)};
  assert.equal(z.segmentOrder,side);
  const m=core.locate({...cached,placements:[z]},{code:'DTPL',segment:'7 of 8'});assert.deepEqual(m.r,side===1?[50,220,60,240]:[50,120,60,140]);
 }
 for(const [code,expected,slot] of [['VRT1',1,0],['VRT2',-1,3]]){
  const m=core.locate(ix,{code,segment:'1 of 4'});
  assert.ok(m&&m.precise,code+' vertical vector fixture must parse');assert.equal(m.axis,1);assert.equal(m.segmentOrder,expected);
  assert.equal(m.r[1],m.boundaries[slot]);assert.equal(m.r[3],m.boundaries[slot+1]);
 }
 assert.equal(core.sideOrder(0,fixture.r,[180,205]),0);
 assert.equal(core.sideOrder(1,[50,100,60,260],[55,180]),0);
 assert.equal(first.aisle,41);assert.equal(second.aisle,52);assert.equal(second.outdated,true);assert.equal(first.precise,true);assert.equal(second.precise,true);assert.ok(first.r[2]-first.r[0]<40);assert.equal(core.locate(ix,{code:'TEST',segment:'5 of 4'}),null);
 assert.equal(core.locate(ix,{code:'WALL',segment:'1 of 1'}).aisle,null);
 assert.equal(core.locate(ix,{code:'BBBB',segment:'1 of 1'}).aisle,41);
 assert.equal(core.locate(await parse(true),{code:'BBBB',segment:'1 of 1'}).aisle,52);
 assert.equal(core.locate(ix,{code:'ZZZZ'}),null);assert.equal(core.locate(null,{code:'TEST'}),null);
 await assert.rejects(()=>parse(false,{...profile,storeId:'other'}),/different store/);
 assert.throws(()=>core.validProfile({...profile,aisles:{A01A:1,A02A:1}}),/Invalid aisle/);
 assert.equal(core.locate({...ix,placements:[...ix.placements,{...ix.placements.find(z=>z.code==='BBBB')}]},{code:'BBBB'}).ambiguous,true);
 console.log('Floorplan: real embedded PDF.js vector parsing, aisle profile validation, moved POG, customer-facing segment order, both shelf sides regardless of arrows, split ranges, vertical and cached maps, unnumbered fixture, map age, no map, ambiguity passed.');
 if(process.argv[2]&&process.argv[3]){
  const resources=JSON.parse(html.match(/id="asset-json">([\s\S]*?)<\/script>/)[1]);
  class EmbeddedDataFactory{async fetch({filename}){if(!Object.hasOwn(resources,filename))throw Error('Missing embedded PDF resource: '+filename);return new Uint8Array(Buffer.from(resources[filename],'base64'));}}
  doc=await pdf.getDocument({data:new Uint8Array(fs.readFileSync(process.argv[2])),verbosity:0,isEvalSupported:false,useWorkerFetch:false,cMapPacked:true,cMapUrl:'embedded:/cmaps/',standardFontDataUrl:'embedded:/fonts/',wasmUrl:'embedded:/wasm/',BinaryDataFactory:EmbeddedDataFactory}).promise;
  try{
   const p=await doc.getPage(1),t=await p.getTextContent(),ops=await p.getOperatorList(),v=p.getViewport({scale:1});
   const actual=core.build(core.geometry(t.items,ops,pdf.OPS,v),JSON.parse(fs.readFileSync(process.argv[3],'utf8')));
   if(actual.storeId==='1518'&&actual.date==='2026-12-27'){
    for(const [code,aisle,segment,slot,total] of [['DTPL',5,'7 of 8',6,8],['CG3Z',16,'1 of 4',0,4]]){
     // Also verify a simulated old on-device map with no stored segmentOrder.
     const legacy={...actual,placements:actual.placements.map(({segmentOrder,...z})=>z)};
     for(const index of [actual,legacy]){
      const m=core.locate(index,{code,segment,month:'May 2026'});
      assert.ok(m&&m.precise,code+' should be identifiable on reported map');
      assert.equal(m.aisle,aisle);assert.equal(m.axis,0);assert.equal(m.boundaries.length,total+1);
      assert.equal(m.r[0],m.boundaries[slot]);assert.equal(m.r[2],m.boundaries[slot+1]);
     }
     console.log('Real release regression: '+code+' / aisle '+aisle+' / '+segment+' selects physical section '+(slot+1)+' from left on current and cached index.');
    }
    // Check every numbered placement with established facing geometry on
    // both sides of the aisle, independent of its printed arrow.
    let increasing=0,decreasing=0,unknown=0;
    for(const z of actual.placements.filter(z=>z.aisle)){
     const order=core.placementOrder(actual,z);
     if(order===1)increasing++;else if(order===-1)decreasing++;else unknown++;
    }
    assert.ok(increasing>0&&decreasing>0,'actual store must cover both facing orientations');
    console.log('Actual numbered placements: '+increasing+' increasing, '+decreasing+' decreasing, '+unknown+' uncertain.');
   }
   console.log('Release floorplan indexed; '+actual.markers.length+' numbered fixtures, '+actual.placements.length+' placements (directional coordinates covered by synthetic tests).');
  }finally{await doc.destroy();doc=null;}
 }
 }finally{if(doc)await doc.destroy();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
