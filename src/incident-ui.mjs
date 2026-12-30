const PAGE = 12;
export function bindIncidentLedger(doc) {
  const $ = id => doc.getElementById(id);
  const panel=$('trace-ledger'), rows=$('ledger-rows'), device=$('ledger-device'),
    type=$('ledger-type'), state=$('ledger-state'), label=$('ledger-count'),
    prev=$('ledger-prev'), next=$('ledger-next'), save=$('ledger-save');
  let report=null, page=0, matches=[];
  function render() {
    if (!report) return;
    matches=report.incidents.filter(r=>(!device.value||r.device===device.value)&&
      (!type.value||r.type===type.value)&&(!state.value||(r.closedAt===null?'open':'closed')===state.value));
    const offset=page*PAGE;
    label.textContent=matches.length ? 'Showing '+(offset+1)+'–'+Math.min(offset+PAGE,matches.length)+' of '+matches.length+' matching incidents.' :
      report.incidents.length ? 'No incidents match these filters.' : 'No temperature alarms or missing intervals in this trace.';
    prev.disabled=page===0; next.disabled=offset+PAGE>=matches.length; save.disabled=!matches.length;
    rows.replaceChildren();
    for (const r of matches.slice(offset,offset+PAGE)) {
      const tr=doc.createElement('tr');
      for (const [i,value] of [r.device,r.type==='temperature'?'Temperature alarm':'Missing packets',r.openedAt,r.closedAt??'Open at trace end',r.elapsedTicks].entries()) {
        const cell=doc.createElement(i===0?'th':'td');
        if (i===0) cell.scope='row';
        cell.textContent=String(value); tr.append(cell);
      }
      rows.append(tr);
    }
  }
  for(const el of [device,type,state]) el.onchange=()=>{page=0;render()};
  prev.onclick=()=>{if(page>0) {page--;render()}};
  next.onclick=()=>{if((page+1)*PAGE<matches.length) {page++;render()}};
  save.onclick=()=>{
    if(!report||!matches.length) return;
    const payload={schema:'streamguard.incident-handoff.v1',source:report.source,firstArrival:report.firstArrival,lastArrival:report.lastArrival,
      config:report.config,filters:{device:device.value||null,type:type.value||null,state:state.value||null},incidents:matches};
    const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
    const a=doc.createElement('a'); a.href=url; a.download='streamguard-incident-handoff.json'; a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return nextReport=>{
    report=nextReport; page=0; matches=[]; rows.replaceChildren(); label.textContent='';
    device.replaceChildren(new Option('All devices','')); type.value=''; state.value='';
    panel.hidden=!report; save.disabled=true;
    if (!report) return;
    for(const d of report.devices) device.add(new Option(d.id,d.id));
    render();
  };
}
