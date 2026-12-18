import './intervals.js';
import './cooking.js';
import { settings, applyAudioMode } from './sound.js';

/* Settings shared by every timer */
const boxes = [...document.querySelectorAll('[data-setting]')];
const show = () => boxes.forEach((b) => { b.checked = settings.read('timer.' + b.dataset.setting, b.dataset.setting === 'speak'); });
boxes.forEach((b) => b.addEventListener('change', () => { settings.write('timer.' + b.dataset.setting, b.checked); show(); applyAudioMode(); }));
show();

/* Tabs */
const tabs = [...document.querySelectorAll('[data-tab]')];
function open(id) {
  if (!tabs.some((t) => t.dataset.tab === id)) id = 'setup';
  for (const t of tabs) {
    const on = t.dataset.tab === id;
    on ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current');
    document.getElementById(t.dataset.tab).hidden = !on;
  }
  settings.write('timer.tab', id);
  scrollTo(0, 0);
  dispatchEvent(new Event('tabchange'));
}
tabs.forEach((t) => t.addEventListener('click', () => open(t.dataset.tab)));
open(settings.read('timer.tab', 'setup'));

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
