// One press to pass the game on. Share: the system's own sheet where there is one (phones, Safari, Edge, Chrome on some
// desktops), and otherwise the words and the address go onto the clipboard, to be pasted anywhere. X: a post opens in a new
// tab with them filled in. Nothing here reaches any other place, and nothing is sent anywhere unless the player sends it.
/** This copy's own address (its page, without the query): where the game's own links go — the daily page, back to the city. */
export const site = () => location.origin + location.pathname.replace(/index\.html$/, '');
/** The game's home on the web. */
export const HOME = 'https://unstained.io/';
const LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|::1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|.+\.(localhost|local|test))$/;
/** The address a link that is passed on carries: always the game's home — from the Pages address, itch.io or a preview alike —
 *  except for a copy run on this machine or the local network, which passes its own (a link made while testing opens what is tested). */
export const home = () => (LOCAL.test(location.hostname) ? site() : HOME);

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* (a page in a frame, an old browser: the old way) */ }
  try { const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;opacity:0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch { return false; }
}
/** 'shared' | 'cancelled' | 'copied' | 'failed' */
export async function share({ title = '', text = '', url = '' }) {
  if (navigator.share) { try { await navigator.share({ title, text, url }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; } }
  return (await copy(url ? `${text}\n${url}` : text)) ? 'copied' : 'failed';
}
export function postX(text, url, via = '') { window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}${url ? `&url=${encodeURIComponent(url)}` : ''}${via ? `&via=${encodeURIComponent(via)}` : ''}`, '_blank', 'noopener'); }
/** A picture, shared: as a file where the system can take one (phones), else onto the clipboard, else saved. → 'shared' | 'cancelled' | 'copied' | 'saved' */
export async function shareImage({ blob, name, title = '', text = '', url = '' }) {
  const file = typeof File !== 'undefined' ? new File([blob], name, { type: blob.type || 'image/png' }) : null;
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title, text: url ? `${text}\n${url}` : text }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; } }
  if (await copyImage(blob)) return 'copied';
  download(blob, name); return 'saved';
}
export async function copyImage(blob) { try { if (typeof ClipboardItem === 'undefined') return false; await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]); return true; } catch { return false; } }
export function download(blob, name) { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 8000); }
export function open(url) { if (url) window.open(url, '_blank', 'noopener'); }
