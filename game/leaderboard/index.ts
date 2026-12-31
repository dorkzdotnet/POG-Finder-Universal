// Public arcade endpoint; the only credential held by clients is a random device token.
// No third party dependencies or service secrets in client code.
const allowedOrigins = new Set(['https://dorkzdotnet.github.io','https://pog-wars.local']);
const url = Deno.env.get('SUPABASE_URL')!;
const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const rpcByVersion = {'balanced-v1':'pog_wars_server','balanced-v2':'pog_wars_server_v2','balanced-v3':'pog_wars_server_v3'} as const;
const maxBytes=2048;
Deno.serve(async req => {
 const origin=req.headers.get('origin')||'';
 const headers = {'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Origin':allowedOrigins.has(origin)?origin:'https://dorkzdotnet.github.io','Access-Control-Allow-Headers':'apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
 const reply=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers});
 if(origin&&!allowedOrigins.has(origin))return reply({error:'Origin not allowed'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply({error:'POST required'},405);
 try {
  // Cap request bytes even when Content-Length is absent.
  if(Number(req.headers.get('content-length'))>maxBytes)return reply({error:'Request too large'},413);
  const reader=req.body?.getReader();if(!reader)return reply({error:'Missing body'},400);
  const chunks:Uint8Array[]=[];let length=0;
  while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>maxBytes){await reader.cancel();return reply({error:'Request too large'},413);}chunks.push(value);}
  const bytes=new Uint8Array(length);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
  const b=JSON.parse(new TextDecoder().decode(bytes));
  if(!b||typeof b!=='object'||!['balanced-v1','balanced-v2','balanced-v3'].includes(b.version)||!['start','submit','list'].includes(b.action)||typeof b.token!=='string'||!(/^[a-f0-9]{64}$/).test(b.token))return reply({error:'Invalid request'},400);
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(b.token)))).map(x=>x.toString(16).padStart(2,'0')).join('');
  const args:Record<string,unknown>={p_action:b.action,p_player:hash};
  if(b.action==='start'){
   if(typeof b.initials!=='string'||!/^[A-Z]{3}$/.test(b.initials))return reply({error:'Enter three letters A–Z'},400);
   args.p_initials=b.initials;
  }else if(b.action==='submit'){
   if(typeof b.ticket!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(b.ticket)||![b.score,b.level,b.seconds].every(Number.isSafeInteger))return reply({error:'Invalid score details'},400);
   args.p_run=b.ticket;args.p_score=b.score;args.p_level=b.level;args.p_seconds=b.seconds;
  }else{
   if(!['week','month','all'].includes(b.period))return reply({error:'Invalid period'},400);
   args.p_period=b.period;
  }
  const res=await fetch(url+'/rest/v1/rpc/'+rpcByVersion[b.version as keyof typeof rpcByVersion],{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(6000)});
  if(!res.ok)return reply({error:'Leaderboard temporarily unavailable'},503);
  const data=await res.json();return reply(data,data.error?400:200);
 }catch(e){if(e instanceof SyntaxError)return reply({error:'Invalid JSON'},400);return reply({error:'Leaderboard temporarily unavailable'},503);}
});
