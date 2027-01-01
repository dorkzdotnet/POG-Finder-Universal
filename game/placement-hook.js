// Supplemental placements: official lookups always win, no changes to saved indexes.
const PL=PogPlacement;
let placementRows=[],placementTime=0,placementAttempt=0,placementSync=null,placementPicker=null,placementUnknownRaw='',placementCameraRaw='',placementShelfCapture=null;
try{const cache=JSON.parse(localStorage.getItem('pog-approved-placements-1518')||'null');if(cache&&Date.now()-cache.time<86400000&&Array.isArray(cache.rows)){placementRows=cache.rows;placementTime=cache.time}}catch{}
function placementAllRows(){return ['inline','planner'].flatMap(kind=>(state[kind]?.hits||[]).map(h=>({...h,kind})))}
function placementIndices(){return ['inline','planner'].map(k=>state[k]).filter(Boolean)}
function placementLookup(raw,format='',skuMode=false){
 if(navigator.onLine&&Date.now()-placementTime>=30000){void placementRefresh();return [];}
 if(!placementRows.length||floorRecord?.index?.storeId!==PL.STORE||Date.now()-placementTime>86400000)return [];
 const found=skuMode?placementRows.some(p=>p.sku===String(raw).trim()):PL.matching(placementRows,raw,format,Pog).length;
 const hits=found?PL.supplemental(placementRows,raw,format,placementAllRows(),Pog,skuMode):[];
 if(!navigator.onLine)for(const h of hits)h.note+=' · Offline saved placement';return hits;
}
function placementRefresh(force=false){
 if(placementSync)return placementSync;
 if(!force&&Date.now()-Math.max(placementTime,placementAttempt)<30000)return Promise.resolve();
 if(!navigator.onLine)return Promise.resolve();
 placementAttempt=Date.now();const work=PL.list().then(rows=>{placementRows=rows;placementTime=Date.now();try{localStorage.setItem('pog-approved-placements-1518',JSON.stringify({rows,time:placementTime}))}catch{}}).catch(()=>{});
 placementSync=work;work.finally(()=>{if(placementSync===work)placementSync=null});return work;
}
function placementUnknown(raw,format,skuMode){
 placementUnknownRaw=skuMode?'':PL.digits(raw);
 show('placement-request',!skuMode&&PL.validUpc(raw));
 void placementRefresh().then(()=>{
  if(state.busy||state.raw!==raw||state.results.length||$('empty').hidden||!$('placement-modal').hidden)return;
  const hits=placementLookup(raw,format,skuMode);
  if(hits.length){state.results=hits;state.selected=0;state.kind=hits[0].kind;state.whole=false;display(true);ready()}
 });
}
function placementClear(){placementUnknownRaw='';show('placement-request',false)}
function placementCameraClear(){placementCameraRaw='';show('camera-placement-request',false)}
function placementCameraRejected(raw){if(!placementShelfCapture&&PL.validUpc(raw)){placementCameraRaw=PL.digits(raw);show('camera-placement-request');void placementRefresh()}}
function placementOfficialRows(raw){
 const all=placementAllRows(),idx=placementIndices(),hit=PL.validSku(raw)?Pog.lookupSku(raw,idx):Pog.lookup(raw,'',idx);
 const match=new Set(hit.flatMap(h=>h.locations.map(location=>[h.kind,h.dbkey,h.sku,h.page,location].join('|'))));
 return all.filter(h=>h.marks?.length&&match.has([h.kind,h.dbkey,h.sku,h.page,h.location].join('|')));
}
function startPlacement(raw){
 if(!PL.validUpc(raw))return;
 if(floorRecord?.index?.storeId!==PL.STORE||!floorRecord.file){notice('Floorplan required','Download or import store 1518’s floorplan first.');return}
 const rows=placementAllRows(),ds=PL.descriptors(rows).filter(d=>state[d.kind]?.file);if(!ds.length){notice('Planogram PDFs required','Import the current inline and planner PDFs before requesting a placement.');return}
 if(!confirm('Are you sure you want to add this item to a POG? (Brennan will be notified)\nUPC '+PL.digits(raw)))return;
 modal('placement-modal',true);
 placementPicker=PogPlacementPicker.mount($('placement-root'),{
  raw,index:floorRecord.index,descriptors:ds,flipped:prefs.floorFlipped===true,
  mapDoc:()=>openPdf(floorRecord.file),segmentDoc:d=>openPdf(state[d.kind].file),
  anchors:d=>Promise.resolve(PL.anchors(rows,d)),findShelf:r=>Promise.resolve(placementOfficialRows(r)),submit:PL.submit,
  scanShelf:cb=>{placementShelfCapture=cb;void startCamera()},
  onFlip:v=>{prefs.floorFlipped=v;savePrefs();const pressed=$('floor-flip').getAttribute('aria-pressed')==='true';if(pressed!==v){floorGestures.flip();$('floor-flip').setAttribute('aria-pressed',String(v));}},
  close:()=>modal('placement-modal',false),done:msg=>{modal('placement-modal',false);notice('Placement request',msg);placementClear()}
 });
}
function placementClose(){placementPicker?.dispose();placementPicker=null}
$('placement-request').onclick=()=>startPlacement(placementUnknownRaw);
$('camera-placement-request').onclick=()=>{const raw=placementCameraRaw;closeCamera();startPlacement(raw)};
window.addEventListener('online',()=>void placementRefresh(true));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void placementRefresh()});
void placementRefresh();
