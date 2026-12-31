const assert=require('node:assert/strict');
global.crypto ||= require('node:crypto').webcrypto;
const {create,normalize,valid,VERSION}=require('./pog-wars-leaderboard.js');
(async()=>{
 let saved='', online=true, sent=[], submitCalls=0;
 const transport=async req=>{sent.push(req);assert.ok([VERSION,'balanced-v1','balanced-v2'].includes(req.version));assert.match(req.token,/^[a-f0-9]{64}$/);
  if(!online)throw Error('offline');
  if(req.action==='start')return {ticket:'c0ffee00-0000-0000-0000-000000000001'};
  if(req.action==='submit'){submitCalls++;return {accepted:true};}
  return {rows:[{initials:'ABC',score:1234,level:2,me:true}]};
 };
 const open=()=>create({read:()=>saved,write:v=>saved=v,send:transport});
 const a=open();assert.equal(a.info().enabled,false);assert.equal(await a.start(),null);assert.equal(sent.length,0);
 assert.equal(normalize('a!b2cZ'),'ABC');assert.equal(valid('AB'),false);assert.equal(valid('ASS'),false);assert.equal(a.join('NIG'),false);assert.equal(a.join('ABC'),true);
 const ticket=await a.start(),token=sent.at(-1).token;assert.ok(ticket);assert.equal(sent.at(-1).version,VERSION);
 online=false;assert.match(await a.finish(ticket,1234,2,42),/queued/);assert.equal(a.info().pending,1);
 const b=open();assert.equal(b.info().initials,'ABC');assert.equal(b.info().pending,1);
 online=true;assert.equal(await b.flush(),'Score submitted');assert.equal(submitCalls,1);assert.equal(b.info().pending,0);assert.equal(sent.at(-1).token,token);assert.equal(sent.at(-1).version,VERSION);
 assert.equal((await b.list('week'))[0].score,1234);assert.equal(sent.at(-1).version,VERSION);assert.equal((await b.list('all','balanced-v1'))[0].score,1234);assert.equal(sent.at(-1).version,'balanced-v1');assert.equal((await b.list('all','balanced-v2'))[0].score,1234);assert.equal(sent.at(-1).version,'balanced-v2');
 const old=JSON.parse(saved);old.pending=[{ticket:'c0ffee00-0000-0000-0000-000000000002',score:222,level:1,seconds:25}];saved=JSON.stringify(old);const migrated=open();assert.equal(await migrated.flush(),'Score submitted');assert.equal(sent.at(-1).version,'balanced-v1');
 const prior=JSON.parse(saved);prior.pending=[{version:'balanced-v2',ticket:'c0ffee00-0000-0000-0000-000000000003',score:444,level:1,seconds:25}];saved=JSON.stringify(prior);const migratedV2=open();assert.equal(await migratedV2.flush(),'Score submitted');assert.equal(sent.at(-1).version,'balanced-v2');
 assert.equal(await b.finish(null,99,1,5),'Local score only');b.disable();assert.equal(await b.start(),null);
 console.log('POG Wars leaderboard: opt-in, 3-letter filter, persistent identity, offline retry, idempotent queue, ranking and opt-out passed');
})().catch(e=>{console.error(e);process.exitCode=1});
