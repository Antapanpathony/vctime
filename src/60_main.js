// ============================================================================
// MAIN: boot, canvas scaling, input, game loop, save / load
// ============================================================================
const SAVE_KEY = 'termsheet.save.v1';
function localStorage_get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function localStorage_set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
const _rep = (k, v) => v === Infinity ? '__inf__' : v;
const _rev = (k, v) => v === '__inf__' ? Infinity : v;
function saveGame(silent) {
  if (!G) return false;
  const ok = localStorage_set(SAVE_KEY, JSON.stringify(G, _rep));
  if (!ok && !silent) flash('Could not save (storage unavailable).', 'bad');
  return ok;
}
function hasSave() { return !!localStorage_get(SAVE_KEY); }
function loadGame() {
  try {
    const g = JSON.parse(localStorage_get(SAVE_KEY), _rev);
    setG(g); g.toasts = []; resetTweens(); S.screen = 'game'; S.modal = null; S.scroll = {}; S.selHold = 0; S.endShown = false; S.help = false;
    flash('Game loaded.', 'good');
  } catch (e) { flash('Could not load the save.', 'bad'); }
}

function drainToasts() { if (!G || !G.toasts) return; for (const t of G.toasts) flash(t.t, t.k); G.toasts.length = 0; }
function afterWeek(navBefore) {
  drainToasts(); sfx('turn');
  if (navBefore != null && G) {
    const d = fundMetrics().netNav - navBefore;
    if (Math.abs(d) >= Math.max(5000, Math.abs(navBefore) * 0.02)) pushDelta(`${d > 0 ? '+' : '−'}${fm(Math.abs(d))} NAV`, d > 0 ? C.green : C.red);
  }
  if (G.over) { G.queue.length = 0; S.modal = null; S.endShown = false; sfx('good'); }
  saveGame(true);
}
function doEndTurn() { if (!G || G.over || G.queue.length || celebActive()) return; const nb = fundMetrics().netNav; endTurn(); afterWeek(nb); }
function doNext() {
  if (!G || G.over || G.queue.length || celebActive()) return;
  const nb = fundMetrics().netNav, r = skipToNext(26);
  afterWeek(nb);
  if (!G.over) flash(`Skipped ${r.k} week${r.k === 1 ? '' : 's'}: ${r.why}.`, /took off|exit/.test(r.why) ? 'good' : /hot|close|decision/.test(r.why) ? 'warn' : 'info');
}
function doSkip(n) { if (!G || G.over || G.queue.length || celebActive()) return; const nb = fundMetrics().netNav, k = skipWeeks(n); afterWeek(nb); if (G.queue.length) flash(`Stopped after ${k} week${k === 1 ? '' : 's'}: a decision needs you.`, 'warn'); else if (k < n && celebActive()) flash(`Stopped after ${k} week${k === 1 ? '' : 's'}: something in your portfolio just took off.`, 'good'); }

// ---------------------------------------------------------------- canvas / input
// On a phone held upright the 1280x720 board is turned sideways to fill the screen, so the game plays full size
// with rotation lock on. Two fingers pinch to zoom and pan anywhere; pinch back out to reset.
let _dpr = 1, _scale = 1, _offX = 0, _offY = 0, _last = 0, _rot = false;
const VIEW = { z: 1, px: 0, py: 0, pinch: null };
function resize() {
  _dpr = window.devicePixelRatio || 1;
  const w = window.innerWidth, h = window.innerHeight;
  cv.style.width = w + 'px'; cv.style.height = h + 'px';
  cv.width = Math.round(w * _dpr); cv.height = Math.round(h * _dpr);
  _rot = h > w * 1.15;
  if (_rot) { _scale = Math.min(h / W, w / H); _offX = (w + H * _scale) / 2; _offY = (h - W * _scale) / 2; }
  else { _scale = Math.min(w / W, h / H); _offX = (w - W * _scale) / 2; _offY = (h - H * _scale) / 2; }
  clampView();
}
// screen px -> board coordinates before zoom, and back
function screenToBase(sx, sy) { return _rot ? [(sy - _offY) / _scale, (_offX - sx) / _scale] : [(sx - _offX) / _scale, (sy - _offY) / _scale]; }
function baseToScreen(x, y) { return _rot ? [_offX - y * _scale, _offY + x * _scale] : [_offX + x * _scale, _offY + y * _scale]; }
function toLogical(e) { const r = cv.getBoundingClientRect(), b = screenToBase(e.clientX - r.left, e.clientY - r.top); return [(b[0] - VIEW.px) / VIEW.z, (b[1] - VIEW.py) / VIEW.z]; }
function clampView() { VIEW.z = clamp(VIEW.z, 1, 3.2); VIEW.px = clamp(VIEW.px, W - W * VIEW.z, 0); VIEW.py = clamp(VIEW.py, H - H * VIEW.z, 0); if (VIEW.z < 1.03) { VIEW.z = 1; VIEW.px = 0; VIEW.py = 0; } }
function applyView() {
  const s = _scale * _dpr, z = VIEW.z;
  if (_rot) ctx.setTransform(0, s * z, -s * z, 0, _dpr * _offX - s * VIEW.py, _dpr * _offY + s * VIEW.px);
  else ctx.setTransform(s * z, 0, 0, s * z, _dpr * _offX + s * VIEW.px, _dpr * _offY + s * VIEW.py);
}
function touchMid(e) { const r = cv.getBoundingClientRect(), a = e.touches[0], b = e.touches[1]; const A = screenToBase(a.clientX - r.left, a.clientY - r.top), B = screenToBase(b.clientX - r.left, b.clientY - r.top); return { m: [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], d: Math.hypot(A[0] - B[0], A[1] - B[1]) }; }

function topLayer() {
  if (G && S.screen === 'game' && celebActive()) return 'celeb';
  if (G && G.over && !S.endShown && S.screen === 'game') return 'end';
  if (S.help) return 'help';
  if (S.menu) return 'menu';
  if (G && G.queue.length && S.screen === 'game') return 'event';
  if (S.modal) return 'deal';
  return 'base';
}
function drawGame() {
  const top = topLayer(), off = l => (top !== l ? 1 : 0);
  UI.disabled += off('base');
  drawFrame();
  ({ pipeline: drawPipeline, portfolio: drawPortfolio, fund: drawFund, office: drawOffice, market: drawMarket }[S.tab] || drawPipeline)();
  UI.disabled -= off('base');
  if (S.modal) { UI.disabled += off('deal'); drawDealModal(); UI.disabled -= off('deal'); }
  if (G.queue.length && !G.over) { UI.disabled += off('event'); drawEventModal(); UI.disabled -= off('event'); }
  if (S.menu) { UI.disabled += off('menu'); drawMenu(); UI.disabled -= off('menu'); }
  if (S.help) { UI.disabled += off('help'); drawHelp(); UI.disabled -= off('help'); }
  if (G.over && !S.endShown) { UI.disabled += off('end'); drawEnd(); UI.disabled -= off('end'); }
  if (celebActive()) drawCeleb();
}

function frame(ts) {
  UI.dt = Math.min(0.05, (ts - _last) / 1000); _last = ts; UI.t += UI.dt;
  UI.tips.length = 0; UI.cursor = 'default';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#080c11'; ctx.fillRect(0, 0, cv.width, cv.height);
  applyView();
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  try {
    if (S.screen === 'game' && G) { drainToasts(); drawGame(); }
    else { if (!S.setup) initSetup(); drawSetup(); }
    drawToasts(); drawTips();
  } catch (e) { console.error(e); ctx.restore(); ctx.save(); T('Error: ' + e.message, 20, 20, { c: C.red }); window.__lastError = e; }
  ctx.restore();
  UI.pressed = false; UI.released = false; UI.wheel = 0; UI.keyQ.length = UI.focus ? UI.keyQ.length : 0;
  if (!UI.down) UI.active = null;
  UI.ox = 0; UI.oy = 0; UI.clips.length = 0; UI.stack.length = 0; UI.disabled = 0;
  cv.style.cursor = UI.cursor;
  requestAnimationFrame(frame);
}

function onKey(e) {
  if (UI.focus) {
    if (e.key === 'Escape' || e.key === 'Enter') { UI.focus = null; e.preventDefault(); return; }
    if (e.key === 'Backspace' || e.key.length === 1) { UI.keyQ.push(e.key); e.preventDefault(); }
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (S.screen !== 'game' || !G) return;
  const top = topLayer();
  if (top === 'celeb') { if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') { if (UI.t - CELEB.born > 0.6) closeCeleb(); e.preventDefault(); } return; }
  if (e.key === 'Escape') { if (S.help) S.help = false; else if (S.menu) S.menu = false; else if (S.dealView.hq) S.dealView.hq = null; else if (S.modal) closeModal(); else S.menu = true; e.preventDefault(); return; }
  if (top !== 'base') return;
  if (e.key === ' ' || e.key === 'Enter') { doEndTurn(); e.preventDefault(); }
  else if (e.key === 'n' || e.key === 'N') doNext();
  else if (e.key >= '1' && e.key <= '5') S.tab = TABS[+e.key - 1][0];
}

function boot() {
  cv = document.getElementById('c'); ctx = cv.getContext('2d');
  resize(); window.addEventListener('resize', resize);
  const upd = e => { const p = toLogical(e); UI.mx = p[0]; UI.my = p[1]; };
  cv.addEventListener('mousemove', upd);
  cv.addEventListener('mousedown', e => { upd(e); UI.down = true; UI.pressed = true; });
  window.addEventListener('mouseup', e => { upd(e); UI.down = false; UI.released = true; });
  cv.addEventListener('mouseleave', () => { UI.mx = -1; UI.my = -1; });
  cv.addEventListener('wheel', e => { UI.wheel += e.deltaY * 0.7; e.preventDefault(); }, { passive: false });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('touchstart', e => {
    e.preventDefault();
    if (e.touches.length >= 2) { // pinch: cancel the tap and start zooming
      const t = touchMid(e); VIEW.pinch = { m0: t.m, d0: Math.max(10, t.d), z0: VIEW.z, px0: VIEW.px, py0: VIEW.py };
      UI.down = false; UI.pressed = false; UI.active = null; UI.mx = -1; UI.my = -1; return;
    }
    if (VIEW.pinch) return;
    upd(e.changedTouches[0]); UI.down = true; UI.pressed = true;
  }, { passive: false });
  cv.addEventListener('touchmove', e => {
    e.preventDefault();
    if (VIEW.pinch && e.touches.length >= 2) {
      const t = touchMid(e), P = VIEW.pinch, q = [(P.m0[0] - P.px0) / P.z0, (P.m0[1] - P.py0) / P.z0];
      VIEW.z = P.z0 * t.d / P.d0; VIEW.z = clamp(VIEW.z, 1, 3.2);
      VIEW.px = t.m[0] - q[0] * VIEW.z; VIEW.py = t.m[1] - q[1] * VIEW.z; clampView(); return;
    }
    if (!VIEW.pinch) upd(e.changedTouches[0]);
  }, { passive: false });
  cv.addEventListener('touchend', e => {
    e.preventDefault();
    if (VIEW.pinch) { if (e.touches.length === 0) VIEW.pinch = null; return; }
    UI.down = false; UI.released = true;
  }, { passive: false });
  window.addEventListener('keydown', onKey);
  window.addEventListener('beforeunload', () => { if (S.screen === 'game' && G && !G.over) saveGame(true); });
  window.__ts = { get G() { return G; }, S, UI, toPage: (x, y) => { const r = cv.getBoundingClientRect(), p = baseToScreen(x * VIEW.z + VIEW.px, y * VIEW.z + VIEW.py); return [r.left + p[0], r.top + p[1]]; }, VIEW, api: { startNewGame, doEndTurn, doSkip, doNext, openDeal, advanceDeal, useTool, hqVisit, sendTermSheet, defaultTerms, resolveEvent, eventView, loadGame, saveGame, initSetup, newGame, closeModal } };
  requestAnimationFrame(ts => { _last = ts; requestAnimationFrame(frame); });
}
if (typeof document !== 'undefined' && document.getElementById('c')) boot();
