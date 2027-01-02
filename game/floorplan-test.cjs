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
 assert.equal(ix.geometryRevision,4);
 for(const code of ['MDA1','MDA2','MDA3','MDA4','MDA5','MDA6','DMP2']){
  const m=core.locate(ix,{code,segment:'1 of 1'});assert.ok(m&&m.precise,code+' wrapped fixture must be recognized');
 }
 for(const code of ['MDA7','NOGO'])assert.equal(core.locate(ix,{code,segment:'1 of 1'}),null,'Do not merge unrelated labels');
 const displayCodes=['MDA1','MDA2','MDA3','MDA4','MDA5','MDA6','DMP2'];
 const targets=require('./placement-core.js').targets(ix,displayCodes.map((code,i)=>({code,kind:'inline',dbkey:'display-'+i,segment:'1 of 1',page:i+1,crop:{x0:1,y0:1,x1:2,y1:2}})),core);
 assert.equal(targets.length,displayCodes.length,'Wrapped fixtures must be selectable');
 assert.equal(new Set(targets.map(t=>t.r.join(','))).size,displayCodes.length,'Each fixture needs its own tap target');
 const U=require('./utility-core.js'),groups=U.catalog(displayCodes.map((code,i)=>({code,kind:'inline',dbkey:'display-'+i,pog:'DISPLAY',month:'December 2026',segment:'1 of 1',page:i+1,crop:[1,1,2,2]})));
 assert.equal(U.geometry(U.storeCatalog(groups,ix),ix,core.locate).length,displayCodes.length,'Utility floorplan must include all compact fixtures');
 console.log('Wrapped display fixture labels, isolated adjacent fixtures and map selection: PASS');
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
 // No reliable shelf side, ambiguous markers, old unnumbered walls:
 // show the entire footprint instead of guessing orientation.
 for(const index of [{...cached,markers:[]},{...cached,markers:[...cached.markers,{...cached.markers[0],p:[180,190]}]},{...cached,placements:[{...fixture,segmentOrder:0}]},{...cached,placements:[{...fixture,fixture:null}]},{...cached,markers:[{...cached.markers[0],p:[180,400]}]}]){
  const m=core.locate(index,{code:'DTPL',segment:'7 of 8'});assert.equal(m.precise,false);assert.deepEqual(m.r,fixture.r);
 }
 // Seven-segment footprint with no vector ticks (or missing tick array).
 const toy={...fixture,code:'DTAC',r:[100,200,240,210],segmentOrder:1,boundaries:[100,240]};
 for(const order of [-1,1])for(let n=1;n<=7;n++){
  const z={...toy,segmentOrder:order},idx=order===1?n-1:7-n;
  const m=core.locate({...cached,placements:[z]},{code:'DTAC',segment:n+' of 7'});
  assert.equal(m.precise,false);assert.equal(m.estimated,true);assert.deepEqual(m.r,[100+idx*20,200,120+idx*20,210]);
 }
 const missing={...toy,boundaries:undefined};
 assert.equal(core.locate({...cached,placements:[missing]},{code:'DTAC',segment:'1 of 7'}).estimated,true);
 // Partial notches anchor nearby mathematical divisions. Keep real unequal
 // complete notches, ignore untrustworthy marks, don't guess unknown direction.
 const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,actual+' != '+expected);
 const partial=core.segmentBounds(100,240,[100,141,199,240],7,3,1);assert.equal(partial.estimated,true);close(partial.low,141);close(partial.high,141+58/3);
 assert.deepEqual(core.segmentBounds(100,240,[100,118,139,161,179,200,223,240],7,3,1),{low:139,high:161,estimated:false});
 assert.deepEqual(core.segmentBounds(100,240,[100,119,121,130,240],7,1,1),{low:100,high:120,estimated:true});
 assert.equal(core.segmentBounds(100,240,[100,240],7,1,0),null);
 assert.equal(core.segmentBounds(100,240,[100,240],7,8,1),null);
 assert.equal(core.segmentBounds(100,100,[],7,1,1),null);
 assert.equal(core.segmentBounds(100,240,[],2.5,1,1),null);
 // Split POG: local range 3–5 of 8 occupies a 3-segment rectangle.
 for(const order of [-1,1]){
  const z={...toy,segmentOrder:order,range:[3,5,8],r:[100,200,160,210],boundaries:[100,160]};
  const a=core.locate({...cached,placements:[z]},{code:'DTAC',segment:'3 of 8'});
  assert.equal(a.estimated,true);assert.deepEqual(a.r,order===1?[100,200,120,210]:[140,200,160,210]);
  assert.equal(core.locate({...cached,placements:[z]},{code:'DTAC',segment:'2 of 8'}),null);
 }
 // A POG split by a non-shelf gap: printed ranges run opposite to
 // the customer-facing order. Reorder the blocks, then subdivide each
 // independently. Exercise both axes and both shelf-facing directions.
 for(const axis of [0,1])for(const order of [-1,1]){
  const rect=(lo,hi,edge=200)=>axis===0?[lo,edge,hi,edge+10]:[edge,lo,edge+10,hi];
  const one={...fixture,code:'SPLT',axis,segmentOrder:order,r:rect(160,180),range:order===1?[1,1,3]:[3,3,3],boundaries:[160,180]};
  const two={...one,r:rect(100,140),range:order===1?[2,3,3]:[1,2,3],boundaries:[100,120,140]};
  const index={...cached,placements:[one,two]};
  const expected=order===1?[[100,120],[120,140],[160,180]]:[[160,180],[120,140],[100,120]];
  for(let n=1;n<=3;n++){
   const result=core.locate(index,{code:'SPLT',segment:n+' of 3'});
   assert.ok(result&&result.precise);assert.deepEqual([result.r[axis],result.r[axis+2]],expected[n-1]);
   assert.ok(result.r[axis+2]<=140||result.r[axis]>=160,'gap must not be highlighted');
  }
  // Same corrected placement even if half the shelf ticks are missing.
  const missingIndex={...index,placements:[one,{...two,boundaries:[100,140]}]};
  const estimated=core.locate(missingIndex,{code:'SPLT',segment:order===1?'1 of 3':'3 of 3'});assert.equal(estimated.estimated,true);assert.deepEqual([estimated.r[axis],estimated.r[axis+2]],[100,120]);
  // Same POG split across two aisles / rotated / ambiguous / malformed:
  // retain the printed partition rather than inventing a global order.
  for(const incompatible of [{...two,fixture:'A02A',aisle:7},{...two,segmentOrder:0},{...two,r:rect(100,140,230)},{...two,r:rect(150,190)},{...two,range:[2,4,3]},{...two,range:[2,2,3]}]){
   const records=[one,incompatible],ix={...index,placements:records};
   assert.equal(core.splitRanges(ix,records,3),records);
  }
  // Picker uses the exact same geometry so selecting a slot cannot select
  // the gap or another segment.
  const placement=require('./placement-core.js'),ds=[1,2,3].map(n=>({code:'SPLT',kind:'inline',dbkey:'synthetic',segment:n+' of 3',page:n,crop:{x0:1,y0:1,x1:2,y1:2}}));
  const targets=placement.targets(index,ds,core);assert.equal(targets.length,3);
  for(let i=0;i<3;i++)assert.deepEqual([targets[i].r[axis],targets[i].r[axis+2]],expected[i]);
 }
 // CPAN's two 12-ft corner legs explicitly print the full 24-ft size,
 // but no segment range. The shelf-facing route connects left-to-right
 // along the top fixture and then top-to-bottom along the right fixture.
 const horizontal={code:'CPAN',text:'CPAN - CAT LITTER PANS 24 • (12 •)',r:[100,100,160,118],axis:0,segmentOrder:1,boundaries:[100,120,140,160],range:null},vertical={code:'CPAN',text:'CPAN - CAT LITTER PANS 24 ft (12 ft)',r:[160,118,178,178],axis:1,segmentOrder:1,boundaries:[118,138,158,178],range:null};
 const corner={...cached,placements:[vertical,horizontal]},expectedCorner=[[100,100,120,118],[120,100,140,118],[140,100,160,118],[160,118,178,138],[160,138,178,158],[160,158,178,178]];
 for(let n=1;n<=6;n++){const m=core.locate(corner,{code:'CPAN',segment:n+' of 6'});assert.ok(m?.estimated&&!m.precise);assert.deepEqual(m.r,expectedCorner[n-1])}
 for(const altered of [{...vertical,segmentOrder:-1},{...vertical,r:[160,200,178,260]},{...vertical,text:'CPAN - CAT LITTER PANS 24 ft'},{...vertical,text:'CPAN - CAT LITTER PANS 24 ft (8 ft)'}]){
  assert.equal(core.locate({...corner,placements:[horizontal,altered]},{code:'CPAN',segment:'1 of 6'}).ambiguous,true,'Do not guess an incompatible split');
 }
 assert.equal(core.locate({...corner,placements:[{...horizontal,segmentOrder:0},{...vertical,segmentOrder:0}]},{code:'CPAN',segment:'1 of 6'}).ambiguous,true);
 assert.deepEqual(core.locate({...corner,placements:[horizontal,{...vertical,segmentOrder:0}]},{code:'CPAN',segment:'5 of 6'}).r,expectedCorner[4]);
 console.log('Unnumbered corner split: both legs, local notch geometry, inferred ranges, and rejection of uncertain layouts: PASS');
 // Existing v1 cache with a missing notch, not requiring any data migration.
 const oldNoTicks={...fixture,boundaries:[100,260]};const oldEstimate=core.locate({...cached,placements:[oldNoTicks]},{code:'DTPL',segment:'7 of 8'});
 assert.equal(oldEstimate.estimated,true);assert.deepEqual(oldEstimate.r,[220,200,240,210]);
 // Real PDF fixture with the middle notch intentionally omitted.
 const noNotch=core.locate(ix,{code:'DDDD',segment:'2 of 2'});assert.equal(noNotch.estimated,true);assert.equal(noNotch.precise,false);
 assert.equal(noNotch.r[0],noNotch.boundaries[0]);close(noNotch.r[2],(noNotch.boundaries[0]+noNotch.boundaries[1])/2);
 // Vertical shelf estimates correctly map along y in both directions.
 for(const order of [-1,1]){
  const z={...toy,axis:1,r:[50,100,60,240],segmentOrder:order,boundaries:[100,240]};
  const m=core.locate({...cached,placements:[z]},{code:'DTAC',segment:'1 of 7'});
  assert.equal(m.estimated,true);assert.deepEqual(m.r,order===1?[50,100,60,120]:[50,220,60,240]);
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
 console.log('Floorplan: real embedded PDF.js vector parsing, aisle profile validation, moved POG, customer-facing segment order, both shelf sides regardless of arrows, split ranges, missing/partial/extra notch estimates, vertical and cached maps, unnumbered fixture, map age, no map, ambiguity passed.');
 if(process.argv[2]&&process.argv[3]){
  const resources=JSON.parse(html.match(/id="asset-json">([\s\S]*?)<\/script>/)[1]);
  class EmbeddedDataFactory{async fetch({filename}){if(!Object.hasOwn(resources,filename))throw Error('Missing embedded PDF resource: '+filename);return new Uint8Array(Buffer.from(resources[filename],'base64'));}}
  doc=await pdf.getDocument({data:new Uint8Array(fs.readFileSync(process.argv[2])),verbosity:0,isEvalSupported:false,useWorkerFetch:false,cMapPacked:true,cMapUrl:'embedded:/cmaps/',standardFontDataUrl:'embedded:/fonts/',wasmUrl:'embedded:/wasm/',BinaryDataFactory:EmbeddedDataFactory}).promise;
  try{
   const p=await doc.getPage(1),t=await p.getTextContent(),ops=await p.getOperatorList(),v=p.getViewport({scale:1});
   const actual=core.build(core.geometry(t.items,ops,pdf.OPS,v),JSON.parse(fs.readFileSync(process.argv[3],'utf8')));
   if(actual.storeId==='1518'&&actual.date==='2026-12-27'){
    for(const code of ['MDA1','MDA2','MDA3','MDA4','MDA5','MDA6']){
     const m=core.locate(actual,{code,segment:'1 of 1'});assert.ok(m&&m.precise,code+' must be locatable on the release floorplan');
    }
    console.log('Real release regression: MDA1–MDA6 are recognized in separate display fixture rectangles.');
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
    // DBVN is printed as 1–2 on the two-section block and 3–3 on
    // the single section, the opposite of actual shelf-facing order.
    // Segment 1 is on the single block, and the extinguisher gap
    // separates it from segments 2 and 3 in the larger block.
    const dbvn=actual.placements.filter(z=>z.code==='DBVN');
    assert.equal(dbvn.length,2);
    const single=dbvn.find(z=>z.range[1]===z.range[0]),double=dbvn.find(z=>z.range[1]-z.range[0]===1);
    assert.ok(single&&double);assert.equal(single.aisle,15);assert.equal(double.aisle,15);assert.equal(single.segmentOrder,-1);assert.equal(double.segmentOrder,-1);
    for(const [n,expected] of [[1,single.r],[2,[double.boundaries[1],double.r[1],double.r[2],double.r[3]]],[3,[double.r[0],double.r[1],double.boundaries[1],double.r[3]]]]){
     const m=core.locate(actual,{code:'DBVN',segment:n+' of 3',month:'September 2026'});assert.equal(m.aisle,15);assert.equal(m.precise,true);assert.deepEqual(m.r,expected);
     assert.ok(m.r[2]<=double.r[2]||m.r[0]>=single.r[0],'No segment may cover the extinguisher gap');
    }
    assert.ok(single.r[0]>double.r[2]);
    // Different aisle faces remain assigned according to their printed ranges.
    for(let n=1;n<=8;n++){const m=core.locate(actual,{code:'DPSD',segment:n+' of 8'});assert.equal(m.aisle,n<=5?11:10);}
    console.log('Real release regression: DBVN aisle 15 segments 1/2/3 in physical shelf-facing order; extinguisher gap excluded; DPSD split between aisles preserved.');
    // Regression for the exact 24-ft CPAN layout reported by Brennan.
    const cp=actual.placements.filter(z=>z.code==='CPAN');
    assert.equal(cp.length,2,'CPAN corner labels must both be indexed');
    const U=require('./utility-core.js'),cpGroup=U.catalog(Array.from({length:6},(_,i)=>({kind:'inline',code:'CPAN',dbkey:'570460',pog:'CAT LITTER PANS 24FT CAN/LOZIER/SPLIT 12-12/LEFT',month:'February 2026',segment:(i+1)+' of 6',page:i+1,crop:[0,0,100,100]})));
    const cpTargets=U.geometry(cpGroup,actual,core.locate);
    for(const z of cp){const axis=z.axis,other=1-axis;const mid=z.r.map(x=>x);const point=[(mid[0]+mid[2])/2,(mid[1]+mid[3])/2];
     assert.ok(U.pointTargets(cpTargets,...point).length,'CPAN must be selectable from each physical leg')}
    console.log('Real release: CPAN selectable on both 12-ft corner fixtures; '+cpTargets.length+' targets; '+cpTargets.filter(t=>t.estimated).length+' inferred segments; '+cpTargets.filter(t=>t.wholeOnly).length+' whole-POG fallback targets.');
    console.log('CPAN map labels and facing geometry:',JSON.stringify(cp.map(z=>({text:z.text,axis:z.axis,order:z.segmentOrder,r:z.r,boundaries:z.boundaries,range:z.range}))));
    // User's seven-segment south-side toy example (DTAC DOG TOY ACTIVE 28 ft).
    const toy=actual.placements.filter(z=>z.code==='DTAC');
    assert.equal(toy.length,1);const z=toy[0],order=core.placementOrder(actual,z);
    assert.ok(order===1||order===-1,'DTAC facing must be known');
    const matches=[];
    for(let n=1;n<=7;n++){const m=core.locate(actual,{code:'DTAC',segment:n+' of 7',month:'May 2026'});
     assert.ok(m&&(m.precise||m.estimated),'DTAC segment '+n+' must have a highlight');
     matches.push(m);
    }
    const physical=order===1?matches:[...matches].reverse();
    close(physical[0].r[z.axis],z.r[z.axis]);close(physical[6].r[z.axis+2],z.r[z.axis+2]);
    for(let i=1;i<7;i++)close(physical[i-1].r[z.axis+2],physical[i].r[z.axis]);
    console.log('Real release: DTAC aisle '+z.aisle+' / 7 segments / '+Math.max(0,z.boundaries.length-2)+' internal notches / '+matches.filter(m=>m.estimated).length+' estimated / all seven regions cover footprint without overlap.');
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
