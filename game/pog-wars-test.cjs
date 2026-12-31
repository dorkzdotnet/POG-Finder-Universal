const assert=require('node:assert/strict'),path=require('node:path');
const {TapGate,Economy:E,Run,samplePages,MAX_RANK,HP_CAP}=require(process.argv[2]?path.resolve(process.argv[2]):'./pog-wars.js');
function random(seed){return()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};}
const tap=new TapGate();for(let i=0;i<4;i++)assert.equal(tap.tap(i*300),false);assert.equal(tap.tap(1200),true);assert.equal(tap.tap(1400),false);tap.reset();for(let i=0;i<4;i++)assert.equal(tap.tap(i*900),false);assert.equal(tap.tap(3600),false);
assert.deepEqual(samplePages([0,0,1,1,2],6,random(1)),[0,1,2]);const sample=samplePages(Array.from({length:1500},(_,i)=>i),6,random(2));assert.equal(new Set(sample).size,6);
assert.equal(E.fireInterval(1),.5);assert.equal(MAX_RANK.rate,8);assert.equal(MAX_RANK.power,10);assert.equal(E.fireInterval(MAX_RANK.rate),.5/2.75);assert.equal(E.fireInterval(99),E.fireInterval(8));assert.equal(E.damage(99),E.damage(10));assert.equal(HP_CAP,5);assert.equal(MAX_RANK.shield,4);assert.equal(E.cost(1),10);assert.ok(E.cost(9)>E.cost(4)&&E.cost(4)>E.cost(1));
assert.ok(E.waveSize(1)>=22&&E.waveSize(10)>=40);assert.ok(E.waveSize(10)*E.interval(10)>30);
// Boss rewards no longer depend on available coins or upgrade rank.
for(const level of [1,5,12,40])for(let balance=0;balance<60;balance++){const up={shield:4,power:10,rate:8};assert.equal(E.bossReward(balance,level,random(balance+1),up),E.bossReward(0,level,random(balance+1),{shield:1,power:1,rate:1}));}
assert.ok(E.bossReward(0,20,()=>0,{shield:3,power:9,rate:7})<E.cost(7));
let zero=0,one=0,two=0,three=0;const rng=random(2026);for(let i=0;i<15000;i++){let c=0;for(let j=0;j<E.waveSize(1);j++){const d=E.coinDrop(rng,1,'scout');if(rng()<.8)c+=d;}c+=E.bossReward(c,1,rng);const q=Math.floor(c/E.cost(1));if(q===0)zero++;if(q===1)one++;if(q===2)two++;if(q>=3)three++;}
assert.ok(zero>0&&one>7500&&two>1000&&three>0&&three<500,JSON.stringify({zero,one,two,three}));
for(let l=1;l<50;l++){assert.ok(E.enemyHP(l+1,'scout')>E.enemyHP(l,'scout'));assert.ok(E.bossHP(l)>0);assert.ok(E.enemyHP(l,'tank')>E.enemyHP(l,'scout'));}
assert.equal(E.enemyHP(10,'hunter'),35);assert.equal(E.enemyHP(20,'hunter'),93);assert.ok(E.enemyHP(30,'hunter')>E.enemyHP(20,'hunter'));
assert.equal(E.bossHP(10),Math.ceil((28+110+270)*1.35));assert.ok(E.bossHP(20)>=2778);
let saved=0,events=[];const run=new Run({height:620,rng:random(73),onScore:v=>saved=v,onEvent:(t,d)=>events.push(t)});
assert.equal(run.lives,3);assert.equal(run.player.shield,0);run.move(-900,900);assert.equal(run.player.tx,16);assert.equal(run.player.ty,600);
run.temp.multi=6;run.temp.power=8;run.fireLaser();assert.equal(run.shots.length,3);assert.equal(run.shots[0].damage,E.damage(1,true)*.65);
for(let i=0;i<10;i++)run.collect({x:180,y:300,kind:'life'});assert.equal(run.lives,5);run.collect({x:180,y:300,kind:'shield'});assert.equal(run.temp.shield,4);run.collect({x:180,y:300,kind:'multi'});assert.equal(run.temp.multi,6);
run.player.inv=0;assert.equal(run.hurt(),false);assert.equal(run.lives,5);
run.temp.shield=0;run.player.inv=0;run.combo=4;run.hurt();assert.equal(run.lives,4);assert.equal(run.combo,0);assert.equal(run.mode,'dying');
for(let i=0;i<25;i++)run.step(.05);assert.equal(run.mode,'play');assert.ok(run.player.inv>1.7);
run.spawn();const e=run.enemies.pop();run.kill(e);assert.ok(run.score>0);assert.equal(saved,run.score);
run.spawnBoss();const hp=run.boss.hp;run.coins=100;run.defeatBoss();assert.equal(run.mode,'shop');const cost=E.cost(1,'shield'),coins=run.coins;assert.equal(run.buy('shield'),true);assert.equal(run.up.shield,2);assert.equal(run.coins,coins-cost);assert.equal(run.buy('shield'),false,'once per stat per shop');assert.ok(run.buy('power'));assert.ok(run.buy('rate'));assert.equal(run.buy('not-an-upgrade'),false);
assert.equal(run.next(),true);assert.equal(run.level,2);assert.equal(run.player.shield,1,'full shield replenishes');assert.equal(run.mode,'play');run.temp.multi=.01;run.step(.04);assert.equal(run.temp.multi,0);run.spawnBoss();assert.ok(run.boss.hp>hp);assert.ok(events.includes('boss')&&events.includes('shop'));
const gate=new Run({rng:random(99)});gate.level=9;gate.startWave();for(let i=0;i<gate.waveTotal;i++)assert.notEqual(gate.typeFor(i),'hunter');gate.level=10;gate.startWave();const idx=Math.floor(gate.waveTotal*.52);assert.equal(gate.typeFor(idx),'hunter');const hunter=gate.spawn(idx);assert.equal(hunter.stage,'blitz');assert.ok(hunter.speed>350);
for(let i=0;i<1000&&hunter.stage==='blitz';i++)gate.updateHunter(hunter,.025);assert.equal(hunter.stage,'turn');assert.ok(hunter.y>gate.H);const lane=hunter.x;assert.ok(Math.abs(lane-gate.player.x)>=55,'turn must be offset from the ship');for(let i=0;i<30;i++)gate.updateHunter(hunter,.025);assert.equal(hunter.stage,'return');const before=hunter.y;gate.player.x=lane>180?30:330;const distance=Math.abs(hunter.x-gate.player.x);for(let i=0;i<12;i++)gate.updateHunter(hunter,.025);assert.ok(hunter.y<before&&Math.abs(hunter.x-gate.player.x)<distance);for(let i=0;i<500&&hunter.stage!=='exit';i++)gate.updateHunter(hunter,.025);assert.equal(hunter.stage,'exit','hunter cannot hold a wave forever');assert.equal(hunter.max,35);
const shooter=gate.spawn(0,'gunner');shooter.y=120;shooter.shotIn=0;gate.enemyFire(shooter,.01);assert.ok(shooter.warn,'gunner telegraphs');assert.equal(gate.hostile.length,0);gate.enemyFire(shooter,.5);assert.ok(gate.hostile.length>0,'ordinary enemy actually shoots');
gate.spawnBoss();assert.equal(gate.boss.superBoss,true);gate.boss.hp=gate.boss.max*.20;gate.boss.y=100;gate.boss.attack=3;gate.boss.next=.001;gate.updateBoss(.03);assert.equal(gate.boss.phase,2);assert.equal(gate.boss.warn.type,'sweep');gate.updateBoss(.90);assert.ok(gate.beam,'telegraphed sweep actually fires');gate.boss.hp=1;gate.shots.push({x:gate.boss.x,y:gate.boss.y+5,vx:0,vy:-100,damage:1,r:4,color:'#fff'});gate.enemies=[];gate.step(.01);assert.equal(gate.mode,'shop');
// Real wave schedule, boss spawn and ordinary boss projectiles (allow enemies to pass without collision).
const r=new Run({height:620,rng:random(99)});for(let i=0;i<5000&&r.boss===null&&r.mode==='play';i++){r.move(16,600);r.step(.045);for(const enemy of r.enemies)enemy.y=r.H+enemy.h+2;}
assert.ok(r.boss);for(let i=0;i<150;i++){r.step(.035);if(r.hostile.length)break;}assert.ok(r.hostile.length>0,'boss fires back');
// Preview economy and damage breakpoints.
assert.deepEqual([1,2,3].map(n=>E.cost(n,'shield')),[16,36,81]);
assert.equal(E.damage(1),1);assert.ok(E.damage(2)>2.25&&E.damage(2)<2.4);
assert.equal(Math.ceil(7/E.damage(2)),3,'level-7 scout dies in 3 upgraded hits rather than 4');
const staged=new Run({rng:random(5)});staged.level=9;staged.spawnBoss();staged.defeatBoss();staged.coins=400;
assert.equal(staged.canBuy('multi'),false);staged.next();staged.spawnBoss();staged.defeatBoss();
assert.ok(staged.canBuy('multi'));const beforeMulti=staged.coins;assert.equal(staged.buy('multi'),true);assert.equal(staged.coins,beforeMulti-40);assert.equal(staged.canBuy('multi'),false);
staged.next();staged.shots=[];staged.temp.multi=0;staged.fireLaser();assert.equal(staged.shots.length,3);assert.ok(staged.shots.every(s=>s.damage===E.damage(staged.up.power)));
staged.shots=[];staged.temp.multi=6;staged.fireLaser();assert.equal(staged.shots.length,5);assert.ok(staged.shots.every(s=>s.damage===E.damage(staged.up.power)));
const capped=new Run();capped.mode='shop';capped.coins=10000;capped.up.power=9;capped.up.rate=7;
assert.ok(capped.buy('power')&&capped.buy('rate'));assert.equal(capped.up.power,10);assert.equal(capped.up.rate,8);capped.purchased.clear();assert.equal(capped.canBuy('power'),false);assert.equal(capped.canBuy('rate'),false);
capped.up.shield=4;assert.equal(capped.canBuy('shield'),false);
const saving=new Run();saving.mode='shop';saving.coins=3;saving.up.power=3;assert.equal(saving.canBuy('power'),false);saving.next();assert.equal(saving.coins,3,'unspent coins carry over');
assert.equal(new Run().up.multi,0);
for(const shield of [1,2,3,4]){
 const r=new Run({rng:random(400+shield)});r.up.shield=shield;r.startWave();assert.equal(r.player.shield,shield-1);
 for(let i=1;i<=shield;i++){r.player.inv=0;r.hurt();assert.equal(r.lives,i===shield?2:3);if(i<shield){assert.equal(r.mode,'play');assert.equal(r.hurt(),false,'impact invulnerability');}}
 for(let i=0;i<20;i++)r.step(.05);assert.equal(r.mode,'play');assert.equal(r.player.shield,shield-1);assert.ok(r.player.inv>=1.99);
 r.player.shield=0;r.startWave();assert.equal(r.player.shield,shield-1);
}
const dead=new Run({rng:random(10)});dead.level=10;dead.startWave();const visible=dead.spawn(0,'hunter');visible.y=100;const outside=dead.spawn(3,'scout');dead.spawnBoss();dead.boss.y=100;const bhp=dead.boss.hp;dead.hostile.push({x:10,y:10});dead.shots.push({x:5,y:5});
const points=dead.score,coins0=dead.coins,spawns=dead.spawnLeft;dead.player.inv=0;dead.hurt();
assert.equal(dead.lives,2);assert.equal(dead.mode,'dying');assert.deepEqual(dead.enemies,[outside]);assert.equal(dead.items.length,0);assert.equal(dead.score,points);assert.equal(dead.coins,coins0);assert.equal(dead.boss.hp,bhp);assert.equal(dead.hostile.length,0);assert.equal(dead.shots.length,0);assert.ok(dead.shockwaves.every(z=>z.damage===0));assert.equal(dead.hurt(),false);
for(let i=0;i<10;i++)dead.step(.05);assert.equal(dead.spawnLeft,spawns);assert.equal(dead.boss.hp,bhp);assert.equal(dead.mode,'dying');for(let i=0;i<10;i++)dead.step(.05);assert.equal(dead.mode,'play');assert.equal(dead.enemies.length,1);
dead.lives=1;dead.player.inv=0;dead.hurt();assert.equal(dead.mode,'dying');for(let i=0;i<20;i++)dead.step(.05);assert.equal(dead.mode,'over');
const blast=new Run({rng:random(33)});blast.up.power=3;const source=blast.spawn(0,'scout'),near=blast.spawn(1,'scout'),chain=blast.spawn(2,'scout'),far=blast.spawn(3,'tank');
for(const [e,x] of [[source,80],[near,140],[chain,210],[far,330]]){e.x=x;e.y=150;e.hp=1;}far.hp=100;blast.enemies.splice(blast.enemies.indexOf(source),1);blast.kill(source);
assert.equal(blast.shockwaves[0].damage,E.damage(3));const originalPoints=blast.score;
for(let i=0;i<20;i++)blast.updateShockwaves(.05);
assert.deepEqual(blast.enemies,[far]);assert.equal(far.hp,100);assert.ok(blast.score>originalPoints,'chain reaction rewards kills');
const oneHit=blast.spawn(0,'tank');oneHit.x=100;oneHit.y=100;oneHit.hp=50;blast.spawnBoss();blast.boss.x=130;blast.boss.y=100;blast.boss.hp=100;blast.shock(100,100,'#fff',2);
for(let i=0;i<10;i++)blast.updateShockwaves(.05);assert.equal(oneHit.hp,48);assert.equal(blast.boss.hp,98);
const hunterReward=new Run({rng:random(8)});hunterReward.level=10;hunterReward.startWave();for(let i=0;i<100;i++){hunterReward.items=[];const h=hunterReward.spawn(0,'hunter');h.y=400;hunterReward.enemies.pop();hunterReward.kill(h);assert.equal(hunterReward.items.filter(a=>a.kind==='life'&&a.hunter).length,1);}
const pick=hunterReward.items.find(a=>a.kind==='life');hunterReward.collect(pick);assert.equal(hunterReward.lives,4);
assert.ok(hunterReward.shockwaves.length<=100);
// Each pattern does real work, not just a warning label; warnings and gap geometry
// are tested separately from actual damage and the original boss schedule.
const attacks=new Run({rng:random(511)});attacks.level=20;attacks.startWave();attacks.spawnLeft=0;attacks.spawnBoss();attacks.boss.x=180;attacks.boss.y=100;attacks.boss.phase=2;
const clear=()=>{attacks.hostile=[];attacks.mines=[];attacks.bursts=[];attacks.beam=null;};
const expected=['curtain','homing','double','mines','vortex','sweep','fan','spiral'];
for(let i=0;i<8;i++){attacks.boss.attack=i;assert.equal(attacks.bossPattern(),expected[i]);}
let w=attacks.makeWarning('curtain');assert.ok(w.time>=.9&&w.gapWidth>=74);assert.ok(w.gap-w.gapWidth/2>=8&&w.gap+w.gapWidth/2<=352);attacks.launchBossAttack(w);
assert.ok(attacks.hostile.length>=14);assert.ok(attacks.hostile.every(b=>Math.abs(b.x-w.gap)>w.gapWidth/2));assert.equal(attacks.bursts[0].remaining,2);const initial=attacks.hostile.length;attacks.updateBossHazards(.30);assert.ok(attacks.hostile.length>initial);clear();
attacks.launchBossAttack(attacks.makeWarning('homing'));assert.equal(attacks.hostile.filter(b=>b.homing).length,4);const missile=attacks.hostile[0];attacks.player.x=320;attacks.player.y=500;const angle=missile.angle;assert.ok(attacks.updateHostile(missile,.1));assert.notEqual(missile.angle,angle);missile.age=5.2;assert.equal(attacks.updateHostile(missile,.1),false);clear();
w=attacks.makeWarning('double');assert.equal(w.offsets.length,2);attacks.launchBossAttack(w);assert.equal(attacks.beam.offsets.length,2);attacks.player.inv=100;attacks.updateBossHazards(1);assert.equal(attacks.beam,null);clear();
w=attacks.makeWarning('mines');assert.equal(w.spots.length,4);attacks.launchBossAttack(w);assert.equal(attacks.mines.length,4);assert.equal(attacks.hostile.length,0);attacks.updateBossHazards(1);assert.equal(attacks.hostile.length,0);attacks.updateBossHazards(.4);assert.equal(attacks.mines.length,0);assert.equal(attacks.hostile.length,40);clear();
attacks.launchBossAttack(attacks.makeWarning('vortex'));assert.equal(attacks.hostile.length,9);assert.equal(attacks.bursts[0].remaining,4);for(let i=0;i<4;i++)attacks.updateBossHazards(.23);assert.equal(attacks.hostile.length,45);assert.equal(attacks.bursts.length,0);clear();
// Combined pattern scheduling: separate warning and delayed release, no secondary
// before level 15; enraged level 20 always schedules a complementary attack.
for(const lv of [10,14,15,20]){const r=new Run({rng:random(lv)});r.level=lv;r.spawnBoss();r.boss.y=100;r.boss.hp=r.boss.max*.2;r.boss.attack=1;r.boss.next=0;r.updateBoss(.01);assert.ok(r.boss.warn);assert.equal(!!r.boss.extraWarn,lv>=15);if(r.boss.extraWarn)assert.ok(r.boss.extraWarn.time>=r.boss.warn.time+.27);}
attacks.boss.hp=attacks.boss.max*.2;attacks.boss.attack=0;attacks.boss.next=0;attacks.updateBoss(.01);assert.ok(attacks.boss.extraWarn);assert.equal(attacks.boss.warn.type,'curtain');
attacks.launchBossAttack(attacks.makeWarning('mines'));attacks.launchBossAttack(attacks.makeWarning('vortex'));attacks.launchBossAttack(attacks.makeWarning('double'));
attacks.player.inv=0;attacks.player.shield=0;attacks.hurt();assert.equal(attacks.mines.length,0);assert.equal(attacks.bursts.length,0);assert.equal(attacks.beam,null);assert.equal(attacks.boss.extraWarn,null);assert.equal(attacks.hostile.length,0);
// Hundreds of real scheduler frames, variety, bounded arrays, and no NaNs at high levels.
for(const lv of [5,10,15,20,30]){const r=new Run({rng:random(lv),height:620});r.level=lv;r.startWave();r.spawnLeft=0;r.spawnBoss();r.boss.hp=r.boss.max*.20;r.player.inv=999;r.fire=999;const seen=new Set();for(let i=0;i<3600;i++){r.move(180+145*Math.sin(i*.03),500+70*Math.cos(i*.02));r.step(1/60);if(r.boss.warn)seen.add(r.boss.warn.type);assert.ok(r.hostile.length<=175&&r.mines.length<=8&&r.bursts.length<=8);assert.ok(r.hostile.every(a=>Number.isFinite(a.x)&&Number.isFinite(a.y)));}assert.ok(seen.size>= (lv>=15?7:lv>=10?6:4),JSON.stringify({lv,seen:[...seen]}));}
console.log('POG WARS rebalance tests passed', {zero,one,two,three,level10HunterHP:E.enemyHP(10,'hunter'),level10MaxVolley:E.volleyDamage(10,true,true),level20BossHP:E.bossHP(20)});
