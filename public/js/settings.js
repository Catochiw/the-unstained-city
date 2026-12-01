// What the player has chosen about sound, picture and handling. Kept in the browser, apart from the save (resetting the
// save leaves these alone). Anything may ask to be told of a change: settings.on((key, value) => …).
const KEY = 'unstained-city.citadel.settings.v1';
export const DEFAULTS = {
  volume: 0.8,          // everything
  sfx: 1,               // the fight's sounds, against the rest
  ambience: 1,          // wind, sea, fire, the room
  quality: 'auto',      // 'auto' (clarity is traded for frame rate when the machine falls behind) | 'low' | 'mid' | 'high'
  mood: 'dusk',         // 'dusk' | 'eclipse' (key M)
  sens: 1,              // how far the view turns for the mouse's travel
  fov: 60,              // degrees, top to bottom
  shake: 1,             // how hard blows throw the view about (0: not at all)
  legend: true,         // the keys shown at the foot of the screen
  debug: false,         // frame rate and position, top-left
  lang: firstLanguage(),  // the language everything is said in: 'zh', 'zh-Hant', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'pt', 'ru' (see game/lang.js)
};
/**
 * The language before the player has chosen one. Whoever already has a save here has been playing in Chinese — the game
 * spoke nothing else until now — and keeps it. Anyone else gets what their browser asks for: Chinese if it is among the
 * languages it lists, English otherwise. What is settled on the first visit is written down at once, so that it stays.
 */
function firstLanguage() {
  try { if (typeof localStorage !== 'undefined' && localStorage.getItem('unstained-city.citadel.save.v1')) return 'zh'; } catch { /* no storage */ }
  if (typeof navigator === 'undefined') return 'zh';
  for (const l of [navigator.language, ...(navigator.languages || [])]) { const c = langOf(l); if (c) return c; }
  return 'en';
}
/** One of the game's languages for a browser's language tag ('zh-TW' → 'zh-Hant', 'pt-BR' → 'pt', 'fr-CA' → 'fr'), or null. */
export function langOf(tag) {
  const l = String(tag || '').toLowerCase();
  if (/^zh-(tw|hk|mo)\b|^zh-hant/.test(l)) return 'zh-Hant';
  if (l.startsWith('zh')) return 'zh';
  const b = l.split('-')[0]; return ['en', 'ja', 'ko', 'es', 'fr', 'de', 'pt', 'ru'].includes(b) ? b : null;
}
class Settings {
  constructor() {
    this.v = { ...DEFAULTS }; this.fns = new Set();
    try {
      const q = JSON.parse(localStorage.getItem(KEY) || 'null'); if (q && typeof q === 'object') for (const k of Object.keys(DEFAULTS)) if (typeof q[k] === typeof DEFAULTS[k]) this.v[k] = q[k];
      if (!q || typeof q.lang !== 'string') localStorage.setItem(KEY, JSON.stringify(this.v));      // (the language settled on the first visit is kept)
    } catch { /* no storage: the defaults */ }
  }
  get(k) { return this.v[k]; }
  set(k, val) {
    if (!(k in DEFAULTS) || this.v[k] === val) return;
    this.v[k] = val; try { localStorage.setItem(KEY, JSON.stringify(this.v)); } catch { /* play on without keeping it */ }
    for (const f of this.fns) f(k, val);
  }
  defaults() { for (const k of Object.keys(DEFAULTS)) if (k !== 'lang') this.set(k, DEFAULTS[k]); }      // (the language is not a default to go back to)
  on(fn) { this.fns.add(fn); return () => this.fns.delete(fn); }
}
export const settings = new Settings();
if (typeof window !== 'undefined') window.__settings = settings;
