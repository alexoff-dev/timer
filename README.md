# Timer

Timers for everyday use, as a web app for iPhone, tablet and computer.

**Open it:** https://alexoff-dev.github.io/timer/

## Stretching

Ticks every second while you stretch. Two low beeps start the break, one high beep starts the next round. Stretch time, break time and rounds are adjustable.

## Cooking

- Any number of named timers at once, each with pause, +1 min and its own ring
- Recipes with steps. Going to the next step does not stop a running timer, so the water can boil while you make the sauce
- Several recipes at the same time, each in its own colour
- Finish together: the longest dish starts first and the app rings when each of the others should start
- A finished timer rings until you answer it and shows how long ago it ended

Recipes and settings are stored on the device where you enter them.

## On iPhone

Open the link in Safari, then Share, then Add to Home Screen. Keep the app open while a timer runs: a web app cannot ring while the iPhone is locked or another app is in front. The app stops the screen from locking by itself (iOS 18.4 or newer for the Home Screen version).

If an iPhone on iOS 26 plays no sound from the Home Screen icon, open the link in Safari instead. Some iOS 26 versions have a known bug with sound in Home Screen web apps.

## Code

No frameworks and no build step.

| File | What it does |
| --- | --- |
| `app.js` | Tabs and shared settings |
| `sound.js` | Sound, silent switch, keeping the screen on |
| `timeline.js`, `intervals.js` | Stretching: rules, then screen |
| `kitchen.js`, `cooking.js` | Cooking: rules, then screen |
| `sw.js` | Works offline |

Sounds are queued ahead of time on the Web Audio clock, so they do not drift. Cooking timers store the time they end, so they stay right after a reload.

Tests: `node test/timeline.test.mjs && node test/kitchen.test.mjs`

The typeface is Anybody, under the SIL Open Font License (`fonts/OFL.txt`).
