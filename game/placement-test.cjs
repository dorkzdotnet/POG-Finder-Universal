const assert=require('node:assert/strict'),P=require('./placement-core.js'),F=require('./floorplan-core.js');
const box={x0:0,y0:0,x1:50,y1:50};
const a={kind:'inline',code:'DHTP',dbkey:'123',segment:'2 of 4',page:3,crop:box,marks:[box],row:box,location:'52',upc:'19648114531',sku:'5363508',name:'RED COLLAR'};
const b={...a,location:'53',sku:'5363509',upc:'19648114532'};
const ix={storeId:'1518',date:'2026-12-27',placements:[{code:'DHTP',axis:0,segmentOrder:1,r:[0,0,80,10],boundaries:[0,20,40,60,80],aisle:5}]};
const ds=P.descriptors([a,b]);assert.equal(ds.length,1);assert.equal(P.anchors([a,b],ds[0]).length,2);
const targets=P.targets(ix,ds,F);assert.equal(targets.length,1);assert.deepEqual(targets[0].r,[20,0,40,10]);
const request=P.request('196481040588','5341723',a,ix,F);assert.equal(request.anchor_sku,a.sku);assert.equal(request.sku,'5341723');assert.equal(request.location,'52');assert.equal(request.aisle,5);
assert.equal(P.request('196481040588','',a,ix,F).sku,null);
assert.throws(()=>P.request('196481040588','123',a,ix,F));assert.throws(()=>P.request('196481040588','',a,{...ix,storeId:'9999'},F));
assert.deepEqual(P.resolve(request,[a,b]),a);
const moved={...a,dbkey:'456',segment:'1 of 4',location:'11',page:5};assert.equal(P.resolve(request,[moved,b]),moved);assert.equal(P.resolve(request,[moved,{...moved,location:'12'}]),null);assert.equal(P.resolve(request,[b]),null);
const parser={keysFromScan:r=>[String(r).replace(/^0+/,'').slice(0,-1)]};
const hits=P.supplemental([request],'196481040588','',[a,b],parser);assert.equal(hits.length,1);assert.equal(hits[0].sku,'5341723');assert.equal(hits[0].name,'Associate-added product');assert.deepEqual(hits[0].locations,['52']);
assert.deepEqual(hits[0].sharedProduct,{name:a.name,sku:a.sku,upc:a.upc});
assert.equal(hits[0].upc,request.upc);assert.equal(P.referenceSku(hits[0]),a.sku);assert.equal(P.referenceSku(a),a.sku);
const noSku=P.supplemental([{...request,sku:null}],'196481040588','',[a,b],parser)[0];
assert.equal(noSku.sku,'');assert.equal(P.referenceSku(noSku),a.sku);assert.equal(noSku.sharedProduct.name,a.name);
assert.ok(P.resultDetails(hits[0]).includes('Scanned SKU 5341723'));assert.ok(P.resultDetails(hits[0]).includes('Shared SKU '+a.sku));assert.ok(P.resultDetails(noSku).includes('Scanned SKU Not provided'));
assert.equal(a.name,'RED COLLAR');assert.equal(a.sku,'5363508'); // official index is unchanged
assert.equal(P.supplemental([request],'5341723','',[a,b],parser,true).length,1);
assert.equal(P.supplemental([request],'196481040588','',[b],parser).length,0);
assert.equal(P.matching([request,{...request,upc:'196481040589'}],'0196481040580','',parser).length,0);
console.log('Placement tests passed: map segment, peg selection, optional SKU, store validation, remap, ambiguity, missing anchors, UPC/SKU matching.');
// Three pages repeat one segment; only table rows differ. A separate POG or
// revision must not be treated as the same diagram.
const first={...a,page:1,location:'15',sku:'5363510'},second={...a,page:2,location:'51',sku:'5363511'},third=a;
const pages=P.descriptors([first,second,third]),other={...third,page:4,dbkey:'999'};
assert.equal(P.segmentPages(pages,first).length,3);
assert.equal(P.targets(ix,pages,F)[0].options.length,1);
assert.equal(P.targets(ix,[...pages,other],F)[0].options.length,2);
assert.equal(P.anchors([first,second,third],pages[0]).some(h=>h.location==='52'),false);
assert.equal(P.segmentPages([...pages,other],first).some(d=>d.dbkey==='999'),false);
assert.equal(P.uniqueAnchors([third,{...third,page:4}]).length,1);
global.PogPlacement=P;require('./placement-picker.js');
const hit=PogPlacementPicker.nearestAnchor;
const tall={...third,marks:[{x0:20,y0:30,x1:24,y1:46}]},neighbor={...b,marks:[{x0:26,y0:30,x1:30,y1:46}]};
assert.equal(hit([tall,neighbor],21,31,4).h.location,'52');
assert.equal(hit([tall,neighbor],27,45,4).h.location,'53');
assert.equal(hit([tall,neighbor],100,100,4),null);
console.log('Repeated page grouping, distinct planogram isolation, duplicate anchors, tall stacked labels and edge-based hit testing passed.');
// Reproduce the reported bug: saved single-digit rows include both their
// actual standalone location and a glyph inside the taller location 52.
const two={...a,location:'2',sku:'5363502',marks:[[10,10,14,18],[20,39,24,46]]};
const five={...a,location:'5',sku:'5363505',marks:[[35,10,39,18],[20,30,24,38]]};
const stack52={...a,marks:[[20,30,24,46],[50,30,54,46]]};
const stack102={...a,location:'102',sku:'5363102',marks:[[70,30,74,55]]};
const one={...a,location:'1',sku:'5363501',marks:[[5,10,9,18],[70,30,74,37]]};
const fragment10={...a,location:'10',sku:'5363510',marks:[[70,30,74,46],[80,30,84,46]]};
const source=[two,five,stack52,neighbor,stack102,one,fragment10],snapshot=JSON.stringify(source);
const fixed=P.completeLocationAnchors(source);
assert.equal(JSON.stringify(source),snapshot,'never modify saved indexes');
assert.deepEqual(fixed.find(h=>h.location==='2').marks,[[10,10,14,18]]);
assert.deepEqual(fixed.find(h=>h.location==='5').marks,[[35,10,39,18]]);
assert.equal(fixed.find(h=>h.location==='52').marks.length,2,'multiple full facings retained');
for(const y of [30.5,34,38,39,42,45.5])assert.equal(hit(fixed,22,y,4).h.location,'52','tap anywhere on the complete 52 label');
assert.equal(hit(fixed,12,14,4).h.location,'2');
assert.equal(hit(fixed,37,14,4).h.location,'5');
assert.equal(hit(fixed,72,34,4).h.location,'102');
assert.equal(hit(fixed,72,52,4).h.location,'102');
assert.equal(hit(fixed,82,34,4).h.location,'10');
assert.equal(hit(fixed,28,43,4).h.location,'53');
assert.equal(P.completeLocationAnchors([{...two,marks:[[20,39,24,46]]},stack52]).some(h=>h.location==='2'),false);
console.log('Stacked digit fragments removed; full labels, genuine single digits, triple-digit stacks and duplicate facings preserved.');
// Some older indexes found a matching standalone number in unrelated rack
// annotations first and never recorded the matching complete stacked label.
// Use corroborating rows to recover a missing complete label on the same row.
const mkGlyph=(str,x,y)=>({str,width:4,height:8,transform:[8,0,0,8,x,100-y]});
const content={items:[
 ...[['51',10],['52',20],['53',30],['54',40]].flatMap(([label,x])=>[mkGlyph(label[0],x,30),mkGlyph(label[1],x,39)]),
 mkGlyph('5',60,70),mkGlyph('3',60,79) // unrelated same digits on a distant row
]};
const stacks=P.stackedGlyphs(content,{transform:[1,0,0,-1,0,100]},[0,0,100,100]);
assert.equal(stacks.length,5);
const sr=label=>stacks.find(s=>s.label===label).r;
const rr=[{...a,location:'51',marks:[sr('51')]},{...a,location:'52',marks:[sr('52')]},{...a,location:'53',marks:[[70,70,78,77]]},{...a,location:'54',marks:[sr('54')]},{...a,location:'3',marks:[[30,32.36,34,39.8],[90,10,94,17.44]]}];
const recovered=P.completeLocationAnchors(P.restoreStackedLocations(rr,stacks));
assert.deepEqual(recovered.find(h=>h.location==='53').marks[0],sr('53'));
assert.equal(recovered.find(h=>h.location==='53').marks.length,2,'do not add unrelated distant stack');
assert.equal(hit(recovered,32,25,1).h.location,'53');
assert.equal(hit(recovered,32,39,1).h.location,'53');
assert.equal(hit(recovered,92,14,1).h.location,'3');
assert.equal(P.restoreStackedLocations([rr[2]],stacks)[0].marks.length,1,'no recovery without corroboration');
console.log('Corroborated PDF glyph stacks recover previously missing full labels without adding unrelated stacks.');
