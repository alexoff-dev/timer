// Pure rules for cooking timers. Times are milliseconds; a running timer stores
// its deadline, so it stays right after a reload or a locked screen.
export const makeTimer = (id, label, sec, now, extra = {}) => ({ id, label, total: sec * 1000, deadline: now + sec * 1000, left: null, ...extra });
export const remaining = (t, now) => (t.left ?? t.deadline - now);
export const isRinging = (t, now) => t.left === null && t.deadline <= now;
export const pauseTimer = (t, now) => ({ ...t, left: Math.max(0, t.deadline - now), deadline: null });
export const resumeTimer = (t, now) => ({ ...t, deadline: now + t.left, left: null });
// On a timer that already rang, the extra time counts from now.
export function addTime(t, ms, now) {
  if (t.left !== null) return { ...t, left: t.left + ms, total: t.total + ms };
  return isRinging(t, now) ? { ...t, deadline: now + ms, total: ms } : { ...t, deadline: t.deadline + ms, total: t.total + ms };
}
export const recipeSeconds = (r) => r.steps.reduce((n, s) => n + (s.sec || 0), 0);
// Longest dish first with no wait; the rest wait so that all end together.
export function planTogether(recipes) {
  const sorted = [...recipes].sort((a, b) => recipeSeconds(b) - recipeSeconds(a));
  const most = sorted.length ? recipeSeconds(sorted[0]) : 0;
  return sorted.map((recipe) => ({ recipe, wait: most - recipeSeconds(recipe) }));
}
export function clock(ms, up = false) {
  const s = Math.max(0, up ? Math.floor(ms / 1000) : Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`;
}
export function words(sec) {
  if (!sec) return 'no timers';
  const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60;
  return [h && `${h} h`, m && `${m} min`, s && `${s} sec`].filter(Boolean).join(' ');
}
