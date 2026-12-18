import { settings, applyAudioMode, speaks } from './sound.js';
import { $, esc, tint, calm, timeOfDay } from './ui.js';
import { run, unfinished } from './runner.js';
import './intervals.js';
import './plans.js';
import './sessions.js';
import './chess.js';
import './transfer.js';
import { stopwatchRuns } from './clocks.js';
import { cookingNow } from './cooking.js';

/* Settings shared by every timer */
const boxes = [...document.querySelectorAll('[data-setting]')];
const show = () => boxes.forEach((b) => { b.checked = b.dataset.setting === 'speak' ? speaks() : settings.read('timer.' + b.dataset.setting, false); });
boxes.forEach((b) => b.addEventListener('change', () => { settings.write('timer.' + b.dataset.setting, b.checked); show(); applyAudioMode(); }));
show();

/* Each tool has its own address, such as #cooking, so it can be bookmarked. */
const tools = [...document.querySelectorAll('[data-tool]')];
let current = null;
function display(tool) {
  for (const t of tools) t.hidden = t !== tool;
  $('tabs').hidden = tool === tools[0];
  scrollTo(0, 0);
  current = tool;
  tint();
  dispatchEvent(new Event('toolchange'));
}
// The row on the home screen grows into the heading of the tool, and back.
async function open() {
  const name = location.hash.slice(1), tool = tools.find((t) => t.dataset.tool === name) || tools[0];
  if (tool === current) return;
  if (!current || calm() || document.body.dataset.view || !document.startViewTransition) return display(tool);
  const inner = tool === tools[0] ? current : tool, row = document.querySelector(`#home [href="#${inner.dataset.tool}"]`), head = inner.querySelector('h1');
  const [from, to] = tool === tools[0] ? [head, row] : [row, head];
  from.style.viewTransitionName = 'tool';
  const move = document.startViewTransition(() => { from.style.viewTransitionName = ''; display(tool); to.style.viewTransitionName = 'tool'; });
  try { await move.finished; } catch {}
  to.style.viewTransitionName = '';
}
const clockNow = () => { $('h-time').textContent = timeOfDay(new Date()); };
clockNow(); setInterval(clockNow, 5000);
function status() {
  setStatus('cooking', cookingNow());
  setStatus('stopwatch', stopwatchRuns() ? 'Running' : '');
  const u = unfinished();
  $('resume').hidden = !u;
  if (u) $('resume').innerHTML = `<span>${esc(u.seq.name)} is not finished</span><button type="button">Continue</button>`;
}
function setStatus(tool, text) { document.querySelector(`[data-status=${tool}]`).textContent = text; }
$('resume').addEventListener('click', (e) => { const u = e.target.tagName === 'BUTTON' && unfinished(); if (u) run(u.seq, u.at); });
addEventListener('hashchange', open);
addEventListener('toolchange', status);
open();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
