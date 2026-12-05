const test=require('node:test');
const assert=require('node:assert/strict');
const {ProjectAutosaveQueue}=require('../src/project-autosave-queue.js');

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('debounce bewaart alleen de nieuwste snelle editortransactie',async()=>{
  const writes=[];const queue=new ProjectAutosaveQueue({delay:12});
  queue.schedule(async()=>writes.push('move-1'));
  queue.schedule(async()=>writes.push('move-2'));
  queue.schedule(async()=>writes.push('resize-final'));
  await wait(25);await queue.flush();
  assert.deepEqual(writes,['resize-final']);
});

test('writes zijn serialized en commit vervangt pending autosave met nieuwste snapshot',async()=>{
  const events=[];let concurrent=0,maxConcurrent=0;
  const queue=new ProjectAutosaveQueue({delay:50});
  const task=name=>async()=>{concurrent++;maxConcurrent=Math.max(maxConcurrent,concurrent);events.push(`start:${name}`);await wait(8);events.push(`end:${name}`);concurrent--;return name;};
  const first=queue.commit(task('first'));
  queue.schedule(task('stale'));
  const second=queue.commit(task('latest'));
  assert.equal(await first,'first');assert.equal(await second,'latest');await queue.flush();
  assert.equal(maxConcurrent,1);assert.deepEqual(events,['start:first','end:first','start:latest','end:latest']);
});

test('flush schrijft pending autosave vóór sluiten',async()=>{
  const writes=[];const queue=new ProjectAutosaveQueue({delay:1000});queue.schedule(async()=>writes.push('pending'));await queue.close();assert.deepEqual(writes,['pending']);assert.equal(queue.schedule(async()=>{}),false);
});

test('een mislukte autosave beschadigt de queue niet en de nieuwste retry kan daarna slagen',async()=>{
  const events=[];const queue=new ProjectAutosaveQueue({delay:1000});
  await assert.rejects(queue.commit(async()=>{events.push('failed');throw new Error('ENOSPC');}),/ENOSPC/);
  assert.equal(await queue.commit(async()=>{events.push('recovered');return 'saved';}),'saved');
  await queue.flush();
  assert.deepEqual(events,['failed','recovered']);
});
