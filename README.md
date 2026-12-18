# Stretch timer

A web app for timing stretching exercises and the breaks between them.

**Open it:** https://alexoff-dev.github.io/stretch-timer/

1. Ticks every second while you stretch
2. Two low beeps: take a break
3. One high beep: the next stretch starts

Stretch time, break time and number of rounds are adjustable and remembered on each device.

## On iPhone

Open the link in Safari, then Share, then Add to Home Screen. Keep the app open while you use it; it stops the screen from locking by itself (iOS 18.4 or newer for the Home Screen version).

If an iPhone on iOS 26 plays no sound from the Home Screen icon, open the link in Safari instead. Some iOS 26 versions have a known bug with sound in Home Screen web apps.

## How it works

No frameworks and no build step. `timeline.js` decides which sound belongs on which second, and `app.js` queues those sounds ahead of time on the Web Audio clock, so ticks do not drift. `sw.js` makes it work offline.

Tests: `node test/timeline.test.mjs`

The typeface is Anybody, under the SIL Open Font License (`fonts/OFL.txt`).
