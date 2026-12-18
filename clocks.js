// Stopwatch, countdown to a date, world clock, bedside clock.
import { $, esc, uid, sure, setText, full, timeOfDay } from './ui.js';
import { settings, keepAwake } from './sound.js';
const p2 = (n) => String(n).padStart(2, '0');

/* Stopwatch: keeps real time, so it stays right when the phone is locked. */
let sw = settings.read('timer.stopwatch', { start: null, past: 0, laps: [] });
const swTime = () => sw.past + (sw.start ? Date.now() - sw.start : 0);
const fmt = (ms) => { const c = Math.floor(ms / 10), s = Math.floor(c / 100), m = Math.floor(s / 60), h = Math.floor(m / 60); return `${h ? `${h}:${p2(m % 60)}` : m}:${p2(s % 60)}.${p2(c % 100)}`; };
function swShow() {
  settings.write('timer.stopwatch', sw);
  $('sw-go').textContent = sw.start ? 'Stop' : sw.past ? 'Continue' : 'Start';
  $('sw-lap').textContent = sw.start || !sw.past ? 'Lap' : 'Reset';
  $('sw-lap').disabled = !sw.start && !sw.past;
  const split = sw.laps.map((t, i) => t - (sw.laps[i - 1] || 0)), best = Math.min(...split), worst = Math.max(...split);
  $('sw-laps').innerHTML = split.map((t, i) => `<li><span>Lap ${i + 1}${split.length > 2 ? (t === best ? ', fastest' : t === worst ? ', slowest' : '') : ''}</span><b>${fmt(t)}</b><span>${fmt(sw.laps[i])}</span></li>`).reverse().join('');
  swDraw();
}
function swDraw() {
  if ($('stopwatch').hidden) return;
  setText($('sw-time'), fmt(swTime()));
  if (sw.start) requestAnimationFrame(swDraw);
}
$('sw-go').addEventListener('click', () => { sw = sw.start ? { ...sw, past: swTime(), start: null } : { ...sw, start: Date.now() }; keepAwake('stopwatch', !!sw.start); swShow(); });
$('sw-lap').addEventListener('click', () => { if (sw.start) sw.laps.push(swTime()); else sw = { start: null, past: 0, laps: [] }; swShow(); });

/* Countdown to a date */
let dates = settings.read('timer.dates', []);
function until(d) {
  const ms = new Date(d.when) - Date.now(), s = Math.floor(Math.abs(ms) / 1000), days = Math.floor(s / 86400);
  return { big: days ? `${days} ${days === 1 ? 'day' : 'days'}` : `${p2(Math.floor(s / 3600))}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}`, small: days ? `${Math.floor(s / 3600) % 24} h ${Math.floor(s / 60) % 60} min` : '', past: ms < 0 };
}
function datesShow() {
  dates.sort((a, b) => new Date(a.when) - new Date(b.when));
  settings.write('timer.dates', dates);
  $('d-list').innerHTML = dates.map((d, i) => `<article class="dish c${i % 4}" data-date="${d.id}"><header><h3>${esc(d.name)}</h3><button type="button" data-del="${d.id}" aria-label="Remove ${esc(d.name)}">Remove</button></header>
    <p class="left"></p><p class="when"></p></article>`).join('');
  datesTick();
}
function datesTick() {
  for (const el of document.querySelectorAll('[data-date]')) {
    const d = dates.find((x) => x.id === el.dataset.date), u = until(d);
    setText(el.querySelector('.left'), u.big);
    setText(el.querySelector('.when'), `${u.small && u.small + (u.past ? ' ago, ' : ' more, ')}${u.past && !u.small ? 'since ' : ''}${new Date(d.when).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`);
  }
}
$('d-form').addEventListener('submit', (e) => {
  e.preventDefault();
  dates.push({ id: uid(), name: $('d-name').value.trim(), when: `${$('d-day').value}T${$('d-time').value || '00:00'}` });
  $('d-form').reset(); datesShow(); scrollTo({ top: 0 });
});
$('d-list').addEventListener('click', (e) => { const id = e.target.dataset.del; if (id && sure(e.target)) { dates = dates.filter((d) => d.id !== id); datesShow(); } });

/* World clock */
const home = Intl.DateTimeFormat().resolvedOptions().timeZone;
let zones = settings.read('timer.zones', ['Europe/London', 'America/New_York', 'Asia/Tokyo']);
const city = (z) => z.split('/').pop().replaceAll('_', ' ');
const offset = (z, d) => { const f = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(d).map((x) => [x.type, +x.value])); return Math.round((Date.UTC(f.year, f.month - 1, f.day, f.hour, f.minute) - Math.floor(d / 6e4) * 6e4) / 6e4); };
function zonesShow() {
  settings.write('timer.zones', zones);
  $('z-list').innerHTML = [home, ...zones].map((z, i) => `<div class="zone" data-zone="${z}"><div><h3>${esc(city(z))}</h3><p></p></div><b></b>${i ? `<button type="button" data-del="${z}" aria-label="Remove ${esc(city(z))}">Remove</button>` : ''}</div>`).join('');
  zonesTick();
}
function zonesTick() {
  const d = new Date(), here = offset(home, d);
  for (const el of document.querySelectorAll('[data-zone]')) {
    const z = el.dataset.zone, diff = offset(z, d) - here, h = Math.abs(diff) / 60;
    const day = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: z }).format(d);
    setText(el.querySelector('b'), timeOfDay(d, z));
    setText(el.querySelector('p'), `${day}, ${el === $('z-list').firstElementChild ? 'here' : !diff ? 'same time' : `${Number.isInteger(h) ? h : `${Math.floor(h)}:${p2(Math.round((h % 1) * 60))}`} h ${diff > 0 ? 'ahead' : 'behind'}`}`);
  }
}
$('z-add').innerHTML = '<option value="">Add a city</option>' + (Intl.supportedValuesOf?.('timeZone') || zones).filter((z) => z.includes('/')).sort((a, b) => city(a).localeCompare(city(b))).map((z) => `<option value="${z}">${city(z)} (${z.split('/')[0]})</option>`).join('');
$('z-add').addEventListener('change', (e) => { const z = e.target.value; if (z && z !== home && !zones.includes(z)) { zones.push(z); zonesShow(); } e.target.value = ''; });
$('z-list').addEventListener('click', (e) => { const z = e.target.dataset.del; if (z) { zones = zones.filter((x) => x !== z); zonesShow(); } });

/* Bedside clock */
let dim = settings.read('timer.night', 1);
function nightTick() {
  if ($('night').hidden) return;
  const d = new Date();
  setText($('n-time'), timeOfDay(d));
  setText($('n-date'), d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }));
  // Moves a little every minute so the same pixels are not lit all night.
  $('n-box').style.transform = `translate(${(d.getMinutes() % 5 - 2) * 6}px, ${(d.getMinutes() % 7 - 3) * 10}px)`;
}
const nightDim = () => { $('night').dataset.dim = dim; settings.write('timer.night', dim); };
$('n-open').addEventListener('click', () => { full('night'); keepAwake('night', true); nightDim(); nightTick(); });
$('n-close').addEventListener('click', () => { keepAwake('night', false); full(null); });
$('n-dim').addEventListener('click', () => { dim = (dim + 1) % 3; nightDim(); });

setInterval(() => { if (!$('dates').hidden) datesTick(); if (!$('world').hidden) zonesTick(); nightTick(); }, 500);
addEventListener('toolchange', () => { swDraw(); datesTick(); zonesTick(); });
swShow(); datesShow(); zonesShow(); if (sw.start) keepAwake('stopwatch', true);
export const dateList = () => dates;
export const zoneList = () => zones;
export const stopwatchRuns = () => !!sw.start;
