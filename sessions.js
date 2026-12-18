// Focus, breathing, meditation, frames and the children's timer: a short form, then one sequence.
import { $, form, bigField, numberRow, switchRow, startBar, timeOfDay } from './ui.js';
import { run, getReady } from './runner.js';
import { total } from './sequence.js';
import { clock } from './kitchen.js';

/* Focus */
$('focus-form').innerHTML = `<div class="times">${bigField('f-work', 'Focus, minutes', 1, 180, 5, 'done-bg')}${bigField('f-rest', 'Short break, minutes', 1, 60, 1, 'break')}</div>
  ${numberRow('f-long', 'Long break, minutes', 1, 90, 5)}${numberRow('f-every', 'Focus blocks before a long break', 2, 10, 1)}${startBar('f')}`;
form('focus-form', 'timer.focus', { work: 25, rest: 5, long: 15, every: 4 }, {
  prefix: 'f-',
  changed: (v) => { $('f-total').textContent = `Long break after ${clock((v.every * v.work + (v.every - 1) * v.rest) * 60000)}. Runs until you stop it`; },
  start(v) {
    const body = [];
    for (let i = 1; i <= v.every; i++) {
      body.push({ title: 'Focus', sec: v.work * 60, color: 'done', cue: 'go', pull: 'grow', say: true, sub: `Block ${i} of ${v.every}` });
      body.push({ title: i === v.every ? 'Long break' : 'Break', sec: (i === v.every ? v.long : v.rest) * 60, color: 'break', cue: 'rest', pull: 'shrink', say: true });
    }
    run({ lead: [], body, times: 0, wall: true, name: 'Focus' });
  },
});

/* Breathing and meditation */
const patterns = {
  box: { name: 'Box breathing, 4-4-4-4', p: [4, 4, 4, 4] },
  calm: { name: 'Slow and even, 5-5', p: [5, 0, 5, 0] },
  long: { name: 'Long breath out, 4-6', p: [4, 0, 6, 0] },
  sleep: { name: 'Relaxing, 4-7-8', p: [4, 7, 8, 0] },
  bell: { name: 'Sit quietly with a bell', p: null },
};
$('breath-form').innerHTML = `<div class="times only">${bigField('b-min', 'Minutes', 1, 120, 1, 'calm-bg')}</div>
  <fieldset class="picks"><legend>Pattern</legend>${Object.entries(patterns).map(([k, x]) => `<label class="row"><span>${x.name}</span><input type="radio" name="b-kind" value="${k}"></label>`).join('')}</fieldset>
  <input type="hidden" id="b-kind"><div id="b-bellrow">${numberRow('b-bell', 'Bell every, minutes', 1, 60, 1)}</div>
  <p class="note">Breathe comfortably. Stop and breathe normally if you feel dizzy.</p>${startBar('b')}`;
$('breath-form').addEventListener('input', (e) => { if (e.target.name === 'b-kind') $('b-kind').value = e.target.value; }, true);
form('breath-form', 'timer.breath', { min: 5, kind: 'box', bell: 5 }, {
  prefix: 'b-',
  changed(v) {
    $('breath-form').querySelector(`[value="${v.kind}"]`).checked = true;
    $('b-bellrow').hidden = v.kind !== 'bell';
    $('b-total').textContent = v.kind === 'bell' ? `Bell at the start, every ${v.bell} min and at the end` : `${Math.max(1, Math.round(v.min * 60 / patterns[v.kind].p.reduce((a, b) => a + b)))} breaths`;
  },
  start(v) {
    const lead = [{ title: 'Settle', sec: 5, color: 'calm' }], end = { doneCue: 'bell', doneColor: 'calm', doneText: `${v.min} min` };
    if (v.kind === 'bell') {
      const bells = Math.floor(v.min / v.bell), tail = v.min - bells * v.bell, body = [];
      for (let i = 0; i < bells; i++) body.push({ title: 'Sit quietly', sec: v.bell * 60, color: 'calm', cue: 'bell' });
      if (tail) body.push({ title: 'Sit quietly', sec: tail * 60, color: 'calm', cue: 'bell' });
      return run({ lead, body, times: 1, count: 'total', wall: true, noSkip: true, name: 'Meditation', ...end });
    }
    const [i, h, o, w] = patterns[v.kind].p, body = [
      { title: 'Breathe in', sec: i, color: 'calm', cue: 'in', pull: 'grow' }, { title: 'Hold', sec: h, color: 'calm', cue: 'hold', pull: 'wide' },
      { title: 'Breathe out', sec: o, color: 'calm', cue: 'out', pull: 'shrink' }, { title: 'Hold', sec: w, color: 'calm', cue: 'hold' }].filter((x) => x.sec);
    run({ lead, body, times: Math.max(1, Math.round(v.min * 60 / (i + h + o + w))), noSkip: true, ...end });
  },
});

/* Astrophotography frames */
$('astro-form').innerHTML = `<div class="times">${bigField('a-sec', 'Exposure, seconds', 1, 3600, 5, 'night-bg')}${bigField('a-n', 'Frames', 1, 5000, 10, 'red-bg')}</div>
  ${numberRow('a-gap', 'Gap between frames, seconds', 0, 120, 1)}${numberRow('a-lead', 'Wait before the first, seconds', 0, 600, 5)}
  <p class="note">Set the same numbers on your camera or intervalometer and start both together. This screen counts the frames; it does not control the camera.</p>${startBar('a')}`;
const frames = (v) => ({
  lead: v.lead ? [{ title: 'Starting', sec: v.lead, color: 'night', cue: 'tick', tick: 3 }] : [], times: v.n, trimLast: v.gap > 0, wall: true, showEnd: true, noSkip: true, name: `${v.n} frames`,
  body: [{ title: 'Frame {n}', sec: v.sec, color: 'night', sub: 'of {N}' }, { title: 'Gap', sec: v.gap, color: 'night', sub: '{n} of {N} done' }].filter((p) => p.sec),
  doneColor: 'night', doneText: `${v.n} × ${v.sec} s, ${clock(v.n * v.sec * 1000)} of light`,
});
const astroTotal = (v) => { const t = total(frames(v)); $('a-total').textContent = `${clock(v.n * v.sec * 1000)} of light, takes ${clock(t * 1000)}, done at ${timeOfDay(Date.now() + t * 1000)}`; };
let astro;
form('astro-form', 'timer.astro', { sec: 120, n: 60, gap: 2, lead: 10 }, { prefix: 'a-', changed: (v) => astroTotal((astro = v)), start: (v) => run(frames(v)) });
setInterval(() => { if (!$('astro').hidden) astroTotal(astro); }, 15e3);

/* Children's timer */
$('kids-form').innerHTML = `<div class="times only">${bigField('k-min', 'Minutes', 1, 120, 5, 'warm-bg')}</div>
  <div class="chips">${[3, 5, 10, 15, 20].map((m) => `<button type="button" data-kid="${m}">${m} min</button>`).join('')}</div>
  ${switchRow('k-number', 'Show the number too')}<p class="note">The coloured disc gets smaller until no time is left.</p>${startBar('k')}`;
$('kids-form').addEventListener('click', (e) => { if (e.target.dataset.kid) { $('k-min').value = e.target.dataset.kid; $('k-min').dispatchEvent(new Event('change', { bubbles: true })); } });
form('kids-form', 'timer.kids', { min: 10, number: false }, {
  prefix: 'k-', changed: () => {},
  start: (v) => run({ lead: [], body: [{ title: 'Time left', sec: v.min * 60, color: 'plain' }], times: 1, look: v.number ? 'disc number' : 'disc', wall: true, noSkip: true, name: 'Children’s timer', doneTitle: 'Time is up', doneText: '' }),
});
