// Supplemental placements: official lookups always win, no changes to saved indexes.
const PL=PogPlacement;
const PL_CAMERA_INTERVAL=2500,PL_CAMERA_FRESH=3500,PL_BACKGROUND_INTERVAL=30000;
let placementRows=[],placementTime=0,placementAttempt=0,placementSync=null,placementPicker=null,placementUnknownRaw='',placementCameraRaw='',placementShelfCapture=null,placementEpoch=0,placementCameraAttempt=0,placementCameraGeneration=0,placementCameraChecked=false;
function placementAllRows(){return ['inline','planner'].flatMap(kind=>(state[kind]?.hits||[]).map(h=>({...h,kind})))}
function placementIndices(){return ['inline','planner'].map(k=>state[k]).filter(Boolean)}
function placementEnabled(){return floorRecord?.index?.storeId===PL.STORE}
function placementLookup(raw,format='',skuMode=false,maxAge=PL_BACKGROUND_INTERVAL){
 if(!navigator.onLine||!placementTime||Date.now()-placementTime>=maxAge||!placementRows.length||!placementEnabled())return [];
 const found=skuMode?placementRows.some(p=>p.sku===String(raw).trim()):PL.matching(placementRows,raw,format,Pog).length;
 return found?PL.supplemental(placementRows,raw,format,placementAllRows(),Pog,skuMode).filter(h=>PogUtility.locationFits(h,floorRecord?.index)):[];
}
function placementRefresh(force=false){
 if(placementSync)return placementSync;
 if(!navigator.onLine){placementRows=[];placementTime=0;return Promise.resolve(false)}
 if(!force&&Date.now()-Math.max(placementTime,placementAttempt)<PL_BACKGROUND_INTERVAL)return Promise.resolve(!!placementTime);
 placementAttempt=Date.now();
 // Explicit misses always query the approved-only endpoint. Never treat a
 // previously fetched empty list as evidence that the UPC is still unknown.
 const work=PL.list().then(rows=>{placementRows=rows;placementTime=Date.now();return true}).catch(()=>{placementRows=[];placementTime=0;return false});
 placementSync=work;work.finally(()=>{if(placementSync===work)placementSync=null});return work;
}
function placementUnknown(raw,format,skuMode){
 const seq=++placementEpoch;placementUnknownRaw='';show('placement-request',false);
 const current=()=>seq===placementEpoch&&!state.busy&&state.raw===raw&&!state.results.length&&!$('empty').hidden&&$('placement-modal').hidden;
 const missing=()=>{say('status','Not found · '+raw);say('empty-title','No location found');say('empty-copy','No matching '+(skuMode?'SKU':'UPC')+' in the imported planograms or approved placements.');if(!skuMode&&PL.validUpc(raw)){placementUnknownRaw=PL.digits(raw);show('placement-request')}};
 if(!placementEnabled()){say('status','Not found · '+raw);say('empty-copy','No matching product in the imported planograms. Store 1518’s floorplan is needed for associate placements.');return;}
 say('empty-title','Checking approved placements…');say('empty-copy','Looking for recently approved associate locations.');say('status','Checking approved placements · '+raw);
 void placementRefresh(true).then(ok=>{
  if(!current())return;
  if(!ok){say('empty-title','Could not check approved placements');say('empty-copy','Check your internet connection and scan again.');say('status','Placement sync unavailable · '+raw);return}
  const hits=placementLookup(raw,format,skuMode);
  if(hits.length){state.results=utilityPrioritize(hits);state.selected=0;state.kind=state.results[0].kind;state.whole=false;display(true);ready()}else missing();
 });
}
function placementClear(){++placementEpoch;placementUnknownRaw='';show('placement-request',false)}
function placementCameraClear(){++placementCameraGeneration;placementCameraRaw='';placementCameraAttempt=0;placementCameraChecked=false;show('camera-placement-request',false)}
function placementCameraRejected(raw){
 if(placementShelfCapture||!PL.validUpc(raw)||!placementEnabled())return '';
 const code=PL.digits(raw),now=performance.now(),seq=placementCameraGeneration;
 if(code!==placementCameraRaw){placementCameraRaw=code;placementCameraChecked=false;show('camera-placement-request',false)}
 if(!placementCameraAttempt||now-placementCameraAttempt>=PL_CAMERA_INTERVAL){
  placementCameraAttempt=now||1;placementCameraChecked=false;show('camera-placement-request',false);
  void placementRefresh(true).then(ok=>{
   if(seq!==placementCameraGeneration||$('camera-modal').hidden||placementShelfCapture)return;
   placementCameraChecked=ok;show('camera-placement-request',ok&&!placementLookup(placementCameraRaw,'',false,PL_CAMERA_FRESH).length);
  });
 }
 if(placementCameraChecked&&placementTime&&Date.now()-placementTime<PL_CAMERA_FRESH){show('camera-placement-request',!placementLookup(code,'',false,PL_CAMERA_FRESH).length);return '✕ Not on file · '+code+' · Keep scanning'}
 if(!navigator.onLine||!placementSync&&!placementTime)return 'Could not check approved placements · Check connection';
 return 'Checking approved placements · '+code;
}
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
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(placementUnknownRaw&&state.raw&&!state.results.length&&!state.busy&&$('placement-modal').hidden&&$('camera-modal').hidden)placementUnknown(state.raw,'',state.skuInput);else void placementRefresh()});
void placementRefresh();
