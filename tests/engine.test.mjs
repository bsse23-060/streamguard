import test from 'node:test';import assert from 'node:assert/strict';import {rng,median,robustScore,Monitor,generate,evaluate} from '../src/engine.mjs';
test('median handles odd, even, empty, does not mutate',()=>{let a=[3,1,2];assert.equal(median(a),2);assert.deepEqual(a,[3,1,2]);assert.equal(median([7,3]),5);assert.equal(median([]),null)});
test('MAD floor prevents division by zero',()=>assert.deepEqual(robustScore(12,[10,10,10],.5),{center:10,scale:.5,z:4}));
test('seed replay deterministic',()=>{assert.deepEqual(generate({steps:10}),generate({steps:10}));assert.notDeepEqual(generate({seed:33,steps:10}),generate({steps:10}))});
test('warmup and prior-data-only scoring',()=>{const m=new Monitor({minSamples:3});for(let t=0;t<3;t++)assert.equal(m.ingest({device:'A',t,value:10}).ready,false);const x=m.ingest({device:'A',t:3,value:20});assert.equal(x.center,10);assert.equal(x.anomaly,true);assert.deepEqual(m.state('A').history,[10,10,10])});
test('hysteresis raises once, clears after consecutive healthy samples',()=>{const m=new Monitor({minSamples:3});[10,10,10,20,20,20,10,10,10].forEach((value,t)=>m.ingest({device:'A',t,value}));assert.deepEqual(m.alerts.map(x=>x.kind),['alarm','clear']);assert.equal(m.state('A').active,false)});
test('late and duplicate events are rejected, no baseline mutation',()=>{const m=new Monitor();m.ingest({device:'A',t:5,value:9});assert.equal(m.ingest({device:'A',t:5,value:999}).status,'late');assert.equal(m.ingest({device:'A',t:4,value:999}).status,'late');assert.deepEqual(m.state('A').history,[9]);assert.equal(m.stats.late,2)});
test('missing episode deduplicated and restored',()=>{const m=new Monitor();m.register(['A']);m.ingest({device:'A',t:0,value:9});for(let t=0;t<10;t++)m.tick(t);m.ingest({device:'A',t:10,value:9});assert.deepEqual(m.alerts.map(x=>x.kind),['missing','restored']);assert.equal(m.stats.missing,1)});
test('unusable events rejected',()=>{const m=new Monitor();assert.equal(m.ingest({device:'A',t:1,value:Infinity}).status,'invalid');assert.equal(m.ingest(null).status,'invalid')});
test('evaluation counts partition scored samples and preserves separate transport counts',()=>{const r=evaluate();assert.equal(Object.values(r.confusion).reduce((a,b)=>a+b),r.scored);assert.equal(r.positives,r.confusion.tp+r.confusion.fn);assert.equal(r.accepted,r.scored+r.warmup);assert.equal(r.late,2);assert.equal(r.missingEpisodes,1);assert.equal(r.alarmEpisodes,2)});
test('independent device baselines',()=>{const m=new Monitor({minSamples:2});m.ingest({device:'a',t:0,value:10});m.ingest({device:'b',t:0,value:100});m.ingest({device:'a',t:1,value:10});m.ingest({device:'b',t:1,value:100});assert.equal(m.ingest({device:'a',t:2,value:10}).anomaly,false);assert.equal(m.ingest({device:'b',t:2,value:100}).center,100)});

test('missing timestamp breaks raise streak while preserving open alarm',()=>{const m=new Monitor({minSamples:3});for(let t=0;t<3;t++)m.ingest({device:'A',t,value:10});m.ingest({device:'A',t:3,value:20});m.ingest({device:'A',t:5,value:20});assert.equal(m.state('A').active,false);m.ingest({device:'A',t:6,value:20});assert.equal(m.state('A').active,true);m.ingest({device:'A',t:7,value:10});m.ingest({device:'A',t:8,value:10});m.ingest({device:'A',t:10,value:10});assert.equal(m.state('A').active,true);m.ingest({device:'A',t:11,value:10});m.ingest({device:'A',t:12,value:10});assert.equal(m.state('A').active,false)});

test('delayed fresh arrivals clear timeout without immediately creating another missing episode',()=>{
 const m=new Monitor({minSamples:2});m.register(['A']);m.ingest({device:'A',t:0,value:10},0);m.tick(0);
 m.tick(4);assert.equal(m.state('A').missing,true);
 m.ingest({device:'A',t:1,value:10},5);m.tick(5);
 assert.equal(m.state('A').missing,false);assert.deepEqual(m.alerts.map(a=>a.kind),['missing','restored']);
 assert.equal(m.state('A').last,1);assert.equal(m.state('A').lastArrival,5);
 m.tick(9);assert.deepEqual(m.alerts.map(a=>a.kind),['missing','restored','missing']);
});
test('future, invalid, backwards-arriving packets cannot change baseline or timing',()=>{
 const m=new Monitor();m.ingest({device:'A',t:0,value:10},1);m.tick(1);
 for(const [event,arrival] of [[{device:'A',t:3,value:11},2],[{device:'A',t:1,value:1e308},2],[{device:'A',t:1,value:11},0],[{device:'',t:1,value:11},2]])assert.equal(m.ingest(event,arrival).status,'invalid');
 assert.deepEqual(m.state('A').history,[10]);assert.equal(m.stats.invalid,4);
});
test('reject incoherent detector configs and prevent accidental mutation',()=>{
 for(const config of [{window:0},{minSamples:37},{threshold:1},{raiseCount:0},{missingAfter:1.5},{clearThreshold:NaN},{badKey:2},null])assert.throws(()=>new Monitor(config));
 const m=new Monitor();assert.throws(()=>{m.config.threshold=99});assert.equal(m.config.threshold,4);
});

test('engine outcomes and replay points cannot be overridden by caller metadata',()=>{
 const m=new Monitor();
 const result=m.ingest({device:'A',t:0,value:10,status:'late',arrival:999,ready:true,unexpected:{private:true},manual:true,label:false},0);
 assert.equal(result.status,'accepted');assert.equal(result.arrival,0);assert.equal(result.ready,false);
 assert.equal(result.manual,true);assert.equal(result.label,false);assert.equal(m.stats.accepted,1);
 assert.equal(Object.hasOwn(m.state('A').points[0],'unexpected'),false);
 assert.equal(Object.hasOwn(m.state('A').points[0],'status'),false);
});
test('newly registered devices receive their own timeout window',()=>{
 const m=new Monitor();assert.throws(()=>m.tick(-1));m.tick(50);m.register(['A']);m.tick(53);
 assert.equal(m.state('A').missing,false);assert.equal(m.state('A').lastArrival,-1);
 m.tick(54);assert.equal(m.state('A').missing,true);assert.equal(m.alerts[0].detail,'No fresh packet for 4 ticks');
 m.ingest({device:'A',t:54,value:10},54);assert.equal(m.state('A').missing,false);
});
