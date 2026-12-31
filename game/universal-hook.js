// POG WARS is available only when both real PDF files and indexes are present.
const warsTapGate=new PogWars.TapGate(5,2400);
let warsOpen=false;
function warsReady(){return !state.busy&&!warsOpen&&!state.full&&!document.querySelector('.modal:not([hidden])')&&['inline','planner'].every(k=>state[k]?.file&&state[k]?.hits?.length&&state[k]?.pages>0);}
// Reuse the exact validated diagram crops used by renderSelected(). Never rasterize the
// spotlight/mark overlays. Deduplicate per segment, not per product or PDF page.
function warsSegments(src,samplePages){
 const all=new Map();
 for(const h of src.hits){
  const c=h.crop,w=h.width,ht=h.height;
  if(!Number.isInteger(h.page)||h.page<1||h.page>src.pages||!c||![w,ht,c.x0,c.y0,c.x1,c.y1].every(Number.isFinite))continue;
  const cw=c.x1-c.x0,ch=c.y1-c.y0;
  if(cw<=1||ch<=1||cw>=ch||c.x0<0||c.y0<0||c.x1>w+.01||c.y1>ht+.01||h.note)continue;
  const key=[h.page,...[c.x0,c.y0,c.x1,c.y1].map(v=>Math.round(v*10))].join(':');
  if(!all.has(key))all.set(key,{page:h.page,crop:c,role:'enemy'});
 }
 const segments=[...all.values()].sort((a,b)=>a.page-b.page||a.crop.x0-b.crop.x0||a.crop.y0-b.crop.y0);
 const pages=samplePages(src.hits.map(h=>h.page).filter(p=>p>=1&&p<=src.pages),segments.length?2:6);
 return [...samplePages(segments.map((_,i)=>i),6).map(i=>segments[i]),...pages.map(page=>({page,crop:null,role:'boss'}))].sort((a,b)=>a.page-b.page);
}
async function warsThumbnails({signal,add,progress,samplePages}){
 // Let any current result render finish, then release its PDF document before opening another.
 await renderSerial.catch(()=>{});if(signal.aborted)return;await closeRenderDoc();
 for(const k of ['inline','planner']){
  if(signal.aborted)return;
  const src=state[k],samples=warsSegments(src,samplePages);
  if(!samples.length)throw new Error('No indexed '+k+' pages');
  let doc=null,task=null;
  const abort=()=>{try{task?.cancel()}catch{}};signal.addEventListener('abort',abort,{once:true});
  try{
   doc=await openPdf(src.file);if(signal.aborted)return;
   for(let i=0;i<samples.length&&!signal.aborted;i++){
    const sample=samples[i];let page=null,can=null;try{
     progress('Rendering '+k+' diagram '+(i+1)+' of '+samples.length+'…');
     page=await doc.getPage(sample.page);if(signal.aborted)break;
     const base=page.getViewport({scale:1}),c=sample.crop||{x0:0,y0:0,x1:base.width,y1:base.height};
     const w=c.x1-c.x0,h=c.y1-c.y0;
     if(w<=0||h<=0||c.x1>base.width+.01||c.y1>base.height+.01)continue;
     const scale=Math.min(180/w,240/h),vp=page.getViewport({scale});
     can=document.createElement('canvas');can.width=Math.max(1,Math.ceil(w*scale));can.height=Math.max(1,Math.ceil(h*scale));const ctx=can.getContext('2d',{alpha:false});
     task=page.render({canvas:can,canvasContext:ctx,viewport:vp,transform:[1,0,0,1,-c.x0*scale,-c.y0*scale],background:'#ffffff'});await task.promise;task=null;
     // If the source is actually portrait, a whole-page fallback is suitable for regular enemies.
     if(!signal.aborted)await add(can.toDataURL('image/jpeg',.80),k,w<h?'enemy':'boss');
    }catch(e){if(!signal.aborted)console.warn('POG Wars thumbnail unavailable',e);}finally{task=null;page?.cleanup();if(can){can.width=1;can.height=1;}}
   }
  }finally{signal.removeEventListener('abort',abort);if(doc)await doc.destroy().catch(()=>{});}
 }
}
function openWars(){
 if(!warsReady())return;warsOpen=true;state.busy=true;const app=$('app');app.inert=true;$('scan').blur();syncHomeShowcase();let loading=Promise.resolve();
 const readBest=()=>{try{return Number(localStorage.getItem('pog-wars-preview-high-score-v2'))||0}catch{return 0}};
 const leaderboard=PogWarsLeaderboard.create({read:()=>localStorage.getItem('pog-wars-leaderboard-v1'),write:v=>localStorage.setItem('pog-wars-leaderboard-v1',v)});
 const game=PogWars.launch({preview:true,leaderboard,resetHighScore:()=>localStorage.setItem('pog-wars-preview-high-score-v2','0'),getHighScore:readBest,saveHighScore:score=>{try{localStorage.setItem('pog-wars-preview-high-score-v2',String(Math.max(score,readBest())))}catch{}},loadThumbnails:args=>{loading=warsThumbnails(args);return loading},onClose:()=>{loading.catch(()=>{}).finally(()=>{warsOpen=false;state.busy=false;app.inert=false;syncHomeShowcase();ready();});}});
 if(!game){warsOpen=false;state.busy=false;app.inert=false;ready();}
}
for(const el of document.querySelectorAll('header .title, header .credit'))el.addEventListener('click',()=>{if(!warsReady()){warsTapGate.reset();return;}if(warsTapGate.tap(performance.now()))openWars();});
