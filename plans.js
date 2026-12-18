// Workouts and coffee: saved lists of timed steps that run one after another.
import { $, esc, uid, sure, movable, moveButtons } from './ui.js';
import { settings } from './sound.js';
import { run, getReady } from './runner.js';
import { total } from './sequence.js';
import { clock } from './kitchen.js';

/* ---------- Editor shared by both ---------- */
let kind, editing;
const num = (cls, label, max, v = '') => `<label>${label}<input class="${cls}" type="number" inputmode="decimal" min="0" max="${max}" step="any" placeholder="0" value="${v || ''}"></label>`;
function row(s = { text: '', sec: 0 }) {
  const li = document.createElement('li');
  li.innerHTML = `<label class="text">${kind.rowLabel}<input class="s-text" maxlength="80" autocomplete="off" required value="${esc(s.text)}"></label>
    <div class="exact">${num('s-min', 'Min', 240, Math.floor(s.sec / 60))}${num('s-sec', 'Sec', 59, s.sec % 60)}${kind.grams ? num('s-g', 'Scale, g', 5000, s.g) : ''}</div>
    ${moveButtons}`;
  return li;
}
function openEditor(k, item) {
  kind = k; editing = item || null;
  $('l-title').textContent = item ? `Edit ${k.one}` : `New ${k.one}`;
  $('l-name').value = item?.name || '';
  $('l-head').innerHTML = k.head.map((h) => num(`h-${h.key}`, h.label, h.max, item ? item[h.key] : h.start)).join('');
  $('l-rows').replaceChildren(...(item ? item.steps : [undefined]).map((s) => row(s)));
  $('l-delete').hidden = !item;
  $('lister').showModal(); $('lister').scrollTop = 0;
}
$('l-add').addEventListener('click', () => { const li = row(); $('l-rows').append(li); li.querySelector('input').focus(); });
movable($('l-rows'));
$('l-cancel').addEventListener('click', () => $('lister').close());
$('l-delete').addEventListener('click', () => { if (sure($('l-delete'))) { kind.save(kind.all().filter((x) => x !== editing)); $('lister').close(); } });
$('l-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const steps = [...$('l-rows').children].map((li) => {
    const v = (c) => +li.querySelector(c)?.value || 0;
    return { text: li.querySelector('.s-text').value.trim(), sec: Math.round(v('.s-min') * 60 + v('.s-sec')), ...(kind.grams && { g: v('.s-g') }) };
  });
  const bad = steps.findIndex((s) => !s.sec);
  if (bad >= 0) return $('l-rows').children[bad].querySelector('.s-min').focus();
  const item = { id: editing?.id || uid(), name: $('l-name').value.trim(), steps, edited: Date.now() };
  for (const h of kind.head) item[h.key] = Math.max(h.min, +$('l-head').querySelector(`.h-${h.key}`).value || 0);
  kind.save(editing ? kind.all().map((x) => (x === editing ? item : x)) : [...kind.all(), item]);
  $('lister').close();
});

function makeKind(o, starters) {
  let items = settings.read(o.key, starters);
  o.all = () => items;
  o.save = (v) => { items = v; settings.write(o.key, v); o.render(); };
  o.render = () => {
    $(o.box).innerHTML = items.length ? items.map((x) => `<div class="recipe"><div><h3>${esc(x.name)}</h3><p>${esc(o.about(x))}</p></div>
      <button type="button" data-do="edit" data-id="${x.id}" aria-label="Edit ${esc(x.name)}">Edit</button><button type="button" class="solid" data-do="start" data-id="${x.id}" aria-label="Start ${esc(x.name)}">Start</button>${o.extra?.(x) || ''}</div>`).join('') : `<p>Nothing here yet. Add a ${o.one}.</p>`;
  };
  $(o.box).addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]'), x = b && items.find((i) => i.id === b.dataset.id);
    if (!x) return;
    if (b.dataset.do === 'edit') openEditor(o, x);
    if (b.dataset.do === 'start') run(o.sequence(x));
    if (b.dataset.do === 'dose') { x.dose = Math.min(120, Math.max(1, Math.round(x.dose ?? x.base) + +b.dataset.by)); o.save(items); $(o.box).querySelector(`[data-do=dose][data-id="${x.id}"][data-by="${b.dataset.by}"]`)?.focus(); }
  });
  $(o.add).addEventListener('click', () => openEditor(o));
  o.render();
  return o;
}

/* ---------- Workout ---------- */
const moves = (n, sec) => n.map((text) => ({ text, sec }));
export const workouts = makeKind({
  key: 'timer.workouts', box: 'workouts', add: 'w-new', one: 'workout', rowLabel: 'Exercise',
  head: [{ key: 'rounds', label: 'Rounds', min: 1, max: 99, start: 3 }, { key: 'rest', label: 'Rest, sec', min: 0, max: 600, start: 15 }],
  about: (w) => `${w.rounds} ${w.rounds === 1 ? 'round' : 'rounds'}${w.steps.length > 1 ? ` of ${w.steps.length} exercises` : ''}, ${clock((total(workout(w)) - 10) * 1000)}`,
  sequence: (w) => workout(w),
}, [
  { id: 'tabata', name: 'Tabata', rounds: 8, rest: 10, steps: moves(['Work'], 20) },
  { id: 'hiit', name: 'HIIT 40/20', rounds: 10, rest: 20, steps: moves(['Work'], 40) },
  { id: 'emom', name: 'EMOM, every minute', rounds: 10, rest: 0, steps: moves(['New set'], 60) },
  { id: 'circuit', name: 'Body weight circuit', rounds: 3, rest: 15, steps: moves(['Squats', 'Push-ups', 'Lunges', 'Plank'], 40) },
  { id: 'morning', name: 'Morning stretch', rounds: 1, rest: 8, steps: moves(['Neck, left', 'Neck, right', 'Shoulders', 'Hamstring, left', 'Hamstring, right', 'Hip flexor, left', 'Hip flexor, right', 'Child’s pose'], 30) },
]);
function workout(w) {
  const sub = 'Round {n} of {N}', body = [];
  for (const m of w.steps) {
    body.push({ title: m.text, sec: m.sec, color: 'stretch', cue: 'go', tick: 3, pull: 'grow', say: true, sub });
    if (w.rest) body.push({ title: 'Rest', sec: w.rest, color: 'break', cue: 'rest', tick: 3, pull: 'shrink', sub });
  }
  return { lead: getReady(10), body, times: w.rounds, trimLast: w.rest > 0, doneText: w.name };
}

/* ---------- Coffee ----------
   base is the dose the recipe was written for; dose is what is being brewed now. */
const grams = (c, g) => Math.round((g * (c.dose ?? c.base)) / c.base);
export const brews = makeKind({
  key: 'timer.brews', box: 'brews', add: 'b-new', one: 'brew', rowLabel: 'What to do', grams: true,
  head: [{ key: 'base', label: 'Coffee, g', min: 1, max: 120, start: 15 }],
  about: (c) => `${c.dose ?? c.base} g coffee, ${grams(c, Math.max(...c.steps.map((s) => s.g || 0)))} g on the scale, ${clock(c.steps.reduce((n, s) => n + s.sec, 0) * 1000)}`,
  extra: (c) => `<div class="dose"><span>Coffee ${c.dose ?? c.base} g</span><button type="button" data-do="dose" data-by="-1" data-id="${c.id}" aria-label="1 gram less">−</button><button type="button" data-do="dose" data-by="1" data-id="${c.id}" aria-label="1 gram more">+</button></div>`,
  sequence(c) {
    let before = 0;
    const body = c.steps.map((s, i) => {
      const pour = s.g > before;
      before = Math.max(before, s.g || 0);
      return { title: s.text, sec: s.sec, color: pour ? 'stretch' : 'warm', cue: i ? (pour ? 'go' : 'rest') : 'go', tick: 3, pull: pour ? 'grow' : 'shrink', say: true,
        note: s.g ? `${grams(c, s.g)} g on the scale` : '', sub: `${i + 1} of ${c.steps.length}` };
    });
    return { lead: getReady(5), body, times: 1, wall: true, name: c.name, doneTitle: 'Enjoy', doneText: c.name };
  },
}, [
  { id: 'v60', name: 'V60, one cup', base: 15, steps: [
    { text: 'Bloom and swirl', sec: 45, g: 50 }, { text: 'Pour', sec: 15, g: 100 }, { text: 'Wait', sec: 10, g: 0 }, { text: 'Pour', sec: 10, g: 150 }, { text: 'Wait', sec: 10, g: 0 },
    { text: 'Pour', sec: 10, g: 200 }, { text: 'Wait', sec: 10, g: 0 }, { text: 'Pour', sec: 10, g: 250 }, { text: 'Swirl and let it drain', sec: 60, g: 0 } ] },
  { id: 'v46', name: 'V60, 4:6 method', base: 20, steps: [60, 120, 180, 240, 300].map((g, i) => ({ text: `Pour ${i + 1} and drain`, sec: i === 4 ? 30 : 45, g })) },
  { id: 'aero', name: 'AeroPress', base: 11, steps: [{ text: 'Pour, then plunger in 1 cm', sec: 120, g: 200 }, { text: 'Swirl and wait', sec: 30, g: 0 }, { text: 'Press gently', sec: 30, g: 0 }] },
  { id: 'press', name: 'French press', base: 30, steps: [{ text: 'Pour all the water and wait', sec: 240, g: 450 }, { text: 'Break the crust and skim', sec: 30, g: 0 }, { text: 'Let it settle', sec: 300, g: 0 }] },
  { id: 'espresso', name: 'Espresso, double', base: 18, steps: [{ text: 'Extract', sec: 25, g: 36 }, { text: 'Stop in this window', sec: 5, g: 36 }] },
]);
