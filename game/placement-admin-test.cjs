const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true,args:['--no-sandbox']});try{
const context=await browser.newContext(),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
const row={id:'11111111-1111-1111-1111-111111111111',store_id:'1518',upc:'196481040588',sku:null,anchor_sku:'5349999',anchor_upc:'19648114531',anchor_name:'KNOWN PRODUCT',code:'TEST',kind:'inline',dbkey:'123',segment:'1 of 2',location:'52',month:'December 2026',aisle:5,fixture:'A05A',map_date:'2026-12-27',status:'pending',created_at:'2027-01-01T00:00:00Z'};
let data=[row,{...row,id:'22222222-2222-2222-2222-222222222222',code:'OTHR',upc:'196481040599',aisle:8,status:'approved'}];
let seq=0,passwordLogins=0,refreshes=0,logoutScopes=[],failRefresh=false,expireAccess=false;
const accessTokens=new Map(),refreshTokens=new Map();
function issue(session){const n=++seq,access_token='synthetic-access-'+n,refresh_token='synthetic-refresh-'+n;accessTokens.set(access_token,session);refreshTokens.set(refresh_token,session);return {access_token,refresh_token,expires_in:3600}}
await context.route('https://admin.test/**',r=>r.fulfill({status:200,contentType:r.request().url().endsWith('.js')?'text/javascript':'text/html',body:fs.readFileSync(r.request().url().endsWith('.js')?'game/placement-core.js':'placements-admin.html','utf8')}));
await context.route('https://sypbbocvdbqjkzdpbdty.supabase.co/**',async r=>{
 const u=new URL(r.request().url()),method=r.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
 if(method==='OPTIONS')return r.fulfill({status:204,headers,body:''});
 let body=[],status=200;
 const a=r.request().headers().authorization?.replace(/^Bearer /,''),session=accessTokens.get(a);
 if(u.pathname.includes('/auth/v1/token')){
  const req=r.request().postDataJSON(),grant=u.searchParams.get('grant_type');
  if(grant==='password'){passwordLogins++;body=issue({id:'login-'+passwordLogins,owner:req.email==='owner@example.test'});}
  else if(grant==='refresh_token'){refreshes++;const s=refreshTokens.get(req.refresh_token);if(failRefresh){status=503;body={message:'Temporary outage'}}else if(!s){status=400;body={code:'refresh_token_not_found',message:'Invalid refresh token'}}else{refreshTokens.delete(req.refresh_token);body=issue(s)}}
  else throw Error('Unexpected grant '+grant);
 }else if(u.pathname.endsWith('/auth/v1/logout')){logoutScopes.push(u.searchParams.get('scope'));if(session){for(const [k,s] of refreshTokens)if(s.id===session.id)refreshTokens.delete(k)}body={};}
 else if(u.pathname.endsWith('pog_placement_admins'))body=session?.owner?[{email:'owner@example.test'}]:[];
 else if(u.pathname.endsWith('pog_placement_requests')){
  assert.equal(session?.owner,true,'only verified administrator token may read or mutate');
  if(expireAccess){expireAccess=false;status=401;body={message:'JWT expired'}}
  else if(method==='PATCH'){const ids=u.searchParams.get('id');body=[];data=data.map(x=>{if(ids.includes(x.id)){const next={...x,...r.request().postDataJSON()};body.push(next);return next}return x})}
  else body=data;
 }
 return r.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(body)});
});
const url='https://admin.test/placements-admin.html',key='pog-finder.placement-admin.1518.session.v1';
const read=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),key);
const login=async (p,email,remember=true)=>{await p.locator('#email').fill(email);await p.locator('#password').fill('a-long-test-password');await p.locator('#remember').setChecked(remember);await p.getByRole('button',{name:'Sign in',exact:true}).click()};
await page.goto(url);assert.equal(await page.locator('#dashboard').isVisible(),false);
await login(page,'unauthorized@example.test');await page.locator('#message').filter({hasText:'not authorized'}).waitFor();assert.equal(await page.locator('#dashboard').isVisible(),false);assert.equal(await read(page),null,'unauthorized account never persisted');
await login(page,'owner@example.test');await page.locator('#entries article').waitFor();assert.equal(await page.locator('#count').innerText(),'1');
const first=await read(page);assert.deepEqual(Object.keys(first).sort(),['id','refresh'],'persist refresh token only, never password or access token');
const attempts=passwordLogins;await page.reload();await page.locator('#entries article').waitFor();const second=await read(page);assert.equal(passwordLogins,attempts,'reopen did not use password');assert.equal(second.id,first.id);assert.notEqual(second.refresh,first.refresh,'rotated refresh token persisted');assert.equal(refreshes,1);
expireAccess=true;await Promise.all([page.waitForResponse(r=>r.url().includes('grant_type=refresh_token')&&r.status()===200),page.locator('#reload').click()]);await page.locator('#message').filter({hasText:'Updated'}).waitFor();assert.equal(passwordLogins,attempts);assert.equal(refreshes,2,'401 was recovered using refresh token');
await page.getByRole('button',{name:'Edit',exact:true}).click();await page.locator('#fields [name="sku"]').fill('5341723');await page.getByRole('button',{name:'Save changes'}).click();await page.locator('#entries article h3').filter({hasText:'SKU 5341723'}).waitFor();
await page.getByRole('button',{name:'Approve',exact:true}).click();await page.locator('#count').filter({hasText:/^0$/}).waitFor();await page.locator('#approved').click();assert.equal(await page.locator('#entries article').count(),2);
await page.locator('#aisle').selectOption('5');assert.match(await page.locator('#reset-preview').innerText(),/^1 approved/);page.once('dialog',d=>d.accept());await page.locator('#bulk').click();await page.locator('#entries article').filter({hasText:'TEST'}).waitFor({state:'hidden'});assert.ok((await page.locator('#entries').innerText()).includes('OTHR'));
await page.locator('#archive').click();assert.match(await page.locator('#entries').innerText(),/retired/);
const other=await context.newPage();other.on('pageerror',e=>errors.push(String(e)));await other.goto(url);await other.locator('#dashboard').waitFor();assert.equal(passwordLogins,attempts);
await Promise.all([page.waitForResponse(r=>r.url().includes('/auth/v1/logout?scope=local')),page.locator('#logout').click()]);await page.locator('#login').waitFor();await other.locator('#login').waitFor();assert.equal(await read(page),null);await page.locator('#logout').waitFor({state:'hidden'});
assert.equal(logoutScopes.at(-1),'local','signs out current Supabase session only');
await other.close();await page.reload();await page.locator('#login').waitFor();assert.equal(await page.locator('#dashboard').isVisible(),false);
await login(page,'owner@example.test',false);await page.locator('#dashboard').waitFor();assert.equal(await read(page),null,'unchecked remember option persists nothing');await page.reload();assert.equal(await page.locator('#dashboard').isVisible(),false);
await login(page,'owner@example.test');await page.locator('#dashboard').waitFor();const retained=await read(page);
failRefresh=true;await page.reload();await page.locator('#message').filter({hasText:'Could not restore saved sign-in'}).waitFor();assert.deepEqual(await read(page),retained,'temporary outage retains remembered credential');assert.equal(await page.locator('#dashboard').isVisible(),false);
failRefresh=false;await page.reload();await page.locator('#dashboard').waitFor();const expired=await read(page);refreshTokens.delete(expired.refresh);await page.reload();await page.locator('#message').filter({hasText:'saved session has expired'}).waitFor();assert.equal(await read(page),null);assert.equal(await page.locator('#dashboard').isVisible(),false);
const intruder=issue({id:'unauthorized-saved',owner:false});
await page.evaluate(({key,refresh})=>localStorage.setItem(key,JSON.stringify({id:'intruder',refresh})),{key,refresh:intruder.refresh_token});await page.reload();await page.locator('#message').filter({hasText:'not authorized'}).waitFor();assert.equal(await read(page),null);assert.equal(await page.locator('#dashboard').isVisible(),false);
assert.deepEqual(errors,[]);
console.log('Admin: remembered session reload, token rotation, 401 refresh, authorization, two-tab local signout, no-remember, outage recovery, revoked session, edit/approve/retire passed.');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
