const assert=require('node:assert/strict'),U=require('./utility-core.js');
const h={code:'DBVN',dbkey:'123',month:'Jan 2027',segment:'3 of 3',page:3,crop:[0,0,100,100],pog:'DOG FOOD'};
const groups=U.catalog([ {...h,kind:'inline'}, {...h,kind:'inline'}, {...h,kind:'planner'}, {...h,kind:'nextplanner'}, {...h,dbkey:'124',kind:'inline'} ]);
assert.equal(groups.length,4);assert.equal(U.monthly(groups,'2027-01').length,2);assert.equal(groups[0].pages.length,1);
assert.deepEqual(U.monthChoices(new Date(2026,11,31)),['2026-12','2027-01']);
assert.equal(U.status({status:'not_started',due_date:'2026-12-31'},'2027-01-01'),'overdue');
assert.equal(U.status({status:'completed',due_date:'2026-12-31'},'2027-01-01'),'completed');
assert.deepEqual(U.mergeBounds([[0,0,4,4],[4,0,8,4],[12,0,16,4]]),[[0,0,8,4],[12,0,16,4]]);
console.log('Utility catalogue, month rollover, status and disconnected map geometry: PASS');
// February limited release: five-bay 20-ft and six-bay 24-ft variants.
// Only the three changed segments should be highlighted on the 20-ft map.
const F=require('./floorplan-core.js'),fixture={storeId:'1518',date:'2026-12-27',placements:[{code:'CFRN',text:'CFRN - FURNITURE 20 ft',r:[0,0,100,8],axis:0,segmentOrder:-1,boundaries:[0,20,40,60,80,100],aisle:21}]};
const variant=(key,width,total,code='CFRN',n=3)=>Array.from({length:n},(_,i)=>({...h,kind:'inline',code,dbkey:key,month:'February 2027',pog:'FURNITURE '+width+'FT CAN/LOZIER/72H/19D',segment:(i+1)+' of '+total,page:i+1}));
const cfrn=U.catalog([...variant('579310',20,5),...variant('579311',24,6)]);
assert.equal(cfrn.length,2);
const applicable=U.storeCatalog(cfrn,fixture);
assert.deepEqual(applicable.map(g=>g.dbkey),['579310']);
assert.deepEqual(U.groupBounds(applicable[0],U.geometry(applicable,fixture,F.locate)),[[40,0,100,8]]);
assert.equal(U.geometry(cfrn,fixture,F.locate).length,3,'wrong-size variant cannot create map targets even if listed');
const resize=U.storeCatalog([cfrn[1]],fixture);
assert.equal(resize.length,1,'possible future resize is listed rather than hidden');
assert.equal(U.geometry(resize,fixture,F.locate).length,0,'resize cannot be mapped against old fixture');
assert.equal(U.mapLabel(resize[0],[],fixture),'Layout size differs from floorplan');
const same=U.catalog([...variant('10',20,5),...variant('11',20,5)].map(x=>({...x,pog:x.pog+(x.dbkey==='10'?'/LEFT':'/RIGHT')})));
assert.equal(U.storeCatalog(same,fixture).length,2,'same-size alternative layouts remain selectable');
const highlights=U.mapHighlights(same,U.geometry(same,fixture,F.locate),new Map());
assert.equal(highlights.length,1);assert.deepEqual(highlights[0].rects,[[40,0,100,8]]);
assert.notEqual(U.selectionLabel(same[0]),U.selectionLabel(same[1]));
assert.deepEqual(U.mapWidths({placements:[{code:'CLTR',text:'CLTR - LITTER 44 • (20 •) Segs: 4-6 of 6'},{code:'CLTR',text:'CLTR - LITTER 44 • (24 •) Segs: 1-3 of 6'}]},'CLTR'),[44]);
assert.deepEqual(U.mapWidths({placements:[{code:'TEST',text:'TEST - NO WIDTH'}]},'TEST'),[]);
console.log('Variant-specific store fixtures, exact limited-release coverage and combined same-size alternatives: PASS');

const g=applicable[0],t=U.geometry(applicable,fixture,F.locate);
assert.deepEqual(U.coverage(g),{count:3,total:5,partial:true,numbers:[1,2,3]});
assert.equal(U.coverageLabel(g),'Partial reset · 3 of 5 segments');
assert.deepEqual(U.mapHighlights(applicable,t,new Map(),fixture,F.locate)[0].outline,[[0,0,100,8]]);
const all=U.catalog(variant('10',20,5,'CFRN',5)),allTargets=U.geometry(all,fixture,F.locate);
assert.equal(U.coverage(all[0]).partial,false);
assert.deepEqual(U.mapHighlights(all,allTargets,new Map(),fixture,F.locate)[0].outline,[]);
const duplicate={...g,pages:[...g.pages,{...g.pages[0],crop:[1,1,95,95]}]};
assert.equal(U.coverage(duplicate).count,3);assert.equal(U.exportPages(duplicate,null).length,3);
assert.deepEqual(U.exportPages(duplicate,U.segments(duplicate)[0]).map(d=>d.page),[1]);
assert.equal(U.exportFilename(duplicate,U.segments(duplicate)[0]),'POG-CFRN-579310-2027-02-segment-1-of-5.pdf');
assert.equal(U.coverage({...g,pages:[...g.pages,{...g.pages[0],segment:'1 of 6'}]}),null);
const split={storeId:'1518',date:'2026-12-27',placements:[{code:'CFRN',text:'CFRN - FURNITURE 20 ft Segs: 1-2 of 5',r:[0,0,40,8],range:[1,2,5],axis:0,segmentOrder:1,boundaries:[0,20,40]},{code:'CFRN',text:'CFRN - FURNITURE 20 ft Segs: 3-5 of 5',r:[50,0,110,8],range:[3,5,5],axis:0,segmentOrder:1,boundaries:[50,70,90,110]}]};
assert.deepEqual(U.fullBounds(g,split,F.locate),[[0,0,40,8],[50,0,110,8]]);
assert.deepEqual(U.fullBounds(g,{...fixture,placements:[...fixture.placements,...fixture.placements]},F.locate),[]);
console.log('Partial reset boundaries, split fixtures, invalid coverage and deduplicated PDF export scope: PASS');

const corner={storeId:'1518',date:'2026-12-27',width:792,placements:[
 {code:'CPAN',text:'CPAN - CAT LITTER PANS 24 • (12 •)',r:[100,100,160,118],axis:0,segmentOrder:1,boundaries:[100,120,140,160]},
 {code:'CPAN',text:'CPAN - CAT LITTER PANS 24 ft (12 ft)',r:[160,118,178,178],axis:1,segmentOrder:1,boundaries:[118,138,158,178]}]};
const cp=U.catalog([...variant('570460',24,6,'CPAN',6),...variant('570461',20,5,'CPAN',5)]);
assert.deepEqual(U.storeCatalog(cp,corner).map(g=>g.dbkey),['570460']);
const ct=U.geometry(cp,corner,F.locate);assert.equal(ct.length,6);assert.ok(ct.every(t=>t.exact&&t.estimated));
assert.equal(U.pointTargets(ct,110,109)[0].s.segment,'1 of 6');assert.equal(U.pointTargets(ct,169,168)[0].s.segment,'6 of 6');
const uncertain={...corner,placements:corner.placements.map(p=>({...p,segmentOrder:0}))};
const fallback=U.geometry(cp,uncertain,F.locate);assert.equal(fallback.length,2);assert.ok(fallback.every(t=>t.wholeOnly&&!t.exact&&t.s===null));
assert.equal(U.pointTargets(fallback,169,168)[0].g.dbkey,'570460');assert.match(U.mapLabel(cp[0],fallback,uncertain),/Segment positions unverified/);
assert.deepEqual(U.mapHighlights([cp[0]],fallback,new Map(),uncertain,F.locate)[0].rects,[]);
assert.deepEqual(U.mapHighlights([cp[0]],fallback,new Map(),uncertain,F.locate)[0].outline,corner.placements.map(p=>p.r));
console.log('CPAN: selectable individual segments and both-leg whole-POG fallback; wrong size and unverified reset highlights excluded: PASS');
// Exact real freezer case dimensions (the PDF rounds to decimal feet).
const frozen={storeId:'1518',date:'2026-12-27',width:792,placements:[
 {code:'DPFF',text:'DPFF 3 • 10 in',r:[214.08,516,233.76,529.92],axis:0,segmentOrder:1,boundaries:[214.08,233.76]},
 {code:'DFHH',text:'DFHH - DOG FROZEN HUNGRY HUNTER 7 • 9 in',r:[253.92,516,274.08,529.92],axis:0,segmentOrder:1,boundaries:[253.92,274.08]},
 {code:'DFHH',text:'DFHH - DOG FROZEN HUNGRY HUNTER 7 • 9 in',r:[233.76,516,253.92,529.92],axis:0,segmentOrder:1,boundaries:[233.76,253.92]},
 {code:'DNNF',text:'DNNF 3 • 10 in',r:[274.08,516,294.24,529.92],axis:0,segmentOrder:1,boundaries:[274.08,294.24]},
 {code:'DPDF',text:'DPDF - DELI FRESH 7 • 11 in (4 •) Segs: 1-2 of 3',r:[314.4,517.44,334.08,529.92],axis:0,segmentOrder:1,boundaries:[314.4,334.08],range:[1,2,3]},
 {code:'DPDF',text:'DPDF - DELI FRESH 7 • 11 in (3 • 11.00 in) Segs: 3-4 of 3',r:[294.24,517.44,313.92,529.92],axis:0,segmentOrder:1,boundaries:[294.24,313.92],range:[3,4,3]}]};
const freezerGroups=U.catalog([...variant('572352',3.9,2,'DPFF',2),...variant('567005',7.8,4,'DFHH',4),...variant('561095',3.9,2,'DNNF',2),...variant('564834',7.8,4,'DPDF',4),...variant('564835',7.9,3,'DPDF',3)]);
const freezerApplicable=U.storeCatalog(freezerGroups,frozen),ft=U.geometry(freezerApplicable,frozen,F.locate);
assert.deepEqual(freezerApplicable.map(g=>g.dbkey).sort(),['561095','564835','567005','572352']);
for(const [code,count] of [['DPFF',2],['DFHH',4],['DNNF',2],['DPDF',2]])assert.equal(ft.filter(t=>t.g.code===code).length,count,code);
assert.equal(U.pointTargets(ft,238,523)[0].s.segment,'1 of 4');assert.equal(U.pointTargets(ft,270,523)[0].s.segment,'4 of 4');
assert.ok(ft.filter(t=>t.g.code==='DPDF').every(t=>t.wholeOnly&&t.s===null&&t.g.dbkey==='564835'));
assert.equal(F.locate(frozen,{code:'DPDF',segment:'3 of 3'}).ambiguous,true,'malformed 3-4 of 3 range must not invent half a fixture');
assert.ok(Math.abs(F.printedWidth('DPFF 3 • 10 in')-3.8333333333)<1e-8);
assert.equal(F.printedWidth('DPDF 7 • 11 in (4 •)'),7+11/12);
assert.equal(F.printedWidth('FBET 8 ft 5 in'),8+5/12);
assert.equal(F.printedWidth('COPT 2′ 7″'),2+7/12);
const disconnected={...frozen,placements:frozen.placements.filter(p=>p.code==='DFHH').map((p,i)=>i===0?{...p,r:[300,516,320.16,529.92]}:p)};
assert.equal(F.locate(disconnected,{code:'DFHH',segment:'1 of 4'}).ambiguous,true,'unconnected cabinets must not be assigned invented numbered ranges');
console.log('Actual freezer dimensions: DPFF/DNNF 2 segments; DFHH 4 adjacent segments; DPDF correct 7.9-ft revision selectable without guessing malformed ranges: PASS');
// Header-only POGs are actual pages, not synthetic barcode rows.
const header={kind:'inline',code:'LBIR',dbkey:'999',pog:'LIVE BIRD 8FT',month:'January 2027',segment:'',crop:[0,0,792,612],pageOnly:true};
const bird=U.catalog([{...header,page:11},{...header,page:12}]);
assert.equal(bird[0].pages.length,2);
const birdMap={placements:[{code:'LBIR',text:'LBIR - LIVE BIRD 8 ft',r:[0,0,40,8],axis:0,segmentOrder:1}]};
const birdTargets=U.geometry(bird,birdMap,F.locate);
assert.ok(birdTargets.length&&birdTargets.every(t=>!t.exact));
assert.deepEqual(U.exportPages(bird[0],null).map(p=>p.page),[11,12]);
const merged=U.catalog([{...header,page:11,segment:'1 of 2'}, {...header,page:12,segment:'2 of 2'},{...header,page:11,segment:'1 of 2',pageOnly:false,crop:[5,5,150,200]}]);
assert.equal(merged[0].pages.length,2);assert.equal(merged[0].pages[0].pageOnly,undefined);
assert.equal(U.locationFits({code:'CFRN',pog:'CAT FURNITURE 24FT'},fixture),false);
assert.equal(U.locationFits({code:'CFRN',pog:'CAT FURNITURE 20FT'},fixture),true);
assert.equal(U.locationFits({code:'TEST',pog:'NO SIZE'},fixture),true);
const revisions=U.catalog([...variant('10',20,5).map(h=>({...h,month:'December 2026'})),...variant('11',20,5).map(h=>({...h,month:'February 2027'})),...variant('12',24,6)]);
const options=U.revisionOptions(revisions[0],revisions,fixture,new Date(2027,0,2));
assert.deepEqual(options.current.map(g=>g.dbkey),['10']);assert.deepEqual(options.future.map(g=>g.dbkey),['11']);
assert.equal(U.revisionSegment(revisions[1],{segment:'5 of 5'}),null);
const coexist={...fixture,placements:[...fixture.placements,{...fixture.placements[0],text:'CFRN FURNITURE 24 ft',r:[200,0,320,8],boundaries:[200,220,240,260,280,300,320]}]};
assert.equal(F.locate(coexist,{code:'CFRN',pog:'20FT',segment:'1 of 5'}).r[0],80);
assert.equal(F.locate(coexist,{code:'CFRN',pog:'24FT',segment:'1 of 6'}).r[0],300);
console.log('Header-only pages, exact size result filtering, multi-size fixtures, current/upcoming revision and partial segment fallback: PASS');

{
const revFixture={storeId:'1518',placements:[{code:'DPUB',text:'DPUB - PICK UP BAGS 12 ft',r:[0,0,12,4],axis:0,boundaries:[0,4,8,12]}]};
const rv=(dbkey,month,segments,width=12)=>segments.map(n=>({...h,kind:'inline',code:'DPUB',dbkey,month,segment:n+' of 3',page:n,pog:'PICK UP BAGS '+width+'FT'}));
const old=rv('100','January 2026',[1,2,3]),jan=rv('200','January 2027',[1,2,3]),feb=rv('300','February 2027',[1,2]),wrong=rv('400','February 2027',[1,2,3],24);
const revisions=U.catalog([...old,...jan,...feb,...wrong]),now=new Date(2027,0,2);
const first=(hits,complete)=>U.prioritizeLocations(hits,revisions,revFixture,new Set(complete),now);
assert.equal(first([feb[0],jan[0],old[0]],[])[0].dbkey,'100');
assert.equal(first([feb[0],jan[0],old[0]],['DPUB:200:2027-01'])[0].dbkey,'200');
assert.equal(first([feb[0],jan[0],old[0]],['DPUB:200:2027-01','DPUB:300:2027-02'])[0].dbkey,'300');
assert.equal(first([jan[2],old[2]],['DPUB:200:2027-01','DPUB:300:2027-02'])[0].dbkey,'200');
assert.equal(first([feb[0]],[])[0].resetPriority,2);
assert.equal(first([old[0]],['DPUB:200:2027-01'])[0].resetPriority,3);
assert.equal(first([old[0],jan[0]],['DPUB:400:2027-02'])[0].dbkey,'100');
assert.equal(U.dateOption(revisions.find(g=>g.dbkey==='100'),revisions),'January 2026');
console.log('Completion-based location ordering: oldest until reset, completed supersedes, undo, partial reset and wrong-size exclusions: PASS');

}
