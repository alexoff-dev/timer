import { phaseAt, total, soundAt } from './timeline.js';

const $ = (id) => document.getElementById(id);
const KEY = 'stretch-timer';
const defaults = { work: 30, rest: 10, rounds: 10, endless: false, ready: true, restTick: false, mix: false };
const numbers = ['work', 'rest', 'rounds'];
const switches = ['endless', 'ready', 'restTick', 'mix'];

/* ---------- Setup ---------- */
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
for (const k of numbers) $(k).value = saved[k] ?? defaults[k];
for (const k of switches) $(k).checked = saved[k] ?? defaults[k];

const clamp = (el) => Math.min(+el.max, Math.max(+el.min, Math.round(+el.value) || +el.min));
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

function config() {
  return {
    work: clamp($('work')), rest: clamp($('rest')),
    rounds: $('endless').checked ? 0 : clamp($('rounds')),
    lead: $('ready').checked ? 5 : 0,
    restTick: $('restTick').checked,
  };
}
function changed() {
  const s = {};
  for (const k of numbers) s[k] = clamp($(k));
  for (const k of switches) s[k] = $(k).checked;
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
  const t = total(config());
  $('rounds').closest('.row').classList.toggle('off', s.endless);
  $('rounds').disabled = s.endless;
  document.querySelectorAll('[data-step=rounds]').forEach((b) => (b.disabled = s.endless));
  $('total').textContent = t === Infinity ? 'Runs until you stop it' : `${clock(t)} in total`;
}
$('form').addEventListener('input', changed);
$('form').addEventListener('change', () => { for (const k of numbers) $(k).value = clamp($(k)); changed(); });
document.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
  const el = $(b.dataset.step), by = +b.dataset.by;
  el.value = by > 0 ? Math.floor(clamp(el) / by) * by + by : Math.ceil(clamp(el) / -by) * -by + by;
  el.value = clamp(el);
  changed();
}));
changed();

/* ---------- Sound ----------
   Sounds are queued on the audio clock several seconds ahead, so a busy or
   throttled page cannot make them late. The display reads the same clock,
   which keeps numbers and ticks together. Pausing suspends that clock. */
const AHEAD = 10;
let ctx, out, queued = [];

function tone(at, freq, len, gain, type = 'sine') {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  if (len > 0.1) g.gain.setValueAtTime(gain, at + len - 0.06);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(out);
  o.start(at); o.stop(at + len + 0.02);
  queued.push(o);
  o.onended = () => { queued = queued.filter((x) => x !== o); };
}
const sounds = {
  tick: (t) => tone(t, 1900, 0.035, 0.5, 'triangle'),
  go: (t) => tone(t, 1175, 0.5, 0.8),                                    // one high beep: stretch
  rest: (t) => { tone(t, 587, 0.2, 0.9); tone(t + 0.28, 587, 0.3, 0.9); }, // two low beeps: break
  done: (t) => [784, 988, 1319].forEach((f, i) => tone(t + i * 0.22, f, i === 2 ? 0.7 : 0.2, 0.8)),
};
function silence() {
  for (const o of queued) { o.onended = null; try { o.stop(); } catch {} o.disconnect(); }
  queued = [];
}

/* ---------- Session ---------- */
let cfg, epoch, nextSecond, pump, raf, running = false, userPaused = false, shown = '', lock;
const elapsed = () => ctx.currentTime - epoch;

function schedule() {
  if (!running) return;
  const until = elapsed() + AHEAD, end = total(cfg);
  while (nextSecond <= until && nextSecond <= end) {
    const s = soundAt(nextSecond, cfg);
    const at = epoch + nextSecond;
    if (s && at >= ctx.currentTime - 0.02) sounds[s](Math.max(at, ctx.currentTime));
    nextSecond++;
  }
}

async function start() {
  $('error').hidden = true;
  cfg = config();
  // iPhone: "playback" is heard even with the silent switch on; "ambient" mixes with music.
  try { if (navigator.audioSession) navigator.audioSession.type = $('mix').checked ? 'ambient' : 'playback'; } catch {}
  if (!ctx || ctx.state === 'closed') {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
    ctx.onstatechange = sync;
  }
  $('start').disabled = true;
  const ok = await clockRuns();
  $('start').disabled = false;
  if (!ok) {
    ctx.close().catch(() => {});
    stop();
    ctx = null;
    $('error').textContent = 'The sound did not start. Press Start again. If it still fails, open this page in Safari instead of from the Home Screen, or restart the iPhone.';
    $('error').hidden = false;
    return;
  }
  epoch = ctx.currentTime + 0.15;
  nextSecond = 0;
  running = true; userPaused = false; shown = '';
  document.body.dataset.view = 'run';
  $('setup').hidden = true; $('run').hidden = false;
  schedule();
  pump = setInterval(schedule, 500);
  keepAwake();
  sync();
  draw();
}

// resume() can hang on some iOS versions, so check that the clock really moves.
async function clockRuns() {
  Promise.resolve(ctx.resume()).catch(() => {});
  const from = ctx.currentTime;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 50));
    if (ctx.state === 'running' && ctx.currentTime > from) return true;
  }
  return false;
}

function draw() {
  cancelAnimationFrame(raf);
  if (!running) return;
  const t = Math.max(0, elapsed());
  const p = phaseAt(t, cfg);
  if (p.name === 'done') return finish();
  const left = Math.ceil(p.end - t - 1e-6);
  const key = `${p.name}${p.round}:${left}`;
  if (key !== shown) {
    shown = key;
    const len = p.end - p.start;
    const pull = len > 1 ? (len - left) / (len - 1) : 1;
    document.body.dataset.phase = p.name;
    const color = getComputedStyle(document.body).backgroundColor;
    document.querySelector('meta[name=theme-color]').content = color;
    setText('phase', { ready: 'Get ready', stretch: 'Stretch', break: 'Break' }[p.name]);
    setText('round', p.round ? `Round ${p.round}${cfg.rounds ? ` of ${cfg.rounds}` : ''}` : '');
    setText('count', left > 99 ? clock(left) : String(left));
    $('count').dataset.len = $('count').textContent.length;
    // The number itself stretches wider through the stretch and relaxes through the break.
    $('count').style.setProperty('--wdth', Math.round(p.name === 'stretch' ? 60 + 90 * pull : p.name === 'break' ? 150 - 90 * pull : 60));
    const after = phaseAt(p.end, cfg);
    setText('next', after.name === 'done' ? 'Last one' : after.name === 'break' ? `Then a ${cfg.rest} second break` : `Then stretch for ${cfg.work} seconds`);
  }
  $('bar').style.transform = `scaleX(${Math.min(1, (t - p.start) / (p.end - p.start))})`;
  raf = requestAnimationFrame(draw);
}
function setText(id, v) { if ($(id).textContent !== v) $(id).textContent = v; }

function finish() {
  running = false;
  clearInterval(pump);
  document.body.dataset.phase = 'done';
  setText('phase', 'Done');
  setText('round', cfg.rounds === 1 ? '1 round' : `${cfg.rounds} rounds`);
  $('count').dataset.len = 2; $('count').style.setProperty('--wdth', 110);
  setText('count', 'OK');
  setText('next', `${clock(cfg.rounds * cfg.work)} of stretching`);
  $('bar').style.transform = 'scaleX(1)';
  $('pause').textContent = 'Again';
  $('skip').hidden = true; $('stop').textContent = 'Close';
  release();
  setTimeout(() => { if (!running && ctx) ctx.suspend(); }, 1800);
}

function stop() {
  running = false;
  clearInterval(pump); cancelAnimationFrame(raf);
  silence(); release();
  ctx?.suspend();
  delete document.body.dataset.phase;
  document.body.dataset.view = 'setup';
  document.querySelector('meta[name=theme-color]').content = '#dfe6f3';
  resetControls();
  $('run').hidden = true; $('setup').hidden = false;
}
function resetControls() {
  $('pause').textContent = 'Pause'; $('stop').textContent = 'Stop'; $('skip').hidden = false;
  delete document.body.dataset.paused;
}

async function togglePause() {
  if (!running) { resetControls(); return start(); }   // "Again" on the finished screen
  if (ctx.state === 'running') { userPaused = true; await ctx.suspend(); release(); }
  else {
    userPaused = false;
    if (!(await clockRuns())) {
      stop();
      ctx?.close().catch(() => {}); ctx = null;
      $('error').textContent = 'The sound could not continue. Press Start to begin again.';
      $('error').hidden = false;
      return;
    }
    keepAwake();
  }
  sync();
}

function skip() {
  if (!running) return;
  const p = phaseAt(Math.max(0, elapsed()), cfg);
  silence();
  // Move the start of the session back so the next phase begins right now.
  epoch = ctx.currentTime + 0.05 - p.end;
  nextSecond = p.end;
  schedule();
  draw();
}

// A call, Siri or the lock screen can halt the sound; show that as a pause.
function sync() {
  if (!running) return;
  const paused = ctx.state !== 'running';
  document.body.toggleAttribute('data-paused', paused);
  $('pause').textContent = paused ? 'Resume' : 'Pause';
}

/* ---------- Screen ---------- */
async function keepAwake() {
  try { lock = await navigator.wakeLock?.request('screen'); if (!running) release(); } catch {}
}
function release() { lock?.release().catch(() => {}); lock = null; }

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !running || userPaused) return;
  keepAwake();
  if (ctx.state !== 'running') Promise.resolve(ctx.resume()).catch(() => {});
  schedule();
});

$('form').addEventListener('submit', (e) => { e.preventDefault(); start(); });
$('pause').addEventListener('click', togglePause);
$('stop').addEventListener('click', stop);
$('skip').addEventListener('click', skip);
document.addEventListener('keydown', (e) => {
  if ($('run').hidden || e.target.tagName === 'BUTTON') return;
  if (e.key === ' ') { e.preventDefault(); togglePause(); }
  if (e.key === 'Escape') stop();
  if (e.key === 'ArrowRight') skip();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
