import { $, form, bigField, numberRow, switchRow, startBar, full, setText, notice, sure } from './ui.js';
import { Player, keepAwake } from './sound.js';

$('chess-form').innerHTML = `<div class="times only">${bigField('c-min', 'Minutes for each player', 1, 180, 5, 'stretch')}</div>
  ${numberRow('c-inc', 'Added after each move, seconds', 0, 60, 1)}${switchRow('c-turn', 'New time for every turn', 'For board games: the clock refills at each turn')}${startBar('c')}`;
const player = new Player();
let cfg, left, turn, since, over;
const now = () => performance.now();
const rest = (i) => left[i] - (turn === i && since !== null ? now() - since : 0);
const show = (ms) => { const s = Math.max(0, ms) / 1000; return s < 10 ? s.toFixed(1) : `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`; };

function setup(v) { cfg = v; left = [v.min * 6e4, v.min * 6e4]; turn = null; since = null; over = false; }
form('chess-form', 'timer.chess', { min: 10, inc: 5, turn: false }, {
  prefix: 'c-',
  changed: (v) => { $('c-total').textContent = v.turn ? `${v.min} min for each turn` : `${v.min} min each${v.inc ? `, plus ${v.inc} sec a move` : ''}`; },
  async start(v) {
    if (!(await player.wake())) { player.drop(); notice('The sound did not start, so the clock will be silent.'); }
    setup(v); full('chess'); keepAwake('chess', true); draw();
  },
});
const beep = (f, len) => { if (player.on) player.tone(player.now, f, len, 0.7, 'triangle'); };
function press(i) {
  if (over || (turn !== null && turn !== i) || (turn !== null && since === null)) return;
  // Pressing your own side ends your turn and starts the other player's.
  if (turn === i) { left[i] = cfg.turn ? cfg.min * 6e4 : rest(i) + cfg.inc * 1000; }
  turn = 1 - i; since = now(); beep(900, 0.05); draw();
}
let raf;
function draw() {
  cancelAnimationFrame(raf);
  if ($('chess').hidden) return;
  if (turn !== null && !over && rest(turn) <= 0) { left[turn] = 0; since = null; over = true; [0, 1, 2].forEach((n) => player.on && player.tone(player.now + n * 0.3, 700, 0.2, 0.9)); }
  for (const i of [0, 1]) {
    const b = $(`side-${i}`);
    b.dataset.on = turn === i; b.dataset.lost = over && turn === i;
    setText(b.querySelector('b'), show(rest(i)));
    setText(b.querySelector('span'), over ? (turn === i ? 'Time is up' : '') : turn === null ? 'Tap here to let the other player start' : turn !== i ? 'Waiting' : since === null ? 'Paused' : 'Tap when you have moved');
  }
  $('c-pause').textContent = turn !== null && since === null && !over ? 'Resume' : 'Pause';
  $('c-pause').disabled = turn === null || over;
  if (since !== null) raf = requestAnimationFrame(draw);
}
for (const i of [0, 1]) $(`side-${i}`).addEventListener('click', () => press(i));
$('c-pause').addEventListener('click', () => { if (since !== null) { left[turn] = rest(turn); since = null; } else since = now(); draw(); });
$('c-reset').addEventListener('click', () => { if (over || sure($('c-reset'))) { delete $('c-reset').dataset.sure; $('c-reset').textContent = 'Reset'; setup(cfg); draw(); } });
$('c-close').addEventListener('click', () => { if (turn !== null && !over && !sure($('c-close'))) return; delete $('c-close').dataset.sure; $('c-close').textContent = 'Close'; since = null; keepAwake('chess', false); player.suspend(); full(null); });
