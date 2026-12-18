// Pure timing rules, in whole seconds from the start of the session.
// Sequence: [get ready] → stretch → break → stretch → … → done
export function phaseAt(t, c) {
  if (t < c.lead) return { name: 'ready', start: 0, end: c.lead, round: 0 };
  const cycle = c.work + c.rest;
  const u = t - c.lead;
  const i = Math.floor(u / cycle);
  const base = c.lead + i * cycle;
  if (c.rounds && t >= total(c)) return { name: 'done', start: total(c), end: Infinity, round: c.rounds };
  return u - i * cycle < c.work
    ? { name: 'stretch', start: base, end: base + c.work, round: i + 1 }
    : { name: 'break', start: base + c.work, end: base + cycle, round: i + 1 };
}

// No break after the last stretch. Infinity when repeating without end.
export function total(c) {
  return c.rounds ? c.lead + c.rounds * (c.work + c.rest) - c.rest : Infinity;
}

// Which sound belongs on second k: a beep on every change, ticks in between.
export function soundAt(k, c) {
  const p = phaseAt(k, c);
  if (k === p.start) return { ready: 'tick', stretch: 'go', break: 'rest', done: 'done' }[p.name];
  if (p.name === 'stretch') return 'tick';
  if (p.name === 'ready') return 'tick';
  return p.name === 'break' && c.restTick ? 'tick' : null;
}
