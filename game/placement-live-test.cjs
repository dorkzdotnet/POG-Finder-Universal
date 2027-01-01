const C=require('./placement-core.js'),assert=require('node:assert/strict');
(async()=>{
 const get=async(url)=>{const r=await fetch(url,{headers:{apikey:C.KEY},cache:'no-store'});return {status:r.status,body:await r.json()}};
 const settings=await get(C.BASE+'/auth/v1/settings');assert.equal(settings.status,200,'Auth settings must be publicly readable');
 assert.equal(settings.body.mailer_autoconfirm,false,'Email confirmation must be required before administrator sign-in');
 assert.equal(settings.body.disable_signup,false,'Admin account setup requires signup');
 const p=await get(C.TABLE+'?store_id=eq.1518&status=eq.pending&select=id');assert.equal(p.status,200);assert.deepEqual(p.body,[],'Anonymous caller may never read pending records');
 const a=await get(C.TABLE+'?store_id=eq.1518&select=id,status&limit=1000');assert.equal(a.status,200);assert.ok(Array.isArray(a.body)&&a.body.every(r=>r.status==='approved'),'Public responses only include approved entries');
 const live=await C.list();assert.ok(Array.isArray(live)&&live.every(r=>r.status==='approved'),'Same public list used in the app must be readable');
 console.log('Placement live service: email confirmation required, signup enabled, anonymous read restricted to approved records.');
})().catch(e=>{console.error(e);process.exitCode=1});
