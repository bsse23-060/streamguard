import {benchmark} from './src/benchmark.mjs';
import {Monitor,DEVICES,generate,evaluate} from './src/engine.mjs';
const $=id=>document.getElementById(id), safe=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let frames,monitor,position=-1,timer=null,queued=null,injectionLog=[];
for(const d of DEVICES){const o=document.createElement('option');o.value=d.id;o.textContent=d.id+' / '+d.name;$('device').append(o)}
function pause(){if(timer!==null)clearInterval(timer);timer=null;$('play').textContent='▶ PLAY';renderMode()}
function renderMode(){$('mode').textContent=position>=149?'END OF REPLAY':timer!==null?'PLAYBACK RUNNING':'PAUSED — '+(position<0?'READY':'HOLD')}
function fresh(target=30){pause();frames=generate({incidents:$('incidents').checked});monitor=new Monitor({threshold:Number($('threshold').value)});injectionLog=[];$('guide-note').textContent='Fresh replay. Threshold '+monitor.config.threshold+'; manual injections cleared.';monitor.register(DEVICES.map(d=>d.id));position=-1;queued=null;$('injection').textContent='No injection queued.';for(let t=0;t<=target;t++)advance(false);render()}
function advance(draw=true){if(position>=149){pause();return}const frame=frames[++position];let events=frame.events.map(e=>({...e}));if(queued){
 const {device,kind,start,duration}=queued;
 if(position>=start&&position<start+duration){
  queued.scheduledTicksProcessed.push(position);
  if(kind==='late'||events.some(event=>event.device===device))queued.appliedTicks.push(position);
  if(kind==='missing')events=events.filter(e=>e.device!==device);
  else if(kind==='late')events.push({device,t:Math.max(0,position-3),value:DEVICES.find(d=>d.id===device).base,label:false});
  else events=events.map(e=>e.device===device?{...e,value:e.value+(kind==='spike'?10:-10),manual:true}:e);
 }
 if(position>=start+duration-1){$('injection').textContent=queued.truncated?'Injection ended at replay boundary.':'Injection completed.';queued=null}
}
 for(const event of events)monitor.ingest(event,frame.t);
 monitor.tick(frame.t);
 if(draw)render();
 if(position>=149)pause()
}
function play(){if(timer!==null){pause();return}if(position>=149)fresh(-1);timer=setInterval(()=>advance(),Number($('speed').value));$('play').textContent='Ⅱ PAUSE';renderMode()}
function trace(d,s){
 const w=650,h=105,left=45,right=14,top=7,bottom=19, xw=w-left-right, yh=h-top-bottom;
 const lo=Math.max(0,position-59),hi=Math.max(position,59),points=s.points.filter(p=>p.t>=lo),base=d.base;
 const min=Math.min(base-12,...points.map(p=>p.value-1)),max=Math.max(base+12,...points.map(p=>p.value+1));
 const x=t=>left+(t-lo)/Math.max(1,hi-lo)*xw,y=v=>top+(max-v)/(max-min)*yh;
 let grid='';for(let i=0;i<=4;i++){const v=min+(max-min)*i/4;grid+='<path d="M'+left+' '+y(v)+'H'+(w-right)+'" stroke="#35473f" stroke-width="1"/><text x="'+(left-5)+'" y="'+(y(v)+3)+'" text-anchor="end">'+v.toFixed(0)+'</text>'}
 for(let t=Math.ceil(lo/10)*10;t<=hi;t+=10)grid+='<path d="M'+x(t)+' '+top+'V'+(h-bottom)+'" stroke="#35473f"/><text x="'+x(t)+'" y="100" text-anchor="middle">'+t+'</text>';
 let lines='',prev=null;
 for(const p of points){if(prev&&p.t===prev.t+1){lines+='<path d="M'+x(prev.t)+' '+y(prev.value)+'L'+x(p.t)+' '+y(p.value)+'" stroke="'+d.color+'" stroke-width="2" fill="none"/>';if(p.center!==null&&prev.center!==null)lines+='<path d="M'+x(prev.t)+' '+y(prev.center)+'L'+x(p.t)+' '+y(p.center)+'" stroke="#c4d0b7" stroke-dasharray="3 4" stroke-width="1" />'}if(p.anomaly)lines+='<path d="M'+x(p.t)+' '+(y(p.value)-4)+'l4 4 -4 4 -4 -4z" fill="#ff9d59"/>';else lines+='<circle cx="'+x(p.t)+'" cy="'+y(p.value)+'" r="1.5" fill="'+d.color+'"/>';prev=p}
 return '<svg viewBox="0 0 650 105" preserveAspectRatio="none" role="img" aria-label="'+safe(d.id)+' temperature trace, degrees Celsius versus replay tick"><g fill="#aebdaf" font-size="10">'+grid+'</g>'+lines+'</svg>'
}
function render(){
 $('clock').textContent='T+'+String(Math.max(0,position)).padStart(3,'0');$('seek').value=Math.max(0,position);$('seekLabel').textContent=String(Math.max(0,position)).padStart(3,'0')+' / 149';
 $('packetCount').textContent=monitor.stats.accepted;$('lateCount').textContent=monitor.stats.late;
 $('alarmCount').textContent=[...monitor.devices.values()].filter(s=>s.active).length;
 $('offlineCount').textContent=[...monitor.devices.values()].filter(s=>s.missing).length;
 $('traces').innerHTML=DEVICES.map(d=>{const s=monitor.state(d.id),status=s.missing?'OFFLINE':s.active?'ALARM':s.history.length<monitor.config.minSamples?'WARMUP':s.bad?'PENDING':'NOMINAL';return '<article class="device device-'+safe(d.id)+'"><div class="device-info"><b class="id">'+d.id+'</b><small>'+safe(d.name)+'</small><div class="value">'+(s.lastValue===null?'--':s.lastValue.toFixed(1))+'<span> °C</span></div><span class="badge '+(status==='ALARM'?'alarm':status==='OFFLINE'?'offline':'')+'">'+status+'</span><small>z '+(s.z===null?'—':s.z.toFixed(2))+' · last '+(s.last<0?'—':s.last)+'</small></div><div class="plot">'+trace(d,s)+'</div></article>'}).join('');
 $('journal').innerHTML=monitor.alerts.slice().reverse().map(a=>'<li><b class="'+safe(a.kind)+'">T+'+String(a.time).padStart(3,'0')+' / '+safe(a.id)+' / '+safe(a.kind)+'</b><span>'+safe(a.detail)+'</span></li>').join('');
 $('empty').hidden=monitor.alerts.length>0;renderMode()
}
$('play').onclick=play;$('step').onclick=()=>{pause();advance()};$('reset').onclick=()=>fresh(-1);$('speed').onchange=()=>{if(timer!==null){pause();play()}};$('incidents').onchange=()=>fresh(-1);$('seek').oninput=()=>{$('seekLabel').textContent=$('seek').value.padStart(3,'0')+' / 149'};$('jump').onclick=()=>fresh(Number($('seek').value));
const landmarks={48:'At T48 the high-temperature incident has started. The earlier P-01 alarm may still be active: inspect the journal before treating this as a new onset.',70:'The isolated F-04 spike can be flagged as a point without creating a persistent alarm.',95:'P-02 has no fresh data. Transport timeout is separate from temperature scoring.',105:'HX-03 has a sustained negative score: inspect its alarm and frozen median.'};
document.querySelectorAll('[data-tick]').forEach(button=>button.addEventListener('click',()=>{$('incidents').checked=true;const tick=Number(button.dataset.tick);fresh(tick);$('guide-note').textContent=landmarks[tick]+' Threshold '+monitor.config.threshold+'.';}));
$('threshold').onchange=()=>{fresh(position);$('guide-note').textContent='Recomputed current tick from scratch at threshold '+monitor.config.threshold+'. Manual injections cleared. The benchmark below remains fixed.'};
$('inject').onclick=()=>{if(position>=149){$('injection').textContent='End of replay. Reset or rewind first.';return}const kind=$('fault').value;const requested=kind==='late'?1:kind==='missing'?9:8;
 if(queued)queued.replacedAt=position;
 queued={device:$('device').value,kind,start:position+1,duration:Math.min(requested,149-position),requestedDuration:requested,truncated:requested>149-position,scheduledTicksProcessed:[],appliedTicks:[]};
 injectionLog.push(queued);
 $('injection').textContent='Queued '+kind+' on '+queued.device+' for ticks '+queued.start+'-'+(queued.start+queued.duration-1)+(queued.truncated?' (truncated at end of replay).':'.')+' Replacing any previous queued fault.'}
$('export').onclick=()=>{const payload={schema:'streamguard.v1',fictional:true,position,scenario:{seed:42,scriptedFaults:$('incidents').checked,manualInjections:injectionLog},config:monitor.config,stats:monitor.stats,alerts:monitor.alerts,devices:[...monitor.devices.values()].map(s=>({id:s.id,points:s.points}))};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));a.download='streamguard-replay.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
const result=evaluate();$('metrics').innerHTML=[['Precision',result.precision],['Recall',result.recall],['F1 score',result.f1]].map(([n,v])=>'<div><span>'+n.toUpperCase()+'</span><b>'+(v*100).toFixed(1)+'%</b></div>').join('');
$('matrix').innerHTML=Object.entries(result.confusion).map(([k,v])=>'<div class="'+(k==='fp'||k==='fn'?'err':'')+'"><span>'+k.toUpperCase()+'</span><b>'+v+'</b></div>').join('');
$('eval-detail').textContent=result.scored+' scored points; '+result.warmup+' warm-up points excluded; '+result.late+' late packets discarded; '+result.missingEpisodes+' missing episode. '+result.alarmEpisodes+' alarm episodes; the first opens before the labeled spike sequence, illustrating false positives.';fresh(30);

$('sensitivity-rows').innerHTML=benchmark().map(r=>'<tr'+(r.threshold===4?' class="default-threshold"':'')+'><th scope="row">'+r.threshold+(r.threshold===4?' / default':'')+'</th><td>'+(100*r.pointF1).toFixed(1)+'%</td><td>'+r.matched+' / '+r.incidents+'</td><td>'+r.missed+'</td><td>'+r.nuisance+'</td><td>'+(r.meanDelay===null?'N/A':r.meanDelay.toFixed(2))+'</td></tr>').join('');

import {bindTraceAudit} from './src/trace-ui.mjs';
bindTraceAudit(document);
