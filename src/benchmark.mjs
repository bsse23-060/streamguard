import {Monitor,DEVICES,generate} from './engine.mjs';

// Only alarm ONSETS within a labeled interval match that incident. An earlier
// alarm that stays open is not a successful detection of a later incident.
export function labeledEpisodes(frames){
 const byDevice=new Map(), episodes=[];
 for(const frame of frames)for(const e of frame.events){
  if(!e.label||e.t!==frame.t)continue;
  const last=byDevice.get(e.device);
  if(last&&e.t===last.end+1)last.end=e.t;
  else {const item={id:e.device,start:e.t,end:e.t};episodes.push(item);byDevice.set(e.device,item)}
 }
 return episodes;
}
export function matchEpisodes(episodes,alarms){
 const used=new Set(), matched=[];
 for(const e of episodes){
  const i=alarms.findIndex((a,i)=>!used.has(i)&&a.id===e.id&&a.time>=e.start&&a.time<=e.end);
  if(i!==-1){used.add(i);matched.push({...e,delay:alarms[i].time-e.start})}
 }
 return {incidents:episodes.length,matched:matched.length,missed:episodes.length-matched.length,nuisance:alarms.length-used.size,delaySum:matched.reduce((sum,e)=>sum+e.delay,0),matches:matched};
}
export const SEEDS=Object.freeze([42,137,218,701,9001]);
export function benchmark({seeds=SEEDS,thresholds=[3,4,5]}={}){
 return thresholds.map(threshold=>{
  const row={threshold,scored:0,tp:0,fp:0,fn:0,tn:0,incidents:0,matched:0,missed:0,nuisance:0,delaySum:0};
  for(const seed of seeds){
   const frames=generate({seed}), monitor=new Monitor({threshold});
   monitor.register(DEVICES.map(d=>d.id));
   for(const frame of frames){
    for(const e of frame.events){
     const r=monitor.ingest(e,frame.t);
     if(r.status!=='accepted'||!r.ready)continue;
     row.scored++;
     row[e.label?(r.anomaly?'tp':'fn'):(r.anomaly?'fp':'tn')]++;
    }
    monitor.tick(frame.t);
   }
   const stats=matchEpisodes(labeledEpisodes(frames),monitor.alerts.filter(a=>a.kind==='alarm'));
   for(const key of ['incidents','matched','missed','nuisance','delaySum'])row[key]+=stats[key];
  }
  const pointF1=2*row.tp/(2*row.tp+row.fp+row.fn||1);
  return {...row,pointF1,episodeRecall:row.matched/(row.incidents||1),meanDelay:row.matched?row.delaySum/row.matched:null};
 });
}
