import test from 'node:test';import assert from 'node:assert/strict';
import {labeledEpisodes,matchEpisodes,benchmark} from '../src/benchmark.mjs';
import {generate} from '../src/engine.mjs';
test('derive independent incident windows from synthetic labels',()=>assert.deepEqual(labeledEpisodes(generate()),[{id:'P-01',start:47,end:55},{id:'F-04',start:70,end:70},{id:'HX-03',start:104,end:115}]));
test('early overlaps cannot hide a miss and later repeat alarms are nuisance',()=>{const r=matchEpisodes([{id:'a',start:4,end:6},{id:'b',start:5,end:7}],[{id:'a',time:3},{id:'b',time:6},{id:'b',time:7}]);assert.equal(r.matched,1);assert.equal(r.missed,1);assert.equal(r.nuisance,2);assert.equal(r.delaySum,1)});
test('threshold experiment deterministic and counts partition correctly',()=>{const rows=benchmark();assert.deepEqual(rows,benchmark());assert.equal(rows.length,3);for(const row of rows){assert.equal(row.scored,row.tp+row.tn+row.fp+row.fn);assert.equal(row.matched+row.missed,row.incidents);assert.equal(row.incidents,15);assert.ok(row.pointF1>=0&&row.pointF1<=1)}});
