export function trafficChange(last, trip) {
  const incident = trip.incidents?.find(i=>i.kind==='flooding') || trip.incidents?.find(i=>i.kind==='road closure') || trip.incidents?.find(i => i.delayMin >= 5 || (i.severity >= 3 && i.delayMin >= 2));
  const key = incident ? [incident.kind, incident.road].join('|') : '';
  const state = { sent:true, minutes:trip.minutes, key, quiet:0 };
  if (incident || trip.delayMinutes >= 8) {
    const changed = !last?.sent || (key && key !== last.key) || trip.minutes >= last.minutes + 8;
    return { title:changed ? (last?.sent ? 'Traffic has changed' : 'Delay on your drive') : '', state:changed ? state : {...last, quiet:0}, incident };
  }
  if (!last?.sent || trip.delayMinutes == null || trip.delayMinutes > 4) return { state:last && {...last,quiet:0} };
  if (!last.quiet) return { state:{...last,quiet:1} };
  return { title:'Travel time is back near normal', state:{sent:false} };
}
