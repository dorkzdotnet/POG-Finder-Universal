// Read-only public endpoint smoke check. Does not create players or leaderboard scores.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
(async()=>{const js=fs.readFileSync(__dirname+'/pog-wars-leaderboard.js','utf8'),url=js.match(/const ENDPOINT='([^']+)'/)[1],key=js.match(/const KEY='([^']+)'/)[1];
 for(const version of ['balanced-v1','balanced-v2','balanced-v3'])for(const origin of ['https://dorkzdotnet.github.io','https://pog-wars.local']){
 const body={version,token:crypto.randomBytes(32).toString('hex'),action:'list',period:'all'};
 const response=await fetch(url,{method:'POST',headers:{apikey:key,'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 const data=await response.json();assert.equal(response.status,200,JSON.stringify(data));assert.ok(Array.isArray(data.rows));assert.equal(response.headers.get('access-control-allow-origin'),origin);
 const bad=await fetch(url,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({...body,action:'start',initials:'ASS'}),signal:AbortSignal.timeout(15000)});assert.equal(bad.status,400);
 }
 console.log('Live leaderboard read-only endpoint and server-side initials filter passed');
})().catch(e=>{console.error(e);process.exitCode=1});
