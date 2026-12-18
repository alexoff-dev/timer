import assert from 'node:assert/strict';
import { pack, unpack, merge } from '../merge.js';
const empty = { recipes: [], workouts: [], brews: [], dates: [], zones: [] };
const r = (id, name, edited) => ({ id, name, steps: [{ text: 'Вари', sec: 60 }], ...(edited && { edited }) });
const trip = (d) => unpack(pack({ ...empty, ...d }));
let n = 0; const id = () => `new${++n}`;
assert.equal(trip({ recipes: [r('a', 'Ориз')] }).recipes[0].name, 'Ориз');
assert.equal(unpack('hello'), null); assert.equal(unpack('{"app":"other"}'), null); assert.equal(unpack('TIMER1:%%%'), null);
const go = (a, b) => merge({ ...empty, recipes: a }, trip({ recipes: b }), id);
assert.deepEqual(go([r('a', 'X')], [r('a', 'X')]).count, { added: 0, updated: 0, same: 1 });
assert.equal(go([r('a', 'Old')], [r('a', 'New', 5)]).out.recipes[0].name, 'New');
assert.equal(go([r('a', 'Mine', 9)], [r('a', 'Older', 5)]).out.recipes[0].name, 'Mine');
assert.equal(go([r('a', 'One')], [r('a', 'Two')]).out.recipes.length, 2);
assert.equal(trip({ recipes: [r('"><img>', 'bad id'), { id: 'x' }, null] }).recipes.length, 0);
assert.deepEqual(trip({ zones: ['Asia/Tokyo', '"><b>', 'No/Where'] }).zones, ['Asia/Tokyo']);
// A changed dose on this device is not an edit of the brew.
const brew = { id: 'v', name: 'V60', base: 15, steps: [{ text: 'Pour', sec: 30, g: 250 }] };
assert.equal(merge({ ...empty, brews: [{ ...brew, dose: 18 }] }, trip({ brews: [brew] }), id).count.same, 1);
console.log('merge ok');
