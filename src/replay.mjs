// Offline audit of user-supplied temperature records. No independent labels are
// inferred, so unlike the synthetic benchmark this emits no precision/recall.
import {incidentLedger} from './incidents.mjs';
import {Monitor} from './engine.mjs';
export const MAX_TRACE_BYTES=2_000_000,MAX_RECORDS=20_000,MAX_TICKS=10_000,MAX_DEVICES=100;
export function analyzeTrace(records,config={}){
 if(!Array.isArray(records)||records.length<1||records.length>MAX_RECORDS)throw Error('Expected 1–20,000 telemetry records.');
 let start=null,previous=-1;const devices=new Set();
 for(const [i,r] of records.entries()){
  if(!r||typeof r!=='object'||!/^[A-Za-z0-9_-]{1,32}$/.test(r.device??'')||typeof r.device!=='string'||!Number.isSafeInteger(r.t)||r.t<0||
     !Number.isSafeInteger(r.arrival)||r.arrival<r.t||r.arrival<previous||!Number.isFinite(r.value)||Math.abs(r.value)>1e6)throw Error('Invalid telemetry record '+(i+1)+'.');
  start??=r.arrival;previous=r.arrival;if(previous-start>=MAX_TICKS)throw Error('Trace must span at most 10,000 replay ticks.');
  devices.add(r.device);if(devices.size>MAX_DEVICES)throw Error('Use at most 100 devices.');
 }
 const monitor=new Monitor(config);monitor.tick(start); // Each device registers at its first accepted arrival.
 let i=0;
 // Empty ticks are intentional: missing-packet transitions use arrival time,
 // not the count of supplied records.
 for(let t=start;t<=previous;t++){
  while(i<records.length&&records[i].arrival===t){const r=records[i++];monitor.ingest({device:r.device,t:r.t,value:r.value},r.arrival)}
  monitor.tick(t);
 }
 return {schema:'streamguard.trace-report.v1',source:'user-supplied unlabelled telemetry',firstArrival:start,lastArrival:previous,config:monitor.config,stats:monitor.stats,alerts:monitor.alerts,incidents:incidentLedger(monitor.alerts,previous),
  devices:[...monitor.devices.values()].map(s=>({id:s.id,latestTimestamp:s.last,latestArrival:s.lastArrival,latestValue:s.lastValue,alarmActive:s.active,transportMissing:s.missing,retainedPoints:s.points}))};
}

export function analyzeTraceText(text,config={}){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_TRACE_BYTES)throw Error('Trace must be JSON of at most 2 MB.');
 let records;try{records=JSON.parse(text)}catch{throw Error('Trace is not valid JSON.');}
 return analyzeTrace(records,config);
}
