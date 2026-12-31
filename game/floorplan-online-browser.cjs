const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{makeFloorplan,profile}=require('./floorplan-fixture.cjs');
const meta=b=>({size:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex')});
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 const poll=async fn=>{for(let i=0;i<120;i++){if(await page.evaluate(fn))return;await page.waitForTimeout(250);}throw Error('Online floorplan condition timed out');};
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 const needle="show('app');show('boot',false);applyPrefs();restore();requestPortraitLock();requestAnimationFrame(animation);";
 const html=fs.readFileSync(process.argv[2],'utf8').replace(needle,"window.floorTest={state,record:()=>floorRecord,sync:floorSync,status:()=>floorSyncStatus,active:()=>floorSyncTask};"+needle);
 const base='https://dorkzdotnet.github.io/POG-Finder-Universal/',pb=Buffer.from(JSON.stringify(profile));
 let mb=makeFloorplan(),missing=false,corrupt=false,downloadCount=0;
 const dummy={size:10,sha256:'a'.repeat(64)};
 await page.route(base+'**',async r=>{const u=new URL(r.request().url());if(u.pathname.endsWith('/manifest.json')){const files={inline:dummy,planner:dummy,aisleProfile:meta(pb)};if(!missing)files.floorplan=meta(mb);return r.fulfill({contentType:'application/json',body:JSON.stringify({version:1,files})});}
 if(u.pathname.endsWith('/aisle-profile-1518.json')){downloadCount++;return r.fulfill({contentType:'application/json',body:pb});}
 if(u.pathname.endsWith('/floorplan.pdf')){downloadCount++;return r.fulfill({contentType:'application/pdf',body:corrupt?Buffer.from('broken'):mb});}
 if(u.pathname.endsWith('/index.html'))return r.fulfill({contentType:'text/html',body:html});return r.fulfill({status:404,body:''});});
 await page.goto(base+'index.html');await poll(()=>window.floorTest&&!floorTest.active()&&floorTest.record()?.remote?.mapSha&&!floorTest.state.busy);
 assert.equal(await page.evaluate(()=>floorTest.record().index.markers.length),2);
 assert.equal(downloadCount,2,'new device downloads the two files without picker');
 const first=await page.evaluate(()=>floorTest.record().remote.mapSha);
 await page.reload();await poll(()=>window.floorTest&&!floorTest.active()&&floorTest.status().includes('up to date'));assert.equal(downloadCount,2,'unchanged pair must not re-download');
 mb=makeFloorplan(true);await page.evaluate(()=>floorTest.sync());assert.notEqual(await page.evaluate(()=>floorTest.record().remote.mapSha),first);
 const moved=await page.evaluate(()=>({sha:floorTest.record().remote.mapSha,aisle:PogFloorplan.locate(floorTest.record().index,{code:'BBBB',segment:'1 of 1'}).aisle}));
 // The fixture test deliberately uses the same POG code in a different fixture after the move.
 assert.notEqual(moved.sha,first);assert.equal(moved.aisle,52);
 mb=makeFloorplan();corrupt=true;await page.evaluate(()=>floorTest.sync());assert.equal(await page.evaluate(()=>floorTest.record().remote.mapSha),moved.sha);
 corrupt=false;missing=true;await page.evaluate(()=>floorTest.sync());assert.equal(await page.evaluate(()=>floorTest.record().remote.mapSha),moved.sha);
 missing=false;mb=Buffer.from(makeFloorplan().toString().replace('12/01/2026','11/01/2026'));await page.evaluate(()=>floorTest.sync());assert.equal(await page.evaluate(()=>floorTest.record().remote.mapSha),moved.sha);
 assert.deepEqual(errors,[]);console.log('Online floorplan browser: automatic first import, unchanged cache, changed pair, failed digest, missing asset and older map retention passed.');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
