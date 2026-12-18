import { makeTimer, remaining, isRinging, pauseTimer, resumeTimer, addTime, recipeSeconds, planTogether, clock, words } from './kitchen.js';
import { Player, keepAwake, settings } from './sound.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const examples = [
  { id: 'pasta', name: 'Spaghetti with tomato sauce', steps: [
    { text: 'Put a large pot of salted water on to boil', sec: 600 },
    { text: 'Soften the onion and garlic in olive oil', sec: 300 },
    { text: 'Add the tomatoes and let the sauce simmer', sec: 900 },
    { text: 'Cook the spaghetti', sec: 540 },
    { text: 'Drain, mix with the sauce and serve', sec: 0 } ] },
  { id: 'potatoes', name: 'Roast potatoes', steps: [
    { text: 'Heat the oven to 200 °C', sec: 900 },
    { text: 'Roast on one side', sec: 1500 },
    { text: 'Turn them and roast until golden', sec: 1200 },
    { text: 'Salt and serve', sec: 0 } ] },
];
let recipes = settings.read('timer.recipes', examples);
let { timers, cooks } = settings.read('timer.kitchen', { timers: [], cooks: [] });

const find = (id) => timers.find((t) => t.id === id);
const swap = (id, t) => { timers = timers.map((x) => (x.id === id ? t : x)); };
const drop = (id) => { timers = timers.filter((x) => x.id !== id); };
const save = () => settings.write('timer.kitchen', { timers, cooks });

/* ---------- Ringing ----------
   Rings are queued on the audio clock for the next minute and topped up, so
   they are on time even when the browser slows this page down. */
const player = new Player();
const HORIZON = 75e3, EVERY = 2500;
let queuedTo = 0;
const spoken = new Set();

function queue(fresh) {
  if (!player.on) return;
  const now = Date.now(), to = now + HORIZON;
  if (fresh) { player.silence(); queuedTo = now - 1; }
  for (const t of timers) {
    if (t.left !== null) continue;
    const pitch = [880, 740, 988, 659][t.color ?? 0];
    const first = Math.max(0, Math.ceil((queuedTo + 1 - t.deadline) / EVERY));
    for (let at = t.deadline + first * EVERY; at <= to; at += EVERY) {
      const s = player.now + Math.max(0, at - now) / 1000;
      for (let i = 0; i < 3; i++) player.tone(s + i * 0.2, pitch, 0.13, 0.8, 'triangle');
    }
  }
  queuedTo = to;
}
function say(text) {
  if (!settings.read('timer.speak', true) || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = /[а-я]/i.test(text) ? 'bg-BG' : 'en-GB';
  speechSynthesis.speak(u);
}
async function wakeSound() {
  if (player.on) return;
  if (window.speechSynthesis && !speechSynthesis.speaking) speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); // iPhone allows speech only after a tap
  if (!(await player.wake())) player.drop();
  queue(true); status();
}
player.onstate = () => { if (player.on) queue(true); status(); };

/* ---------- Board ---------- */
const btn = (act, id, label, cls = '') => `<button type="button" data-act="${act}" data-id="${id}" class="${cls}">${label}</button>`;

function timerRow(t, title) {
  const ring = isRinging(t, Date.now());
  const step = t.cook && cooks.find((c) => c.id === t.cook);
  const current = step && !t.wait && step.at === t.step;
  const actions = t.wait ? (ring ? btn('begin', t.id, 'Start cooking', 'solid') : btn('begin', t.id, 'Start now'))
    : ring ? btn('ok', t.id, 'OK', current ? '' : 'solid') + btn('plus', t.id, '+1 min') + (current && step.at < step.steps.length - 1 ? btn('oknext', t.id, 'Next step', 'solid') : '')
    : btn('pause', t.id, t.left === null ? 'Pause' : 'Resume') + btn('plus', t.id, '+1 min') + btn('remove', t.id, 'Remove');
  return `<div class="timer${ring ? ' ring' : ''}${t.left !== null ? ' held' : ''}" data-timer="${t.id}">
    ${title ? `<p class="what">${esc(title)}</p>` : ''}
    <p class="left"></p><div class="band"><i></i></div>
    <div class="acts">${actions}</div></div>`;
}
function cookCard(c) {
  const mine = timers.filter((t) => t.cook === c.id);
  const wait = mine.find((t) => t.wait);
  if (wait) return `<article class="dish c${c.color}"><header><h3>${esc(c.name)}</h3>${btn('end', c.id, 'End')}</header>${timerRow(wait, 'Start this dish in')}</article>`;
  const s = c.steps[c.at], here = mine.find((t) => t.step === c.at), others = mine.filter((t) => t !== here);
  const last = c.at === c.steps.length - 1;
  return `<article class="dish c${c.color}">
    <header><h3>${esc(c.name)}</h3><span>Step ${c.at + 1} of ${c.steps.length}</span>${btn('end', c.id, 'End')}</header>
    <p class="step">${esc(s.text)}</p>
    ${here ? timerRow(here) : s.sec ? btn('step', c.id, `${c.done?.includes(c.at) ? 'Time again' : 'Start'} ${clock(s.sec * 1000)}`, 'solid wide') : ''}
    <div class="move">${c.at ? btn('back', c.id, 'Back') : ''}${last ? btn('end', c.id, 'Finish dish') : btn('next', c.id, 'Next step')}</div>
    ${others.map((t) => timerRow(t, t.label)).join('')}
  </article>`;
}
function render() {
  const f = document.activeElement?.dataset, key = f?.act && `[data-act="${f.act}"][data-id="${f.id}"]`;
  const now = Date.now();
  const loose = timers.filter((t) => !t.cook).sort((a, b) => remaining(a, now) - remaining(b, now));
  $('board').innerHTML = loose.map((t) => `<article class="dish plain">${timerRow(t, t.label)}</article>`).join('') + cooks.map(cookCard).join('');
  if (key) $('board').querySelector(key)?.focus();
  $('recipes').innerHTML = recipes.length ? recipes.map((r) => `<div class="recipe"><div><h3>${esc(r.name)}</h3><p>${r.steps.length} ${r.steps.length === 1 ? 'step' : 'steps'}, ${words(recipeSeconds(r))}</p></div>${btn('edit', r.id, 'Edit')}${btn('cook', r.id, 'Cook', 'solid')}</div>`).join('')
    : '<p>No recipes yet. Add one and the app will guide you through its steps.</p>';
  $('b-together').hidden = recipes.length < 2;
  tick();
}
function tick() {
  const now = Date.now();
  let stale = false;
  for (const el of document.querySelectorAll('[data-timer]')) {
    const t = find(el.dataset.timer);
    if (!t) continue;
    const ring = isRinging(t, now), left = remaining(t, now);
    if (ring !== el.classList.contains('ring')) stale = true;
    const out = el.querySelector('.left'), txt = ring ? (t.wait ? 'Start now' : `Ready, ${clock(now - t.deadline, true)} ago`) : clock(left);
    if (out.textContent !== txt) {
      out.textContent = txt;
      out.style.setProperty('--wdth', ring ? 100 : Math.round(60 + 80 * Math.min(1, 1 - left / t.total)));
    }
    el.querySelector('.band i').style.transform = `scaleX(${ring ? 1 : Math.max(0, 1 - left / t.total)})`;
  }
  for (const t of timers) {
    if (!isRinging(t, now)) { spoken.delete(t.id); continue; }
    if (spoken.has(t.id)) continue;
    spoken.add(t.id);
    const c = cooks.find((x) => x.id === t.cook);
    const text = t.wait ? `${c.name}: time to start` : c ? `${c.name}: ${t.label}` : t.label;
    $('said').textContent = text;
    setTimeout(() => find(t.id) && say(text), 700);
  }
  banner(now);
  if (stale) render();
}
// Seen on the other screens, so a pot is not forgotten while stretching.
function banner(now) {
  const ring = timers.filter((t) => isRinging(t, now));
  const off = !ring.length || !$('cook').hidden;
  $('ringing').hidden = off;
  if (off) return;
  const t = ring[0], c = cooks.find((x) => x.id === t.cook);
  const text = (c ? `${c.name}: ${t.wait ? 'time to start' : t.label}` : t.label) + (ring.length > 1 ? `, and ${ring.length - 1} more` : '');
  if ($('r-text').textContent !== text) $('r-text').textContent = text;
  $('r-ok').dataset.id = t.id;
}
function status() {
  const live = timers.some((t) => t.left === null);
  $('soundoff').hidden = !live || player.on;
  keepAwake('cooking', live || cooks.length > 0);
}
function update(tapped = true) {
  save(); render();
  if (tapped && timers.some((t) => t.left === null)) wakeSound();
  if (!timers.length) player.suspend();
  queue(true); status();
}

/* ---------- Actions ---------- */
const color = () => [0, 1, 2, 3].find((n) => !cooks.some((c) => c.color === n)) ?? cooks.length % 4;
function beginCook(r, wait = 0) {
  const c = { id: uid(), name: r.name, steps: structuredClone(r.steps), at: 0, done: [], color: color() };
  cooks.push(c);
  if (wait) timers.push(makeTimer(uid(), r.name, wait, Date.now(), { cook: c.id, wait: true, color: c.color }));
}
// Ending something that still runs takes a second tap.
function sure(el) {
  if (el.dataset.sure) return true;
  const was = el.textContent;
  el.dataset.sure = 1; el.textContent = 'Tap again';
  setTimeout(() => { if (el.isConnected) { delete el.dataset.sure; el.textContent = was; } }, 3000);
  return false;
}
const finishTimer = (t) => {
  const c = cooks.find((x) => x.id === t.cook);
  if (c && !t.wait) c.done = [...(c.done || []), t.step];
  drop(t.id);
};
const actions = {
  sound: () => wakeSound(),
  pause: (id) => { const t = find(id); swap(id, t.left === null ? pauseTimer(t, Date.now()) : resumeTimer(t, Date.now())); },
  plus: (id) => swap(id, addTime(find(id), 60e3, Date.now())),
  ok: (id) => finishTimer(find(id)),
  oknext: (id) => { const t = find(id); finishTimer(t); cooks.find((c) => c.id === t.cook).at++; },
  remove: (id, el) => (sure(el) ? drop(id) : false),
  begin: (id) => drop(id),
  step: (id) => { const c = cooks.find((x) => x.id === id), s = c.steps[c.at]; timers.push(makeTimer(uid(), s.text, s.sec, Date.now(), { cook: id, step: c.at, color: c.color })); },
  next: (id) => { cooks.find((c) => c.id === id).at++; },
  back: (id) => { cooks.find((c) => c.id === id).at--; },
  end: (id, el) => {
    const c = cooks.find((x) => x.id === id);
    const unfinished = timers.some((t) => t.cook === id) || c.at < c.steps.length - 1;
    if (unfinished && !sure(el)) return false;
    timers = timers.filter((t) => t.cook !== id); cooks = cooks.filter((x) => x !== c);
  },
  cook: (id) => { beginCook(recipes.find((r) => r.id === id)); scrollTo({ top: 0 }); },
  edit: (id) => { openEditor(recipes.find((r) => r.id === id)); return false; },
  new: () => { openEditor(); return false; },
  together: () => { openPlan(); return false; },
};
$('cook').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  // A tap that lands just as the board changes may point at something already gone.
  if (b.closest('[data-timer]') && !find(b.dataset.id)) return render();
  if (actions[b.dataset.act](b.dataset.id, b) !== false) update();
});
$('r-ok').addEventListener('click', () => {
  const t = find($('r-ok').dataset.id);
  if (t) { finishTimer(t); update(); }
});

/* Quick timers */
const quick = (sec) => {
  const n = timers.filter((t) => !t.cook).length + 1;
  timers.push(makeTimer(uid(), $('q-name').value.trim() || `Timer ${n}`, sec, Date.now()));
  $('quick').reset(); document.activeElement?.blur();
  update(); scrollTo({ top: 0 });
};
$('chips').innerHTML = [1, 3, 5, 8, 10, 15, 20, 30, 45, 60].map((m) => `<button type="button" data-min="${m}" aria-label="Start ${m} minutes">${m} min</button>`).join('');
$('chips').addEventListener('click', (e) => { const m = e.target.dataset.min; if (m) quick(m * 60); });
$('quick').addEventListener('submit', (e) => {
  e.preventDefault();
  const sec = (+$('q-min').value || 0) * 60 + (+$('q-sec').value || 0);
  if (sec > 0) quick(sec); else $('q-min').focus();
});

/* Recipe editor */
let editing = null;
function stepRow(s = { text: '', sec: 0 }) {
  const li = document.createElement('li');
  li.innerHTML = `<label class="text">What to do<input class="s-text" maxlength="160" autocomplete="off" required></label>
    <div class="exact"><label>Min<input class="s-min" type="number" inputmode="numeric" min="0" max="1439" placeholder="0"></label>
    <label>Sec<input class="s-sec" type="number" inputmode="numeric" min="0" max="59" placeholder="0"></label>
    <button type="button" class="quiet" data-e="up">Move up</button><button type="button" class="quiet" data-e="del">Remove</button></div>`;
  li.querySelector('.s-text').value = s.text;
  if (s.sec >= 60) li.querySelector('.s-min').value = Math.floor(s.sec / 60);
  if (s.sec % 60) li.querySelector('.s-sec').value = s.sec % 60;
  return li;
}
function openEditor(r) {
  editing = r || null;
  $('e-title').textContent = r ? 'Edit recipe' : 'New recipe';
  $('e-name').value = r?.name || '';
  $('e-steps').replaceChildren(...(r ? r.steps : [undefined]).map((s) => stepRow(s)));
  $('e-delete').hidden = !r;
  $('editor').showModal(); $('editor').scrollTop = 0;
}
$('e-add').addEventListener('click', () => { const li = stepRow(); $('e-steps').append(li); li.querySelector('input').focus(); });
$('e-steps').addEventListener('click', (e) => {
  const li = e.target.closest('li'), what = e.target.dataset.e;
  if (what === 'up') li.previousElementSibling?.before(li);
  if (what === 'del' && $('e-steps').children.length > 1) li.remove();
});
$('e-cancel').addEventListener('click', () => $('editor').close());
$('e-delete').addEventListener('click', () => {
  if (!sure($('e-delete'))) return;
  recipes = recipes.filter((r) => r !== editing);
  settings.write('timer.recipes', recipes); $('editor').close(); render();
});
$('e-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const steps = [...$('e-steps').children].map((li) => ({
    text: li.querySelector('.s-text').value.trim(),
    sec: (+li.querySelector('.s-min').value || 0) * 60 + (+li.querySelector('.s-sec').value || 0),
  }));
  const r = { id: editing?.id || uid(), name: $('e-name').value.trim(), steps };
  recipes = editing ? recipes.map((x) => (x === editing ? r : x)) : [...recipes, r];
  settings.write('timer.recipes', recipes); $('editor').close(); render();
});

/* Finish together */
const chosen = () => recipes.filter((r) => $('p-list').querySelector(`[value="${r.id}"]`)?.checked);
function preview() {
  const plan = planTogether(chosen());
  for (const r of recipes) {
    const p = plan.find((x) => x.recipe === r);
    $('p-list').querySelector(`[value="${r.id}"]`).closest('label').querySelector('small').textContent =
      !p ? words(recipeSeconds(r)) : p.wait ? `Starts in ${words(p.wait)}` : 'Starts now';
  }
  $('p-go').disabled = plan.length < 2;
}
function openPlan() {
  $('p-list').innerHTML = recipes.map((r) => `<label class="row"><span>${esc(r.name)}<small></small></span><input type="checkbox" role="switch" value="${r.id}"></label>`).join('');
  preview(); $('plan').showModal();
}
$('p-list').addEventListener('change', preview);
$('p-cancel').addEventListener('click', () => $('plan').close());
$('p-form').addEventListener('submit', (e) => {
  e.preventDefault();
  for (const { recipe, wait } of planTogether(chosen())) beginCook(recipe, wait);
  $('plan').close(); update(); scrollTo({ top: 0 });
});

/* ---------- Clockwork ---------- */
setInterval(tick, 250);
setInterval(() => queue(false), 20e3);
addEventListener('tabchange', tick);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  tick();
  if (timers.length && player.ctx && !player.on) player.wake().then(() => { queue(true); status(); });
});
// After a reload the browser wants a tap before it plays sound: any tap will do.
document.addEventListener('click', () => { if (timers.some((t) => t.left === null)) wakeSound(); });
render(); status();
