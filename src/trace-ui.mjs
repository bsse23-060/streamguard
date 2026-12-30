// Local unlabelled import, explicitly separate from fictional replay.
import {analyzeTraceText} from './replay.mjs';
import {bindIncidentLedger} from './incident-ui.mjs';
import {weatherExample} from './weather-example.mjs';
export function bindTraceAudit(doc){
 const $=id=>doc.getElementById(id),input=$('trace-input'),status=$('trace-status'),summary=$('trace-summary'),download=$('trace-download');
 const setLedger=bindIncidentLedger(doc);
 let report=null, source=null;
 function reset(message){report=null;setLedger(null);download.disabled=true;summary.textContent='';status.textContent=message;}
 input.addEventListener('input',()=>{source=null;reset('Input changed. Analyze again to download a report.');});
 $('trace-example').onclick=()=>{
  const rows=Array.from({length:12},(_,t)=>({device:'ROOM_A',t,arrival:t,value:21.4}));
  rows.push({device:'ROOM_A',t:12,arrival:12,value:30},{device:'ROOM_A',t:13,arrival:13,value:30},{device:'ROOM_A',t:18,arrival:18,value:21.4});
  source='built-in synthetic ROOM_A example';input.value=JSON.stringify(rows,null,2);reset('Synthetic example loaded. Select Analyze Trace.');
 };
 $('trace-weather').onclick=()=>{
  source='Seattle daily maxima, 2012-01-01 to 2012-04-19, reconstructed daily arrivals';input.value=JSON.stringify(weatherExample());reset('Seattle daily highs loaded: 110 observations starting 2012-01-01, one tick per day. Select Analyze Trace.');
 };
 $('trace-run').onclick=()=>{
  reset('Analyzing…');
  try{
   report=analyzeTraceText(input.value);if(source)report.source=source;
   const {stats,firstArrival,lastArrival,devices,alerts}=report;
   status.textContent='Analysis complete. No detection accuracy is inferred without independent labels.';
   summary.textContent=['Ticks '+firstArrival+'–'+lastArrival,devices.length+' device(s) · '+stats.accepted+' accepted · '+stats.late+' late · '+stats.missing+' missing episodes',...devices.slice(0,10).map(d=>d.id+': '+(d.transportMissing?'OFFLINE':d.alarmActive?'ALARM':'NO ACTIVE ALARM')+' · last '+d.latestValue+' °C @ '+d.latestTimestamp),...alerts.slice(-10).map(a=>'T+'+a.time+' / '+a.id+' / '+a.kind+': '+a.detail),'Showing up to 10 devices and 10 most recent transitions. Full retained report in JSON.'].join('\n');
   setLedger(report);download.disabled=false;
  }catch(e){reset(e.message);}
 };
 download.onclick=()=>{
  if(!report)return;
  const uri=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  const a=doc.createElement('a');a.href=uri;a.download='streamguard-trace-report.json';a.click();setTimeout(()=>URL.revokeObjectURL(uri),1000);
 };
}
