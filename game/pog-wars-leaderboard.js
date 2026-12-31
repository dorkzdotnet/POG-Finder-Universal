/* Shared leaderboard client. Only a publishable API key and a random local token are used. */
(function(root){
'use strict';
const ENDPOINT='https://sypbbocvdbqjkzdpbdty.supabase.co/functions/v1/pog-wars';
const KEY='sb_publishable_ZJcBvJAQyjtC18nR4mM4TQ_dPj3gAjS';
const VERSION='balanced-v3', VERSIONS=[VERSION,'balanced-v2','balanced-v1'], LEGACY='balanced-v1',BLOCKED=new Set('ASS FUK FCK FUC SHT WTF STF CNT DIK DCK CUM COC FAG NIG KKK KYS SEX JIZ JZZ'.split(' '));
const normalize=v=>String(v||'').toUpperCase().replace(/[^A-Z]/g,'').slice(0,3);
const valid=v=>/^[A-Z]{3}$/.test(v)&&!BLOCKED.has(v);
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
async function request(data){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);
 try{
  const res=await fetch(ENDPOINT,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(data),signal:controller.signal,cache:'no-store',credentials:'omit',redirect:'error'});
  const v=await res.json();if(res.status>=500||res.status===429)throw Error('Leaderboard unavailable');return v;
 }finally{clearTimeout(timer);}
}
function create({read=()=>null,write=()=>{},send=request}={}){
 let state;try{state=JSON.parse(read()||'{}')}catch{state={}}if(!state||typeof state!=='object')state={};
 if(!/^[a-f0-9]{64}$/.test(state.token||''))state.token=uid();
 state.initials=valid(state.initials)?state.initials:'';state.enabled=state.enabled===true&&!!state.initials;
 state.pending=Array.isArray(state.pending)?state.pending.filter(x=>x&&typeof x.ticket==='string'&&[x.score,x.level,x.seconds].every(Number.isSafeInteger)).slice(-20).map(x=>({...x,version:VERSIONS.includes(x.version)?x.version:LEGACY})):[];
 const persist=()=>{try{write(JSON.stringify(state))}catch{}};
 const call=(action,extra={},version=VERSION)=>send({...extra,version,token:state.token,action});
 let flushing=null;
 function flush(){
  if(flushing)return flushing;
  const work=(async()=>{let status='';while(state.enabled&&state.pending.length){
    const item=state.pending[0];let result;try{result=await call('submit',item,item.version);}catch{return 'Score queued · retry when online';}
    state.pending=state.pending.filter(x=>x.ticket!==item.ticket);persist();
    status=result.accepted?'Score submitted':result.error||'Score not accepted';
   }return status;})();
  flushing=work;work.finally(()=>{if(flushing===work)flushing=null});return work;
 }
 persist();
 return {
  info:()=>({initials:state.initials,enabled:state.enabled,pending:state.pending.length}),
  join(v){if(!valid(v))return false;state.initials=v;state.enabled=true;persist();return true;},
  disable(){state.enabled=false;state.pending=[];persist();},
  async start(){if(!state.enabled)return null;try{const r=await call('start',{initials:state.initials});return typeof r.ticket==='string'?r.ticket:null}catch{return null}},
  async finish(ticket,score,level,seconds){if(!ticket||!state.enabled||score<=0)return 'Local score only';if(!state.pending.some(x=>x.ticket===ticket)){state.pending.push({version:VERSION,ticket,score,level,seconds:Math.max(1,Math.ceil(seconds))});state.pending=state.pending.slice(-20);persist();}return await flush()||'Score saved';},
  async list(period,version=VERSION){if(!VERSIONS.includes(version))throw Error('Invalid rankings version');const v=await call('list',{period},version);if(!Array.isArray(v.rows))throw Error(v.error||'Leaderboard unavailable');return v.rows;},
  flush
 };
}
const api={create,normalize,valid,ENDPOINT,VERSION};if(typeof module==='object'&&module.exports)module.exports=api;else root.PogWarsLeaderboard=api;
})(globalThis);
