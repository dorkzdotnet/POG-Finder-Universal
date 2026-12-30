const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
// Deterministic browser-like clock and pointer events, without a DOM dependency.
let time=0,id=0;const frames=new Map();
const classes=()=>{const s=new Set();return {add:k=>s.add(k),remove:k=>s.delete(k),contains:k=>s.has(k),toggle(k,v){if(v)s.add(k);else s.delete(k);}};};
const cards=Array.from({length:4},()=>({style:{},offsetWidth:100}));
const listeners={};let captured=null;
const scene={classList:classes(),clientWidth:400,querySelectorAll:()=>cards,addEventListener:(k,f)=>listeners[k]=f,setPointerCapture:v=>{captured=v;},hasPointerCapture:v=>captured===v,releasePointerCapture:()=>{captured=null;}};
const viewer={classList:classes()};const motion={matches:false,addEventListener(){}};
const ctx={performance:{now:()=>time},requestAnimationFrame:f=>{frames.set(++id,f);return id;},cancelAnimationFrame:k=>frames.delete(k),matchMedia:()=>motion,addEventListener(){}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'home-orbit.js'),'utf8'),ctx);
const orbit=ctx.PogHomeOrbit.mount(scene,viewer);
function tick(ms){for(let n=0;n<ms;n+=10){time+=10;const all=[...frames.values()];frames.clear();for(const f of all)f(time);}}
function event(type,x=200,y=200,dt=0,pid=1){tick(dt);listeners[type]({pointerId:pid,button:0,isPrimary:pid===1,clientX:x,clientY:y,preventDefault(){}});}
function angle(){const m=cards[0].style.transform.match(/translate3d\(([-.\d]+)%,[-.\d]+%,([-.\d]+)px\)/);return Math.atan2(Number(m[1])/120,(Number(m[2])+35)/90);}
const diff=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
orbit.sync(true,true,false);assert.equal(viewer.classList.contains('home-orbit-ready'),true);
let a=angle();tick(250);assert.ok(diff(a,angle())>.07);
event('pointerdown');a=angle();tick(500);assert.equal(angle(),a,'hold catches the orbit');
event('pointermove',230,200,16);event('pointermove',270,200,16);assert.ok(diff(a,angle())>.55);
event('pointerup',270,200,10);a=angle();tick(160);assert.ok(diff(a,angle())>.8,'flick carries high speed');
event('pointerdown');a=angle();tick(100);assert.equal(angle(),a);
event('pointermove',160,200,16);event('pointermove',110,200,16);event('pointerup',110,200,10);a=angle();tick(160);assert.ok(diff(a,angle())<-.8,'reverse');
tick(5000);a=angle();tick(250);assert.ok(diff(a,angle())<-.08&&diff(a,angle())>-.12,'returns to normal speed in reverse direction');
event('pointerdown');a=angle();event('pointermove',202,270,20);assert.equal(a,angle(),'vertical movement not rotation');event('pointercancel',202,270,20);assert.equal(captured,null);
event('pointerdown');event('pointermove',240,200,16);event('pointermove',268,200,16);tick(200);event('pointerup',268);a=angle();tick(100);assert.ok(Math.abs(diff(a,angle()))<.02,'paused finger releases without stale velocity');
orbit.sync(true,false,false);a=angle();tick(250);assert.equal(angle(),a);
event('pointerdown');event('pointermove',260,200,20);assert.ok(diff(a,angle())>.45);event('pointerup',260);a=angle();tick(400);assert.equal(angle(),a,'no spin when motion disabled');
orbit.sync(true,true,false);tick(100);orbit.sync(true,true,true);a=angle();tick(500);assert.equal(a,angle(),'modal pauses');
orbit.sync(true,true,false);motion.matches=true;tick(500);a=angle();event('pointerdown');event('pointermove',260,200,20);event('pointerup',260);tick(200);assert.ok(diff(a,angle())>.45);a=angle();tick(300);assert.equal(a,angle(),'reduced motion does not fling');
orbit.sync(false,true,false);assert.equal(viewer.classList.contains('home-orbit-ready'),false);assert.equal(frames.size,0);
console.log('Home orbit: idle, grab, drag, flick, reverse, friction, vertical cancel, stale release, motion preference, reduced motion and pause passed');
