require('./home-orbit-test.cjs');
const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
function makePdf(label){
 const stream='0.1 0.5 0.8 rg 12 220 176 25 re f 0.9 0.1 0.4 rg 18 110 65 80 re f 0.1 0.8 0.4 rg 105 110 65 80 re f 0.1 0.1 0.15 rg BT /F1 15 Tf 16 228 Td ('+label+') Tj ET BT /F1 10 Tf 16 80 Td (PLANOGRAM TEST PAGE) Tj ET';
 const ob=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 260] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];let s='%PDF-1.4\n',offset=[0];ob.forEach((v,i)=>{offset.push(s.length);s+=(i+1)+' 0 obj\n'+v+'\nendobj\n';});const x=s.length;s+='xref\n0 '+(ob.length+1)+'\n0000000000 65535 f \n'+offset.slice(1).map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+(ob.length+1)+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n';return Buffer.from(s).toString('base64');
}
(async()=>{await require('./dual-polarity-test.cjs')(process.argv[2]||'universal-built.html');const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 const poll=async fn=>{for(let i=0;i<120;i++){if(await page.evaluate(fn))return;await page.waitForTimeout(250);}throw Error('Browser condition timed out');};
 const errors=[];page.on('pageerror',e=>{errors.push(String(e));console.error('page error',e)});
 let html=fs.readFileSync(process.argv[2]||'universal-built.html','utf8');const needle="show('app');show('boot',false);applyPrefs();restore();requestPortraitLock();requestAnimationFrame(animation);";html=html.replace(needle,"window.test={state,warsReady,prefs,syncHomeShowcase,emptyView};const origStep=PogWars.Run.prototype.step;PogWars.Run.prototype.step=function(dt){window.testRun=this;return origStep.call(this,dt)};"+needle);
 const submitted=[],started=[];
 await page.route('https://sypbbocvdbqjkzdpbdty.supabase.co/functions/v1/pog-wars',r=>{
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
  if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
  const req=r.request().postDataJSON();
  if(req.action==='submit')submitted.push(req);if(req.action==='start')started.push(req);
  return r.fulfill({headers,contentType:'application/json',body:JSON.stringify(req.action==='start'?{ticket:'c0ffee00-0000-0000-0000-000000000001'}:req.action==='submit'?{accepted:true}:{rows:[{initials:'TST',score:1234,level:2,me:true}]})});
 });
 await page.route('https://pog.test/**',r=>r.fulfill({status:r.request().url().endsWith('index.html')?200:404,contentType:'text/html',body:r.request().url().endsWith('index.html')?html:''}));await page.goto('https://pog.test/index.html');await poll(()=>window.test&&!document.getElementById('app').hidden);await page.waitForTimeout(650);
 await page.evaluate(([a,b])=>{const mk=(v,k)=>({kind:k,file:new File([Uint8Array.from(atob(v),c=>c.charCodeAt(0))],k+'.pdf',{type:'application/pdf'}),hits:[{page:1,width:400,height:260,crop:{x0:12,y0:12,x1:90,y1:244}},{page:1,width:400,height:260,crop:{x0:12,y0:12,x1:90,y1:244}}],pages:1,name:k+'.pdf'});test.state.inline=mk(a,'inline');window.plannerFixture=mk(b,'planner');test.state.planner=null;test.state.busy=false;},[makePdf('INLINE MOCK'),makePdf('PLANNER MOCK')]);
 for(let i=0;i<5;i++)await page.locator('header .title').click();assert.equal(await page.locator('#pog-wars').count(),0,'game must require both PDFs');
 await page.evaluate(()=>{test.state.planner=window.plannerFixture;localStorage.setItem('pog-wars-leaderboard-v1',JSON.stringify({enabled:true,initials:'ABC',token:'a'.repeat(64),pending:[]}));});
 // The actual home screen uses the real deployed CSS and pointer event handlers.
 await page.evaluate(()=>test.emptyView('Scan a barcode','Scan a product, or import the other PDF.'));
 const scene=page.locator('#home-showcase');
 await scene.waitFor({state:'visible'});
 const orbitBox=await scene.boundingBox(),cx=orbitBox.x+orbitBox.width*.5,cy=orbitBox.y+orbitBox.height*.5;
 const phase=()=>page.locator('.home-card').first().evaluate(el=>{
  const xyz=el.style.transform.match(/translate3d\(([-.\d]+)%,\s*[-.\d]+%,\s*([-.\d]+)px\)/);
  if(!xyz)throw Error('Home orbit missing transform');
  return Math.atan2(Number(xyz[1])/120,(Number(xyz[2])+35)/90);
 });
 const delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
 const cdp=await page.context().newCDPSession(page);
 const touch=async(type,x=cx,y=cy)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y,id:1}]});
 let a=await phase();await page.waitForTimeout(220);assert.ok(delta(a,await phase())>.025,'idle orbit must run');
 await touch('touchStart');a=await phase();await page.waitForTimeout(170);assert.ok(Math.abs(delta(a,await phase()))<.025,'touch catches orbit immediately');
 await touch('touchMove',cx+25);await touch('touchMove',cx+50);await touch('touchMove',cx+85);
 const held=await phase();assert.ok(delta(a,held)>.35,'horizontal finger drag rotates the sheets');
 await touch('touchEnd');await page.waitForTimeout(180);const flung=await phase();
 assert.ok(delta(held,flung)>.16,'a fast flick carries momentum, faster than idle');
 // A new touch catches even a fast flick; reverse the direction with another flick.
 await touch('touchStart');a=await phase();await page.waitForTimeout(150);
 assert.ok(Math.abs(delta(a,await phase()))<.025,'catch cancels momentum');
 await touch('touchMove',cx-30);await touch('touchMove',cx-65);await touch('touchMove',cx-100);
 a=await phase();await touch('touchEnd');await page.waitForTimeout(170);
 assert.ok(delta(a,await phase())<-.16,'reverse flick travels in the opposite direction');
 await page.waitForTimeout(4000);a=await phase();await page.waitForTimeout(240);
 const settled=delta(a,await phase());assert.ok(settled<-.035&&settled>-.24,'friction settles to slow reverse idle, got '+settled);
 // Vertical drag does not rotate the phase; cancel clears the grab.
 await touch('touchStart');a=await phase();await touch('touchMove',cx+2,cy+65);
 assert.ok(Math.abs(delta(a,await phase()))<.08,'vertical gesture must not drag the orbit');
 await touch('touchCancel');
 // Turning motion off still allows intentional drag, but not inertia or idle motion.
 await page.evaluate(()=>{test.prefs.motion=false;test.syncHomeShowcase();});
 a=await phase();await page.waitForTimeout(180);assert.ok(Math.abs(delta(a,await phase()))<.015,'motion preference stops idle');
 await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx+60,cy,{steps:4});
 const manual=await phase();assert.ok(delta(a,manual)>.25,'desktop mouse drag works with idle motion disabled');
 await page.mouse.up();await page.waitForTimeout(180);assert.ok(Math.abs(delta(manual,await phase()))<.015,'motion-off respects no inertia');
 await page.evaluate(()=>{test.prefs.motion=true;test.syncHomeShowcase();});
 await page.locator('#settings').click();a=await phase();await page.waitForTimeout(180);
 assert.ok(Math.abs(delta(a,await phase()))<.025,'modal pauses the orbit');
 const beta=page.locator('#dual-polarity-setting');assert.equal(await beta.isChecked(),false,'fresh beta preference must be off');
 await beta.check();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('pog-universal-settings-v1')).dualPolarity),true);
 await page.locator('#settings-modal .dialog-close').click();await page.locator('#settings').click();
 assert.equal(await beta.isChecked(),true,'beta preference persists');
 await beta.uncheck();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('pog-universal-settings-v1')).dualPolarity),false);
 await page.locator('#settings-modal .dialog-close').click();
 assert.equal(await page.locator('#scan').evaluate(el=>document.activeElement===el),true,'barcode input remains ready');
 console.log('Home orbit: real touch drag, catch, flick, reverse, friction, vertical gesture, mouse drag, motion off, settings pause passed');

 for(let i=0;i<4;i++)await page.locator('header .credit').click();assert.equal(await page.locator('#pog-wars').count(),0,'four taps must not open game');
 await page.locator('header .title').click();await page.getByRole('button',{name:'START GAME'}).waitFor({timeout:30000});await page.evaluate(()=>{localStorage.setItem('pog-wars-high-score-v1','654321');localStorage.setItem('pog-wars-high-score-v2','1665660');localStorage.setItem('pog-wars-leaderboard-v1',JSON.stringify({enabled:true,initials:'ABC',token:'a'.repeat(64),pending:[]}));});await page.getByRole('button',{name:'Reset personal high score'}).click();await page.getByRole('button',{name:'RESET HIGH SCORE',exact:true}).click();assert.equal(await page.evaluate(()=>localStorage.getItem('pog-wars-high-score-v3')),'0');
 await page.getByRole('button',{name:'Leaderboard',exact:true}).click();await page.getByText('TST',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Join / save'}).count(),1);await page.getByRole('button',{name:'Previous',exact:true}).click();await page.getByText('TST',{exact:true}).waitFor();await page.getByRole('button',{name:'Original',exact:true}).click();await page.getByText('TST',{exact:true}).waitFor();await page.getByRole('button',{name:'All-time',exact:true}).click();await page.getByRole('button',{name:'Back',exact:true}).click();await page.getByRole('button',{name:'START GAME'}).click();await poll(()=>window.testRun&&testRun.sprites.length===4&&testRun.mode==='play');
 const sprites=await page.evaluate(()=>testRun.sprites.map(s=>({role:s.role,w:s.img.naturalWidth,h:s.img.naturalHeight,kind:s.kind})));assert.equal(sprites.filter(s=>s.role==='enemy'&&s.h>s.w).length,2);assert.equal(sprites.filter(s=>s.role==='boss'&&s.w>s.h).length,2);
 assert.ok(sprites.filter(s=>s.role==='enemy').every(s=>Math.abs(s.w/s.h-78/232)<.02),'render actual portrait crop, deduplicated by segment');assert.equal(started.length,1);assert.equal(started[0].version,'balanced-v3');
 const box=await page.locator('#pog-wars canvas').boundingBox();await page.mouse.move(box.x+box.width*.7,box.y+box.height*.7);await page.mouse.down();await page.mouse.move(box.x+box.width*.25,box.y+box.height*.9,{steps:8});await page.mouse.up();await page.waitForTimeout(250);assert.ok(await page.evaluate(()=>testRun.player.x<150));
 await page.evaluate(()=>{testRun.coins=40;testRun.spawnBoss();testRun.defeatBoss();});await page.getByText('BOSS DEFEATED!').waitFor();await page.getByRole('button',{name:/Shield capacity/}).click();assert.equal(await page.evaluate(()=>testRun.up.shield),2);await page.getByRole('button',{name:'NEXT LEVEL'}).click();assert.equal(await page.evaluate(()=>testRun.level),2);assert.ok(await page.evaluate(()=>Number(localStorage.getItem('pog-wars-high-score-v3'))>=1500));
 await page.evaluate(()=>{testRun.player.shield=0;testRun.player.inv=0;testRun.temp.shield=0;testRun.hurt();});await poll(()=>testRun.mode==='play'&&testRun.lives===2&&testRun.player.shield===1);assert.equal(await page.locator('.pw-panel').isVisible(),false,'automatic respawn without popup');
 await page.evaluate(()=>{testRun.level=10;testRun.coins=100;testRun.spawnBoss();testRun.defeatBoss();});await page.getByRole('button',{name:/Permanent multishot/}).click();assert.equal(await page.evaluate(()=>testRun.up.multi),1);await page.getByRole('button',{name:'NEXT LEVEL'}).click();
 await page.evaluate(()=>{testRun.level=20;testRun.startWave();testRun.spawnLeft=0;testRun.spawnBoss();testRun.boss.y=100;testRun.boss.hp=testRun.boss.max*.2;testRun.player.inv=999;testRun.fire=999;});
 for(const type of ['curtain','homing','mines','vortex','double']){
   await page.evaluate(type=>{testRun.hostile=[];testRun.bursts=[];testRun.mines=[];testRun.beam=null;testRun.boss.extraWarn=null;testRun.boss.warn=testRun.makeWarning(type);testRun.boss.warn.time=.12;},type);
   await page.waitForTimeout(350);
 }
 await page.evaluate(()=>{testRun.level=11;});
 await page.evaluate(()=>{testRun.lives=1;testRun.player.shield=0;testRun.player.inv=0;testRun.temp.shield=0;testRun.hurt()});await page.getByText('Score submitted',{exact:true}).waitFor();assert.equal(submitted.length,1);assert.equal(submitted[0].version,'balanced-v3');assert.equal(submitted[0].level,11);assert.equal(started.length,1);assert.equal(started[0].version,'balanced-v3');assert.equal(await page.evaluate(()=>localStorage.getItem('pog-wars-high-score-v1')),'654321');assert.equal(await page.evaluate(()=>localStorage.getItem('pog-wars-high-score-v2')),'1665660');
 if(process.env.WARS_SCREENSHOT)await page.screenshot({path:process.env.WARS_SCREENSHOT});await page.getByRole('button',{name:'Exit POG Wars'}).click();await poll(()=>!test.state.busy&&!document.getElementById('pog-wars'));assert.ok(await page.evaluate(()=>test.state.inline.file&&test.state.planner.file&&!document.getElementById('app').inert));
 assert.deepEqual(errors,[]);console.log('Browser integration: five taps, both PDF gate, real PDF rendering, drag movement, boss shop, score saving, clean exit passed');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
