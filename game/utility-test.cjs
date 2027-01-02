const assert=require('node:assert/strict'),U=require('./utility-core.js');
const h={code:'DBVN',dbkey:'123',month:'Jan 2027',segment:'3 of 3',page:3,crop:[0,0,100,100],pog:'DOG FOOD'};
const groups=U.catalog([ {...h,kind:'inline'}, {...h,kind:'inline'}, {...h,kind:'planner'}, {...h,kind:'nextplanner'}, {...h,dbkey:'124',kind:'inline'} ]);
assert.equal(groups.length,4);assert.equal(U.monthly(groups,'2027-01').length,2);assert.equal(groups[0].pages.length,1);
assert.deepEqual(U.monthChoices(new Date(2026,11,31)),['2026-12','2027-01']);
assert.equal(U.status({status:'not_started',due_date:'2026-12-31'},'2027-01-01'),'overdue');
assert.equal(U.status({status:'completed',due_date:'2026-12-31'},'2027-01-01'),'completed');
assert.deepEqual(U.mergeBounds([[0,0,4,4],[4,0,8,4],[12,0,16,4]]),[[0,0,8,4],[12,0,16,4]]);
console.log('Utility catalogue, month rollover, status and disconnected map geometry: PASS');
