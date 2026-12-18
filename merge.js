// Pure rules for moving saved lists between devices. Anything read from a file
// or a pasted code is checked field by field before it is used.
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v, min, max) => Math.min(max, Math.max(min, Number.isFinite(+v) ? +v : min));
const list = (v) => (Array.isArray(v) ? v.slice(0, 500) : []);
const base = (x) => ({ id: typeof x?.id === 'string' && /^[\w-]{1,40}$/.test(x.id) ? x.id : null, name: text(x?.name, 60), edited: num(x?.edited, 0, 9e15) });
const steps = (x, min, grams) => list(x?.steps).slice(0, 100)
  .map((s) => ({ text: text(s?.text, 160), sec: Math.round(num(s?.sec, min, 864e2)), ...(grams && { g: num(s?.g, 0, 5000) }) })).filter((s) => s.text);

const read = {
  recipes: (x) => ({ ...base(x), steps: steps(x, 0) }),
  workouts: (x) => ({ ...base(x), rounds: Math.round(num(x?.rounds, 1, 99)), rest: Math.round(num(x?.rest, 0, 600)), steps: steps(x, 1) }),
  brews: (x) => ({ ...base(x), base: num(x?.base, 1, 120), steps: steps(x, 1, true) }),
  dates: (x) => ({ ...base(x), when: /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(x?.when) ? x.when : '' }),
};
const usable = (x) => x.id && x.name && (x.steps ? x.steps.length : x.when);
function validZone(z) { try { new Intl.DateTimeFormat('en', { timeZone: z }); return typeof z === 'string' && /^[\w/+-]{3,60}$/.test(z); } catch { return false; } }

export function pack(data) {
  const bytes = new TextEncoder().encode(JSON.stringify({ app: 'timer', version: 1, ...data }));
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return 'TIMER1:' + btoa(s);
}
// Accepts the code or the same data as plain JSON. Returns null when it is something else.
export function unpack(input) {
  try {
    const m = input.trim().match(/^TIMER1:([\s\S]+)$/);
    const raw = JSON.parse(m ? new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/\s/g, '')), (c) => c.charCodeAt(0))) : input);
    if (raw?.app !== 'timer') return null;
    const out = { zones: list(raw.zones).filter(validZone) };
    for (const k of Object.keys(read)) out[k] = list(raw[k]).map(read[k]).filter(usable);
    return out;
  } catch { return null; }
}

// Same item on both sides: the one edited last wins. If that cannot be told, both are kept.
const same = (k, a, b) => JSON.stringify({ ...read[k](a), edited: 0 }) === JSON.stringify({ ...b, edited: 0 });
export function merge(here, there, newId) {
  const out = {}, count = { added: 0, updated: 0, same: 0 };
  for (const k of Object.keys(read)) {
    out[k] = [...here[k]];
    for (const x of there[k]) {
      const i = out[k].findIndex((y) => y.id === x.id), mine = out[k][i];
      if (i < 0) { out[k].push(x); count.added++; }
      else if (same(k, mine, x) || x.edited < (mine.edited || 0)) count.same++;
      else if (x.edited > (mine.edited || 0)) { out[k][i] = x; count.updated++; }
      else { out[k].push({ ...x, id: newId() }); count.added++; }
    }
  }
  const zones = there.zones.filter((z) => !here.zones.includes(z));
  count.added += new Set(zones).size; count.same += there.zones.length - zones.length;
  out.zones = [...new Set([...here.zones, ...zones])];
  return { out, count };
}
