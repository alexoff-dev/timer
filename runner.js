import { phaseAt, total, soundAt, RING } from './sequence.js';
import { Player, keepAwake, settings, say, primeSpeech } from './sound.js';
import { $, setText as set, notice, full, tint, timeOfDay, calm } from './ui.js';
import { clock, words } from './kitchen.js';

/* Runs any sequence on the full screen.
   Sounds are queued on the audio clock well ahead, so a busy or throttled page
   cannot make them late. The display reads the same clock, which keeps numbers
   and ticks together. Pausing suspends that clock.
   seq.wall: real time goes on while the phone is locked (coffee, focus, frames).
   Without it, an interruption pauses the session (exercise). */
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
let seq, epoch, wallStart, nextSecond, pump, raf, running = false, userPaused = false, shown = '', said = '', quiet;
const elapsed = () => player.now - epoch;
const remember = () => {
  if (!seq.wall || !running) return settings.write(SAVED, null);
  settings.write(SAVED, userPaused ? { seq, at: elapsed() } : { seq, start: wallStart });
};
// A coffee or focus session survives a reload: the home screen offers to continue it.
export function unfinished() {
  const s = settings.read(SAVED, null);
  if (!s || running) return null;
  const at = s.at ?? (Date.now() - s.start) / 1000;
  return at < total(s.seq) ? { seq: s.seq, at } : null;
}

function schedule() {
  if (!running || !player.on) return;
  const until = elapsed() + AHEAD, end = total(seq) + (seq.ring ? RING : 0);
  while (nextSecond <= until && nextSecond <= end) {
    const s = soundAt(nextSecond, seq), at = epoch + nextSecond;
    if (s && at >= player.now - 0.02) sounds[s](Math.max(at, player.now));
    nextSecond++;
  }
}
function moveTo(t) {
  player.silence();
  epoch = player.now + 0.05 - t;
  wallStart = Date.now() - t * 1000;
  nextSecond = Math.ceil(t - 1e-6);
  schedule(); remember(); draw();
}

export async function run(q, at = 0) {
  notice('');
  primeSpeech();
  seq = q;
  if (!(await player.wake())) {
    stop(); player.drop();
    return notice('The sound did not start. Press Start again. If it still fails, open this page in Safari instead of from the Home Screen, or restart the iPhone.');
  }
  clearTimeout(quiet);
  running = true; userPaused = false; shown = said = '';
  $('pause').textContent = 'Pause'; $('stop').textContent = 'Stop'; $('skip').hidden = !!q.noSkip;
  $('run').dataset.look = q.look || '';
  full('run');
  clearInterval(pump); pump = setInterval(schedule, 500);
  keepAwake('run', true);
  moveTo(at);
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
  raf = requestAnimationFrame(draw);
}

function finish() {
  running = false; remember();
  clearInterval(pump);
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
  if (player.on) { userPaused = true; remember(); await player.suspend(); keepAwake('run', false); }
  else {
    const at = elapsed(), was = userPaused;
    if (!(await player.wake())) { stop(); player.drop(); return notice('The sound could not continue. Press Start to begin again.'); }
    userPaused = false;
    keepAwake('run', true);
    if (was) moveTo(at); else catchUp();
  }
  sync();
}
function skip() {
  if (running && player.on) moveTo(phaseAt(Math.max(0, elapsed()), seq).end);
}
function catchUp() {
  if (!running || userPaused || !player.on || !seq.wall) return;
  const real = (Date.now() - wallStart) / 1000;
  if (Math.abs(real - elapsed()) < 1) return;
  const over = real >= total(seq);
  moveTo(Math.min(real, total(seq)));
  if (over && !seq.ring) sounds[seq.doneCue || 'done'](player.now + 0.05);
}
// A call, Siri or the lock screen can halt the sound; show that as a pause.
function sync() {
  if (!running) return;
  const paused = !player.on;
  document.body.toggleAttribute('data-paused', paused);
  $('pause').textContent = paused ? 'Resume' : 'Pause';
  if (!paused) { catchUp(); schedule(); }
}
player.onstate = sync;
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !running || userPaused) return;
  keepAwake('run', true);
  if (!player.on) await player.wake();
  sync();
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
