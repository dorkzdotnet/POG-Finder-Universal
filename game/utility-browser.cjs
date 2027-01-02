const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict'),{makeRepeated}=require('./placement-repeat-fixture.cjs');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{
 const page=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const html=fs.readFileSync(process.argv[2],'utf8'),needle="show('app');show('boot',false);applyPrefs();restore();requestPortraitLock();requestAnimationFrame(animation);";
 const hook=`window.utilTest={state,async pdfCheck(data){const doc=await openPdf(new File([Uint8Array.from(data)],'export.pdf',{type:'application/pdf'}));try{const p=await doc.getPage(1),v=p.getViewport({scale:1});return {pages:doc.numPages,width:v.width,height:v.height}}finally{await doc.destroy()}},setup(data){const file=new File([Uint8Array.from(data)],'fixture.pdf',{type:'application/pdf'}),month=new Date().toLocaleDateString('en-US',{month:'long',year:'numeric'}),crop={x0:100,y0:150,x1:350,y1:340};floorRecord={file,index:{storeId:'1518',date:'2026-12-27',crop:[100,150,350,340],markers:[],placements:[{code:'TEST',text:'TEST - SYNTHETIC 12 ft',r:[150,200,250.5,216],axis:0,segmentOrder:1,boundaries:[150,183.5,217,250.5],aisle:5}]}};const hit={code:'TEST',dbkey:'123',sku:'5349999',name:'KNOWN PRODUCT',pog:'SYNTHETIC 12FT',month,segment:'1 of 3',upc:'19648114531',page:1,width:792,height:800,crop,row:crop,marks:[{x0:158,y0:200,x1:172,y1:214}],location:'52',note:''};const hits=[hit,{...hit,page:2,name:'OTHER TABLE PRODUCT',sku:'5349998',upc:'19648114532',location:'53',marks:[{x0:185,y0:200,x1:195,y1:214}]},{...hit,page:4,segment:'2 of 3',name:'OTHER SEGMENT',sku:'5349997',location:'99',marks:[{x0:205,y0:200,x1:215,y1:214}]},{...hit,dbkey:'124',pog:'SYNTHETIC 16FT',page:3,segment:'1 of 3'}];state.inline={kind:'inline',hits,map:Pog.makeMap(hits),file,name:'fixture.pdf',pages:4};state.nextplanner={kind:'nextplanner',hits:[{...hit,code:'FUTR',sku:'5341723'},{...hit,dbkey:'125',sku:'5341734',upc:'19648114534'}],map:Pog.makeMap([]),file,name:'fixture.pdf',pages:4};prefs.onlinePrice=true;},corner(known){const row=state.inline.hits[0];state.inline.hits=[{...row,code:'CPAN',dbkey:'570460',pog:'CAT LITTER PANS 24FT CAN/LOZIER/SPLIT 12-12',segment:'1 of 6',page:1},{...row,code:'CPAN',dbkey:'570460',pog:'CAT LITTER PANS 24FT CAN/LOZIER/SPLIT 12-12',segment:'6 of 6',page:4}];floorRecord.index.placements=[{code:'CPAN',text:'CPAN - CAT LITTER PANS 24 ft (12 ft)',r:[150,235,210,247],axis:0,segmentOrder:known?1:0,boundaries:[150,170,190,210]},{code:'CPAN',text:'CPAN - CAT LITTER PANS 24 ft (12 ft)',r:[210,247,222,307],axis:1,segmentOrder:known?1:0,boundaries:[247,267,287,307]}];},revisions(){
  const {state}=utilTest,row=state.inline.hits[0],today=new Date(),future=new Date(today.getFullYear(),today.getMonth()+1,1).toLocaleDateString('en-US',{month:'long',year:'numeric'});
  const current={...row,code:'TEST',dbkey:'900',pog:'FURNITURE 12FT',segment:'1 of 3',page:1};
  const upcoming={...current,dbkey:'901',month:future,segment:'2 of 3',page:4};
  const wrong={...current,dbkey:'902',pog:'FURNITURE 16FT'};
  state.inline.hits=[current,upcoming,wrong];state.inline.map=Pog.makeMap(state.inline.hits);
  state.inline.pageCatalog=[{code:'LBIR',dbkey:'999',pog:'LIVE BIRD 8FT',month:row.month,segment:'',page:1,crop:{x0:0,y0:0,x1:792,y1:612},pageOnly:true},{code:'LBIR',dbkey:'999',pog:'LIVE BIRD 8FT',month:row.month,segment:'',page:2,crop:{x0:0,y0:0,x1:792,y1:612},pageOnly:true}];
  floorRecord.index.placements=[{code:'TEST',text:'TEST 12 ft',r:[150,200,250.5,216],axis:0,segmentOrder:1,boundaries:[150,183.5,217,250.5]},{code:'LBIR',text:'LBIR 8 ft',r:[150,250,220,268],axis:0,segmentOrder:1}];
},submit:raw=>submit(raw)};`;
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));let records=[];
 await page.route('https://utility.test/**',r=>r.fulfill({status:200,contentType:'text/html',body:html.replace(needle,hook+needle)}));
 await page.route('https://sypbbocvdbqjkzdpbdty.supabase.co/rest/v1/**',async r=>{const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});const url=r.request().url();
 if(url.includes('pog_reset_due')||url.includes('pog_reset_status')){const x=r.request().postDataJSON(),old=records[0]||{revision_key:x.p_key,status:'not_started',completed_by:null,due_date:null};if(url.includes('pog_reset_due'))old.due_date=x.p_due;else{old.status=x.p_status;old.completed_by=x.p_name;old.completed_at=new Date().toISOString()}records=[old];}
 return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(url.includes('pog_reset_')?records:[])})});
 // Make the price service deterministic and deliberately delay a stale response.
 const priceRequests=[];let releaseSlow=null,slowSku=null;
 await page.route('https://proxy.cors.dev/**',async r=>{
  const sku=r.request().url().match(/product\/(\d{7})\//)?.[1];priceRequests.push(sku);
  if(sku===slowSku)await new Promise(resolve=>{releaseSlow=resolve});
  const current=sku==='5349999'?29.99:sku==='5349998'?19.99:15.99;
  await r.fulfill({status:200,headers:{'access-control-allow-origin':'*','cache-control':'no-store'},contentType:'application/json',body:JSON.stringify({data:{variants:{[sku]:{priceData:{current,original:current,sale:null}}}}})}).catch(()=>{});
 });
 await page.goto('https://utility.test/index.html');await page.waitForFunction(()=>window.utilTest&&!utilTest.state.busy);await page.evaluate(data=>utilTest.setup(data),[...makeRepeated()]);
 await page.locator('#utility-month').click();await page.locator('.ut-month').first().click();await page.getByRole('button',{name:'Due date',exact:true}).waitFor();
 assert.equal(await page.locator('.ut-card').count(),1,'future planner and wrong-width alternate excluded');await page.getByText('Partial reset · 2 of 3 segments',{exact:true}).waitFor();
 const due=page.getByRole('button',{name:'Due date',exact:true});await due.click();await page.getByText('This updates the due date for EVERYONE',{exact:false}).waitFor();await page.getByLabel('New due date').fill('2000-01-01');await page.getByRole('button',{name:'Confirm',exact:true}).click();await page.locator('.ut-card.overdue').waitFor();
 await page.getByRole('button',{name:'Complete / status'}).click();await page.getByLabel('Completed by').fill('Test');await page.getByRole('button',{name:'Confirm',exact:true}).click();await page.locator('.ut-card.completed').waitFor();assert.equal(records[0].due_date,'2000-01-01');
 const verifyExport=async(scope,n)=>{const started=page.waitForEvent('download',{timeout:60000});await page.getByRole('button',{name:'Download '+scope+' PDF',exact:true}).click();const d=await started;assert.ok(d.suggestedFilename().endsWith('.pdf'));const bytes=fs.readFileSync(await d.path());assert.equal(bytes.subarray(0,8).toString(),'%PDF-1.4');const info=await page.evaluate(data=>utilTest.pdfCheck(data),[...bytes]);assert.equal(info.pages,n);assert.ok(info.width>0&&info.height>0);console.log(scope+' PDF validated with PDF.js:',info)};
 await page.getByRole('button',{name:'View POG',exact:true}).click();await page.locator('.ut-note').filter({hasText:'diagram pages'}).waitFor();await verifyExport('POG',3);await page.getByRole('button',{name:'Back',exact:true}).click();
 await page.getByRole('button',{name:'View on floorplan',exact:true}).click();await page.getByText('Tap a segment · Hold to select the entire POG').waitFor();
 const unlit=await page.locator('.ut-view canvas').boundingBox();await page.touchscreen.tap(unlit.x+unlit.width*(234-100)/250,unlit.y+unlit.height*(208-150)/190);await page.locator('.ut-note').filter({hasText:'Entire POG'}).waitFor();await page.getByRole('button',{name:'Back',exact:true}).click();
 await page.getByLabel('Close utility').click();await page.locator('#utility-map').click();await page.getByText('Tap a segment · Hold to select the entire POG').waitFor();
 const tap=async(fx,fy)=>{const z=await page.locator('.ut-view canvas').boundingBox();await page.touchscreen.tap(z.x+z.width*fx,z.y+z.height*fy)};
 const scale=()=>page.locator('.ut-view canvas').evaluate(c=>Math.abs(new DOMMatrix(getComputedStyle(c).transform).a));
 const cdp=await page.context().newCDPSession(page);
 const frame=()=>page.locator('.ut-view').evaluate(h=>{const c=h.querySelector('canvas'),r=n=>{const b=n.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(x=>Math.round(x*100)/100)};return {host:r(h),canvas:r(c),transform:c.style.transform}});
 const jitter=async(fx,fy,dx=4,dy=3)=>{const z=await page.locator('.ut-view canvas').boundingBox(),x=z.x+z.width*fx,y=z.y+z.height*fy;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx,y:y+dy,id:1}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 };
 await page.getByRole('button',{name:'+',exact:true}).click();const zoom=await scale();
 const frozen=await frame();
 await jitter((166-100)/250,(208-150)/190);await page.locator('.ut-note').filter({hasText:'Segment 1 of 3'}).waitFor();await page.getByLabel('Choose POG revision').waitFor({state:'visible'});await page.waitForTimeout(150);
 assert.deepEqual(await frame(),frozen,'Map selection and revision picker must not move any viewport or canvas pixel');
 await jitter((200-100)/250,(175-150)/190);await page.getByText('Tap a segment · Hold to select the entire POG').waitFor();await page.getByLabel('Choose POG revision').waitFor({state:'hidden'});await page.waitForTimeout(150);
 assert.deepEqual(await frame(),frozen,'Clearing the map selection must not move any viewport or canvas pixel');
 await jitter((200-100)/250,(175-150)/190,25,0);assert.notDeepEqual(await frame(),frozen,'Deliberate drag still pans the zoomed map');
 await page.getByRole('button',{name:'Fit',exact:true}).click();await page.getByRole('button',{name:'+',exact:true}).click();
 await tap((166-100)/250,(208-150)/190);await page.locator('.ut-note').filter({hasText:'Segment 1 of 3'}).waitFor();await page.waitForTimeout(150);assert.ok(Math.abs(await scale()-zoom)<.003,'Map tap must retain zoom');
 await page.getByRole('button',{name:'Confirm',exact:true}).click();await page.getByText('Tap a product or location number',{exact:false}).waitFor();
 const pixel=()=>page.locator('.ut-view canvas').evaluate(c=>[...c.getContext('2d').getImageData(5,5,1,1).data]);
 const before=await pixel();await page.getByRole('button',{name:'+',exact:true}).click();const diagramFrozen=await frame();
 await jitter((165-100)/250,(207-150)/190);await page.locator('.ut-product strong').filter({hasText:'KNOWN PRODUCT'}).waitFor();
 assert.match(await page.locator('.ut-product small').innerText(),/Location 52 · SKU 5349999 · UPC 19648114531/);
 assert.ok((await pixel())[0]<before[0]-20,'Diagram outside selected product visibly dims');
 await page.waitForTimeout(150);assert.deepEqual(await frame(),diagramFrozen,'Selecting an item keeps the diagram stationary');
 await jitter((190-100)/250,(207-150)/190);await page.locator('.ut-product strong').filter({hasText:'OTHER TABLE PRODUCT'}).waitFor();await page.waitForTimeout(150);assert.deepEqual(await frame(),diagramFrozen,'Switching items keeps the diagram stationary');
 await page.getByLabel('Clear selected product').click();await page.locator('.ut-product strong').filter({hasText:'No item selected'}).waitFor();await page.waitForTimeout(150);assert.deepEqual(await frame(),diagramFrozen,'Clearing an item keeps the diagram stationary');
 // Expand from a selected product, keep that product and its quote, and
 // verify a new quote, deselection and late responses cannot shift the view.
 await tap((165-100)/250,(207-150)/190);await page.locator('.ut-product strong').filter({hasText:'KNOWN PRODUCT'}).waitFor();
 await page.getByRole('button',{name:/29.99/}).waitFor();assert.equal(await page.getByRole('link',{name:/View on PetSmart/}).getAttribute('href'),'https://www.petsmart.ca/5349999.html');
 const normal=await frame();const doubleTap=async()=>{const h=await page.locator('.ut-view').boundingBox(),x=h.x+h.width/2,y=h.y+h.height/2;await page.touchscreen.tap(x,y);await page.touchscreen.tap(x,y)};
 await doubleTap();await page.getByRole('button',{name:'Exit fullscreen'}).waitFor();await page.waitForTimeout(150);
 const expanded=await frame();assert.ok(expanded.host[3]>normal.host[3]+110,'Fullscreen makes the diagram substantially taller');assert.equal(await page.locator('.ut-product strong').innerText(),'KNOWN PRODUCT');
 slowSku='5349998';await tap((190-100)/250,(207-150)/190);await page.locator('.ut-product strong').filter({hasText:'OTHER TABLE PRODUCT'}).waitFor();await page.waitForFunction(()=>document.querySelector('.ut-price').textContent==='Checking…');
 assert.deepEqual(await frame(),expanded,'Fullscreen selection does not move the PDF');await tap((165-100)/250,(207-150)/190);await page.getByRole('button',{name:/29.99/}).waitFor();if(releaseSlow)releaseSlow();await page.waitForTimeout(150);
 assert.match(await page.locator('.ut-price').innerText(),/29.99/);assert.deepEqual(await frame(),expanded,'Price update cannot resize the PDF');
 await page.getByLabel('Clear selected product').click();assert.deepEqual(await frame(),expanded,'Fullscreen clear does not move the PDF');await page.getByRole('link',{name:/View on PetSmart/}).waitFor({state:'hidden'});
 await doubleTap();await page.getByRole('button',{name:'Expand diagram'}).waitFor();assert.ok(priceRequests.filter(x=>x==='5349999').length>=2,'Fresh request on reselection');
 console.log('Fullscreen touch toggle, retained selection, product link, fresh price, stale-price protection and stationary canvas: PASS');
 console.log('Pixel-stable selection, deselection, revision menu, product switching and clearing, tap drift rejection, deliberate panning: PASS');
 await page.getByRole('button',{name:'Back',exact:true}).click();await page.locator('.ut-note').filter({hasText:'Segment 1 of 3'}).waitFor();await page.waitForTimeout(150);
 assert.ok(Math.abs(await scale()-zoom)<.003,'Back restores zoomed map and selection');
 await page.getByRole('button',{name:'Confirm',exact:true}).click();await page.getByText('Tap a product or location number',{exact:false}).waitFor();await verifyExport('segment',2);
 await page.getByLabel('Close utility').click();await page.evaluate(()=>utilTest.submit('5341723'));await page.locator('#kind').filter({hasText:'ON UPCOMING PLANNER'}).waitFor();await page.locator('#home-button').click();await page.locator('#utility-map').waitFor();
 // Both legs of a corner-split POG must be real touch targets, even
 // without a verified segment order. Confirm opens the matching PDF.
 for(const known of [true,false]){
  await page.evaluate(k=>utilTest.corner(k),known);await page.locator('#utility-map').click();await page.getByText('Tap a segment · Hold to select the entire POG').waitFor();
  for(const [x,y,n] of [[160,241,1],[216,297,6]]){
   await tap((x-100)/250,(y-150)/190);
   await page.locator('.ut-note').filter({hasText:known?'CPAN · Segment '+n+' of 6':'CPAN · Entire POG'}).waitFor();
   await page.getByRole('button',{name:'Confirm',exact:true}).click();await page.locator('.ut-head h2').filter({hasText:'CPAN · Inline'}).waitFor();
   await page.getByText('Tap a product or location number',{exact:false}).waitFor();
   await page.getByRole('button',{name:'Back',exact:true}).click();await page.locator('.ut-note').filter({hasText:'CPAN ·'}).waitFor();
  }
  await page.getByLabel('Close utility').click();
 }
 console.log('CPAN corner legs open the correct segment or entire POG on actual touch: PASS');
 // Verify the real shared viewer with a barcode-free fixture and a dated revision.
 await page.evaluate(()=>utilTest.revisions());
 // The fixture state is held inside the application script, so use its
 // exported test state and public lookup functions for exact scanner checks.
 assert.deepEqual(await page.evaluate(()=>Pog.lookupSku(utilTest.state.inline.hits[0].sku,[utilTest.state.inline]).map(h=>h.dbkey).sort()),['900','901']);
 await page.locator('#utility-map').click();await page.getByText('Tap a segment · Hold to select the entire POG').waitFor();
 await tap((166-100)/250,(208-150)/190);await page.locator('.ut-note').filter({hasText:'UPCOMING UPDATE AVAILABLE'}).waitFor();
 await page.getByRole('button',{name:'Confirm',exact:true}).click();await page.locator('.ut-revision strong').filter({hasText:'CURRENT POG'}).waitFor();
 const revision=page.getByLabel('Switch current or upcoming POG');await revision.selectOption('inline|TEST|901|'+await page.evaluate(()=>PogUtility.monthChoices()[1]));await page.locator('.ut-revision strong').filter({hasText:'UPCOMING POG'}).waitFor();
 await page.getByText('This revision does not list the selected segment',{exact:false}).waitFor();
 await revision.selectOption('inline|TEST|900|'+await page.evaluate(()=>PogUtility.monthChoices()[0]));await page.locator('.ut-revision strong').filter({hasText:'CURRENT POG'}).waitFor();await page.locator('.ut-diagram-description').filter({hasText:'Segment 1 of 3'}).waitFor();
 await page.getByRole('button',{name:'Back',exact:true}).click();await page.locator('.ut-note').filter({hasText:'TEST ·'}).waitFor();
 await tap((170-100)/250,(259-150)/190);await page.locator('.ut-note').filter({hasText:'LBIR · Entire POG'}).waitFor();await page.getByRole('button',{name:'Confirm',exact:true}).click();
 await page.getByText('No indexed item locations on this page',{exact:false}).waitFor();await page.getByRole('button',{name:'›',exact:true}).click();await page.locator('.ut-diagram-description').filter({hasText:'PDF page 2'}).waitFor();
 await verifyExport('POG',2);await page.getByLabel('Close utility').click();
 console.log('Barcode-free POG pages, wrong-size scanner exclusion and current/upcoming date switch with partial-reset fallback: PASS');

 assert.deepEqual(errors,[]);console.log('Utility UI: shared schedule, due warning, overdue, completion, local PDF viewer, map selection, upcoming SKU and Home passed.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
