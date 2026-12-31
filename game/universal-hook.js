// POG WARS is available only when both real PDF files and indexes are present.
const warsTapGate=new PogWars.TapGate(5,2400);
let warsOpen=false;
function warsReady(){return !state.busy&&!warsOpen&&!state.full&&!document.querySelector('.modal:not([hidden])')&&['inline','planner'].every(k=>state[k]?.file&&state[k]?.hits?.length&&state[k]?.pages>0);}
async function warsThumbnails({signal,add,progress,samplePages}){
 // Let any current result render finish, then release its PDF document before opening another.
 await renderSerial.catch(()=>{});if(signal.aborted)return;await closeRenderDoc();
 for(const k of ['inline','planner']){
  if(signal.aborted)return;
  const src=state[k],pages=samplePages(src.hits.map(h=>h.page).filter(p=>p>=1&&p<=src.pages),6);
  if(!pages.length)throw new Error('No indexed '+k+' pages');
  let doc=null,task=null;
  const abort=()=>{try{task?.cancel()}catch{}};signal.addEventListener('abort',abort,{once:true});
  try{
   doc=await openPdf(src.file);if(signal.aborted)return;
   for(let i=0;i<pages.length&&!signal.aborted;i++){
    let page=null,can=null;try{
     progress('Rendering '+k+' page '+(i+1)+' of '+pages.length+'…');
     page=await doc.getPage(pages[i]);if(signal.aborted)break;
     const base=page.getViewport({scale:1}),vp=page.getViewport({scale:Math.min(180/base.width,240/base.height)});
     can=document.createElement('canvas');can.width=Math.max(1,Math.ceil(vp.width));can.height=Math.max(1,Math.ceil(vp.height));const ctx=can.getContext('2d',{alpha:false});
     task=page.render({canvas:can,canvasContext:ctx,viewport:vp,background:'#ffffff'});await task.promise;task=null;
     if(!signal.aborted)await add(can.toDataURL('image/jpeg',.80),k);
    }catch(e){if(!signal.aborted)console.warn('POG Wars thumbnail unavailable',e);}finally{task=null;page?.cleanup();if(can){can.width=1;can.height=1;}}
   }
  }finally{signal.removeEventListener('abort',abort);if(doc)await doc.destroy().catch(()=>{});}
 }
}
function openWars(){
 if(!warsReady())return;warsOpen=true;state.busy=true;const app=$('app');app.inert=true;$('scan').blur();syncHomeShowcase();let loading=Promise.resolve();
 const readBest=()=>{try{return Number(localStorage.getItem('pog-wars-high-score-v1'))||0}catch{return 0}};
 const leaderboard=PogWarsLeaderboard.create({read:()=>localStorage.getItem('pog-wars-leaderboard-v1'),write:v=>localStorage.setItem('pog-wars-leaderboard-v1',v)});
 const game=PogWars.launch({leaderboard,resetHighScore:()=>localStorage.setItem('pog-wars-high-score-v1','0'),getHighScore:readBest,saveHighScore:score=>{try{localStorage.setItem('pog-wars-high-score-v1',String(Math.max(score,readBest())))}catch{}},loadThumbnails:args=>{loading=warsThumbnails(args);return loading},onClose:()=>{loading.catch(()=>{}).finally(()=>{warsOpen=false;state.busy=false;app.inert=false;syncHomeShowcase();ready();});}});
 if(!game){warsOpen=false;state.busy=false;app.inert=false;ready();}
}
for(const el of document.querySelectorAll('header .title, header .credit'))el.addEventListener('click',()=>{if(!warsReady()){warsTapGate.reset();return;}if(warsTapGate.tap(performance.now()))openWars();});
