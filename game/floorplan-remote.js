/* Optional release assets; validation failure is independent of inline/planner. */
(function(root){
'use strict';
const ASSETS=Object.freeze({aisleProfile:{name:'aisle-profile-1518.json',max:65536,type:'application/json'},floorplan:{name:'floorplan.pdf',max:20*1024*1024,type:'application/pdf'}});
function optional(files){
 const valid={};for(const [kind,d] of Object.entries(ASSETS)){
  const v=files?.[kind];if(v&&Number.isSafeInteger(v.size)&&v.size>=5&&v.size<=d.max&&typeof v.sha256==='string'&&/^[0-9a-f]{64}$/.test(v.sha256))valid[kind]={size:v.size,sha256:v.sha256};
 }return valid;
}
function pair(files){const all=optional(files);return all.aisleProfile&&all.floorplan?all:null;}
function unchanged(record,assets){return !!(record?.file&&record?.profile&&record?.index&&record?.remote?.profileSha===assets.aisleProfile.sha256&&record?.remote?.mapSha===assets.floorplan.sha256);}
function canReplace(old,profile,index){
 if(old?.profile?.storeId&&old.profile.storeId!==profile.storeId||old?.index?.storeId&&old.index.storeId!==profile.storeId)return false;
 if(old?.index?.date&&(!index.date||index.date<old.index.date))return false;
 return true;
}
async function download(kind,meta,signal,remote=root.PogRemote){
 const asset=ASSETS[kind];if(!asset||!optional({[kind]:meta})[kind])throw Error('Invalid floorplan update asset');
 const res=await fetch(remote.BASE+asset.name+'?v='+meta.sha256,{cache:'no-store',credentials:'omit',signal,redirect:'error'});
 if(!res.ok)throw Error('Floorplan download unavailable (HTTP '+res.status+')');
 const reader=res.body?.getReader();if(!reader)throw Error('This browser cannot stream the floorplan');
 const bytes=new Uint8Array(meta.size),sha=new remote.Sha256();let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(signal?.aborted)throw Error('Floorplan download cancelled');if(n+value.length>meta.size)throw Error('Floorplan download size mismatch');bytes.set(value,n);sha.update(value);n+=value.length;}if(n!==meta.size||sha.hex()!==meta.sha256)throw Error('Floorplan download verification failed');}
 finally{try{await reader.cancel()}catch{}reader.releaseLock();}
 if(kind==='floorplan'&&String.fromCharCode(...bytes.subarray(0,5))!=='%PDF-')throw Error('Downloaded floorplan is not a PDF');
 return new File([bytes],asset.name,{type:asset.type});
}
const api={ASSETS,optional,pair,unchanged,canReplace,download};if(typeof module==='object'&&module.exports)module.exports=api;else root.PogFloorRemote=api;
})(typeof globalThis==='object'?globalThis:this);
