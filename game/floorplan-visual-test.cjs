// Shared browser regression for the rectangular spotlight used by both apps.
const assert=require('node:assert/strict');
module.exports=async function testFloorplanSpotlight(page){
 const result=await page.evaluate(async()=>{
  const canvas=document.createElement('canvas'),index={crop:[0,0,200,120],markers:[{aisle:99,p:[25,20]},{aisle:98,p:[175,100]}]},match={r:[80,45,120,75],aisle:99,precise:true};
  // Solid PDF-like page with a readable dark mark inside the target.
  const doc={getPage:async()=>({getViewport:({scale})=>({scale}),render:({canvasContext,viewport})=>{const c=canvasContext,s=viewport.scale;c.fillStyle='#ddd';c.fillRect(0,0,200*s,120*s);c.fillStyle='#141414';c.fillRect(97*s,58*s,6*s,4*s);return {promise:Promise.resolve()};},cleanup(){}})};
  const read=(x,y)=>[...canvas.getContext('2d').getImageData(x*3,y*3,1,1).data];
  const snap=()=>({inside:read(90,53),mark:read(100,60),outside:read(12,12),label:read(25,20),other:read(175,100)});
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  await PogFloorplanView.render(doc,index,match,canvas,'hybrid',true);
  const a=snap();await wait(650);const b=snap();
  PogFloorplanView.stop(canvas);const stopped=snap();await wait(180);const still=snap();
  await PogFloorplanView.render(doc,index,match,canvas,'hybrid',false);const fixed=snap();await wait(180);const fixedLater=snap();PogFloorplanView.stop(canvas);
  await PogFloorplanView.render(doc,index,match,canvas,'off',true);const off=snap();await wait(180);const offLater=snap();
  return {a,b,stopped,still,fixed,fixedLater,off,offLater};
 });
 assert.notDeepEqual(result.a.inside,result.b.inside,'selected PDF pixels must cycle with the hue');
 assert.ok(result.a.mark.slice(0,3).every(v=>v<35),'original dark text remains readable under illumination');
 for(const frame of [result.a,result.b,result.fixed]){
  assert.deepEqual(frame.label,frame.outside,'no artificial aisle label at marker 99');
  assert.deepEqual(frame.other,frame.outside,'no artificial aisle label at marker 98');
  assert.ok(frame.inside.slice(0,3).reduce((a,b)=>a+b,0)>frame.outside.slice(0,3).reduce((a,b)=>a+b,0),'selected region illuminated');
 }
 assert.deepEqual(result.a.outside,result.b.outside,'surrounding map is stable');
 assert.deepEqual(result.stopped,result.still,'stop cancels animation');
 assert.deepEqual(result.fixed,result.fixedLater,'motion preference respected');
 assert.deepEqual(result.off,result.offLater,'spotlight off remains static');
 assert.deepEqual(result.off.outside,[221,221,221,255],'spotlight off restores undimmed PDF');
 console.log('Rectangular neon spotlight: hue cycles, lit PDF remains readable, no aisle labels, stable surroundings, stop, motion off and spotlight off passed.');
};
