import { settings } from './sound.js';
export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const setText = (el, v) => { if (el.textContent !== v) el.textContent = v; };
export const timeOfDay = (d, zone) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone }).format(d);

export function notice(text) { $('notice-text').textContent = text; $('notice').hidden = !text; }
$('notice-ok').addEventListener('click', () => notice(''));

// Full-screen views sit on top of the tools: run, night, chess.
export function full(name) {
  name ? (document.body.dataset.view = name) : delete document.body.dataset.view;
  if (!name) delete document.body.dataset.phase;
  for (const el of document.querySelectorAll('[data-full]')) el.hidden = el.dataset.full !== name;
  tint();
}
export function tint() { document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body.dataset.view ? document.body : document.querySelector('[data-tool]:not([hidden]) h1') || document.body).backgroundColor; }

// Ending something that still runs takes a second tap.
export function sure(el) {
  if (el.dataset.sure) return true;
  const was = el.textContent;
  el.dataset.sure = 1; el.textContent = 'Tap again';
  setTimeout(() => { if (el.isConnected) { delete el.dataset.sure; el.textContent = was; } }, 3000);
  return false;
}

/* Form parts */
const stepper = (id, label, min, max, by, small) => {
  const b = (n) => `<button type="button" data-step="${id}" data-by="${n}" aria-label="${label}: ${Math.abs(n)} ${n < 0 ? 'less' : 'more'}">${small || by === 1 ? (n < 0 ? '−' : '+') : `${n < 0 ? '−' : '+'}${Math.abs(n)}`}</button>`;
  const fine = !small && by > 1;
  return `<div class="stepper${small ? ' small' : ''}${fine ? ' fine' : ''}">${b(-by)}${fine ? b(-1) : ''}<input id="${id}" type="number" inputmode="numeric" min="${min}" max="${max}" required>${fine ? b(1) : ''}${b(by)}</div>`;
};
export const bigField = (id, label, min, max, by, cls) => `<div class="field ${cls}"><label for="${id}">${label}</label>${stepper(id, label, min, max, by)}</div>`;
export const numberRow = (id, label, min, max, by) => `<div class="row"><label for="${id}">${label}</label>${stepper(id, label, min, max, by, true)}</div>`;
export const switchRow = (id, label, note = '') => `<label class="row"><span>${label}${note && `<small>${note}</small>`}</span><input id="${id}" type="checkbox" role="switch"></label>`;
export const startBar = (id, label = 'Start') => `<div class="go"><p id="${id}-total" aria-live="polite"></p><button class="start" type="submit">${label}</button></div>`;

export const clamp = (el) => Math.min(+el.max, Math.max(+el.min, Math.round(+el.value) || +el.min));
function step(b) {
  if (b.disabled) return;
  const el = $(b.dataset.step), by = +b.dataset.by;
  el.value = by > 0 ? Math.floor(clamp(el) / by) * by + by : Math.ceil(clamp(el) / -by) * -by + by;
  el.value = clamp(el);
  el.dispatchEvent(new Event('change', { bubbles: true }));
}
// One tap is one step; holding the button keeps going.
let holding, repeated = false;
const letGo = () => clearTimeout(holding);
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest?.('[data-step]');
  repeated = false; letGo();
  if (!b) return;
  const again = () => { repeated = true; step(b); holding = setTimeout(again, 90); };
  holding = setTimeout(again, 450);
});
for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, letGo);
document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-step]'); if (b && !repeated) step(b); repeated = false; });

// Rows that can be moved up, moved down or removed.
export const moveButtons = '<div class="exact moves"><button type="button" class="quiet" data-e="up">Move up</button><button type="button" class="quiet" data-e="down">Move down</button><button type="button" class="quiet" data-e="del">Remove</button></div>';
export function movable(list) {
  list.addEventListener('click', (e) => {
    const li = e.target.closest('li'), what = e.target.dataset.e;
    if (!what) return;
    const tops = new Map([...list.children].map((x) => [x, x.getBoundingClientRect().top]));
    if (what === 'up') li.previousElementSibling?.before(li);
    if (what === 'down') li.nextElementSibling?.after(li);
    if (what === 'del' && list.children.length > 1) li.remove();
    if (li.isConnected) { e.target.focus(); li.scrollIntoView({ block: 'nearest' }); }
    if (!calm()) for (const x of list.children) {
      const by = tops.get(x) - x.getBoundingClientRect().top;
      if (by) x.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,1.3,.4,1)' });
    }
  });
}
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Remembers a form's values. Element ids are prefix + key.
export function form(formId, key, defaults, { prefix = '', changed = () => {}, start }) {
  const saved = settings.read(key, {}), el = (k) => $(prefix + k), keys = Object.keys(defaults);
  for (const k of keys) {
    const v = saved[k] ?? defaults[k];
    typeof defaults[k] === 'boolean' ? (el(k).checked = v) : (el(k).value = v);
  }
  const values = () => Object.fromEntries(keys.map((k) => [k, typeof defaults[k] === 'boolean' ? el(k).checked : typeof defaults[k] === 'number' ? clamp(el(k)) : el(k).value]));
  const update = () => { const v = values(); settings.write(key, v); changed(v); };
  $(formId).addEventListener('input', update);
  $(formId).addEventListener('change', () => { for (const k of keys) if (typeof defaults[k] === 'number') el(k).value = clamp(el(k)); update(); });
  $(formId).addEventListener('submit', (e) => { e.preventDefault(); start(values()); });
  changed(values());
}
