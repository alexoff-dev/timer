# Timer

Timers and clocks for everyday use, as a web app for iPhone, tablet and computer.

**Open it:** https://alexoff-dev.github.io/timer/

| Tool | What it does |
| --- | --- |
| Stretching | Ticks every second, two low beeps for a break, one high beep for the next round. Times change in steps of 1 or 5 seconds |
| Workout | Named exercises, said aloud if you turn that on. Tabata, HIIT, EMOM and circuits included, all editable |
| Cooking | Any number of timers, recipes with steps, several recipes at once, dishes that finish together |
| Coffee | V60, 4:6, AeroPress, French press and espresso with scale targets that follow the dose |
| Focus | Work blocks with short and long breaks |
| Breathing | Breathing patterns with soft tones, or a quiet bell |
| Stopwatch | Laps, fastest and slowest; keeps counting while the phone is locked |
| Countdown | Set hours, minutes and seconds; rings for a minute or until you stop it |
| Days until | Days and hours to any date |
| World clock | Any city, with the difference from local time |
| Bedside clock | Dim red digits on black |
| Children's timer | A coloured disc that shrinks |
| Chess and games | Two-player clock, with added seconds or new time for every turn |
| Astro frames | Counts exposures, shows total light and the finish time, on a dark red screen |

Each tool has its own address, for example https://alexoff-dev.github.io/timer/#cooking. What you enter is stored on the device where you enter it. **Move my lists to another device** on the home screen sends recipes, workouts, brews, dates and cities as a file or a code.

## On iPhone

Open the link in Safari, then Share, then Add to Home Screen. Keep the app open while a timer runs: a web app cannot ring while the iPhone is locked or another app is in front. The app stops the screen from locking by itself (iOS 18.4 or newer for the Home Screen version).

On an iPhone, speech interrupts other sound for a moment, so "Say names aloud" is off there until you turn it on.

If an iPhone on iOS 26 plays no sound from the Home Screen icon, open the link in Safari instead. Some iOS 26 versions have a known bug with sound in Home Screen web apps.

## Code

No frameworks and no build step.

| File | What it does |
| --- | --- |
| `app.js` | Home screen, moving between tools, shared settings |
| `ui.js`, `sound.js` | Shared form parts; sound, speech and keeping the screen on |
| `sequence.js`, `runner.js` | Runs any sequence of phases on the full screen: rules, then screen |
| `intervals.js`, `plans.js`, `sessions.js` | Tools built on that: stretching; workout and coffee; focus, breathing, astro and children |
| `kitchen.js`, `cooking.js` | Cooking: rules, then screen |
| `clocks.js`, `chess.js` | Clocks and the chess clock |
| `merge.js`, `transfer.js` | Moving lists between devices: rules, then screen |
| `sw.js` | Works offline |

Sounds are queued ahead of time on the Web Audio clock, so they do not drift. Real time drives every timer, so losing the sound never stops it.

Tests: `node test/sequence.test.mjs && node test/kitchen.test.mjs && node test/merge.test.mjs`

Coffee starting points: James Hoffmann's one-cup V60, AeroPress and French press, and Tetsu Kasuya's 4:6 method.

The typeface is Anybody, under the SIL Open Font License (`fonts/OFL.txt`).
