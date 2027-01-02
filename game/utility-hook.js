let utilitySession=null,utilityCompleted=new Set(),utilityCompletionEpoch=0,utilityCompletionBusy=false,utilityCompletionAt=0,utilitySources=[],utilityGroups=[];
try{utilityCompleted=new Set(JSON.parse(localStorage.getItem('pog.utility.completed.1518')||'[]'))}catch{}
function utilityAcceptCompletion(keys){utilityCompletionEpoch++;utilityCompleted=new Set(keys);try{localStorage.setItem('pog.utility.completed.1518',JSON.stringify([...utilityCompleted]))}catch{}}
async function utilitySyncCompletions(force=false){
 if(floorRecord?.index?.storeId!=='1518'||utilityCompletionBusy||document.hidden||(!force&&Date.now()-utilityCompletionAt<15000))return;
 utilityCompletionBusy=true;utilityCompletionAt=Date.now();const epoch=utilityCompletionEpoch;
 try{const keys=await PogUtility.completedKeys();if(epoch===utilityCompletionEpoch)utilityAcceptCompletion(keys)}catch{}finally{utilityCompletionBusy=false}
}
floorReady.then(()=>utilitySyncCompletions(true)).catch(()=>{});
window.addEventListener('online',()=>utilitySyncCompletions(true));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)utilitySyncCompletions(true)});
setInterval(()=>utilitySyncCompletions(),15000);
function utilityPrioritize(hits){
 void utilitySyncCompletions();
 if(!hits.length)return hits;
 const sources=['inline','planner','nextplanner'].map(k=>state[k]);
 if(sources.some((x,i)=>x!==utilitySources[i])||utilitySources.length!==sources.length){
  utilitySources=sources;utilityGroups=PogUtility.catalog(['inline','planner','nextplanner'].flatMap(kind=>[...(state[kind]?.hits||[]),...(state[kind]?.pageCatalog||[])].map(h=>({...h,kind}))));
 }
 return PogUtility.prioritizeLocations(hits,utilityGroups,floorRecord?.index,floorRecord?.index?.storeId==='1518'?utilityCompleted:new Set());
}
function utilityPriorityText(h){return h.kind==='inline'?(h.resetPriority===2?' · Pending reset':h.resetPriority===3?' · Previous POG':''):''}

Pog.locationFilter=h=>PogUtility.locationFits(h,floorRecord?.index);
function utilityClose(){utilitySession?.dispose();utilitySession=null}
async function utilityCatalogUpgrade(){
 const entries=['inline','planner','nextplanner'].filter(k=>state[k]?.file&&state[k].parserRevision===2);
 if(!entries.length)return true;
 state.busy=true;$('scan').disabled=true;show('progressbox');show('cancel-import',false);
 try{
  for(const k of entries){const src=state[k];let doc;const pageCatalog=[];
   try{doc=await openPdf(src.file);for(let n=1;n<=doc.numPages;n++){const p=await doc.getPage(n),v=p.getViewport({scale:1});
    try{const t=await p.getTextContent(),d=Pog.pageParse(Pog.textItems(t,v),n,v.width,v.height,null,true).descriptor;if(d)pageCatalog.push(d)}finally{p.cleanup()}
    if(n%12===0||n===doc.numPages){$('progress').value=100*n/doc.numPages;say('progress-text','Reading '+k+' POG pages · '+n+' / '+doc.numPages);await delay(0)}
   }}finally{if(doc)await doc.destroy()}
   const updated={...src,pageCatalog,parserRevision:3};const saved=await cache(updated);state[k]=updated;
   if(!saved.indexStored)say('status','New page catalogue available for this session');
  }
  return true;
 }catch(e){notice('POG catalogue update failed','Your original barcode indexes remain intact. Try Settings → Rebuild saved indexes. '+String(e.message||e));return false}
 finally{state.busy=false;$('scan').disabled=false;show('progressbox',false);show('cancel-import');updateSources();ready()}
}
async function utilityOpen(mode){
 if(state.busy)return;
 if(mode==='map'&&!floorRecord?.file){notice('Floorplan needed','Import or download the store floorplan in Settings.');return}
 if(!await utilityCatalogUpgrade())return;
 const descriptors=['inline','planner','nextplanner'].flatMap(kind=>[...(state[kind]?.hits||[]),...(state[kind]?.pageCatalog||[])].map(h=>({...h,kind})));
 modal('utility-modal',true);
 utilitySession=PogUtilityUI.mount($('utility-root'),{mode,priceEnabled:prefs.onlinePrice!==false,quotePrice:(sku,signal)=>PogUtility.quotePrice(sku,signal,{priceUrl,exactPrice,freshPriceResponse}),index:floorRecord?.index,completed:[...utilityCompleted],onCompletion:utilityAcceptCompletion,descriptors,anchors:d=>Promise.resolve(PogPlacement.anchors(descriptors,d)),mapDoc:floorRecord?.file?()=>openPdf(floorRecord.file):null,segmentDoc:d=>{if(!state[d.kind]?.file)throw Error('Import the PDF to view this diagram.');return openPdf(state[d.kind].file)},flipped:prefs.floorFlipped===true,onFlip:v=>{prefs.floorFlipped=v;savePrefs();if(($('floor-flip').getAttribute('aria-pressed')==='true')!==v){floorGestures.flip();$('floor-flip').setAttribute('aria-pressed',String(v));}},close:()=>modal('utility-modal',false)});
}
$('utility-map').onclick=()=>utilityOpen('map');
$('utility-month').onclick=()=>utilityOpen('months');
$('home-button').onclick=()=>{if(state.busy)return;state.results=[];state.selected=0;state.raw='';state.whole=false;exitFull();++state.renderSeq;if(renderTask)renderTask.cancel();emptyView('Scan a barcode','Scan a product, or choose a utility.');say('status','Ready to scan');ready()};
$('nextplanner-tab').onclick=()=>pickKind('nextplanner');
async function utilityRetireNext(files){
 if(files.nextplanner||!state.nextplanner?.remoteSha||state.planner?.remoteSha!==files.planner.sha256||state.nextplanner.remoteSha!==files.planner.sha256)return;
 try{await localStore.removeKind('nextplanner');state.nextplanner=null;updateSources()}catch(e){notice('Upcoming planner not removed',String(e.message||e))}
}
