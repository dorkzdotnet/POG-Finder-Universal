let utilitySession=null;
function utilityLocationFits(h){return PogUtility.locationFits(h,floorRecord?.index)}
function utilityClose(){utilitySession?.dispose();utilitySession=null}
function utilityOpen(mode){
 if(state.busy)return;
 if(mode==='map'&&!floorRecord?.file){notice('Floorplan needed','Import or download the store floorplan in Settings.');return}
 const descriptors=['inline','planner','nextplanner'].flatMap(kind=>[...(state[kind]?.hits||[]),...(state[kind]?.pageCatalog||[])].map(h=>({...h,kind})));
 modal('utility-modal',true);
 utilitySession=PogUtilityUI.mount($('utility-root'),{mode,priceEnabled:prefs.onlinePrice!==false,quotePrice:(sku,signal)=>PogUtility.quotePrice(sku,signal,{priceUrl,exactPrice,freshPriceResponse}),index:floorRecord?.index,descriptors,anchors:d=>Promise.resolve(PogPlacement.anchors(descriptors,d)),mapDoc:floorRecord?.file?()=>openPdf(floorRecord.file):null,segmentDoc:d=>{if(!state[d.kind]?.file)throw Error('Import the PDF to view this diagram.');return openPdf(state[d.kind].file)},flipped:prefs.floorFlipped===true,onFlip:v=>{prefs.floorFlipped=v;savePrefs();if(($('floor-flip').getAttribute('aria-pressed')==='true')!==v){floorGestures.flip();$('floor-flip').setAttribute('aria-pressed',String(v));}},close:()=>modal('utility-modal',false)});
}
$('utility-map').onclick=()=>utilityOpen('map');
$('utility-month').onclick=()=>utilityOpen('months');
$('home-button').onclick=()=>{if(state.busy)return;state.results=[];state.selected=0;state.raw='';state.whole=false;exitFull();++state.renderSeq;if(renderTask)renderTask.cancel();emptyView('Scan a barcode','Scan a product, or choose a utility.');say('status','Ready to scan');ready()};
$('nextplanner-tab').onclick=()=>pickKind('nextplanner');
async function utilityRetireNext(files){
 if(files.nextplanner||!state.nextplanner?.remoteSha||state.planner?.remoteSha!==files.planner.sha256||state.nextplanner.remoteSha!==files.planner.sha256)return;
 try{await localStore.removeKind('nextplanner');state.nextplanner=null;updateSources()}catch(e){notice('Upcoming planner not removed',String(e.message||e))}
}
