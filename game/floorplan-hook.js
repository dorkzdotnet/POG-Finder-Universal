// Independent local storage; never part of online planogram updates or upload.
let floorRecord=null,floorBusy=false,floorSeq=0;
const floorDB=()=>new Promise((res,rej)=>{const q=indexedDB.open('pog-private-floorplan-v1',1);q.onupgradeneeded=()=>q.result.createObjectStore('local');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);});
async function floorRead(){const db=await floorDB();try{return await new Promise((res,rej)=>{const q=db.transaction('local').objectStore('local').get('record');q.onsuccess=()=>res(q.result||null);q.onerror=()=>rej(q.error);});}finally{db.close();}}
async function floorWrite(record){const db=await floorDB();try{await new Promise((res,rej)=>{const tx=db.transaction('local','readwrite');if(record)tx.objectStore('local').put(record,'record');else tx.objectStore('local').delete('record');tx.oncomplete=res;tx.onabort=()=>rej(tx.error||Error('Unable to save floorplan'));});floorRecord=record;}finally{db.close();}}
function floorInfo(){const r=floorRecord;const map=r?.index;const count=map?.markers?.length||0;
 say('floor-info',floorBusy?'Processing floorplan…':map?'Saved on this device · '+(map.date||'Live date unavailable')+' · '+map.placements.length+' placements · '+count+' numbered aisles':r?.profile?'Aisle profile saved. Choose floorplan.pdf.':'No floorplan saved. Optional, local only.');
 $('floor-file-button').disabled=floorBusy;$('floor-profile-button').disabled=floorBusy;$('floor-remove').disabled=floorBusy||!r?.file;
}
function floorMatch(h){return PogFloorplan.locate(floorRecord?.index,h);}
function floorResult(h){const m=floorMatch(h),installed=!!floorRecord?.index;show('floor-row',installed);show('floor-open',!!m&&!m.ambiguous);
 say('floor-aisle',!m?'Location not on map':m.ambiguous?'Multiple map placements · aisle unverified':(m.aisle?(m.outdated?'Last known aisle ':'Aisle ')+m.aisle:'Aisle not numbered')+(m.outdated?' · Outdated map':!m.date?' · Map date unknown':''));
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
$('floor-remove').onclick=async()=>{if(floorBusy||!confirm('Remove this saved floorplan? Your aisle numbering profile will be kept.'))return;try{await floorWrite({profile:floorRecord?.profile||null,file:null,index:null});floorResult(getHit());floorInfo();}catch(e){notice('Could not remove floorplan',String(e.message||e));}};
const floorCanvas=$('floor-canvas'),floorGestures=PogFloorplanView.gestures($('floor-view'),floorCanvas);
$('floor-fit').onclick=floorGestures.reset;$('floor-plus').onclick=floorGestures.in;$('floor-minus').onclick=floorGestures.out;
$('floor-open').onclick=async()=>{const h=getHit(),m=floorMatch(h),record=floorRecord;if(!m||m.ambiguous||!record?.file)return;
 const seq=++floorSeq;let doc;show('floor-canvas',false);say('floor-map-title',(m.aisle?'Aisle '+m.aisle+' · ':'')+h.code);say('floor-map-status',(m.outdated?'Outdated map · Last known location · ':!m.date?'Map date unknown · ':'')+(m.precise?'Segment identified':'POG placement (segment not confirmed)')+(m.date?' · '+m.date:''));modal('floor-modal',true);
 try{doc=await openPdf(record.file);await PogFloorplanView.render(doc,record.index,m,floorCanvas,prefs.spot?prefs.spotStyle:'off');if(seq===floorSeq&&!$('floor-modal').hidden){show('floor-canvas');requestAnimationFrame(floorGestures.reset);}}catch(e){if(seq===floorSeq)say('floor-map-status','Could not render floorplan: '+e.message);}finally{if(doc)await doc.destroy();}
};
new ResizeObserver(()=>{if(!$('floor-modal').hidden)floorGestures.reset();}).observe($('floor-view'));
floorRead().then(r=>{floorRecord=r;floorInfo();floorResult(getHit());}).catch(()=>say('floor-info','Local floorplan storage is unavailable.'));
