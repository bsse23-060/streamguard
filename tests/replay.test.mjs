import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeTrace,analyzeTraceText} from '../src/replay.mjs';
test('custom telemetry preserves warmup, anomaly alarms, missing/restored and late-packet chronology',()=>{
 const baseline=Array.from({length:12},(_,t)=>({device:'A',t,arrival:t,value:20}));
 const records=[...baseline,{device:'A',t:12,arrival:12,value:30},{device:'A',t:13,arrival:13,value:30},{device:'A',t:12,arrival:14,value:20},{device:'A',t:18,arrival:18,value:20},{device:'A',t:19,arrival:19,value:20},{device:'A',t:20,arrival:20,value:20}];
 const r=analyzeTrace(records);
 assert.deepEqual(r.stats,{accepted:17,late:1,invalid:0,missing:1});
 assert.deepEqual(r.alerts.map(a=>[a.kind,a.time]),[['alarm',13],['late',14],['missing',17],['restored',18],['clear',20]]);
 assert.equal(r.devices[0].alarmActive,false);
 assert.ok(!('precision' in r));
});
test('trace import rejects reordered arrival clocks, unknown shapes, future packets and excessive gaps',()=>{
 const record={device:'TEMP',t:5,arrival:5,value:10};
 for(const invalid of [null,[],[{...record,t:6}],[{...record,value:Infinity}],[{...record,device:'<bad>'}],[record,{...record,arrival:4,t:4}],[record,{...record,arrival:10005}]])assert.throws(()=>analyzeTrace(invalid));
});

test('a new device never reports missing before its first appearance',()=>{
 const r=analyzeTrace([{device:'A',t:0,arrival:0,value:20},{device:'A',t:8,arrival:8,value:20},{device:'B',t:8,arrival:8,value:22}]);
 assert.deepEqual(r.alerts.map(a=>[a.id,a.kind,a.time]),[['A','missing',4],['A','restored',8]]);
});
test('JSON text audit validates malformed and oversize imports',()=>{
 assert.throws(()=>analyzeTraceText('{broken'),/not valid JSON/);
 assert.throws(()=>analyzeTraceText(' '.repeat(2000001)),/2 MB/);
 assert.equal(analyzeTraceText('[{"device":"A","t":0,"arrival":0,"value":20}]').stats.accepted,1);
});
