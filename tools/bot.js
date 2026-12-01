// A sparring bot for the headless page: plays the pilgrim by reading the warden's threat, so the rules can be checked.
//   node tools/bot.js [--mode=parry|block|dodge|idle] [--secs=40] [--snap=out/shots/bot]   (page must be open: run tools/shot.js first)
import fs from 'node:fs';
import WebSocket from 'ws';
const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; }));
const PORT = flags.port || 9333, list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const target = list.find((t) => t.type === 'page' && t.url.startsWith('http://localhost:8790'));
if (!target) { console.error('open the page first with tools/shot.js'); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 });
await new Promise((r) => ws.on('open', r));
let seq = 0; const pending = new Map();
ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails)); return r.result.result.value; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mode = flags.mode || 'parry', secs = +(flags.secs || 40);
// the page may still be loading (a fresh browser), and a foe's model and moves are fetched when first asked for
for (let i = 0; i < 160; i++) { if (await ev('!!(window.__c && __c.duel && __c.state && __c.state.world && window.__texReady)').catch(() => false)) break; await sleep(500); }
for (let i = 0; i < 40; i++) { const r = await ev(`__c.duel.goto('${flags.enc || 'bridgehead'}')`).catch(() => null); if (r === (flags.enc || 'bridgehead')) break; await sleep(500); }
// a result or fallen screen left over from an earlier run is dismissed the way a player would
await ev(`(async () => { const d = __c.duel; for (let i = 0; i < 3 && (d.mode === 'dead' || d.mode === 'result'); i++) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true })); await new Promise((r) => setTimeout(r, 700)); } return d.mode; })()`);
await ev(`(async () => {
  const c = __c, p = c.player, d = c.duel; if (window.__bot) clearInterval(window.__bot);
  ${flags.keep ? '' : 'localStorage.clear(); __game.reset();'}
  if (d.mode === 'duel') d.disengage();
  ${flags.rank ? `__game.p.blood = ${+flags.rank};` : ''}
  { const went = await d.goto('${flags.enc || 'bridgehead'}'); if (went !== '${flags.enc || 'bridgehead'}') return 'cannot go there: ' + went; }
  const log = window.__log = []; if (!window.__logOn) { window.__logOn = 1; __bus.on('*', (e, x) => { if (e !== 'swing') window.__log.push([+(performance.now() / 1000).toFixed(2), e, JSON.stringify(x).slice(0, 110)]); }); }
  const key = (code, down = true) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
  let done = null, held = false, seqT = 0, seqI = 0, moved = 0, plan = { id: null }; const mode = '${mode}', combo = '${flags.combo || 'JLJ'}', react = ${+(flags.react ?? 0.22)}, spread = ${+(flags.spread ?? 0.09)}, pre = ${+(flags.pre ?? 0.25)}, uniform = ${!!flags.uniform}, endless = ${!!flags.endless};
  window.__tries = []; if (!window.__triesOn) { window.__triesOn = 1; __bus.on('*', (e) => { if (!['parry', 'hurt', 'block', 'dodge'].includes(e)) return; const T = window.__tries, l = T[T.length - 1]; if (l && !l.out && performance.now() - l.t < 900) l.out = e; }); }
  window.__bot = setInterval(() => {
    const w = d.warden, th = w.threat, dist = d.distTo();
    if (d.mode !== 'duel') { if (held) { key('KeyU', false); held = false; } for (const k of ['KeyW', 'KeyS', 'KeyA']) key(k, false); return; }
    // keep close
    if (dist > 3.6 && w.state !== 'rising') key('KeyW'); else key('KeyW', false);
    if (endless && d.mode === 'duel') { w.poise = -99; if (w.hp < w.hpMax * 0.8) w.hp = w.hpMax; d.pl.hp = Math.max(d.pl.hp, 200); d.pl.wrath = 0; d.pl.shield = 5; d.pl.shieldBroken = false; }      // (for measuring: nobody wins)
    if (mode === 'human' || mode === 'humanU') {
      // a player with human hands: answers each blow once, a little early or late, not always in the best direction, and sometimes
      // has a cut at the foe while it is still winding up. Every try is noted with how it came out.
      if (mode === 'humanU' && !held) { key('KeyU'); held = true; }
      if (th) {
        const id = w.blowName + ':' + w.si + ':' + (w.def && w.def.id);
        if (plan.id !== id) {
          const g = (Math.random() + Math.random() + Math.random() - 1.5) / 1.5, r = Math.random(), keys = th.keys || [], wrong = ['J', 'L', 'I', 'K'].filter((k) => !keys.includes(k));
          plan = { id, at: uniform ? -0.1 + Math.random() * 0.72 : (th.strike || 0.38) - react + g * spread, cls: !keys.length ? 'none' : r < 0.8 ? 'primary' : r < 0.92 && keys[1] ? 'secondary' : wrong.length ? 'wrong' : 'primary', pre: Math.random() < pre, preDone: false, done: false };
          plan.key = plan.cls === 'primary' ? keys[0] : plan.cls === 'secondary' ? keys[1] : plan.cls === 'wrong' ? wrong[Math.floor(Math.random() * wrong.length)] : null;
        }
        if (plan.pre && !plan.preDone && th.hold > 0.15 && !th.released && dist < 3.4) { plan.preDone = true; key('Key' + (th.keys[0] || 'J')); }
        const fire = (p, blow, eta) => { if (d.mode !== 'duel') return;
          if (p.cls === 'none') { key('KeyA'); key('Space'); setTimeout(() => { key('Space', false); key('KeyA', false); }, 260); } else key('Key' + p.key);
          window.__tries.push({ blow, cls: p.cls, key: p.key, at: +p.at.toFixed(3), eta: +eta.toFixed(3), pre: p.preDone, out: null, t: performance.now() }); };
        if (!plan.done && plan.at >= 0.02 && th.eta <= plan.at) { plan.done = true; fire(plan, w.blowName, th.eta); }
        else if (!plan.done && plan.at < 0.02 && th.eta < 0.05) { plan.done = true; const p = plan, blow = w.blowName, late = plan.at; setTimeout(() => fire(p, blow, late), Math.max(0, (th.eta - plan.at) * 1000)); }
      }
      if (w.vulnerable && dist < 3.42) { const now = performance.now(); if (now - seqT > 375) { seqT = now; key('Key' + combo[seqI % combo.length]); seqI++; } } else seqI = 0;
      if (d.pl.wrath >= 1 && (w.state === 'guard' || w.state === 'blow')) key('KeyQ');
      return;
    }
    if (th) {
      const id = w.blowName + ':' + w.si;
      if (mode === 'parry' && th.parry) { if (done !== id && th.eta < 0.17) { done = id; key('Key' + th.key); } }
      else if (mode === 'dodge' || (mode === 'parry' && !th.parry && !th.block)) { if (done !== id && th.eta < 0.2) { done = id; key('KeyA'); key('Space'); setTimeout(() => { key('Space', false); key('KeyA', false); }, 260); } }
      else if (mode !== 'idle') { if (!held) { key('KeyU'); held = true; } }
    } else if (held) { key('KeyU', false); held = false; }
    if (w.vulnerable && dist < 3.42) { const now = performance.now(); if (now - seqT > 375) { seqT = now; key('Key' + combo[seqI % combo.length]); seqI++; } } else seqI = 0;
    if (d.pl.wrath >= 1 && w.state === 'guard') key('KeyQ');
  }, 16);
  return 'bot on: ' + mode;
})()`);
// --probe: follow the point of the warden's sword and its hands every frame, to find any moment the motion jumps
if (flags.probe) await ev(`(() => { const d = __c.duel, w = d.warden, P = window.__probe = []; let last = -1; const tick = () => { if (window.__probeOff) return; requestAnimationFrame(tick); if (!w.alive || w.time === last) return; last = w.time; const r = w.actor.rig.w, t = r.weapon.tip, h = r.hips; P.push([w.time, w.state, t[0], t[1], t[2], h[0], h[1], h[2], r.miss.R, r.miss.L, w.m.out[27], d.stop > 0 ? 1 : 0]); }; window.__probeOff = false; tick(); return 1; })()`);
const t0 = Date.now(); let shots = 0;
while (Date.now() - t0 < secs * 1000) {
  await sleep(1000);
  const s = await ev(`(() => { const d = __c.duel, w = d.warden; return { mode: d.mode, w: w.state, whp: Math.round(w.hp) + '/' + w.hpMax, hp: Math.round(d.pl.hp), sh: d.pl.shield, wrath: +d.pl.wrath.toFixed(2), err: window.__err || null }; })()`);
  if (flags.snap && shots < 12 && (Date.now() - t0) / 1000 > shots * (secs / 12)) { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); fs.writeFileSync(`${flags.snap}-${++shots}.jpg`, Buffer.from(r.result.data, 'base64')); }
  if (s.err) { console.log('ERR', s.err); break; }
  if (s.mode === 'result' || s.mode === 'dead') { console.log('ended:', JSON.stringify(s)); break; }
}
const log = await ev('window.__log');
const counts = {}; for (const [, e] of log) counts[e] = (counts[e] || 0) + 1;
console.log('events:', JSON.stringify(counts));
for (const l of log.filter((l) => ['break', 'victory', 'defeat', 'hit', 'hurt', 'parry', 'engage'].includes(l[1])).slice(0, +(flags.lines || 40))) console.log(l.join('  '));
console.log('final', JSON.stringify(await ev(`(() => { const d = __c.duel, w = d.warden, g = __game; return { mode: d.mode, w: w.state, whp: w.hp, hp: d.pl.hp, stats: d.stats, level: g.level, gold: g.gold, points: g.points }; })()`)));
if (flags.probe) {
  const P = await ev('window.__probeOff = true; window.__probe'), S = await ev('__c.duel.warden.S'), rows = [];
  for (let i = 2; i < P.length; i++) {
    const a = P[i - 2], b = P[i - 1], c = P[i], d1 = b[0] - a[0], d2 = c[0] - b[0]; if (d1 < 0.004 || d2 < 0.004 || d1 > 0.05 || d2 > 0.05) continue;
    const v1 = Math.hypot(b[2] - a[2], b[3] - a[3], b[4] - a[4]) / d1, v2 = Math.hypot(c[2] - b[2], c[3] - b[3], c[4] - b[4]) / d2;
    const acc = Math.hypot((c[2] - b[2]) / d2 - (b[2] - a[2]) / d1, (c[3] - b[3]) / d2 - (b[3] - a[3]) / d1, (c[4] - b[4]) / d2 - (b[4] - a[4]) / d1) / d2;
    const hv = Math.hypot((c[5] - b[5]) / d2 - (b[5] - a[5]) / d1, (c[6] - b[6]) / d2 - (b[6] - a[6]) / d1, (c[7] - b[7]) / d2 - (b[7] - a[7]) / d1) / d2;
    rows.push({ t: c[0], from: b[1], to: c[1], v: Math.max(v1, v2), acc, hv, missR: c[8] / S, missL: c[10] > 0.9 ? c[9] / S : 0, stop: c[11] || b[11] });
  }
  const top = (key, n = 12) => rows.slice().sort((x, y) => y[key] - x[key]).slice(0, n);
  console.log(`probe: ${P.length} frames, ${rows.length} measured · point of the sword: top speed ${Math.max(...rows.map((r) => r.v)).toFixed(1)} m/s`);
  console.log('hardest changes in the point\'s speed (m/s², state before → after, *: in a hit-stop):'); for (const r of top('acc')) console.log(`  ${Math.round(r.acc)}  ${r.from} → ${r.to}${r.stop ? ' *' : ''}  v=${r.v.toFixed(1)}`);
  console.log('hardest changes in the hips\' speed (m/s²):'); for (const r of top('hv', 6)) console.log(`  ${Math.round(r.hv)}  ${r.from} → ${r.to}${r.stop ? ' *' : ''}`);
  const by = {}; for (const r of rows) { const k = r.to; by[k] = by[k] || { n: 0, acc: 0, mR: 0, mL: 0 }; by[k].n++; by[k].acc = Math.max(by[k].acc, r.acc); by[k].mR = Math.max(by[k].mR, r.missR); by[k].mL = Math.max(by[k].mL, r.missL); }
  console.log('by state: frames · worst m/s² · worst reach miss of right / left hand (cm, at a man\'s size)'); for (const [k, v] of Object.entries(by)) console.log(`  ${k.padEnd(11)} ${String(v.n).padStart(5)}  ${String(Math.round(v.acc)).padStart(6)}  ${(v.mR * 100).toFixed(1)} / ${(v.mL * 100).toFixed(1)}`);
}
if (mode === 'human' || mode === 'humanU') {
  const T = (await ev('window.__tries')).filter((t) => t.cls !== 'none'), pct = (a) => (a.length ? Math.round(100 * a.filter((t) => t.out === 'parry').length / a.length) + '% of ' + a.length : '—');
  console.log(`tries: ${T.length} · turned aside: ${pct(T)} · by direction: head-on ${pct(T.filter((t) => t.cls === 'primary'))}, the other that meets it ${pct(T.filter((t) => t.cls === 'secondary'))}, wrong ${pct(T.filter((t) => t.cls === 'wrong'))}`);
  const B = [[0.55, 9, 'more than 0.55 s before it lands'], [0.48, 0.55, '0.48–0.55 before'], [0.42, 0.48, '0.42–0.48'], [0.36, 0.42, '0.36–0.42'], [0.3, 0.36, '0.30–0.36'], [0.2, 0.3, '0.20–0.30'], [0.1, 0.2, '0.10–0.20'], [0, 0.1, '0.00–0.10'], [-0.06, 0, 'up to 0.06 after it has landed'], [-9, -0.06, 'later than that']];
  for (const [lo, hi, label] of B) { const a = T.filter((t) => t.cls !== 'wrong' && t.eta >= lo && t.eta < hi); if (a.length) console.log(`  pressed ${label}: ${pct(a)}${a.some((t) => t.pre) ? ' · after a cut at its wind-up: ' + pct(a.filter((t) => t.pre)) : ''}  [else: ${[...new Set(a.filter((t) => t.out !== 'parry').map((t) => t.out || 'nothing'))].join(', ')}]`); }
}
await ev('clearInterval(window.__bot); 1');
ws.close();
