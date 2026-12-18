import { form, $, bigField, numberRow } from './ui.js';
import { run, getReady } from './runner.js';
import { total } from './sequence.js';
import { clock } from './kitchen.js';

function sequence(v) {
  const sub = v.endless ? 'Round {n}' : 'Round {n} of {N}';
  return {
    lead: v.ready ? getReady() : [], times: v.endless ? 0 : v.rounds, trimLast: true,
    body: [{ title: 'Stretch', sec: v.work, color: 'stretch', cue: 'go', tick: true, pull: 'grow', sub },
      { title: 'Break', sec: v.rest, color: 'break', cue: 'rest', tick: v.restTick, pull: 'shrink', sub }],
    doneText: `${clock(v.rounds * v.work * 1000)} of stretching`,
  };
}
$('s-fields').innerHTML = `<div class="times">${bigField('work', 'Stretch, seconds', 1, 3600, 5, 'stretch')}${bigField('rest', 'Break, seconds', 1, 3600, 5, 'break')}</div>${numberRow('rounds', 'Rounds', 1, 99, 1)}`;
form('form', 'timer.intervals', { work: 30, rest: 10, rounds: 10, endless: false, ready: true, restTick: false }, {
  changed(v) {
    $('rounds').closest('.row').classList.toggle('off', v.endless);
    $('rounds').disabled = v.endless;
    document.querySelectorAll('[data-step=rounds]').forEach((b) => (b.disabled = v.endless));
    const t = total(sequence(v));
    $('total').textContent = t === Infinity ? 'Runs until you stop it' : `${clock(t * 1000)} in total`;
  },
  start: (v) => run(sequence(v)),
});
