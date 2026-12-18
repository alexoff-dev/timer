import { phaseAt, total, soundAt, RING } from './sequence.js';
import { Player, keepAwake, settings, say, primeSpeech } from './sound.js';
import { $, setText as set, notice, full, tint, timeOfDay, calm } from './ui.js';
import { clock, words } from './kitchen.js';

/* Runs any sequence on the full screen.
   Real time drives the session; sound follows it. Sounds are queued on the audio
   clock well ahead, so a busy page cannot make them late, and are queued again
   whenever the sound was interrupted. Losing the sound never stops the timer.
   seq.wall: time goes on while the phone is locked (coffee, focus, frames).
   Without it, a locked phone pauses the session (exercise). */
const AHEAD = 75, SAVED = 'timer.run';
const player = new Player();
const tone = (...a) => player.tone(...a);
const sounds = {
  tick: (t) => tone(t, 1900, 0.035, 0.5, 'triangle'),
  go: (t) => tone(t, 1175, 0.5, 0.8),
  rest: (t) => { tone(t, 587, 0.2, 0.9); tone(t + 0.28, 587, 0.3, 0.9); },
  done: (t) => [784, 988, 1319].forEach((f, i) => tone(t + i * 0.22, f, i === 2 ? 0.7 : 0.2, 0.8)),
  bell: (t) => { player.bell(t, 528, 4, 0.6); player.bell(t, 1426, 2.2, 0.15); },
  in: (t) => player.bell(t, 440, 1.2, 0.4),
  hold: (t) => player.bell(t, 587, 0.8, 0.22),
  out: (t) => player.bell(t, 330, 1.4, 0.4),
};
let seq, started = 0, held = 0, nextSecond, offset = 0, left = null, mutedAt = 0, pump, raf, running = false, userPaused = false, shown = '', said = '', quiet;
const elapsed = () => (userPaused ? held : (Date.now() - started) / 1000);
const remember = () => {
  if (!seq.wall || !running) return settings.write(SAVED, null);
  settings.write(SAVED, userPaused ? { seq, at: held } : { seq, start: started });
};
// A coffee or focus session survives a reload: the home screen offers to continue it.
export function unfinished() {
  const s = settings.read(SAVED, null);
  if (!s || running) return null;
  const at = s.at ?? (Date.now() - s.start) / 1000;
  return at < total(s.seq) ? { seq: s.seq, at } : null;
}

function schedule() {
  if (!running || userPaused || !player.on) return;
  // Queued sounds must agree with real time; if they moved apart, queue them afresh.
  const t = elapsed(), apart = player.now - t - offset;
  if (Math.abs(apart) > 0.06) requeue();
  const until = t + AHEAD, end = total(seq) + (seq.ring ? RING : 0);
  while (nextSecond <= until && nextSecond <= end) {
    const s = soundAt(nextSecond, seq), at = offset + nextSecond;
    if (s && at >= player.now - 0.05) sounds[s](Math.max(at, player.now));
    nextSecond++;
  }
}
function requeue() {
  player.silence();
  offset = player.now - elapsed();
  nextSecond = Math.max(0, Math.ceil(elapsed() - 0.05));
}
function moveTo(t) {
  started = Date.now() - t * 1000; held = t;
  if (player.on) { requeue(); schedule(); }
  remember(); draw();
}

export async function run(q, at = 0) {
  notice('');
  primeSpeech();
  seq = q;
  if (!(await player.wake())) player.drop();   // runs without sound and offers to bring it back
  clearTimeout(quiet);
  running = true; userPaused = false; shown = said = '';
  $('pause').textContent = 'Pause'; $('stop').textContent = 'Stop'; $('skip').hidden = !!q.noSkip;
  $('run').dataset.look = q.look || '';
  full('run');
  clearInterval(pump); pump = setInterval(schedule, 500);
  keepAwake('run', true);
  mutedAt = 0;
  moveTo(at - 0.1);
  sync();
}

// A new phase pours its colour up from the bottom of the screen.
function paint(color) {
  if (document.body.dataset.phase === color) return;
  const old = getComputedStyle(document.body).backgroundColor;
  document.body.dataset.phase = color; tint();
  if (calm()) return;
  $('flood').style.background = old;
  $('flood').animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: 420, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'both' });
}
// The progress band is a stretched string, plucked on every second.
let plucked = -9, way = 1;
const still = calm();
function string(done, since) {
  const bend = still || since > 0.9 ? 0 : 15 * Math.exp(-5 * since) * Math.cos(since * 34) * way;
  // The filled part is the same curve, cut at the point reached so far.
  const curve = (t) => `M2 20 Q${2 + 48 * t} ${(20 + 2 * bend * t).toFixed(2)} ${2 + 96 * t} ${(20 + 4 * bend * t * (1 - t)).toFixed(2)}`;
  $('string').firstElementChild.setAttribute('d', curve(1));
  $('bar').setAttribute('d', curve(done));
}

const fill = (s, p) => (s || '').replace('{n}', p.lap).replace('{N}', seq.times);
function draw() {
  cancelAnimationFrame(raf);
  if (!running) return;
  const t = Math.max(0, elapsed()), p = phaseAt(t, seq);
  if (p.done) return finish();
  const whole = seq.count === 'total' && p.lap > 0, end = whole ? total(seq) : p.end, start = whole ? seq.lead.reduce((n, x) => n + x.sec, 0) : p.start;
  const left = Math.ceil(end - t - 1e-6), key = `${p.start}:${left}`;
  if (key !== shown) {
    shown = key;
    const len = end - start, pull = len > 1 ? (len - left) / (len - 1) : 1;
    paint(p.color);
    if (seq.look !== 'disc' && p.color !== 'calm' && p.color !== 'night') plucked = t;
    set($('phase'), fill(p.title, p));
    set($('round'), fill(p.sub, p));
    set($('note'), p.note || '');
    set($('count'), left > 99 ? clock(left * 1000) : String(left));
    $('count').dataset.len = $('count').textContent.length;
    $('count').dataset.still = !p.pull;
    // The number itself stretches wider through an effort and relaxes through a rest.
    $('count').style.setProperty('--wdth', Math.round({ grow: 60 + 90 * pull, shrink: 150 - 90 * pull, wide: 150 }[p.pull] ?? 60));
    const after = phaseAt(p.end, seq);
    set($('next'), seq.showEnd === 'time' ? `Finishes at ${timeOfDay(Date.now() + (total(seq) - t) * 1000)}` : seq.showEnd ? `Finishes at ${timeOfDay(Date.now() + (total(seq) - t) * 1000)}, ${clock((total(seq) - t) * 1000)} left`
      : whole || seq.look === 'disc' ? '' : after.done ? 'Last one' : `Next: ${fill(after.title, after)}, ${words(after.sec)}`);
    if (said !== p.start + fill(p.title, p)) {
      said = p.start + fill(p.title, p);
      if (p.say && t - p.start < 1.5) setTimeout(() => running && !userPaused && say(fill(p.title, p)), 600);
    }
  }
  const done = Math.min(1, (t - start) / (end - start));
  string(done, t - plucked);
  $('disc').style.setProperty('--left', `${(1 - done) * 360}deg`);
  // Say so when the sound stays away, but not for a short interruption.
  mutedAt = player.on || userPaused ? 0 : mutedAt || Date.now();
  $('mute').hidden = !mutedAt || Date.now() - mutedAt < 2500;
  raf = requestAnimationFrame(draw);
}

function finish() {
  running = false; remember();
  clearInterval(pump); $('mute').hidden = true;
  paint(seq.doneColor || 'done');
  set($('phase'), seq.doneTitle || 'Done'); set($('round'), ''); set($('note'), '');
  $('count').dataset.len = 2; $('count').dataset.still = false; $('count').style.setProperty('--wdth', 110);
  set($('count'), 'OK'); set($('next'), seq.doneText || '');
  string(1, 9); $('disc').style.setProperty('--left', '0deg');
  delete document.body.dataset.paused;
  $('pause').textContent = 'Again'; $('skip').hidden = true; $('stop').textContent = 'Close';
  clearTimeout(quiet);
  quiet = setTimeout(() => { if (!running) { player.suspend(); keepAwake('run', false); } }, seq.ring ? RING * 1000 + 2000 : 4500);
}
function stop() {
  running = false; clearTimeout(quiet);
  if (seq) remember();
  clearInterval(pump); cancelAnimationFrame(raf);
  player.silence(); player.suspend(); keepAwake('run', false);
  delete document.body.dataset.paused;
  full(null);
  dispatchEvent(new Event('toolchange'));
}
async function togglePause() {
  if (!running) return run(seq);               // "Again" on the finished screen
  if (!userPaused) {
    held = elapsed(); userPaused = true;
    player.silence(); player.suspend(); keepAwake('run', false); remember(); sync();
  } else {
    const at = held;
    if (!(await player.wake())) player.drop();
    if (!running) return;
    userPaused = false; keepAwake('run', true);
    moveTo(at); sync();
  }
}
function skip() {
  if (!running) return;
  const to = phaseAt(Math.max(0, elapsed()), seq).end;
  if (!userPaused) return moveTo(to);
  held = to; remember(); draw();
}
function sync() {
  if (!running) return;
  document.body.toggleAttribute('data-paused', userPaused);
  $('pause').textContent = userPaused ? 'Resume' : 'Pause';
  if (player.on && !userPaused) { requeue(); schedule(); }
}
player.onstate = () => { if (player.on) sync(); };
// Any tap can bring the sound back.
$('run').addEventListener('click', async () => {
  if (!running || userPaused || player.on || !mutedAt) return;
  if (!(await player.wake())) player.drop();
  if (running && !userPaused) sync(); else player.suspend();
});
document.addEventListener('visibilitychange', async () => {
  if (!running || userPaused) return;
  if (document.visibilityState !== 'visible') { left = { at: elapsed(), sound: player.now }; return; }
  keepAwake('run', true);
  // Time the phone spent locked, with the sound clock standing still, does not count for exercise.
  if (left && !seq.wall) {
    const lost = elapsed() - left.at - (player.now - left.sound);
    if (lost > 1) started += lost * 1000;
  }
  left = null;
  if (!player.on && player.ctx) player.wake();
  else if (player.on) { requeue(); schedule(); }
  draw();
});
$('pause').addEventListener('click', togglePause);
$('stop').addEventListener('click', stop);
$('skip').addEventListener('click', skip);
document.addEventListener('keydown', (e) => {
  if ($('run').hidden || e.target.tagName === 'BUTTON') return;
  if (e.key === ' ') { e.preventDefault(); togglePause(); }
  if (e.key === 'Escape') stop();
  if (e.key === 'ArrowRight') skip();
});

export const getReady = (sec = 5) => [{ title: 'Get ready', sec, color: 'ready', cue: 'tick', tick: true }];
