// Pure timing rules for anything that runs as a sequence of phases, in whole seconds.
// seq = { lead: [phase], body: [phase], times: n (0 = until stopped), trimLast, doneCue }
// phase = { title, sec, cue, tick: true | 3 (last three seconds) | false }
export const RING = 60;
const sum = (a) => a.reduce((n, p) => n + p.sec, 0);

// trimLast drops the final phase of the final lap, such as a break with nothing after it.
export function total(q) {
  if (!q.times) return Infinity;
  return sum(q.lead) + q.times * sum(q.body) - (q.trimLast ? q.body.at(-1).sec : 0);
}
export function phaseAt(t, q) {
  const all = total(q), lead = sum(q.lead);
  if (t >= all) return { done: true, start: all, end: Infinity, lap: q.times };
  const inLead = t < lead, list = inLead ? q.lead : q.body, len = sum(q.body);
  const lap = inLead ? 0 : Math.floor((t - lead) / len);
  let start = inLead ? 0 : lead + lap * len, i = 0;
  while (i < list.length - 1 && t >= start + list[i].sec) start += list[i++].sec;
  return { ...list[i], i, start, end: start + list[i].sec, lap: inLead ? 0 : lap + 1 };
}
export function soundAt(k, q) {
  const p = phaseAt(k, q);
  // ring: keep sounding every 3 seconds for a minute after the end, until it is answered.
  if (p.done) return k === p.start || (q.ring && k - p.start < RING && (k - p.start) % 3 === 0) ? q.doneCue || 'done' : null;
  if (k === p.start && p.cue) return p.cue;
  return p.tick === true || (p.tick && p.end - k <= p.tick && k > p.start) ? 'tick' : null;
}
