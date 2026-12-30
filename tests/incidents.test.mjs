import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeTrace} from '../src/replay.mjs';
import {weatherExample} from '../src/weather-example.mjs';

const point=(device,t,value,arrival=t)=>({device,t,arrival,value});
test('overlapping temperature and transport intervals use arrival ticks independently',()=>{
 const baseline=Array.from({length:12},(_,t)=>point('A',t,20));
 const data=[...baseline,point('A',12,30,13),point('A',13,31,14),point('A',11,30,15),
   point('B',19,22),point('A',20,21,21)];
 const report=analyzeTrace(data);
 assert.deepEqual(report.incidents,[
   {device:'A',type:'temperature',openedAt:14,closedAt:null,elapsedTicks:7},
   {device:'A',type:'transport',openedAt:18,closedAt:21,elapsedTicks:3}]);
 assert.equal(report.stats.late,1);
});
test('resolved episodes earlier than the rolling points buffer are still in the handoff',()=>{
 const data=Array.from({length:245},(_,t)=>point('D',t,t===12||t===13?30:20));
 const report=analyzeTrace(data);
 assert.ok(report.devices[0].retainedPoints[0].t>16);
 assert.deepEqual(report.incidents,[{device:'D',type:'temperature',openedAt:13,closedAt:16,elapsedTicks:3}]);
});
test('incident opened on final tick is observed but has zero elapsed time',()=>{
 const report=analyzeTrace([point('A',0,20),point('B',4,20)]);
 assert.deepEqual(report.incidents,[{device:'A',type:'transport',openedAt:4,closedAt:null,elapsedTicks:0}]);
 assert.deepEqual(analyzeTrace([point('A',50,20)]).incidents,[]);
});
test('110 real Seattle maxima produce one nine-tick resolved interval in the replay',()=>{
 const report=analyzeTrace(weatherExample());
 assert.equal(report.stats.accepted,110);
 assert.deepEqual(report.incidents,[{device:'SEA_MAX',type:'temperature',openedAt:99,closedAt:108,elapsedTicks:9}]);
 assert.ok(!('accuracy' in report));
});
