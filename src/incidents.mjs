// Project the monitor's ordered transition log; do not infer events from values.
// A device can have an open temperature alarm AND a missing transport at once.
export function incidentLedger(alerts, lastArrival) {
  const ledger = [], open = new Map();
  for (const a of alerts) {
    if (a.kind === 'late') continue;
    const alarm = a.kind === 'alarm' || a.kind === 'clear';
    const type = alarm ? 'temperature' : 'transport';
    const key = type + ':' + a.id;
    if (a.kind === 'alarm' || a.kind === 'missing') {
      const item = {device:a.id, type, openedAt:a.time, closedAt:null, elapsedTicks:lastArrival-a.time};
      ledger.push(item); open.set(key,item);
    } else if (a.kind === 'clear' || a.kind === 'restored') {
      const item = open.get(key);
      if (item) { item.closedAt = a.time; item.elapsedTicks = a.time-item.openedAt; open.delete(key); }
    }
  }
  // Ongoing first, then most recent opening. Ties retain the journal's order.
  return ledger.sort((a,b) => Number(b.closedAt===null)-Number(a.closedAt===null) || b.openedAt-a.openedAt);
}
