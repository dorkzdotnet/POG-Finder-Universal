const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict'),{makeFloorplan,profile}=require('./floorplan-fixture.cjs');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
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
 await page.reload();await poll(()=>window.floorTest&&floorTest.record()?.index?.geometryRevision===2&&floorTest.record().index.markers.length===2&&!floorTest.state.busy);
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
 await page.locator('#floor-plus').click();await page.locator('#floor-fit').click();await page.locator('#floor-modal .dialog-close').click();
 assert.equal(await page.locator('#floor-row').isVisible(),true);assert.equal(await page.locator('#floor-modal').isVisible(),false);
 // Same saved floorplan, but a POG with its segment notch omitted.
 await page.evaluate(()=>floorTest.prepare({code:'DDDD',segment:'2 of 2',month:'December 2026',kind:'inline',name:'SYNTHETIC MISSING NOTCH',pog:'SYNTHETIC PLANOGRAM',dbkey:'123',sku:'5364951',upc:'123456789012',locations:['1'],marks:[],page:1}));
 await page.locator('#floor-open').click();await page.locator('#floor-canvas').waitFor({state:'visible',timeout:30000});
 assert.match(await page.locator('#floor-map-status').innerText(),/Estimated segment/);
 const estimated=await page.evaluate(()=>PogFloorplan.locate(floorTest.record().index,{code:'DDDD',segment:'2 of 2'}));
 assert.equal(estimated.estimated,true);assert.equal(estimated.precise,false);assert.ok(estimated.r[2]-estimated.r[0]<(estimated.boundaries[1]-estimated.boundaries[0])*.51);
 await page.locator('#floor-modal .dialog-close').click();

 await require('./floorplan-visual-test.cjs')(page);assert.deepEqual(errors,[]);console.log('Floorplan browser: private profile and map import, offline cached geometry refresh, stale selected segment, estimated segment status and narrower highlight, PDF map rendering, zoom and back passed.');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});

