// Shared sound and screen helpers.
export const settings = {
  read(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  write(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} },
};

// iPhone: "playback" is heard even with the silent switch on; "ambient" mixes with music but obeys the switch.
export function applyAudioMode() {
  try { if (navigator.audioSession) navigator.audioSession.type = settings.read('timer.mix', false) ? 'ambient' : 'playback'; } catch {}
}

export class Player {
  ctx = null; queued = []; onstate = () => {};
  get now() { return this.ctx ? this.ctx.currentTime : 0; }
  get on() { return this.ctx?.state === 'running'; }

  // Call from a tap. resume() can hang on some iOS versions, so check that the clock really moves.
  async wake() {
    applyAudioMode();
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.out = this.ctx.createDynamicsCompressor();
      this.out.connect(this.ctx.destination);
      this.ctx.onstatechange = () => this.onstate();
    }
    const ctx = this.ctx, from = ctx.currentTime;
    Promise.resolve(ctx.resume()).catch(() => {});
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 50));
      if (ctx.state === 'running' && ctx.currentTime > from) return true;
    }
    return false;
  }
  suspend() { return this.ctx?.suspend().catch(() => {}); }
  drop() { this.silence(); this.ctx?.close().catch(() => {}); this.ctx = null; }

  tone(at, freq, len, gain, type = 'sine') {
    const { ctx } = this, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
    if (len > 0.1) g.gain.setValueAtTime(gain, at + len - 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(this.out);
    o.start(at); o.stop(at + len + 0.02);
    this.queued.push(o);
    o.onended = () => { this.queued = this.queued.filter((x) => x !== o); };
  }
  // A struck sound that fades away.
  bell(at, freq, len, gain) {
    const { ctx } = this, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(this.out);
    o.start(at); o.stop(at + len);
    this.queued.push(o);
    o.onended = () => { this.queued = this.queued.filter((x) => x !== o); };
  }
  silence() {
    for (const o of this.queued) { o.onended = null; try { o.stop(); } catch {} o.disconnect(); }
    this.queued = [];
  }
}

// iPhone allows speech only after it was first used in a tap.
let primed = false;
export function primeSpeech() {
  if (primed || !window.speechSynthesis) return;
  primed = true; speechSynthesis.speak(new SpeechSynthesisUtterance(' '));
}
export function say(text) {
  if (!settings.read('timer.speak', true) || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = /[а-я]/i.test(text) ? 'bg-BG' : 'en-GB';
  speechSynthesis.speak(u);
}

// The screen stays on while anything is holding it.
const holders = new Set();
let lock = null;
async function lockScreen() {
  if (lock && !lock.released) return;
  try { lock = await navigator.wakeLock?.request('screen'); if (!holders.size) releaseScreen(); } catch {}
}
function releaseScreen() { lock?.release().catch(() => {}); lock = null; }
export function keepAwake(who, yes) {
  yes ? holders.add(who) : holders.delete(who);
  holders.size ? lockScreen() : releaseScreen();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && holders.size) lockScreen(); });
