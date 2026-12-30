const assert=require('node:assert/strict'),path=require('node:path');
const {TapGate,Economy,Run,samplePages}=require(process.argv[2]?path.resolve(process.argv[2]):'./pog-wars.js');
function random(seed){return()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};}
const tap=new TapGate();for(let i=0;i<4;i++)assert.equal(tap.tap(i*300),false);assert.equal(tap.tap(1200),true);assert.equal(tap.tap(1400),false);tap.reset();for(let i=0;i<4;i++)assert.equal(tap.tap(i*900),false);assert.equal(tap.tap(3600),false);
assert.deepEqual(samplePages([0,0,1,1,2],6,random(1)),[0,1,2]);let sample=samplePages(Array.from({length:1500},(_,i)=>i),6,random(2));assert.equal(sample.length,6);assert.equal(new Set(sample).size,6);assert.ok(sample.every(n=>n>=0&&n<1500));
for(const level of [1,5,12,40])for(let balance=0;balance<60;balance++)assert.ok(balance+Economy.bossReward(balance,level,random(balance+1))>=Economy.cost(level));
// Model imperfect coin collection, verifying both two- and three-upgrade shops are possible.
let two=0,three=0,one=0;const rng=random(2026);for(let i=0;i<15000;i++){let c=0;for(let j=0;j<Economy.waveSize(1);j++){const d=Economy.coinDrop(rng,1);if(rng()<.8)c+=d;}c+=Economy.bossReward(c,1,rng);const q=Math.floor(c/Economy.cost(1));if(q===1)one++;if(q===2)two++;if(q>=3)three++;}
assert.ok(one>100&&two>1000&&three>100&&three<5000,JSON.stringify({one,two,three}));
let saved=0,events=[];const run=new Run({height:620,rng:random(73),onScore:v=>saved=v,onEvent:(t,d)=>events.push(t)});
assert.equal(run.lives,3);assert.equal(run.player.shield,1);run.move(-900,900);assert.equal(run.player.tx,16);assert.equal(run.player.ty,600);run.temp.multi=8;run.temp.power=8;run.fireLaser();assert.equal(run.shots.length,3);assert.equal(run.shots[0].damage,3);run.collect({x:180,y:300,kind:'life'});assert.equal(run.lives,4);run.collect({x:180,y:300,kind:'shield'});assert.equal(run.temp.shield,7);
run.player.inv=0;run.hurt();assert.equal(run.lives,4);run.temp.shield=0;run.player.inv=0;run.hurt();assert.equal(run.player.shield,0);run.player.inv=0;run.hurt();assert.equal(run.lives,3);
run.spawn();const e=run.enemies.pop();run.kill(e);assert.ok(run.score>0);assert.equal(saved,run.score);
run.spawnBoss();const hp=run.boss.hp;assert.ok(hp>10);run.coins=0;run.defeatBoss();assert.equal(run.mode,'shop');assert.ok(run.coins>=Economy.cost(1));const cost=Economy.cost(1),coins=run.coins;assert.equal(run.buy('shield'),true);assert.equal(run.up.shield,2);assert.equal(run.coins,coins-cost);assert.equal(run.buy('not-an-upgrade'),false);assert.equal(run.next(),true);assert.equal(run.level,2);assert.equal(run.player.shield,2);assert.equal(run.mode,'play');run.temp.multi=.01;run.step(.04);assert.equal(run.temp.multi,0);run.spawnBoss();assert.ok(run.boss.hp>hp);assert.ok(events.includes('boss')&&events.includes('shop'));
// Real update loop: all enemies spawn and move; boss spawns after the wave, fires, and a laser can end the level.
const r=new Run({height:620,rng:random(99)});for(let i=0;i<5000&&r.boss===null&&r.mode==='play';i++){r.move(16,600);r.step(.045);if(r.enemies.length){for(const enemy of r.enemies)enemy.y=r.H+enemy.h+2;}}
assert.ok(r.boss,'boss must appear after the wave');for(let i=0;i<100;i++){r.step(.035);if(r.hostile.length)break;}assert.ok(r.hostile.length>0,'boss fires back');r.boss.hp=1;r.shots.push({x:r.boss.x,y:r.boss.y+5,vx:0,vy:-100,damage:1,r:4,color:'#fff'});r.step(.01);assert.equal(r.mode,'shop');
console.log('POG WARS tests passed', {one,two,three});
