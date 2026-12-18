// Send saved lists to another device, or add lists that came from one.
import { $, uid, setText } from './ui.js';
import { settings } from './sound.js';
import { pack, unpack, merge } from './merge.js';
import { recipeList } from './cooking.js';
import { workouts, brews } from './plans.js';
import { dateList, zoneList } from './clocks.js';

const here = () => ({ recipes: recipeList(), workouts: workouts.all(), brews: brews.all(), dates: dateList(), zones: zoneList() });
const tell = (id, text) => { setText($(id), text); $(id).hidden = !text; };

$('t-share').addEventListener('click', async () => {
  const file = new File([pack(here())], 'timer-lists.txt', { type: 'text/plain' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  tell('t-sent', 'Saved as timer-lists.txt. Send that file to your other device.');
});
$('t-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(pack(here())); tell('t-sent', 'Code copied. Send it to your other device, for example in a message to yourself.'); }
  catch { tell('t-sent', 'This browser did not allow copying. Use Send a file instead.'); }
});

let ready = null;
const things = (n) => `${n} ${n === 1 ? 'item' : 'items'}`;
function look(input) {
  ready = null; $('t-add').hidden = true;
  if (!input.trim()) return tell('t-found', '');
  const there = unpack(input);
  if (!there) return tell('t-found', 'This is not a Timer file or code. Copy the whole code, starting with TIMER1.');
  const { out, count } = merge(here(), there, uid);
  const parts = [count.added && `${things(count.added)} to add`, count.updated && `${things(count.updated)} with a newer version`, count.same && `${things(count.same)} with nothing to change`].filter(Boolean);
  tell('t-found', parts.length ? `Found ${parts.join(', ')}.` : 'There is nothing in it.');
  if (count.added || count.updated) { ready = out; $('t-add').hidden = false; }
  $(ready ? 't-add' : 't-found').scrollIntoView({ block: 'center' });
}
$('t-code').addEventListener('input', (e) => look(e.target.value));
$('t-file').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) look(f.size < 5e6 ? await f.text() : 'x'); });
$('t-add').addEventListener('click', () => {
  if (!ready) return;
  for (const [k, v] of Object.entries(ready)) settings.write('timer.' + k, v);
  if (JSON.stringify(settings.read('timer.recipes', null)) !== JSON.stringify(ready.recipes)) return tell('t-found', 'This browser could not save the lists. Private browsing may be on.');
  try { sessionStorage.setItem('timer.added', '1'); } catch {}
  location.reload();   // every tool reads its list again
});
try { if (sessionStorage.getItem('timer.added')) { sessionStorage.removeItem('timer.added'); tell('t-found', 'Added. Your lists are up to date on this device.'); } } catch {}
