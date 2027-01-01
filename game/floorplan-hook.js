// Independently stored map pair; optional verified online updates, offline use.
let floorRecord=null,floorBusy=false,floorSeq=0,floorSyncTask=null,floorSyncStatus="";
const floorDB=()=>new Promise((res,rej)=>{const q=indexedDB.open('pog-private-floorplan-v1',1);q.onupgradeneeded=()=>q.result.createObjectStore('local');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);});
async function floorRead(){const db=await floorDB();try{return await new Promise((res,rej)=>{const q=db.transaction('local').objectStore('local').get('record');q.onsuccess=()=>res(q.result||null);q.onerror=()=>rej(q.error);});}finally{db.close();}}
async function floorWrite(record){const db=await floorDB();try{await new Promise((res,rej)=>{const tx=db.transaction('local','readwrite');if(record)tx.objectStore('local').put(record,'record');else tx.objectStore('local').delete('record');tx.oncomplete=res;tx.onabort=()=>rej(tx.error||Error('Unable to save floorplan'));});floorRecord=record;}finally{db.close();}}
function floorInfo(){const r=floorRecord;const map=r?.index;const count=map?.markers?.length||0;
 say('floor-info',floorBusy?'Checking / processing floorplan…':map?'Saved on this device · '+(map.date||'Live date unavailable')+' · '+map.placements.length+' placements · '+count+' numbered aisles':r?.profile?'Aisle profile saved. Choose floorplan.pdf.':'No floorplan saved. Optional.');
 $('floor-auto').checked=prefs.autoFloorplan!==false; say('floor-sync-info',floorSyncStatus);
 $('floor-file-button').disabled=floorBusy;$('floor-profile-button').disabled=floorBusy;$('floor-remove').disabled=floorBusy||!r?.file;
}
function floorMatch(h){return PogFloorplan.locate(floorRecord?.index,h);}
function compactMonth(month){return month.replace(/^(January|February|March|April|May|June|July|August|September|October|November|December)(?=\s)/i,m=>m.slice(0,3).toUpperCase());}
function floorResult(h){const m=floorMatch(h),installed=!!floorRecord?.index;show('floor-row',installed);show('floor-open',!!m&&!m.ambiguous);
 const label=!m?'Not on map':m.ambiguous?'Aisle unverified':m.aisle?'Aisle '+m.aisle:'Aisle not numbered';
 const warning=!m?'':m.ambiguous?'Multiple map placements':m.outdated?'Last known · Outdated map':!m.date?'Map date unknown':'';
 say('floor-aisle',label);say('floor-warning',warning);show('floor-warning',!!warning);
 $('floor-row').classList.toggle('map-warning',!m||!m.aisle||m.ambiguous);
}
async function floorParse(file,profile){let doc;try{doc=await openPdf(file);if(doc.numPages!==1)throw Error('Choose the original one-page floorplan.pdf.');const page=await doc.getPage(1),v=page.getViewport({scale:1}),t=await page.getTextContent(),ops=await page.getOperatorList();return PogFloorplan.build(PogFloorplan.geometry(t.items,ops,pdf.OPS,v),profile);}finally{if(doc)await doc.destroy();}}
async function floorImport(file,isProfile){if(!file||floorBusy||state.busy)return;floorBusy=true;floorInfo();try{
 const old=floorRecord||{},profile=isProfile?PogFloorplan.validProfile(JSON.parse(await file.text())):old.profile||null,mapFile=isProfile?old.file:file;
 if(mapFile&&mapFile.size>20*1024*1024)throw Error('The floorplan PDF exceeds 20 MB.');
 const index=mapFile?await floorParse(mapFile,profile):null;
 await floorWrite({profile,file:mapFile||null,index});void localStore.requestPersistence(true);floorResult(getHit());notice('Saved privately',index?'Floorplan ready. Scan a product to see its aisle and open the map.':'Aisle profile saved. Choose floorplan.pdf next.');
 }catch(e){notice('Floorplan not changed',String(e.message||e));}finally{floorBusy=false;floorInfo();}}
$('floor-file-button').onclick=()=>{$('floor-file').value='';$('floor-file').click();};
$('floor-profile-button').onclick=()=>{$('floor-profile').value='';$('floor-profile').click();};
$('floor-file').onchange=e=>floorImport(e.target.files[0],false);$('floor-profile').onchange=e=>floorImport(e.target.files[0],true);
$('floor-remove').onclick=async()=>{if(floorBusy||!confirm('Remove this saved floorplan? Your aisle numbering profile will be kept.'))return;try{prefs.autoFloorplan=false;savePrefs();await floorWrite({profile:floorRecord?.profile||null,file:null,index:null});floorSyncStatus='Automatic map updates paused.';floorResult(getHit());floorInfo();}catch(e){notice('Could not remove floorplan',String(e.message||e));}};
const floorCanvas=$('floor-canvas'),floorGestures=PogFloorplanView.gestures($('floor-view'),floorCanvas,prefs.floorFlipped===true);
const floorFlip=$('floor-flip');floorFlip.setAttribute('aria-pressed',String(prefs.floorFlipped===true));
floorFlip.onclick=()=>{prefs.floorFlipped=floorGestures.flip();floorFlip.setAttribute('aria-pressed',String(prefs.floorFlipped));savePrefs();};
$('floor-fit').onclick=floorGestures.reset;$('floor-plus').onclick=floorGestures.in;$('floor-minus').onclick=floorGestures.out;
$('floor-open').onclick=async()=>{const h=getHit(),m=floorMatch(h),record=floorRecord;if(!m||m.ambiguous||!record?.file)return;
 const seq=++floorSeq;let doc;show('floor-canvas',false);say('floor-map-title',(m.aisle?'Aisle '+m.aisle+' · ':'')+h.code);say('floor-map-status',(m.outdated?'Outdated map · Last known location · ':!m.date?'Map date unknown · ':'')+(m.precise?'Segment identified':m.estimated?'Estimated segment':'POG placement (segment not confirmed)')+(m.date?' · '+m.date:''));modal('floor-modal',true);
 try{doc=await openPdf(record.file);if(seq!==floorSeq||$('floor-modal').hidden)return;await PogFloorplanView.render(doc,record.index,m,floorCanvas,prefs.spot?prefs.spotStyle:'off',prefs.arcade&&prefs.motion,()=>seq===floorSeq&&!$('floor-modal').hidden);if(seq===floorSeq&&!$('floor-modal').hidden){show('floor-canvas');requestAnimationFrame(floorGestures.reset);}}catch(e){if(seq===floorSeq)say('floor-map-status','Could not render floorplan: '+e.message);}finally{if(doc)await doc.destroy();}
};
new ResizeObserver(()=>{if(!$('floor-modal').hidden)floorGestures.reset();}).observe($('floor-view'));
const floorReady=floorRead().then(async r=>{
 floorRecord=r;floorInfo();floorResult(getHit());
 if(!r?.file||!r.index||r.index.geometryRevision===2)return;
 // Rebuild old geometry from the saved PDF, without fetching anything or
 // changing the profile/remote identity. Existing numbered-fixture markers
 // already provide a safe fallback if local indexing fails.
 floorBusy=true;floorInfo();
 try{
  const index=await floorParse(r.file,r.profile||null);
  if(index.storeId!==r.index.storeId||index.date!==r.index.date||index.geometryRevision!==2)throw Error('Map metadata changed');
  await floorWrite({...r,index});
  floorResult(getHit());floorSyncStatus='Saved floorplan orientation updated.';
 }catch(e){floorSyncStatus='Saved floorplan retained; some segments may be unconfirmed.';}
 finally{floorBusy=false;floorInfo();}
}).catch(()=>say('floor-info','Local floorplan storage is unavailable.'));
function floorSync(files=null){
 if(floorSyncTask)return floorSyncTask;
 const work=(async()=>{
  await floorReady;
  if(prefs.autoFloorplan===false||floorBusy)return 'Floorplan automatic updates paused or busy.';
  floorBusy=true;floorInfo();const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);
  try{
   const assets=PogFloorRemote.pair(files||await PogRemote.manifest(controller.signal));
   if(!assets){floorSyncStatus='No complete online floorplan pair; existing map retained.';return floorSyncStatus;}
   if(PogFloorRemote.unchanged(floorRecord,assets)){floorSyncStatus='Online floorplan is up to date.';return floorSyncStatus;}
   const [profileFile,mapFile]=await Promise.all(['aisleProfile','floorplan'].map(k=>PogFloorRemote.download(k,assets[k],controller.signal)));
   const profile=PogFloorplan.validProfile(JSON.parse(await profileFile.text())),index=await floorParse(mapFile,profile);
   if(!PogFloorRemote.canReplace(floorRecord,profile,index)){floorSyncStatus='Saved map is newer or from a different store; kept unchanged.';return floorSyncStatus;}
   if(prefs.autoFloorplan===false){floorSyncStatus='Automatic map updates paused.';return floorSyncStatus;}
   await floorWrite({profile,file:mapFile,index,remote:{profileSha:assets.aisleProfile.sha256,mapSha:assets.floorplan.sha256}});
   floorResult(getHit());floorSyncStatus='Online floorplan and aisle profile saved on device.';return floorSyncStatus;
  }catch(e){floorSyncStatus='Online floorplan unavailable; saved map unchanged.';return floorSyncStatus;}
  finally{controller.abort();clearTimeout(timeout);floorBusy=false;floorInfo();}
 })();
 floorSyncTask=work;work.then(()=>{if(floorSyncTask===work)floorSyncTask=null;},()=>{if(floorSyncTask===work)floorSyncTask=null;});return work;
}
$('floor-auto').onchange=()=>{prefs.autoFloorplan=$('floor-auto').checked;savePrefs();if(prefs.autoFloorplan)void floorSync();else{floorSyncStatus='Automatic map updates paused.';floorInfo();}};
if(location.origin===new URL(PogRemote.BASE).origin&&navigator.onLine)void floorSync();
