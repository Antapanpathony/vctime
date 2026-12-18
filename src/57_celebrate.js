// ============================================================================
// JACKPOTS: the moment a bet moons. Full-screen celebration with a rolling
// counter, confetti and a fanfare. Queued by the sim in G.celebs.
// ============================================================================
const CELEB = { cur: null, born: 0, parts: [] };
const MOON_TITLES = [
  [1000, 'GENERATIONAL'], [250, 'FUND RETURNER'], [100, 'HUNDRED-BAGGER'], [50, 'MOONSHOT'], [25, 'BREAKOUT'], [10, 'TEN-BAGGER'], [0, 'BIG WIN'],
];
function moonTitle(c) {
  if (c.kind === 'exit') return c.val >= 1e9 ? 'BILLION-DOLLAR EXIT' : c.moic >= 50 ? 'LEGENDARY EXIT' : 'PAYDAY';
  if (c.val >= 1e9) return 'BILLION-DOLLAR STAKE';
  for (const [m, t] of MOON_TITLES) if (c.moic >= m) return t;
  return 'BIG WIN';
}
function celebActive() { return !!(CELEB.cur || (G && G.celebs && G.celebs.length)); }
function popCeleb() {
  if (CELEB.cur || !G || !G.celebs || !G.celebs.length) return;
  // several milestones for the same company in one skip: show only the biggest
  const c = G.celebs.shift();
  for (let i = G.celebs.length - 1; i >= 0; i--) if (G.celebs[i].sid === c.sid && G.celebs[i].kind === c.kind) { const o = G.celebs.splice(i, 1)[0]; if (o.val > c.val) Object.assign(c, o); }
  CELEB.cur = c; CELEB.born = UI.t; CELEB.parts = [];
  const n = c.val >= 1e9 ? 260 : c.moic >= 100 ? 200 : 140;
  const cols = [C.gold, C.green, C.blue, C.purple, C.amber, C.teal, '#ff8a9b', '#ffffff'];
  for (let i = 0; i < n; i++) {
    const a = Math.random(), side = i % 2 ? 1 : -1;
    CELEB.parts.push({ x: W / 2 + side * 520, y: H - 40, vx: -side * (180 + 520 * Math.random()), vy: -(420 + 520 * Math.random()), r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 14, col: cols[i % cols.length], w: 5 + 6 * a, h: 3 + 5 * Math.random() });
  }
  fanfare(c);
}
function closeCeleb() { CELEB.cur = null; popCeleb(); }
function fanfare(c) {
  if (!S.sound) return;
  try {
    if (!_ac) _ac = new (window.AudioContext || window.webkitAudioContext)();
    const big = c.val >= 1e9 || c.moic >= 100;
    const notes = big ? [523, 659, 784, 1047, 784, 1047, 1319, 1568] : [523, 659, 784, 1047, 1319];
    let t = _ac.currentTime;
    notes.forEach((f, i) => {
      const d = i === notes.length - 1 ? 0.6 : 0.11;
      for (const mul of [1, 1.5]) {
        const o = _ac.createOscillator(), g = _ac.createGain();
        o.type = mul === 1 ? 'square' : 'triangle'; o.frequency.value = f * mul;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(mul === 1 ? 0.035 : 0.025, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(_ac.destination); o.start(t); o.stop(t + d + 0.02);
      }
      t += d * 0.9;
    });
  } catch (e) { /* audio is optional */ }
}
function drawCeleb() {
  popCeleb();
  const c = CELEB.cur; if (!c) return;
  const age = UI.t - CELEB.born, dt = UI.dt;
  // backdrop + rays
  ctx.fillStyle = `rgba(4,8,13,${Math.min(0.86, age * 3)})`; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(W / 2, 300); ctx.rotate(age * 0.25);
  for (let i = 0; i < 16; i++) {
    ctx.rotate(Math.PI / 8);
    const g = ctx.createLinearGradient(0, 0, 0, -700); g.addColorStop(0, 'rgba(242,184,75,0.22)'); g.addColorStop(1, 'rgba(242,184,75,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-60, -700); ctx.lineTo(60, -700); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // confetti
  for (const p of CELEB.parts) {
    p.vy += 620 * dt; p.vx *= 1 - 0.6 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
    if (p.y > H + 20) continue;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.col; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
  }
  // card
  const pop = age < 0.25 ? 0.6 + 0.4 * (1 - Math.pow(1 - age / 0.25, 3)) + 0.08 * Math.sin(age / 0.25 * Math.PI) : 1;
  ctx.save(); ctx.translate(W / 2, 330); ctx.scale(pop, pop);
  const w = 720, h = 380;
  ctx.shadowColor = C.gold; ctx.shadowBlur = 40; box(-w / 2, -h / 2, w, h, C.bg2, C.gold, 16); ctx.shadowBlur = 0;
  const title = moonTitle(c);
  T(title, 0, -h / 2 + 46, { s: 30, w: 900, c: C.gold, a: 'center' });
  sectorDot(-measure(c.name, 22, 800) / 2 - 14, -h / 2 + 90, c.sector, 6);
  T(c.name, 0, -h / 2 + 90, { s: 22, w: 800, a: 'center' });
  const k = clamp((age - 0.2) / 1.4, 0, 1), ease = 1 - Math.pow(1 - k, 3);
  const shown = c.invested + (c.val - c.invested) * ease;
  const shake = k < 1 ? (Math.random() - 0.5) * 3 : 0;
  T(fm(shown), shake, -h / 2 + 168, { s: 68, w: 900, mono: true, c: k >= 1 ? C.green : C.text, a: 'center' });
  T(c.kind === 'exit' ? `cash back to your LPs from a ${fm(c.invested)} bet` : `your ${fm(c.invested)} stake, marked to the last round`, 0, -h / 2 + 216, { s: 14, c: C.dim, a: 'center' });
  const mx = c.invested > 0 ? c.val / c.invested : 0;
  T(fx(mx * ease + (1 - ease), mx >= 100 ? 0 : 1), 0, -h / 2 + 268, { s: 44, w: 900, c: C.gold, a: 'center', mono: true });
  const sub = c.kind === 'exit' ? `${c.label} at ${fm(c.ev)}.` : c.pub ? `Public, market cap ${fm(c.ev)}.` : `Company now valued at ${fm(c.ev)}.`;
  T(sub, 0, -h / 2 + 310, { s: 14, c: C.text, a: 'center' });
  ctx.restore();
  if (age > 0.6 && button('celebok', W / 2 - 110, 330 + h / 2 - 54, 220, 38, c.kind === 'exit' ? 'Bank it ▶' : 'Let it ride ▶', { kind: 'primary', s: 15, w: 800 })) closeCeleb();
  T('Space / Enter to continue', W / 2, 330 + h / 2 + 22, { s: 11, c: C.faint, a: 'center' });
}
