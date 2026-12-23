// Deterministic streaming telemetry lab. All devices and events are fictional.
export function rng(seed=42) {
 let x=seed>>>0; return ()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296}
}
export const DEVICES=[
 {id:'P-01',name:'Pump / intake',base:43,color:'#d98b36'},
 {id:'P-02',name:'Pump / return',base:38,color:'#39a49c'},
 {id:'HX-03',name:'Heat exchanger',base:54,color:'#a894d0'},
 {id:'F-04',name:'Exhaust fan',base:31,color:'#769bcb'}
];
export function median(xs){if(!xs.length)return null;const a=[...xs].sort((a,b)=>a-b), m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2}
export function robustScore(value,history,floor=.35){
 const center=median(history);
 if(center===null)return {center:null,scale:null,z:null};
 const scale=Math.max(floor,1.4826*median(history.map(v=>Math.abs(v-center))));
 return {center,scale,z:(value-center)/scale};
}
export const CONFIG=Object.freeze({window:36,minSamples:12,threshold:4,clearThreshold:1.8,raiseCount:2,clearCount:3,missingAfter:4});
export class Monitor {
 constructor(config=CONFIG){
  if(!config||typeof config!=='object'||Array.isArray(config)||Object.keys(config).some(k=>!Object.hasOwn(CONFIG,k)))throw Error('Invalid detector configuration.');
  this.config={...CONFIG,...config};
  const {window,minSamples,threshold,clearThreshold,raiseCount,clearCount,missingAfter}=this.config;
  if(![window,minSamples,raiseCount,clearCount,missingAfter].every(n=>Number.isSafeInteger(n)&&n>0)||window>180||minSamples>window||
    !Number.isFinite(threshold)||!Number.isFinite(clearThreshold)||clearThreshold<0||threshold<=clearThreshold)throw Error('Invalid detector configuration.');
  Object.freeze(this.config);this.devices=new Map();this.clock=-1;this.arrivalClock=-1;this.alerts=[];this.stats={accepted:0,late:0,invalid:0,missing:0};}
 state(id){if(!this.devices.has(id))this.devices.set(id,{id,history:[],points:[],last:-1,lastArrival:-1,registeredAt:Math.max(this.clock,this.arrivalClock),lastValue:null,z:null,center:null,scale:null,bad:0,good:0,active:false,missing:false});return this.devices.get(id)}
 register(ids){ids.forEach(id=>this.state(id))}
 log(kind,id,time,detail){const row={kind,id,time,detail};this.alerts.push(row);return row}
 // Transport order is ingestion order. A timestamp at or below latest accepted packet
 // is considered duplicate/late, discarded rather than altering online state.
 ingest(event, arrival=Math.max(this.clock,this.arrivalClock,Number.isSafeInteger(event?.t)?event.t:-1)){
  if(!event||typeof event.device!=='string'||!event.device.length||!Number.isSafeInteger(event.t)||event.t<0||!Number.isFinite(event.value)||Math.abs(event.value)>1e6||
    !Number.isSafeInteger(arrival)||arrival<event.t||arrival<this.clock||arrival<this.arrivalClock){this.stats.invalid++;return {status:'invalid'}}
  this.arrivalClock=arrival;
  const s=this.state(event.device);
  if(event.t<=s.last){this.stats.late++;this.log('late',event.device,arrival,'Discarded timestamp '+event.t);return {status:'late'}}
  // A packet gap breaks the consecutive-sample streak, but does not clear an open alarm.
  if(s.last>=0&&event.t>s.last+1){s.bad=0;s.good=0}
  if(s.missing){s.missing=false;this.log('restored',s.id,arrival,'Transport restored')}
  this.stats.accepted++;s.last=event.t;s.lastArrival=arrival;s.lastValue=event.value;
  const {window,minSamples,threshold,clearThreshold,raiseCount,clearCount}=this.config;
  const f=robustScore(event.value,s.history);
  const ready=s.history.length>=minSamples;
  s.center=f.center;s.scale=f.scale;s.z=ready?f.z:null;
  const anomaly=ready&&Math.abs(f.z)>=threshold;
  if(anomaly){s.bad++;s.good=0;if(!s.active&&s.bad>=raiseCount){s.active=true;this.log('alarm',s.id,arrival,'Robust score '+f.z.toFixed(2))}}
  else if(ready&&Math.abs(f.z)<=clearThreshold){s.bad=0;s.good++;if(s.active&&s.good>=clearCount){s.active=false;this.log('clear',s.id,arrival,'Recovered for '+clearCount+' samples')}}
  else {s.bad=0;s.good=0}
  // Quarantine suspect data, and do not train during open alerts. This avoids
  // poisoning the baseline at the cost of poor adaptation to permanent shifts.
  if(!ready||(!s.active&&!anomaly)){s.history.push(event.value);if(s.history.length>window)s.history.shift()}
  const p={device:event.device,t:event.t,value:event.value,...(typeof event.label==='boolean'?{label:event.label}:{}),...(event.manual===true?{manual:true}:{}),arrival,z:s.z,center:f.center,scale:f.scale,anomaly,ready,active:s.active};
  s.points.push(p);if(s.points.length>180)s.points.shift();
  return {...p,status:'accepted'};
 }
 tick(t){if(!Number.isSafeInteger(t)||t<0||t<this.clock||t<this.arrivalClock)throw Error('clock must move forward');this.clock=t;for(const s of this.devices.values()){const elapsed=t-(s.lastArrival>=0?s.lastArrival:s.registeredAt);if(elapsed>=this.config.missingAfter&&!s.missing){s.missing=true;this.stats.missing++;this.log('missing',s.id,t,'No fresh packet for '+elapsed+' ticks')}}}
}
export function generate({seed=42,steps=150,incidents=true}={}){
 const random=rng(seed), frames=[];
 for(let t=0;t<steps;t++){
  const events=[];
  for(const [i,d] of DEVICES.entries()){
   if(incidents&&d.id==='P-02'&&t>=87&&t<=96)continue;
   const label=incidents&&((d.id==='P-01'&&t>=47&&t<=55)||(d.id==='HX-03'&&t>=104&&t<=115)||(d.id==='F-04'&&t===70));
   const noise=(random()+random()+random()-1.5)*1.2;
   const shift=label?(d.id==='HX-03'?-7.7:8.2):0;
   const value=Number((d.base+Math.sin(t*.13+i)*.55+noise+shift).toFixed(2));
   events.push({device:d.id,t,value,label:!!label});
  }
  // Duplicate/reordered packet, arriving after a newer timestamp.
  if(incidents&&(t===66||t===121))events.push({device:'P-01',t:t-4,value:43,label:false});
  frames.push({t,events});
 }
 return frames;
}
export function evaluate({seed=42,steps=150}={}){
 const m=new Monitor();m.register(DEVICES.map(d=>d.id));
 let tp=0,tn=0,fp=0,fn=0,warmup=0, positives=0;
 for(const frame of generate({seed,steps})){
  for(const e of frame.events){const r=m.ingest(e,frame.t);if(r.status!=='accepted')continue;if(!r.ready){warmup++;continue;}if(e.label){positives++;r.anomaly?tp++:fn++}else{r.anomaly?fp++:tn++}}
  m.tick(frame.t);
 }
 const precision=tp/(tp+fp||1),recall=tp/(tp+fn||1);
 return {seed,steps,scored:tp+tn+fp+fn,warmup,positives,confusion:{tp,tn,fp,fn},precision,recall,f1:2*precision*recall/(precision+recall||1),accepted:m.stats.accepted,late:m.stats.late,missingEpisodes:m.stats.missing,alarmEpisodes:m.alerts.filter(e=>e.kind==='alarm').length,alerts:m.alerts};
}
