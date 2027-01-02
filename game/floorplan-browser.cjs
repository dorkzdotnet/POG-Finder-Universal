const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict'),{makeFloorplan,profile}=require('./floorplan-fixture.cjs');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
 const poll=async fn=>{for(let i=0;i<120;i++){if(await page.evaluate(fn))return;await page.waitForTimeout(250);}throw Error("Floorplan condition timed out");};
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 const needle="show('app');show('boot',false);applyPrefs();restore();requestPortraitLock();requestAnimationFrame(animation);";
 const html=fs.readFileSync(process.argv[2],'utf8').replace(needle,"window.floorTest={state,prepare(h){state.results=[h];state.kind=h.kind;state.selected=0;renderSelected=()=>{};prefs.onlinePrice=false;display();priceLabel($('price'),'$4.29','Online CAD','Synthetic price');show('price')},record:()=>floorRecord,legacy:async()=>{const {geometryRevision,...index}=floorRecord.index;index.placements=index.placements.map(({segmentOrder,...p})=>p);await floorWrite({...floorRecord,index})}};"+needle);
 await page.route('https://floor.test/**',r=>r.fulfill({status:r.request().url().endsWith('index.html')?200:404,contentType:'text/html',body:r.request().url().endsWith('index.html')?html:''}));
 await page.goto('https://floor.test/index.html');await poll(()=>window.floorTest&&!floorTest.state.busy);
 await page.locator('#settings').click();
 await page.locator('#floor-profile').setInputFiles({name:'aisles.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(profile))});
 await poll(()=>floorTest.record()?.profile?.storeId==='9999');await page.locator('#notice-modal .dialog-close').click();
 await page.locator('#floor-file').setInputFiles({name:'floorplan.pdf',mimeType:'application/pdf',buffer:makeFloorplan()});
 await poll(()=>floorTest.record()?.index?.markers.length===2);await page.locator('#notice-modal .dialog-close').click();await page.locator('#settings-modal .dialog-close').click();
 // Simulate an existing map from v1.31, then reload without any picker or network map download.
 await page.evaluate(()=>floorTest.legacy());
 assert.equal(await page.evaluate(()=>floorTest.record().index.geometryRevision),undefined);
 await page.reload();await poll(()=>window.floorTest&&floorTest.record()?.index?.geometryRevision===3&&floorTest.record().index.markers.length===2&&!floorTest.state.busy);
 await page.evaluate(()=>floorTest.prepare({code:'TEST',segment:'4 of 4',month:'January 2027',kind:'inline',name:'THK D BONEBRTH POUROVER BF 5.5 OZ',pog:'SYNTHETIC PLANOGRAM',dbkey:'123',sku:'5364951',upc:'123456789012',locations:['1'],marks:[],page:1}));
 assert.equal(await page.locator('#floor-aisle').innerText(),'Aisle 52');
 assert.match(await page.locator('#floor-warning').innerText(),/Last known.*Outdated map/);
 assert.equal(await page.locator('#segment').innerText(),'Segment 4 of 4');
 assert.match(await page.locator('#kind').innerText(),/INLINE · JAN 2027/);
 assert.equal(await page.locator('#floor-open').innerText(),'Locate on floorplan');
 const card=await page.locator('#result-card').boundingBox();
 const actions=await page.locator('.result-actions').evaluate(row=>[...row.children].map(el=>({y:el.offsetTop,h:el.offsetHeight,w:el.offsetWidth,scroll:el.scrollWidth})));
 assert.ok(card.height<220,'compact card should leave room for viewer: '+card.height);
 assert.ok(actions.every(a=>a.y===actions[0].y&&a.h>=40&&a.w>=a.scroll),'actions stay in one row without overflowing');
 await page.locator('#details').click();assert.match(await page.locator('#detail-body').innerText(),/SYNTHETIC PLANOGRAM/);await page.locator('#detail-modal .dialog-close').click();
 await page.locator('#floor-open').click();await page.locator('#floor-canvas').waitFor({state:'visible',timeout:30000});
 const size=await page.locator('#floor-canvas').evaluate(c=>({w:c.width,h:c.height,p:[...c.getContext('2d').getImageData(0,0,1,1).data]}));assert.ok(size.w>100&&size.h>100&&size.p[3]===255);
 const mapScale=()=>page.locator('#floor-canvas').evaluate(c=>new DOMMatrix(getComputedStyle(c).transform).a);
 const flip=page.locator('#floor-flip');
 await page.locator('#floor-fit').click();
 await page.locator('#floor-plus').click();
 const zoomed=await mapScale();assert.ok(zoomed>0,'initial map upright');
 await flip.click();assert.equal(await flip.getAttribute('aria-pressed'),'true');
 assert.ok(Math.abs((await mapScale())+zoomed)<.00001,'flip rotates the rendered map and retains zoom');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('pog-universal-settings-v1')).floorFlipped),true);
 await page.locator('#floor-fit').click();assert.ok(await mapScale()<0,'Fit does not change orientation');
 await page.locator('#floor-modal .dialog-close').click();

 assert.equal(await page.locator('#floor-row').isVisible(),true);assert.equal(await page.locator('#floor-modal').isVisible(),false);
 // Orientation persists even after a full reload, independently of segment selection.
 await page.reload();await poll(()=>window.floorTest&&floorTest.record()?.index?.geometryRevision===3&&!floorTest.state.busy);
 // Same saved floorplan, but a POG with its segment notch omitted.
 await page.evaluate(()=>floorTest.prepare({code:'DDDD',segment:'2 of 2',month:'December 2026',kind:'inline',name:'SYNTHETIC MISSING NOTCH',pog:'SYNTHETIC PLANOGRAM',dbkey:'123',sku:'5364951',upc:'123456789012',locations:['1'],marks:[],page:1}));
 await page.locator('#floor-open').click();await page.locator('#floor-canvas').waitFor({state:'visible',timeout:30000});
 assert.match(await page.locator('#floor-map-status').innerText(),/Estimated segment/);
 await page.locator('#floor-fit').click();
 assert.equal(await flip.getAttribute('aria-pressed'),'true');assert.ok(await mapScale()<0,'saved flip applied on reopen/reload');
 await flip.click();assert.ok(await mapScale()>0,'flip again restores upright view');
 assert.equal(await flip.getAttribute('aria-pressed'),'false');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('pog-universal-settings-v1')).floorFlipped),false);
 console.log('Universal floorplan flip: 180 degree canvas rotation, same zoom, Fit, persistence across reload, restore passed');
 const estimated=await page.evaluate(()=>PogFloorplan.locate(floorTest.record().index,{code:'DDDD',segment:'2 of 2'}));
 assert.equal(estimated.estimated,true);assert.equal(estimated.precise,false);assert.ok(estimated.r[2]-estimated.r[0]<(estimated.boundaries[1]-estimated.boundaries[0])*.51);
 await page.locator('#floor-modal .dialog-close').click();

 await require('./floorplan-visual-test.cjs')(page);
 // Use the actual Type button and form submission against existing indexed data.
 await page.evaluate(()=>{
  const box={x0:10,y0:10,x1:20,y1:20},crop={x0:0,y0:0,x1:100,y1:200};
  const hit={code:'TEST',dbkey:'123',sku:'5363395',name:'SKU TEST PRODUCT',pog:'SYNTHETIC PLANOGRAM',month:'May 2026',segment:'7 of 8',upc:'84003832970',page:1,width:100,height:200,crop,row:box,marks:[box],location:'164',note:''};
  const inline=[hit,{...hit,location:'165',marks:[{x0:30,y0:30,x1:40,y1:40}]},{...hit,page:2,dbkey:'456',location:'7'},{...hit,sku:'0123456',name:'LEADING ZERO SKU',upc:'01234567890'}];
  const planner=[{...hit,location:'3',upc:'84003832971'}];
  for(const [kind,hits] of [['inline',inline],['planner',planner]])floorTest.state[kind]={kind,hits,map:Pog.makeMap(hits),name:kind+'.pdf',pages:2};
 });
 const manual=page.locator('#manual-code'),dialog=page.locator('#manual-modal');
 const openManual=async()=>{await page.locator('#type').tap();assert.equal(await dialog.isVisible(),true,'one tap opens dedicated entry');assert.equal(await manual.evaluate(el=>document.activeElement===el),true,'one tap focuses the numeric field');assert.equal(await manual.getAttribute('inputmode'),'numeric');assert.equal(await page.locator('#scan').getAttribute('inputmode'),'none','hardware field never changes input mode')};
 const type=async value=>{await openManual();await manual.fill(value);await manual.press('Enter');assert.equal(await dialog.isVisible(),false)};

 await type('5363395');
 assert.equal(await page.locator('#product').innerText(),'SKU TEST PRODUCT');
 assert.equal(await page.locator('#sku').innerText(),'SKU 5363395');
 assert.match(await page.locator('#status').innerText(),/^SKU 5363395/);
 assert.equal(await page.locator('#inline-tab').innerText(),'Inline (2)');
 assert.equal(await page.locator('#planner-tab').innerText(),'Planner (1)');
 assert.deepEqual(await page.evaluate(()=>floorTest.state.results[0].locations),['164','165']);
 assert.equal(await page.evaluate(()=>floorTest.state.results[0].marks.length),2);
 assert.match(await page.locator('#website').getAttribute('href'),/5363395[.]html$/);
 await page.locator('#planner-tab').click();
 assert.equal(await page.locator('#location').innerText(),'Location 3');
 // The iOS number pad checkmark may emit only blur, not Return.
 await openManual();await manual.fill('0123456');
 await manual.evaluate(el=>el.blur());
 assert.equal(await dialog.isVisible(),false,'iOS Done/blur submits valid SKU');
 assert.equal(await page.locator('#product').innerText(),'LEADING ZERO SKU');
 // Invalid/incomplete entries remain editable; explicit Go handles the native keyboard fallback.
 await openManual();await manual.fill('53633');await manual.evaluate(el=>el.blur());
 assert.equal(await dialog.isVisible(),true,'incomplete Done does not close or search');
 await page.locator('#manual-go').tap();
 assert.match(await page.locator('#manual-error').innerText(),/7-digit SKU/);
 await manual.fill('5363395');
 assert.equal(await dialog.isVisible(),true,'seven digits alone must not trigger a search');
 await page.locator('#manual-go').tap();
 assert.equal(await dialog.isVisible(),false,'explicit Go submits even without keyboard Return');
 assert.equal(await page.locator('#product').innerText(),'SKU TEST PRODUCT');
 await openManual();await manual.fill('0123456');await page.getByRole('button',{name:'Cancel manual entry'}).tap();
 assert.equal(await dialog.isVisible(),false,'cancel closes dialog');
 assert.equal(await page.locator('#product').innerText(),'SKU TEST PRODUCT','cancel never submits typed SKU');
 assert.equal(await page.locator('#scan').evaluate(el=>document.activeElement===el),true,'scanner focus restored after cancel');
 await type('9999999');
 assert.match(await page.locator('#status').innerText(),/Not found/);
 assert.equal(await page.evaluate(()=>floorTest.state.results.length),0);
 await openManual();await manual.fill('8400383');
 assert.equal(await dialog.isVisible(),true,'do not prematurely treat a UPC prefix as SKU');
 await manual.fill('840038329700');await manual.press('Enter');
 assert.equal(await dialog.isVisible(),false);

 assert.equal(await page.locator('#product').innerText(),'SKU TEST PRODUCT');
 assert.match(await page.locator('#status').innerText(),/^Barcode 840038329700/);
 assert.equal(await page.evaluate(()=>Pog.lookup('5363395','code_128',[floorTest.state.inline]).length),0);
 // A hardware scanner still feeds the original field and Enter submits directly.
 await page.locator('#scan').fill('840038329700');await page.locator('#scan').press('Enter');
 assert.equal(await page.locator('#product').innerText(),'SKU TEST PRODUCT');
 assert.equal(await page.locator('#scan').evaluate(el=>document.activeElement===el),true);
 console.log('Manual SKU Go: one-tap focus, emulated iOS Done blur, explicit Go, cancel, partial input, hardware scanner, exact match, multiple locations, missing SKU and UPC passed');
assert.deepEqual(errors,[]);console.log('Floorplan browser: private profile and map import, offline cached geometry refresh, stale selected segment, estimated segment status and narrower highlight, PDF map rendering, zoom and back passed.');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});

