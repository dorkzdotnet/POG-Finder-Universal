/* POG WARS — original arcade game shared by POG Finder editions. */
(function(root){
'use strict';
const W=360, clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), rand=(rng,a,b)=>a+(b-a)*rng(), HP_CAP=5;
const COLORS={shield:'#52d9ff',life:'#ff74a9',power:'#ffe169',multi:'#be88ff',coin:'#ffd158'};
const LABELS={shield:'Shield',life:'Extra life',power:'Power laser',multi:'Multishot',coin:'Coin'};
const ENEMY_COLORS={scout:'#63eadf',tank:'#68b5ff',gunner:'#ffc369',elite:'#ff82b9',hunter:'#f34bff'};
const MAX_RANK={shield:4,power:10,rate:8,multi:1};
const UPGRADES=['shield','power','rate','multi'];
const DEATH_TIME=1, RESPAWN_INV=2, SHOCK_RADIUS=56, SHOCK_TIME=.32;
const ATTACK_NAMES={fan:'AIMED VOLLEY',spiral:'SPIRAL',sweep:'LASER SWEEP',curtain:'BULLET CURTAIN',homing:'HOMING MISSILES',mines:'MINEFIELD',vortex:'BULLET VORTEX',double:'DOUBLE LASER SWEEP'};
class TapGate{
 constructor(n=5,windowMs=2400){this.n=n;this.window=windowMs;this.times=[];}
 reset(){this.times=[];}
 tap(now){this.times=this.times.filter(t=>now-t<=this.window&&now>=t);this.times.push(now);if(this.times.length>=this.n){this.reset();return true;}return false;}
}
const Economy={
 // Price is specific to the current upgrade rank, never to the current wave.
 cost(rank,type){if(type==='shield')return [0,16,36,81][rank]??Infinity;if(type==='multi')return 40;const r=Math.max(0,rank-1);return Math.round(10+4*r+.9*r*r);},
 eligible(up){return UPGRADES.filter(k=>k!=='multi'&&up[k]<MAX_RANK[k]);},
 cheapest(up){return Math.min(...this.eligible(up).map(k=>this.cost(up[k],k)));},
 waveSize(level){return Math.min(64,20+level*2+Math.floor(level/3));},
 interval(level){return Math.max(.60,1.14-(level-1)*.038);},
 coinDrop(rng,level,type='scout'){
  // More enemies do not proportionally increase income. Riskier targets have a small bonus.
  const target=11+Math.min(12,level*.75), average=1.56;
  const risk=type==='hunter'?.24:type==='elite'?.11:type==='gunner'?.055:0;
  if(rng()>=Math.min(.7,target/(this.waveSize(level)*average)+risk))return 0;
  const value=rng();return value<.64?1:value<.92?2:4;
 },
 bossReward(balance,level,rng,up={shield:1,power:1,rate:1}){
  const raw=7+Math.floor(rng()*4)+Math.min(14,Math.floor((level-1)*.85));
  return raw; // No guaranteed affordable upgrade; unspent coins carry over.
 },
 fireInterval(rank){return .5/(1+(clamp(rank,1,MAX_RANK.rate)-1)*.25);},
 damage(rank,boost=false){return (1+1.36*Math.sqrt(clamp(rank,1,MAX_RANK.power)-1))*(boost?1.55:1);},
 volleyDamage(rank,boost,multi,permanent=false){return this.damage(rank,boost)*(permanent?(multi?5:3):multi?1.95:1);},
 enemyHP(level,type){
  const base=level;
  switch(type){
   case 'tank':return Math.ceil(base*2.15+1);
   case 'gunner':return Math.ceil(base*1.25+1);
   case 'elite':return Math.ceil(base*1.65+2);
   // 35 HP on arrival; grow faster after level 10 without scaling to purchased upgrades.
   case 'hunter':{const d=Math.max(0,level-10);return Math.ceil(35+5*d+.08*d*d);}
   default:return base;
  }
 },
 bossHP(level){return Math.ceil((28+11*level+2.7*level*level)*(level%5===0?1.35:1)*(1+Math.min(.55,Math.max(0,level-10)*.055)));}
};
function samplePages(pages,n=6,rng=Math.random){const distinct=Array.from(new Set(pages.filter(x=>Number.isInteger(x)&&x>=0))).sort((a,b)=>a-b);if(distinct.length<=n)return distinct;const result=[];for(let i=0;i<n;i++){const a=Math.floor(i*distinct.length/n),b=Math.floor((i+1)*distinct.length/n);result.push(distinct[a+Math.floor(rng()*(b-a))]);}return result;}
function hit(a,b,ax=a.r||5,ay=ax,bx=b.r||5,by=bx){return Math.abs(a.x-b.x)<ax+bx&&Math.abs(a.y-b.y)<ay+by;}
function rayHits(x,y,angle,len,p,radius){const dx=p.x-x,dy=p.y-y,ux=Math.cos(angle),uy=Math.sin(angle),along=clamp(dx*ux+dy*uy,0,len);return Math.hypot(dx-along*ux,dy-along*uy)<radius;}
class Run{
 constructor({rng=Math.random,height=620,onScore=()=>{},onSound=()=>{},onEvent=()=>{},sprites=[]}={}){
  this.rng=rng;this.H=height;this.onScore=onScore;this.onSound=onSound;this.onEvent=onEvent;this.sprites=sprites;
  this.score=0;this.coins=0;this.lives=3;this.level=1;this.up={shield:1,power:1,rate:1,multi:0};this.mode='play';this.clock=0;
  this.player={x:W/2,y:height*.83,tx:W/2,ty:height*.83,shield:0,inv:1};
  this.temp={shield:0,power:0,multi:0};this.shots=[];this.hostile=[];this.enemies=[];this.items=[];this.fx=[];this.float=[];this.boss=null;this.beam=null;this.mines=[];this.bursts=[];
  this.combo=0;this.lastKill=-99;this.shake=0;this.shieldFlash=0;this.death=0;this.lostFlash=0;this.shockwaves=[];this.fire=0;this.purchased=new Set();this.startWave();
 }
 startWave(){
  this.mode='play';this.enemies=[];this.shots=[];this.hostile=[];this.items=[];this.boss=null;this.beam=null;this.mines=[];this.bursts=[];this.player.inv=1.1;
  this.player.shield=this.up.shield-1;this.shockwaves=[];this.death=0;this.lostFlash=0;this.shieldFlash=0;this.waveTotal=Economy.waveSize(this.level);this.spawnLeft=this.waveTotal;this.spawnIn=.75;
  this.waveAge=0;this.fire=0;this.combo=0;this.lastKill=-99;this.purchased.clear();this.onEvent('wave',{level:this.level});
 }
 resize(h){if(!Number.isFinite(h)||h<200)return;const ratio=h/this.H;this.H=h;for(const a of [this.player,...this.enemies,...this.shots,...this.hostile,...this.items,...this.fx,...this.shockwaves,...this.mines,...(this.boss?[this.boss]:[])])a.y*=ratio;if(this.boss)for(const warning of [this.boss.warn,this.boss.extraWarn])if(warning?.spots)for(const spot of warning.spots)spot.y=clamp(spot.y*ratio,28,h-28);this.player.ty*=ratio;this.player.y=clamp(this.player.y,22,this.H-20);this.move(this.player.tx,this.player.ty);}
 move(x,y){this.player.tx=clamp(x,16,W-16);this.player.ty=clamp(y,22,this.H-20);}
 addScore(n){this.score=Math.min(Number.MAX_SAFE_INTEGER,this.score+Math.max(0,Math.round(n)));this.onScore(this.score);}
 burst(x,y,color,n=12){for(let i=0;i<n&&this.fx.length<220;i++){const a=rand(this.rng,0,Math.PI*2),v=rand(this.rng,25,150);this.fx.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:rand(this.rng,.22,.68),max:.68,color,size:rand(this.rng,1.5,4.2)});}}
 toast(x,y,text,color){if(this.float.length<24)this.float.push({x,y,text,color,life:.95});}
 sprite(boss=false){const preferred=this.sprites.filter(s=>s.role===(boss?'boss':'enemy'));const pool=preferred.length?preferred:boss?this.sprites:this.sprites.filter(s=>!s.role);return pool.length?pool[Math.floor(this.rng()*pool.length)]:null;}
 typeFor(index){
  const lv=this.level,n=this.waveTotal;
  // The first hunter is guaranteed in wave 10; later waves add extra pursuers.
  if(lv>=10&&index===Math.floor(n*.52)||lv>=15&&index===Math.floor(n*.80)||lv>=22&&index===Math.floor(n*.27))return 'hunter';
  if(index<3&&lv<=2)return 'scout';
  const roll=this.rng(),elite=lv>=4?Math.min(.26,.07+lv*.009):0,tank=lv>=2?.23:0,gunner=Math.min(.43,.18+lv*.014);
  return roll<elite?'elite':roll<elite+tank?'tank':roll<elite+tank+gunner?'gunner':'scout';
 }
 spawn(index=this.waveTotal-this.spawnLeft,forcedType=null){
  const lv=this.level,type=forcedType||this.typeFor(index),hp=Economy.enemyHP(lv,type),
   w=type==='hunter'?43:type==='tank'?55:type==='elite'?51:rand(this.rng,36,44),h=w*1.26,
   group=lv>=3&&index%10>=4&&index%10<=6&&type!=='hunter',
   groupX=W/2+Math.sin(Math.floor(index/10)*2.1)*35,
   lane=[0,-64,64][index%10-4]||0;
  let x=group?clamp(groupX+lane,w/2+5,W-w/2-5):rand(this.rng,w/2+5,W-w/2-5);
  if(type==='hunter'){const p=this.player;x=clamp(p.x+(p.x<W/2?1:-1)*88,30,W-30);}
  const baseSpeed=58+Math.min(140,lv*8.2), speed=type==='hunter'?Math.min(490,360+lv*8):type==='tank'?baseSpeed*.62:type==='scout'?baseSpeed*1.18:type==='elite'?baseSpeed*1.08:baseSpeed*.90;
  const e={type,x,y:-h/2-4,w,h,hp,max:hp,base:x,age:0,speed:group?baseSpeed:speed,freq:group?1.9:rand(this.rng,1.6,2.9)+Math.min(3.6,lv*.14),amp:group?17:rand(this.rng,14,30)+Math.min(65,lv*5),phase:group?Math.floor(index/10):rand(this.rng,0,Math.PI*2),pattern:group?0:Math.floor(this.rng()*Math.min(4,2+Math.floor(lv/2))),vx:rand(this.rng,-82,82),spin:rand(this.rng,-.29,.29),sprite:this.sprite(),elite:type==='elite',flash:0,shotIn:rand(this.rng,1.35,2.6),warn:null,stage:type==='hunter'?'blitz':null,stageTime:0};
  if(type==='hunter')this.onEvent('notice','WARNING · BLITZ HUNTER');
  this.enemies.push(e);return e;
 }
 spawnBoss(){
  const h=Math.min(156,this.H*.27),hp=Economy.bossHP(this.level),superBoss=this.level%5===0;
  this.boss={x:W/2,y:-h,w:h*.77,h,hp,max:hp,age:0,next:1.5,flash:0,warn:null,extraWarn:null,attack:0,phase:0,superBoss,sprite:this.sprite(true),name:superBoss?'SUPER POG OVERLORD':['PLANOGRAM OVERLORD','INLINE INVADER','PLANNER PRIME','SHELF SENTINEL','AISLE ANNIHILATOR'][(this.level-1)%5]};
  this.hostile=[];this.beam=null;this.mines=[];this.bursts=[];this.onEvent('boss',this.boss);this.onSound('boss');
 }
 fireLaser(){
  const p=this.player,multi=this.temp.multi>0,permanent=this.up.multi>0,lanes=permanent?(multi?[-2,-1,0,1,2]:[-1,0,1]):multi?[-1,0,1]:[0];
  const damage=Economy.damage(this.up.power,this.temp.power>0)*(!permanent&&multi?.65:1);
  for(const lane of lanes)if(this.shots.length<170)this.shots.push({x:p.x+lane*8,y:p.y-15,vx:lane*42,vy:-485,damage,r:3,color:this.temp.power>0?COLORS.power:multi||permanent?COLORS.multi:'#63f5ff'});
  this.onSound('laser');
 }
 visible(e){return e.x+e.w/2>=0&&e.x-e.w/2<=W&&e.y+e.h/2>=0&&e.y-e.h/2<=this.H&&e.stage!=='turn';}
 shock(x,y,color,damage=0,radius=SHOCK_RADIUS,duration=SHOCK_TIME){
  this.shockwaves.push({x,y,color,damage,radius,duration,age:0,hit:new Set()});
 }
 updateShockwaves(dt){
  // New chain-reaction rings are advanced on the next frame, never recursively.
  for(const z of [...this.shockwaves]){
   z.age=Math.min(z.duration,z.age+dt);const radius=z.radius*z.age/z.duration;
   if(z.damage>0&&this.mode==='play'){
    for(const e of [...this.enemies,...(this.boss?[this.boss]:[])]){
     if(z.hit.has(e)||!this.visible(e))continue;
     const dx=Math.max(0,Math.abs(e.x-z.x)-e.w*.46),dy=Math.max(0,Math.abs(e.y-z.y)-e.h*.46);
     if(Math.hypot(dx,dy)>radius)continue;
     z.hit.add(e);e.hp-=z.damage;e.flash=.10;
     if(e.hp<=0){
      if(e===this.boss){this.defeatBoss();return;}
      const i=this.enemies.indexOf(e);if(i>=0){this.enemies.splice(i,1);this.kill(e);}
     }
    }
   }
  }
  this.shockwaves=this.shockwaves.filter(z=>z.age<z.duration);
 }
 updateEffects(dt){
  this.shake=Math.max(0,this.shake-dt);this.shieldFlash=Math.max(0,this.shieldFlash-dt);this.lostFlash=Math.max(0,this.lostFlash-dt);
  for(let i=this.fx.length-1;i>=0;i--){const a=this.fx[i];a.life-=dt;a.x+=a.vx*dt;a.y+=a.vy*dt;if(a.life<=0)this.fx.splice(i,1);}
  for(let i=this.float.length-1;i>=0;i--){const a=this.float[i];a.life-=dt;a.y-=dt*24;if(a.life<=0)this.float.splice(i,1);}
 }
 hurt(){
  const p=this.player;if(this.mode!=='play'||p.inv>0||this.temp.shield>0)return false;this.combo=0;this.lastKill=-99;
  if(p.shield>0){p.shield--;p.inv=.75;this.shieldFlash=.40;this.burst(p.x,p.y,COLORS.shield,p.shield?16:32);if(!p.shield)this.shock(p.x,p.y,COLORS.shield,0,43,.30);this.onSound('shield');this.onEvent('notice',p.shield?'SHIELD HIT':'SHIELD BROKEN');return true;}
  this.lives--;this.mode='dying';this.death=DEATH_TIME;this.lostFlash=DEATH_TIME;this.shake=.48;this.shockwaves=[];this.shots=[];this.hostile=[];this.beam=null;this.mines=[];this.bursts=[];
  if(this.boss){this.boss.warn=null;this.boss.extraWarn=null;this.boss.next=Math.max(this.boss.next,.8);}
  this.burst(p.x,p.y,'#ff6496',54);this.burst(p.x,p.y,'#fff1ae',24);this.shock(p.x,p.y,'#ff72b1',0,Math.hypot(W,this.H),.65);
  // No kill(), drops, score, combo or damage from the death clear.
  this.enemies=this.enemies.filter(e=>{if(!this.visible(e))return true;this.burst(e.x,e.y,ENEMY_COLORS[e.type],18);this.shock(e.x,e.y,ENEMY_COLORS[e.type],0);return false;});
  this.onSound('death');this.onEvent('notice',this.lives>0?'LIFE LOST':'LAST LIFE LOST');return true;
 }
 drop(e){
  const coins=Economy.coinDrop(this.rng,this.level,e.type);if(coins)this.items.push({x:e.x,y:e.y,kind:'coin',value:coins,r:9,age:0});
  if(e.type==='hunter'){this.items.push({x:clamp(e.x+(coins?17:0),16,W-16),y:clamp(e.y-8,16,this.H-42),kind:'life',r:15,age:0,hunter:true});return;}
  const chance=e.type==='elite'?.22:e.type==='gunner'?.16:.13;
  if(this.rng()<chance){const t=this.rng(),kind=t<.25?'shield':t<.29&&this.lives<HP_CAP?'life':t<.65?'power':'multi';this.items.push({x:clamp(e.x+(coins?17:0),12,W-12),y:e.y-8,kind,r:12,age:0});}
 }
 kill(e){this.combo=this.clock-this.lastKill<1.6?Math.min(5,this.combo+1):1;this.lastKill=this.clock;const points=(100+this.level*20+(e.type==='hunter'?270:e.elite?100:e.type==='tank'?45:0))*this.combo;this.addScore(points);const color=ENEMY_COLORS[e.type]||'#7cffd9';this.burst(e.x,e.y,color,e.type==='hunter'?28:e.elite?22:12);this.shock(e.x,e.y,color,Economy.damage(this.up.power,this.temp.power>0));this.toast(e.x,e.y,'+'+points+(this.combo>1?'  ×'+this.combo:''),'#b4ffd9');this.drop(e);this.onSound('pop');}
 collect(item){
  let msg=LABELS[item.kind],color=COLORS[item.kind];if(item.kind==='coin'){this.coins+=item.value;this.addScore(item.value*25);msg='+'+item.value+' COIN'+(item.value>1?'S':'');}else{
   this.addScore(150);if(item.kind==='life'){if(this.lives<HP_CAP)this.lives++;else msg='LIFE FULL';}else this.temp[item.kind]=item.kind==='shield'?4:item.kind==='multi'?6:8;
  }this.burst(item.x,item.y,color,8);this.toast(item.x,item.y,msg,color);this.onEvent('notice',msg);this.onSound(item.kind==='coin'?'coin':'pickup');
 }
 defeatBoss(){const b=this.boss;if(!b)return;this.addScore(1500*this.level+(b.superBoss?750*this.level:0));this.burst(b.x,b.y,'#ffe077',40);this.shake=.25;const reward=Economy.bossReward(this.coins,this.level,this.rng,this.up);this.coins+=reward;this.boss=null;this.hostile=[];this.shots=[];this.items=[];this.shockwaves=[];this.beam=null;this.mines=[];this.bursts=[];this.mode='shop';this.purchased.clear();this.onSound('win');this.onEvent('shop',{reward,level:this.level});if(this.level===10)this.onEvent('notice','MULTISHOT UNLOCKED!',3);}
 upgradeCost(type){return Economy.cost(this.up[type],type);}
 canBuy(type){return this.mode==='shop'&&UPGRADES.includes(type)&&(type!=='multi'||this.level>=10)&&this.up[type]<MAX_RANK[type]&&!this.purchased.has(type)&&this.coins>=this.upgradeCost(type);}
 buy(type){if(!this.canBuy(type))return false;this.coins-=this.upgradeCost(type);this.up[type]++;if(type==='shield')this.player.shield=Math.min(this.up.shield-1,this.player.shield+1);this.purchased.add(type);this.onSound('pickup');return true;}
 next(){if(this.mode!=='shop')return false;this.level++;this.startWave();return true;}
 bullet(x,y,angle,speed,r=4.5,color='#ff6896',extra={}){if(this.hostile.length>=175)return;this.hostile.push({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,r,color,...extra});}
 enemyFire(e,dt){
  if(e.type!=='gunner'&&e.type!=='elite')return;
  if(e.y<e.h*.5||e.y>this.H-e.h*.45){e.warn=null;return;}
  if(e.warn){
   e.warn.time-=dt;if(e.warn.time>0)return;const angle=e.warn.angle;
   const count=e.type==='elite'?(this.level>=12?3:2):1,speed=Math.min(245,103+this.level*8.6);
   for(let i=0;i<count;i++)this.bullet(e.x,e.y,angle+(i-(count-1)/2)*.25,speed,4,e.type==='elite'?'#ff6896':'#ffbb6b');
   e.flash=.12;e.warn=null;e.shotIn=rand(this.rng,1.05,1.4)*Math.max(1.1,3.45-this.level*.15);this.onSound('enemy');
  }else if((e.shotIn-=dt)<=0){e.warn={time:.43,angle:Math.atan2(this.player.y-e.y,this.player.x-e.x)};}
 }
 updateHunter(e,dt){
  const p=this.player;e.stageTime+=dt;
  if(e.stage==='blitz'){
   e.y+=e.speed*dt;e.x=e.base+Math.sin(e.stageTime*4)*7;
   if(e.y>this.H+e.h*.62){e.stage='turn';e.stageTime=0;e.base=clamp(p.x+(p.x<W/2?1:-1)*88,27,W-27);e.x=e.base;e.y=this.H+e.h*.61;this.onEvent('notice','HUNTER TURNING · DODGE!');}
  }else if(e.stage==='turn'){
   e.y=this.H+e.h*.61;if(e.stageTime>=.62){e.stage='return';e.stageTime=0;}
  }else if(e.stage==='return'){
   e.y-=Math.min(220,154+this.level*3)*dt;e.x+=clamp(p.x-e.x,-145*dt,145*dt);
   if(e.y<=Math.max(24,p.y-58)||e.stageTime>3.7){e.stage='hunt';e.stageTime=0;this.onEvent('notice','HUNTER LOCKED ON');}
  }else if(e.stage==='hunt'){
   const tx=p.x,ty=clamp(p.y-32,24,this.H-45),dx=tx-e.x,dy=ty-e.y,dist=Math.hypot(dx,dy),speed=Math.min(178,104+this.level*3.2);
   if(dist>1){const step=Math.min(dist,speed*dt);e.x+=dx/dist*step;e.y+=dy/dist*step;}
   if(e.stageTime>3.5){e.stage='exit';e.stageTime=0;}
  }else {e.y-=Math.min(320,e.speed*.75)*dt;}
  e.x=clamp(e.x,22,W-22);
 }
 updateEnemy(e,dt){
  e.age+=dt;e.flash=Math.max(0,e.flash-dt);
  if(e.type==='hunter'){this.updateHunter(e,dt);return;}
  e.y+=e.speed*dt;
  let x=e.base+Math.sin(e.age*e.freq+e.phase)*e.amp;
  if(e.pattern===1)x=e.base+Math.sin(e.age*e.freq+e.phase)*e.amp*.7+Math.sin(e.age*.87+e.phase)*e.amp;
  if(e.pattern===2){e.base+=e.vx*dt;if(e.base<e.w/2||e.base>W-e.w/2){e.base=clamp(e.base,e.w/2,W-e.w/2);e.vx=-e.vx;}x=e.base+Math.sin(e.age*e.freq)*e.amp*.75;}
  if(e.pattern===3){e.base+=clamp(this.player.x-e.base,-80,80)*dt*.95;x=e.base+Math.sin(e.age*e.freq+e.phase)*e.amp;}
  e.x=clamp(x,e.w/2+3,W-e.w/2-3);this.enemyFire(e,dt);
 }
 bossPattern(){
  const lv=this.level,b=this.boss;
  // Hand-authored rotations, no immediate repeats. The early game stays familiar.
  const patterns=lv<3?['fan']:lv<5?['fan','spiral','fan']:
   lv<8?['fan','spiral','curtain','sweep']:
   lv<10?['fan','homing','curtain','sweep','spiral']:
   lv<12?['fan','curtain','mines','sweep','homing','vortex','spiral']:
   ['curtain','homing','double','mines','vortex','sweep','fan','spiral'];
  return patterns[b.attack%patterns.length];
 }
 makeWarning(type,secondary=false){
  const b=this.boss,p=this.player,lv=this.level,phase=b.phase,a=Math.atan2(p.y-b.y,p.x-b.x);
  const time=type==='sweep'||type==='double'?.85:type==='curtain'?.92:type==='mines'?.85:type==='homing'?.67:type==='vortex'?.72:.48;
  const w={type,angle:a,time:time+(secondary?.40:0),secondary};
  if(type==='sweep'||type==='double'){
   const span=type==='double'?.45:.34,dir=b.attack%2?-1:1;w.start=a-dir*span;w.end=a+dir*span;w.offsets=type==='double'?[-.24,.24]:[0];
  }
  if(type==='curtain'){
   w.gapWidth=Math.max(74,104-(lv-5)*1.7-phase*4);
   // Gaps can be anywhere, but never partially outside the legal player area.
   w.gap=clamp(p.x+rand(this.rng,-112,112),w.gapWidth*.5+8,W-w.gapWidth*.5-8);
  }
  if(type==='mines'){
   const n=lv>=20?4:3;w.spots=[];
   for(let i=0;i<n;i++)w.spots.push({x:clamp((i+.5)*W/n+rand(this.rng,-18,18),26,W-26),y:clamp(this.H*(i%2?.68:.48)+rand(this.rng,-30,30),42,this.H-42)});
  }
  return w;
 }
 curtainRow(w){
  const speed=Math.min(290,145+this.level*6.2+this.boss.phase*12);
  // Lanes overlap player collision width; the visibly marked gap is a safe corridor.
  for(let x=8;x<W;x+=18)if(Math.abs(x-w.gap)>w.gapWidth/2)this.bullet(x,3,Math.PI/2,speed,5.2,'#ffca70');
 }
 vortexPulse(w,index){
  const b=this.boss,count=this.level>=20?9:7,base=w.angle+index*.32;
  for(let i=0;i<count;i++)this.bullet(b.x,b.y,base+i*Math.PI*2/count,Math.min(275,126+this.level*6.8),4.7,'#d591ff');
 }
 launchBossAttack(w){
  const b=this.boss,lv=this.level,phase=b.phase,a=w.angle,t=w.type,speed=Math.min(335,125+lv*11+phase*15);
  b.flash=.16;
  if(t==='sweep'||t==='double'){
   this.beam={x:b.x,y:b.y,start:w.start,end:w.end,angle:w.start,offsets:w.offsets,time:0,duration:t==='double'?.96:.70};
  }else if(t==='curtain'){
   this.curtainRow(w);
   if(lv>=15)this.bursts.push({kind:'curtain',warning:w,remaining:lv>=20&&phase===2?2:1,index:1,time:.28,interval:.28});
  }else if(t==='homing'){
   const count=lv>=20?4:lv>=12?3:2;
   for(let i=0;i<count;i++){const angle=a+(i-(count-1)/2)*.48,v=Math.min(177,100+lv*3.5);
    this.bullet(b.x,b.y,angle,v,5.5,'#65e9ff',{homing:true,angle,speed:v,age:0,ttl:5.2,steer:Math.min(1.75,1.1+lv*.025)});
   }
  }else if(t==='mines'){
   for(const spot of w.spots)if(this.mines.length<8)this.mines.push({...spot,fuse:1.35,initial:1.35});
  }else if(t==='vortex'){
   this.vortexPulse(w,0);this.bursts.push({kind:'vortex',warning:w,remaining:lv>=20&&phase===2?4:lv>=15?3:2,index:1,time:.22,interval:.22});
  }else if(t==='spiral'){
   const count=Math.min(12,7+phase+Math.floor(lv/5)),base=b.age*.9;
   for(let i=0;i<count;i++)this.bullet(b.x,b.y,base+i*Math.PI*2/count,speed*.91,4.5,'#fd82bc');
  }else{
   const count=Math.min(9,2+Math.floor(lv/2)+phase+(b.superBoss?1:0));
   for(let i=0;i<count;i++)this.bullet(b.x,b.y,a+(i-(count-1)/2)*.22,speed,4.5,'#ff6896');
  }
  this.onSound('enemy');
 }
 updateBossHazards(dt){
  const b=this.boss;if(!b)return;
  for(let i=this.bursts.length-1;i>=0;i--){
   const z=this.bursts[i];z.time-=dt;if(z.time>0)continue;
   if(z.kind==='curtain')this.curtainRow(z.warning);else this.vortexPulse(z.warning,z.index);
   z.index++;z.remaining--;z.time+=z.interval;if(!z.remaining)this.bursts.splice(i,1);
  }
  for(let i=this.mines.length-1;i>=0;i--){
   const m=this.mines[i];m.fuse-=dt;if(m.fuse>0)continue;
   this.mines.splice(i,1);const n=this.level>=20?10:8;
   for(let j=0;j<n;j++)this.bullet(m.x,m.y,j*Math.PI*2/n,Math.min(240,122+this.level*5),4.5,'#ff96e5');
   this.burst(m.x,m.y,'#ff96e5',10);this.onSound('enemy');
  }
  if(this.beam){
   const z=this.beam;z.time+=dt;z.x=b.x;z.y=b.y;z.angle=z.start+(z.end-z.start)*clamp(z.time/z.duration,0,1);
   if((z.offsets||[0]).some(offset=>rayHits(z.x,z.y,z.angle+offset,Math.hypot(W,this.H)+80,this.player,11)))this.hurt();
   if(this.mode!=='play')return;if(z.time>=z.duration)this.beam=null;
  }
 }
 updateBoss(dt){
  const b=this.boss;if(!b)return;const lv=this.level;b.age+=dt;b.flash=Math.max(0,b.flash-dt);
  const phase=b.hp<=b.max*.25?2:b.hp<=b.max*.50?1:0;
  if(phase!==b.phase){b.phase=phase;this.onEvent('notice',phase===2?'BOSS ENRAGED!':'BOSS ATTACK PATTERN CHANGED');}
  const targetY=Math.min(this.H*.23,110)+Math.sin(b.age*(.76+phase*.17))*25;
  b.y+=(targetY-b.y)*Math.min(1,dt*1.75);
  b.x=W/2+Math.sin(b.age*(.83+Math.min(1.35,lv*.058)+phase*.22+Math.max(0,lv-10)*.018))*(W/2-b.w/2-11);
  this.updateBossHazards(dt);if(this.mode!=='play')return;
  if(b.extraWarn){
   b.extraWarn.time-=dt;if(b.extraWarn.time<=0){const w=b.extraWarn;b.extraWarn=null;this.launchBossAttack(w);}
  }
  if(b.warn){
   b.warn.time-=dt;if(b.warn.time>0)return;
   const w=b.warn;b.warn=null;b.attack++;this.launchBossAttack(w);
   b.next=Math.max(lv>=20?.27:.42,1.27-lv*.049-phase*.18)+(w.type==='sweep'||w.type==='double'?.55:0);
  }else if(!this.beam&&!b.extraWarn&&(b.next-=dt)<=0&&b.y>b.h*.30){
   const type=this.bossPattern();b.warn=this.makeWarning(type);
   // Layered attacks begin on level 15; never pair two laser beams or two curtains.
   // Every secondary attack has its own visible warning and a delayed release.
   if(lv>=15&&(b.attack%2===1||lv>=20&&phase>=1)){
    const secondary=type==='curtain'?'homing':type==='mines'?'fan':type==='homing'?'spiral':type==='vortex'?'homing':type==='sweep'||type==='double'?'spiral':'mines';
    b.extraWarn=this.makeWarning(secondary,true);b.extraWarn.time=Math.max(b.extraWarn.time,b.warn.time+.28);
   }
   if(type!=='fan'&&type!=='spiral')this.onEvent('notice',ATTACK_NAMES[type]);
  }
 }
 updateHostile(a,dt){
  if(a.homing){
   a.age+=dt;if(a.age>a.ttl)return false;
   if(a.age<3.4){const target=Math.atan2(this.player.y-a.y,this.player.x-a.x),delta=Math.atan2(Math.sin(target-a.angle),Math.cos(target-a.angle));
    a.angle+=clamp(delta,-a.steer*dt,a.steer*dt);a.vx=Math.cos(a.angle)*a.speed;a.vy=Math.sin(a.angle)*a.speed;}
  }
  a.x+=a.vx*dt;a.y+=a.vy*dt;return true;
 }
 step(dt){
  dt=clamp(dt,0,.05);if(this.mode==='dying'){this.clock+=dt;this.death=Math.max(0,this.death-dt);this.updateEffects(dt);this.updateShockwaves(dt);if(this.death===0){if(this.lives<=0){this.mode='over';this.onSound('over');this.onEvent('over',{score:this.score,level:this.level});}else{this.mode='play';const p=this.player;p.x=p.tx=W/2;p.y=p.ty=this.H*.83;p.shield=this.up.shield-1;p.inv=RESPAWN_INV;this.fire=0;this.onEvent('notice','READY');}}return;}if(this.mode!=='play')return;this.clock+=dt;this.waveAge+=dt;const p=this.player;p.inv=Math.max(0,p.inv-dt);
  for(const k of Object.keys(this.temp))this.temp[k]=Math.max(0,this.temp[k]-dt);
  const smooth=1-Math.exp(-27*dt);p.x+=(p.tx-p.x)*smooth;p.y+=(p.ty-p.y)*smooth;this.fire-=dt;
  if(this.fire<=0){this.fire+=Economy.fireInterval(this.up.rate);this.fireLaser();}
  if(this.spawnLeft>0){
   this.spawnIn-=dt;if(this.spawnIn<=0){const index=this.waveTotal-this.spawnLeft;this.spawnLeft--;this.spawn(index);const slot=index%10,interval=Economy.interval(this.level);this.spawnIn=this.level>=3&&(slot===4||slot===5)?.22:this.level>=3&&slot===6?interval*2.35:rand(this.rng,.85,1.15)*interval;}
  }
  for(const e of this.enemies)this.updateEnemy(e,dt);
  if(!this.boss&&this.spawnLeft===0&&this.enemies.length===0)this.spawnBoss();
  this.updateBoss(dt);if(this.mode!=='play')return;
  for(let i=this.shots.length-1;i>=0;i--){
   const a=this.shots[i];a.x+=a.vx*dt;a.y+=a.vy*dt;let used=false;
   for(let j=this.enemies.length-1;j>=0;j--){const e=this.enemies[j];if(e.stage==='turn')continue;if(hit(a,e,a.r,a.r,e.w*.46,e.h*.46)){e.hp-=a.damage;e.flash=.07;used=true;this.burst(a.x,a.y,a.color,2);if(e.hp<=0){this.enemies.splice(j,1);this.kill(e);}break;}}
   if(!used&&this.boss&&hit(a,this.boss,a.r,a.r,this.boss.w*.46,this.boss.h*.46)){this.boss.hp-=a.damage;this.boss.flash=.06;used=true;this.burst(a.x,a.y,a.color,2);if(this.boss.hp<=0){this.defeatBoss();return;}}
   if(used||a.y<-12||a.x<-12||a.x>W+12)this.shots.splice(i,1);
  }
  this.updateShockwaves(dt);if(this.mode!=='play')return;
  for(let i=this.enemies.length-1;i>=0;i--){
   const e=this.enemies[i];if(e.type==='hunter'?(e.stage==='exit'&&e.y<-e.h/2):e.y>this.H+e.h/2){this.enemies.splice(i,1);continue;}
   if(e.stage!=='turn'&&hit(p,e,10,12,e.w*.40,e.h*.43)){
    const damaged=this.hurt();if(this.mode!=='play')return;if(e.type==='hunter'){if(damaged){e.stage='exit';e.stageTime=0;}}else{this.enemies.splice(i,1);this.burst(e.x,e.y,'#f881ab');}
    if(this.mode!=='play')return;
   }
  }
  if(this.boss&&hit(p,this.boss,10,12,this.boss.w*.43,this.boss.h*.43)){this.hurt();if(this.mode!=='play')return;}
  for(let i=this.hostile.length-1;i>=0;i--){const a=this.hostile[i];if(!this.updateHostile(a,dt)){this.hostile.splice(i,1);continue;}if(hit(a,p,a.r,a.r,9,11)){this.hostile.splice(i,1);this.hurt();if(this.mode!=='play')return;}else if(a.x<-20||a.x>W+20||a.y<-25||a.y>this.H+20)this.hostile.splice(i,1);}
  for(let i=this.items.length-1;i>=0;i--){const a=this.items[i];a.age+=dt;a.y+=(a.hunter?35:64)*dt;if(a.hunter&&a.age<8)a.y=Math.min(a.y,this.H-24);const d=Math.hypot(a.x-p.x,a.y-p.y);if(d<(a.hunter?92:44)){a.x+=(p.x-a.x)*dt*(a.hunter?6:4);a.y+=(p.y-a.y)*dt*(a.hunter?6:4);}if(d<(a.hunter?32:24)){this.collect(a);this.items.splice(i,1);}else if(a.y>this.H+18)this.items.splice(i,1);}
  this.updateEffects(dt);
 }
}
class Sfx{
 constructor(){this.muted=false;this.ctx=null;this.last={};}
 enable(){if(this.muted)return;try{const A=root.AudioContext||root.webkitAudioContext;if(A&&!this.ctx)this.ctx=new A();if(this.ctx?.state==='suspended')this.ctx.resume().catch(()=>{});}catch{}}
 play(type){const a=this.ctx;if(!a||this.muted||a.state!=='running')return;const t=a.currentTime;if((this.last[type]??-1)+ (type==='laser'?.10:.045)>t)return;this.last[type]=t;const table={laser:[770,390,.065,'square',.024],pop:[220,65,.12,'triangle',.08],coin:[1260,1750,.085,'sine',.055],pickup:[510,1580,.18,'triangle',.07],shield:[420,870,.13,'triangle',.055],hit:[170,48,.23,'sawtooth',.075],death:[120,29,.68,'sawtooth',.11],boss:[95,190,.24,'triangle',.08],enemy:[220,130,.10,'square',.025],win:[460,1200,.38,'triangle',.085],over:[230,45,.42,'triangle',.08]};const c=table[type];if(!c)return;try{const o=a.createOscillator(),g=a.createGain();o.type=c[3];o.frequency.setValueAtTime(c[0],t);o.frequency.exponentialRampToValueAtTime(c[1],t+c[2]);g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(c[4],t+.007);g.gain.exponentialRampToValueAtTime(.001,t+c[2]);o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+c[2]+.01);}catch{}}
 close(){try{this.ctx?.close().catch(()=>{});}catch{}this.ctx=null;}
}
function element(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function launch(opts={}){
 const existing=document.getElementById('pog-wars');if(existing)return null;
 let destroyed=false, run=null,starting=false,ticket=null,paused=false,raf=0,last=0,high=0,noticeUntil=0,loading=0,shopReward=0,resizePending=true,drag=null;const spriteList=[],pending=[],control=new AbortController(),sfx=new Sfx();const signal=control.signal,leaderboard=opts.leaderboard||null;try{high=Math.max(0,Math.floor(Number(opts.getHighScore?.())||0));}catch{}
 const oldOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
 const overlay=element('div','pw-overlay');overlay.id='pog-wars';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-label','POG Wars');overlay.setAttribute('aria-modal','true');
 const style=element('style');style.textContent=`
 #pog-wars{position:fixed;inset:0;z-index:2147483646;background:#060915;color:#edfbff;font-family:system-ui,Arial,sans-serif;display:flex;justify-content:center;touch-action:none;user-select:none;-webkit-user-select:none;overscroll-behavior:none;box-sizing:border-box;}
 #pog-wars *{box-sizing:border-box}#pog-wars button{font:inherit;font-weight:750;cursor:pointer;background:#151d32;color:#e9f9ff;border:1px solid #40526f;border-radius:9px;padding:9px 13px;min-height:40px;touch-action:manipulation;}#pog-wars button:focus-visible{outline:2px solid #76eaff;outline-offset:2px}#pog-wars button:disabled{opacity:.38;cursor:default}#pog-wars .pw-shell{width:min(100%,520px);height:100%;display:flex;flex-direction:column;position:relative;background:#070c1b;border-inline:1px solid #26354d;padding:max(6px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));gap:5px;overflow:hidden;}
 #pog-wars .pw-top{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:1px 0;}#pog-wars .pw-logo{font-family:Chakra,monospace;font-size:clamp(21px,6vw,30px);font-weight:900;letter-spacing:.07em;background:linear-gradient(100deg,#b27aff 5%,#fa74ad 25%,#fff080 48%,#80ffc1 68%,#70dbff 95%);background-clip:text;-webkit-background-clip:text;color:transparent;white-space:nowrap;}#pog-wars .pw-actions{display:flex;gap:5px}#pog-wars .pw-actions button{min-width:40px;padding:6px 9px;font-size:12px;}#pog-wars .pw-stats{display:grid;grid-template-columns:1.35fr 1.35fr .77fr 1fr .84fr;gap:4px;border-top:1px solid #263c58;border-bottom:1px solid #263c58;padding:5px 0;}#pog-wars .pw-stat{min-width:0;text-align:center;}#pog-wars .pw-stat small{display:block;color:#8fa3bf;font-size:9px;font-weight:750;letter-spacing:.04em;}#pog-wars .pw-stat b{display:block;font-size:clamp(12px,3.5vw,17px);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
 #pog-wars .pw-field{flex:1;min-height:0;position:relative;overflow:hidden;border:1px solid #30415b;border-radius:8px;background:#080d19;}#pog-wars canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block;}#pog-wars .pw-bottom{display:flex;align-items:center;gap:6px;justify-content:space-between;font-size:11px;color:#9aacc6;min-height:21px;white-space:nowrap;}#pog-wars .pw-up{flex:1;overflow:hidden;text-overflow:ellipsis;}#pog-wars .pw-notice{position:absolute;left:8px;right:8px;bottom:16px;text-align:center;color:#99f5ff;text-shadow:0 0 7px #28c5ff;font-weight:800;font-size:14px;pointer-events:none;}#pog-wars .pw-panel{position:absolute;inset:0;display:grid;place-items:center;background:#070c19db;padding:12px;overflow:auto;z-index:2;touch-action:pan-y;}#pog-wars .pw-panel[hidden]{display:none!important;}#pog-wars .pw-card{width:min(100%,345px);max-height:100%;overflow:auto;background:linear-gradient(160deg,#161e32,#0d1223);border:1px solid #586286;border-radius:15px;padding:17px;box-shadow:0 0 28px #5b7fff22;text-align:center;touch-action:pan-y;}#pog-wars .pw-card h2{font-family:Chakra,monospace;font-size:25px;margin:0 0 8px;letter-spacing:.04em;color:#95fff1;}#pog-wars .pw-card p{margin:8px 0 14px;color:#b9c9df;font-size:14px;line-height:1.4;}#pog-wars .pw-card .pw-main{background:linear-gradient(100deg,#70e5ff,#88f8c1);color:#0b1524;border:0;width:100%;margin:5px 0;}#pog-wars .pw-card .pw-secondary{width:100%;margin:5px 0;}#pog-wars .pw-buy{display:flex;justify-content:space-between;align-items:center;gap:8px;text-align:left;width:100%;margin:6px 0;padding:9px 10px;}#pog-wars .pw-buy small{display:block;font-size:11px;font-weight:500;color:#a8bbd7;}#pog-wars .pw-money{color:#ffdb72;}#pog-wars .pw-load{height:7px;background:#242c43;border-radius:6px;overflow:hidden;margin:14px 0;}#pog-wars .pw-load i{display:block;height:100%;width:5%;background:linear-gradient(90deg,#9d74ff,#5ef3de);transition:width .2s;}@media(max-height:450px){#pog-wars .pw-shell{width:min(100%,360px)}#pog-wars .pw-top{padding:0}#pog-wars .pw-bottom{display:none}#pog-wars .pw-card{padding:10px}}
 #pog-wars .pw-initials,#pog-wars .pw-rank-tabs{display:flex;gap:5px;align-items:center;justify-content:center;margin:7px 0}#pog-wars .pw-initials input{width:72px;min-width:0;background:#0b1426;border:1px solid #73dafa;color:#8bfff4;font:bold 20px monospace;letter-spacing:3px;text-align:center;padding:8px;border-radius:6px;user-select:text;touch-action:manipulation;}#pog-wars .pw-initials button,#pog-wars .pw-rank-tabs button{font-size:12px;padding:5px 7px;flex:1}#pog-wars .pw-rank-tabs{flex-wrap:wrap}#pog-wars .pw-rank-tabs .selected{border-color:#70e5ff;color:#82fff0}#pog-wars .pw-rank-list{max-height:245px;overflow:auto;touch-action:pan-y;padding:5px 0;color:#a5b9d3;font-size:13px}#pog-wars .pw-rank-row{display:grid;grid-template-columns:25px 42px 45px 1fr;gap:4px;align-items:center;padding:8px 3px;border-bottom:1px solid #26354d;text-align:left}#pog-wars .pw-rank-row strong{text-align:right;color:#76f5e0;font-variant-numeric:tabular-nums}#pog-wars .pw-rank-row.me{background:#173a43}#pog-wars .pw-rank-row:nth-child(1) .pw-rank{color:#ffde67}#pog-wars .pw-rank-row:nth-child(2) .pw-rank{color:#e3eaf7}#pog-wars .pw-rank-row:nth-child(3) .pw-rank{color:#d59b70}
 `;overlay.append(style);const shell=element('div','pw-shell'),top=element('div','pw-top'),logo=element('div','pw-logo','POG WARS'),actions=element('div','pw-actions');
 const sound=element('button','','Sound on'),pause=element('button','','Ⅱ'),exit=element('button','','Exit ×');sound.setAttribute('aria-label','Toggle sound');pause.setAttribute('aria-label','Pause game');exit.setAttribute('aria-label','Exit POG Wars');actions.append(sound,pause,exit);top.append(logo,actions);shell.append(top);
 const stats=element('div','pw-stats'),statNodes={};for(const [id,label,color] of [['score','SCORE','#e9f9ff'],['high','BEST','#a88bff'],['level','LEVEL','#84f4ff'],['lives','LIVES','#ff87b1'],['coin','COINS','#ffdb72']]){const e=element('div','pw-stat'),l=element('small','',label),v=element('b','',id==='high'?String(high):id==='level'?'1':id==='lives'?'3':'0');v.style.color=color;e.append(l,v);stats.append(e);statNodes[id]=v;}shell.append(stats);
 const field=element('div','pw-field'),canvas=element('canvas'),message=element('div','pw-notice'),panel=element('div','pw-panel');canvas.setAttribute('aria-label','Space shooter playfield. Drag to move.');canvas.width=360;canvas.height=620;field.append(canvas,message,panel);shell.append(field);const bottom=element('div','pw-bottom'),powers=element('span','pw-up','Shield 1'),hint=element('span','','Drag to move');bottom.append(powers,hint);shell.append(bottom);overlay.append(shell);document.body.append(overlay);
 const ctx=canvas.getContext('2d');if(!ctx){overlay.remove();document.body.style.overflow=oldOverflow;opts.onClose?.();return null;}
 let H=620,scale=1,stars=Array.from({length:86},()=>({x:Math.random()*W,y:Math.random()*H,z:Math.random(),h:Math.random()*360}));
 function panelCard(title,text){panel.hidden=false;panel.replaceChildren();const c=element('div','pw-card');c.append(element('h2','',title));if(text)c.append(element('p','',text));panel.append(c);return c;}
 function panelButton(c,text,fn,primary=true){const b=element('button',primary?'pw-main':'pw-secondary',text);b.addEventListener('click',fn);c.append(b);return b;}
 function notify(text,time=1.6){message.textContent=text;noticeUntil=performance.now()+time*1000;}
 function save(score){if(score>high){high=score;try{opts.saveHighScore?.(high);}catch{}}}
 function addThumbnail(url,kind,role){if(destroyed||signal.aborted||!['inline','planner'].includes(kind)||typeof url!=='string'||!/^data:image\/(?:jpeg|png|webp);base64,/.test(url))return Promise.resolve(false);const p=new Promise(resolve=>{const img=new Image();img.onload=()=>{if(!destroyed){spriteList.push({img,kind,role:role|| (img.naturalHeight>=img.naturalWidth?'enemy':'boss')});loading++;if(loadBar){loadBar.style.width=Math.min(100,loading/12*100)+'%';loadText.textContent='Loading real planogram pages · '+loading;}}resolve(!destroyed);};img.onerror=()=>resolve(false);img.src=url;});pending.push(p);return p;}
 let loadBar=null,loadText=null;
 function showLoading(){const c=panelCard('POG WARS','Preparing enemy ships from your saved PDFs.');loadText=element('p','','Rendering page thumbnails…');const track=element('div','pw-load');loadBar=element('i');track.append(loadBar);c.append(loadText,track);panelButton(c,'Exit',close,false);pause.disabled=true;}
 function resetBest(back){
  const c=panelCard('RESET PERSONAL BEST',opts.preview?'Reset your local preview high score to zero? Your original personal best and ranked leaderboard entries will not change.':'Reset your local high score to zero? Online leaderboard entries will not change.');
  panelButton(c,'RESET HIGH SCORE',()=>{try{opts.resetHighScore?.();high=0;statNodes.high.textContent='0';updateHUD();}catch{}back();});
  panelButton(c,'Cancel',back,false);
 }
 function showLeaderboard(back){
  if(!leaderboard||destroyed)return;
  const c=panelCard('LEADERBOARD',opts.preview?'Store #1518 · Ranked standings · Preview runs do not submit scores.':'Store #1518 · Updated ranked mechanics');
  const form=element('div','pw-initials'),input=element('input','','');input.type='text';input.maxLength=3;input.autocomplete='off';input.autocapitalize='characters';input.spellcheck=false;input.placeholder='ABC';input.setAttribute('aria-label','Three-letter arcade initials');input.value=leaderboard.info().initials;
  input.addEventListener('input',()=>{input.value=root.PogWarsLeaderboard.normalize(input.value)});
  const settings=element('p','',''),join=element('button','','Join / save'),leave=element('button','','Disable');form.append(input,join,leave);if(!opts.preview)c.append(form,settings);
  const update=()=>{const state=leaderboard.info();settings.textContent=(state.enabled?'Online play enabled · '+state.initials:'Online play optional · local play always available')+(state.pending?' · '+state.pending+' queued':'');leave.disabled=!state.enabled;};update();
  join.onclick=()=>{if(!leaderboard.join(input.value)){settings.textContent='Enter three allowed letters A–Z.';return;}update();void leaderboard.flush();};
  leave.onclick=()=>{const confirm=panelCard('DISABLE ONLINE PLAY','Discard queued scores and stop future submissions? Existing rankings will remain.');panelButton(confirm,'Disable online play',()=>{leaderboard.disable();showLeaderboard(back);});panelButton(confirm,'Cancel',()=>showLeaderboard(back),false);};
  const tabs=element('div','pw-rank-tabs'),rows=element('div','pw-rank-list');c.append(tabs,rows);let seq=0,activePeriod='all';
  async function load(period){activePeriod=period;const n=++seq;rows.textContent='Loading rankings…';for(const b of tabs.children)b.classList.toggle('selected',b.dataset.period===period);
   try{const entries=await leaderboard.list(period==='previous'||period==='original'?'all':period,period==='previous'?'balanced-v2':period==='original'?'balanced-v1':undefined);if(destroyed||n!==seq||!c.isConnected)return;rows.replaceChildren();if(!entries.length){rows.textContent=period==='previous'||period==='original'?'No previous ranked scores.':'No scores yet. Be the first!';return;}
    entries.forEach((r,i)=>{const line=element('div','pw-rank-row'+(r.me?' me':''));line.append(element('span','pw-rank',String(i+1).padStart(2,'0')),element('b','',r.initials),element('small','','LV '+r.level),element('strong','',Number(r.score).toLocaleString()));rows.append(line);});
   }catch{if(n===seq&&c.isConnected)rows.textContent='Leaderboard unavailable · try again when online.';}
  }
  for(const [period,label] of [['week','Week'],['month','Month'],['all','All-time'],['previous','Previous'],['original','Original']]){const b=element('button','',label);b.dataset.period=period;b.onclick=()=>load(period);tabs.append(b);}
  panelButton(c,'Back',back,false);void load('all');if(leaderboard.info().pending)void leaderboard.flush().then(()=>{if(c.isConnected){update();load(activePeriod);}});
 }
 function showIntro(){if(destroyed)return;pause.disabled=true;const c=panelCard('POG WARS','Drag your neon ship to dodge the planograms. Lasers fire automatically. Defeat the boss and spend your coins on upgrades.');if(opts.preview)c.append(element('p','pw-money','Mechanics preview · Local scores only. Ranked leaderboard remains available to view.'));const best=element('p','pw-money','High score: '+high.toLocaleString());c.append(best);panelButton(c,'START GAME',start);if(leaderboard)panelButton(c,'Leaderboard',()=>showLeaderboard(showIntro),false);panelButton(c,'Reset personal high score',()=>resetBest(showIntro),false);panelButton(c,'Exit',close,false);if(leaderboard)void leaderboard.flush();}
 function showError(){if(destroyed)return;const c=panelCard('PDFs unavailable','Could not prepare pages from both imported PDFs. Check that both files are saved, then try again.');panelButton(c,'Return to POG Finder',close);}
 async function start(){if(destroyed||starting||!spriteList.some(s=>s.kind==='inline')||!spriteList.some(s=>s.kind==='planner'))return;sfx.enable();starting=true;ticket=null;
  const enabled=!opts.preview&&leaderboard?.info().enabled;if(enabled){panelCard('STARTING GAME','Connecting to the leaderboard…');ticket=await leaderboard.start();}
  starting=false;if(destroyed)return;paused=false;panel.hidden=true;pause.disabled=false;drag=null;run=new Run({height:H,sprites:spriteList,onScore:save,onSound:t=>sfx.play(t),onEvent:event});last=0;updateHUD();if(enabled&&!ticket)notify('OFFLINE · LOCAL SCORE ONLY',3);
 }
 function event(type,data){if(type==='wave')notify('LEVEL '+data.level,2);else if(type==='boss')notify('BOSS APPROACHING!',2);else if(type==='notice')notify(data,data==='MULTISHOT UNLOCKED!'?3:1.6);else if(type==='shop'){shopReward=data.reward;showShop();}else if(type==='over')showOver(data);}
 function showShop(){
  paused=false;drag=null;pause.disabled=true;save(run.score);
  const c=panelCard('BOSS DEFEATED!', 'Level '+run.level+' cleared · +'+shopReward+' boss coins');
  const funds=element('p','pw-money','COINS  '+run.coins),buttons=[];c.append(funds);
  function refresh(){
   funds.textContent='COINS  '+run.coins;
   for(const [b,k,desc] of buttons){
    b.replaceChildren();const box=element('span','',desc),maxed=run.up[k]>=MAX_RANK[k],bought=run.purchased.has(k),locked=k==='multi'&&run.level<10;
    box.append(element('small','',locked?'Defeat level 10 boss':k==='multi'?(maxed?'Permanent triple shot active':'Triple shot · temporary power-up gives 5'):k==='shield'?(maxed?'4 hits to lose a life':(run.up.shield)+' → '+(run.up.shield+1)+' hits per life'):maxed?'Max level '+run.up[k]:bought?'Upgraded to level '+run.up[k]:'Level '+run.up[k]+' → '+(run.up[k]+1)));
    const cost=element('strong','pw-money',locked?'LOCKED':bought?'✓ DONE':maxed?'MAX':String(run.upgradeCost(k))+' ◈');
    if(bought)cost.style.color='#70e68f';b.append(box,cost);b.disabled=!run.canBuy(k);
   }updateHUD();
  }
  for(const [k,desc] of [['shield','Shield capacity'],['power','Laser power'],['rate','Laser speed'],['multi','Permanent multishot']]){
   const b=element('button','pw-buy');b.addEventListener('click',()=>{if(run.buy(k))refresh();});buttons.push([b,k,desc]);c.append(b);
  }refresh();panelButton(c,'NEXT LEVEL',()=>{panel.hidden=true;pause.disabled=false;run.next();last=0;});panelButton(c,'Exit',close,false);
 }
 function showOver(data){paused=false;drag=null;pause.disabled=true;save(data.score);
  const result=opts.preview?Promise.resolve('Preview score · local only'):leaderboard?leaderboard.finish(ticket,data.score,data.level,run.clock):Promise.resolve('');ticket=null;
  let status='';const render=()=>{if(destroyed)return;const c=panelCard('GAME OVER','Score: '+data.score.toLocaleString()+' · Level '+data.level+'\nHigh score: '+high.toLocaleString());const info=element('p','pw-money',status||'');c.append(info);result.then(v=>{status=v;if(c.isConnected)info.textContent=v;}).catch(()=>{if(c.isConnected)info.textContent='Score queued';});panelButton(c,'PLAY AGAIN',start);if(leaderboard)panelButton(c,'Leaderboard',()=>showLeaderboard(render),false);panelButton(c,'Exit',close,false);};render();
 }
 function pauseGame(){if(!run||!['play','dying'].includes(run.mode)||paused||destroyed)return;paused=true;drag=null;const c=panelCard('PAUSED','Your ship is safe while the game is paused.');panelButton(c,'RESUME',()=>{sfx.enable();paused=false;panel.hidden=true;last=0;});panelButton(c,'Exit',close,false);}
 function close(){if(destroyed)return;destroyed=true;control.abort();if(run)save(run.score);cancelAnimationFrame(raf);sfx.close();observer?.disconnect();document.removeEventListener('visibilitychange',onVisibility);root.removeEventListener('online',onOnline);root.removeEventListener('keydown',onKey,true);root.removeEventListener('keyup',onKeyUp,true);root.removeEventListener('resize',onResize);overlay.remove();document.body.style.overflow=oldOverflow;opts.onClose?.();}
 sound.addEventListener('click',()=>{sfx.muted=!sfx.muted;sound.textContent=sfx.muted?'Sound off':'Sound on';if(!sfx.muted)sfx.enable();sound.setAttribute('aria-pressed',String(sfx.muted));});exit.addEventListener('click',close);pause.addEventListener('click',pauseGame);
 const keys=new Set();function onKey(e){if(e.target&&['INPUT','TEXTAREA'].includes(e.target.tagName))return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();return;}if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();keys.add(e.key);}}function onKeyUp(e){keys.delete(e.key);}function onVisibility(){if(document.hidden)pauseGame();last=0;}function onOnline(){if(leaderboard)void leaderboard.flush();}root.addEventListener('online',onOnline);document.addEventListener('visibilitychange',onVisibility);root.addEventListener('keydown',onKey,true);root.addEventListener('keyup',onKeyUp,true);
 function onResize(){resizePending=true;}root.addEventListener('resize',onResize);const observer=typeof ResizeObserver==='function'?new ResizeObserver(onResize):null;observer?.observe(field);
 function pos(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};}canvas.addEventListener('pointerdown',e=>{if(!run||paused||run.mode!=='play')return;e.preventDefault();drag=e.pointerId;try{canvas.setPointerCapture(drag);}catch{}const p=pos(e);run.move(p.x,p.y-22);});canvas.addEventListener('pointermove',e=>{if(e.pointerId!==drag||!run||paused||run.mode!=='play')return;e.preventDefault();const p=pos(e);run.move(p.x,p.y-22);});for(const t of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(t,e=>{if(e.pointerId===drag)drag=null;});
 function resize(){resizePending=false;const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;H=Math.max(240,r.height/r.width*W);const dpr=Math.min(root.devicePixelRatio||1,2);canvas.width=Math.max(1,Math.round(r.width*dpr));canvas.height=Math.max(1,Math.round(r.height*dpr));scale=canvas.width/W;run?.resize(H);for(const s of stars)s.y%=H;}
 function updateHUD(){if(!run)return;statNodes.score.textContent=run.score.toLocaleString();statNodes.high.textContent=high.toLocaleString();statNodes.level.textContent=run.level;statNodes.lives.textContent=run.lives;statNodes.coin.textContent=run.coins;const active=Object.keys(run.temp).filter(k=>run.temp[k]>0).map(k=>LABELS[k]+' '+Math.ceil(run.temp[k])+'s');powers.textContent='Shield '+run.player.shield+'/'+(run.up.shield-1)+(run.up.multi?' · Triple shot':'')+(active.length?' · '+active.join(' · '):'');statNodes.lives.style.color=run.lostFlash>0?(Math.floor(run.lostFlash*12)%2?'#ff304d':'#fff'):'#ff87b1';}
 function sheet(e,isBoss=false){
  const {x,y,w,h}=e,edge=isBoss?(e.superBoss?'#ffe169':'#ff82b9'):(ENEMY_COLORS[e.type]||'#63eadf');
  if(e.stage==='turn'){
   // Off-screen return is telegraphed at the location where it will re-enter.
   ctx.save();ctx.translate(x,H-12);ctx.strokeStyle=edge;ctx.shadowColor=edge;ctx.shadowBlur=10;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-10,4);ctx.lineTo(0,-8);ctx.lineTo(10,4);ctx.stroke();ctx.restore();return;
  }
  if(e.type==='hunter'&&(e.stage==='blitz'||e.stage==='return'||e.stage==='exit')){
   ctx.save();ctx.strokeStyle=edge;ctx.globalAlpha=.45;ctx.lineWidth=3;ctx.beginPath();const dir=e.stage==='blitz'?-1:1;ctx.moveTo(x,y+dir*h*.45);ctx.lineTo(x,y+dir*(h*.45+52));ctx.stroke();ctx.restore();
  }
  ctx.save();ctx.translate(x,y);ctx.rotate(isBoss?Math.sin(e.age*.8)*.035:e.type==='hunter'?(e.stage==='blitz'?0:Math.PI):Math.sin(e.age*1.5+e.phase)*e.spin);
  ctx.shadowColor=edge;ctx.shadowBlur=isBoss?14:6;ctx.fillStyle='#121a2b';ctx.fillRect(-w/2,-h/2,w,h);ctx.strokeStyle=edge;ctx.lineWidth=isBoss?2:e.type==='hunter'?2.5:1.6;ctx.strokeRect(-w/2,-h/2,w,h);ctx.shadowBlur=0;
  if(e.sprite?.img){const img=e.sprite.img,sw=w-5,sh=h-5,r=Math.min(sw/img.naturalWidth,sh/img.naturalHeight);ctx.globalAlpha=.92;ctx.drawImage(img,-img.naturalWidth*r/2,-img.naturalHeight*r/2,img.naturalWidth*r,img.naturalHeight*r);ctx.globalAlpha=1;}
  if(e.flash>0){ctx.fillStyle='#ffffff65';ctx.fillRect(-w/2,-h/2,w,h);}ctx.restore();
  if(!isBoss&&e.max>1){ctx.fillStyle='#07101c';ctx.fillRect(x-w/2,y+h/2+2,w,3);ctx.fillStyle=edge;ctx.fillRect(x-w/2,y+h/2+2,w*Math.max(0,e.hp/e.max),3);}
  if(e.warn&&!isBoss){ctx.save();ctx.strokeStyle=edge;ctx.globalAlpha=.68;ctx.lineWidth=1.2;ctx.setLineDash([4,5]);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(e.warn.angle)*97,y+Math.sin(e.warn.angle)*97);ctx.stroke();ctx.restore();}
 }
 function aimLine(x,y,a,len,color,width,alpha=1,dashed=false){
  ctx.save();ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=width;if(dashed)ctx.setLineDash([7,8]);else{ctx.shadowBlur=12;ctx.shadowColor=color;}
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(a)*len,y+Math.sin(a)*len);ctx.stroke();ctx.restore();
 }
 function bossWarning(b,w){
  const len=Math.hypot(W,H)+80,color=w.secondary?'#b596ff':'#ffbd65';
  if(w.type==='sweep'||w.type==='double'){
   for(const offset of w.offsets){aimLine(b.x,b.y,w.start+offset,len,color,1.6,.8,true);aimLine(b.x,b.y,w.end+offset,len,color,1,.48,true);}
  }else if(w.type==='curtain'){
   const lo=w.gap-w.gapWidth/2,hi=w.gap+w.gapWidth/2;
   ctx.save();ctx.fillStyle='#ffb45a12';ctx.fillRect(0,0,lo,H);ctx.fillRect(hi,0,W-hi,H);ctx.strokeStyle='#91ffd0';ctx.lineWidth=1.6;ctx.setLineDash([6,7]);ctx.beginPath();ctx.moveTo(lo,0);ctx.lineTo(lo,H);ctx.moveTo(hi,0);ctx.lineTo(hi,H);ctx.stroke();ctx.setLineDash([]);ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.fillStyle='#91ffd0';ctx.fillText('CURTAIN GAP',w.gap,50);ctx.restore();
  }else if(w.type==='mines'){
   for(const m of w.spots){ctx.save();ctx.strokeStyle='#ff96e5';ctx.setLineDash([4,4]);ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(m.x,m.y,21,0,Math.PI*2);ctx.stroke();ctx.restore();}
  }else if(w.type==='fan'||w.type==='homing'){
   aimLine(b.x,b.y,w.angle,Math.min(155,len),w.type==='homing'?'#65e9ff':color,1.8,.78,true);
   if(w.type==='homing'){ctx.save();ctx.strokeStyle='#65e9ff';ctx.setLineDash([3,3]);ctx.beginPath();ctx.arc(run.player.x,run.player.y,25,0,Math.PI*2);ctx.stroke();ctx.restore();}
  }else{
   ctx.save();ctx.strokeStyle=w.type==='vortex'?'#d591ff':color;ctx.setLineDash([4,6]);ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(b.x,b.y,Math.max(b.w,b.h)*.66,0,Math.PI*2);ctx.stroke();ctx.restore();
  }
 }
 function draw(dt){ctx.setTransform(scale,0,0,scale,0,0);ctx.fillStyle='#070b18';ctx.fillRect(0,0,W,H);for(const s of stars){if(!paused){s.y+=(15+s.z*88)*dt;if(s.y>H+5){s.y=-5;s.x=Math.random()*W;}}const a=.15+s.z*.60,sz=1.2+s.z*2.6;ctx.fillStyle='hsla('+s.h+',78%,70%,'+a+')';ctx.fillRect(s.x,s.y,sz,sz);}
 if(!run)return;const p=run.player;ctx.save();if(run.shake>0)ctx.translate(Math.sin(run.clock*190)*run.shake*14,Math.cos(run.clock*155)*run.shake*12);
 for(const e of run.enemies)sheet(e);
 if(run.boss){
  const b=run.boss;sheet(b,true);
  if(b.warn)bossWarning(b,b.warn);if(b.extraWarn)bossWarning(b,b.extraWarn);
  if(run.beam){const z=run.beam;for(const offset of z.offsets||[0]){aimLine(z.x,z.y,z.angle+offset,Math.hypot(W,H)+80,'#ff60ad',10,.82);aimLine(z.x,z.y,z.angle+offset,Math.hypot(W,H)+80,'#fff4fb',3,1);}}
  // The remaining curtain pulses retain the same gap markings during the sequence.
  for(const z of run.bursts)if(z.kind==='curtain')bossWarning(b,z.warning);
  ctx.fillStyle='#13192c';ctx.fillRect(22,9,W-44,7);ctx.fillStyle=b.superBoss?'#ffd158':'#ff71a7';ctx.fillRect(22,9,(W-44)*Math.max(0,b.hp/b.max),7);ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.fillStyle='#ffd5e7';ctx.fillText(b.name+(b.phase===2?' · ENRAGED':b.phase===1?' · PHASE 2':''),W/2,29);
 }
 for(const a of run.shots){ctx.strokeStyle=a.color;ctx.shadowColor=a.color;ctx.shadowBlur=7;ctx.lineWidth=a.damage>1?3:1.8;ctx.beginPath();ctx.moveTo(a.x,a.y+9);ctx.lineTo(a.x+a.vx*.022,a.y-7);ctx.stroke();}ctx.shadowBlur=0;
 for(const m of run.mines){ctx.save();ctx.translate(m.x,m.y);const t=clamp(m.fuse/m.initial,0,1);ctx.strokeStyle='#ff96e5';ctx.shadowColor='#ff96e5';ctx.shadowBlur=9;ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,11+8*(1-t),0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.arc(0,0,7,-Math.PI/2,-Math.PI/2+Math.PI*2*t);ctx.stroke();ctx.fillStyle='#ffe1ff';ctx.fillRect(-3,-3,6,6);ctx.restore();}
 for(const a of run.hostile){if(a.homing){ctx.save();ctx.translate(a.x,a.y);ctx.rotate(a.angle);ctx.fillStyle=a.color;ctx.shadowColor=a.color;ctx.shadowBlur=9;ctx.beginPath();ctx.moveTo(8,0);ctx.lineTo(-6,-4.5);ctx.lineTo(-3,0);ctx.lineTo(-6,4.5);ctx.closePath();ctx.fill();ctx.restore();continue;}ctx.fillStyle=a.color||'#ff6896';ctx.shadowColor=a.color||'#ff4b79';ctx.shadowBlur=8;ctx.beginPath();ctx.arc(a.x,a.y,a.r,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff0bb';ctx.fillRect(a.x-1,a.y-1,2,2);}ctx.shadowBlur=0;
 for(const a of run.items){const color=a.hunter?'hsl('+Math.floor(a.age*230%360)+',100%,70%)':COLORS[a.kind];ctx.save();ctx.translate(a.x,a.y);ctx.rotate(Math.sin(a.age*4)*.12);ctx.shadowBlur=a.hunter?15:7;ctx.shadowColor=color;ctx.strokeStyle=color;ctx.lineWidth=a.hunter?3:1.8;ctx.fillStyle='#151d30';if(a.kind==='coin'){ctx.beginPath();ctx.arc(0,0,9,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle=color;ctx.font='bold 12px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(a.value>1?'+2':'◈',0,0);}else{ctx.fillRect(-10,-10,20,20);ctx.strokeRect(-10,-10,20,20);ctx.fillStyle=color;ctx.font='bold 14px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText({shield:'S',life:'+',power:'P',multi:'M'}[a.kind],0,0);}ctx.restore();}
 for(const z of run.shockwaves){const t=clamp(z.age/z.duration,0,1),r=Math.max(1,z.radius*t);ctx.save();ctx.globalAlpha=(1-t)*.85;ctx.strokeStyle=z.color;ctx.shadowColor=z.color;ctx.shadowBlur=13;ctx.lineWidth=2.5+3*(1-t);ctx.beginPath();ctx.arc(z.x,z.y,r,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=(1-t)*.09;ctx.fillStyle=z.color;ctx.fill();ctx.restore();}
 for(const a of run.fx){ctx.globalAlpha=clamp(a.life/a.max,0,1);ctx.fillStyle=a.color;ctx.fillRect(a.x,a.y,a.size,a.size);}ctx.globalAlpha=1;for(const a of run.float){ctx.globalAlpha=clamp(a.life*2,0,1);ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.fillStyle=a.color;ctx.fillText(a.text,a.x,a.y);}ctx.globalAlpha=1;
 if(run.mode!=='over'&&run.mode!=='dying'){ctx.save();ctx.translate(p.x,p.y);if(p.inv>0&&Math.floor(p.inv*12)%2===0)ctx.globalAlpha=.4;const color=run.temp.power>0?COLORS.power:run.temp.multi>0||run.up.multi?COLORS.multi:'#6df8ff';ctx.shadowColor=color;ctx.shadowBlur=10;ctx.strokeStyle=color;ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(0,-17);ctx.lineTo(-13,13);ctx.lineTo(0,7);ctx.lineTo(13,13);ctx.closePath();ctx.stroke();ctx.strokeStyle='#c38dff';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(-6,12);ctx.lineTo(0,21+Math.sin(run.clock*30)*3);ctx.lineTo(6,12);ctx.stroke();ctx.shadowBlur=0;ctx.globalAlpha=1;if(run.temp.shield>0||p.shield>0){ctx.strokeStyle=run.shieldFlash>0?'#e1ffff':'#6de5ff';ctx.shadowBlur=run.shieldFlash?15:6;ctx.shadowColor='#52d9ff';ctx.lineWidth=run.temp.shield>0?2.8:1.7;ctx.beginPath();ctx.arc(0,1,23+Math.sin(run.clock*4)+(run.shieldFlash>0?(1-run.shieldFlash/.4)*7:0),0,Math.PI*2);ctx.stroke();if(p.shield>0){ctx.lineWidth=2.5;for(let i=0;i<p.shield;i++){ctx.beginPath();ctx.arc(0,1,27,Math.PI*1.1+i*.55,Math.PI*1.1+i*.55+.40);ctx.stroke();}}}ctx.restore();}ctx.restore();if(run.lostFlash>.78){ctx.globalAlpha=Math.min(.28,(run.lostFlash-.78)*1.4);ctx.fillStyle='#fff0f5';ctx.fillRect(0,0,W,H);ctx.globalAlpha=1;}}
 let hudAt=0;function frame(now){if(destroyed)return;if(resizePending)resize();const dt=last?Math.min(.045,(now-last)/1000):0;last=now;if(run&&['play','dying'].includes(run.mode)&&!paused&&!document.hidden){let dx=0,dy=0;if(keys.has('ArrowLeft')||keys.has('a'))dx--;if(keys.has('ArrowRight')||keys.has('d'))dx++;if(keys.has('ArrowUp')||keys.has('w'))dy--;if(keys.has('ArrowDown')||keys.has('s'))dy++;if(dx||dy)run.move(run.player.tx+dx*220*dt,run.player.ty+dy*220*dt);run.step(dt);}if(now>hudAt){hudAt=now+100;updateHUD();}if(now>noticeUntil)message.textContent='';draw(document.hidden?0:dt);raf=requestAnimationFrame(frame);}
 showLoading();raf=requestAnimationFrame(frame);Promise.resolve().then(()=>opts.loadThumbnails?.({signal,add:addThumbnail,progress:text=>{if(loadText&&!destroyed)loadText.textContent=text;},samplePages})).then(()=>Promise.all(pending)).then(()=>{if(!destroyed){if(spriteList.some(a=>a.kind==='inline')&&spriteList.some(a=>a.kind==='planner'))showIntro();else showError();}}).catch(()=>{if(!destroyed)showError();});return{close,pause:pauseGame};
}
const Api={TapGate,Economy,Run,samplePages,launch,MAX_RANK,HP_CAP,DEATH_TIME,RESPAWN_INV,SHOCK_RADIUS,SHOCK_TIME};if(typeof module==='object'&&module.exports)module.exports=Api;else root.PogWars=Api;
})(typeof globalThis!=='undefined'?globalThis:this);
