/* MiniView — outils de dessin (primitive Lightweight Charts v5).
 * Points ancrés en (temps unix, prix) : les dessins restent justes quand on change d'unité de temps.
 * Interaction tactile : glisser OU toucher 2 points ; sélection, poignées, déplacement, annuler.
 */
'use strict';
function MVDraw(ctx) {
  const { chart, series, mainEl } = ctx;
  const I = p => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const TOOLS = [
    { id: 'cursor', name: 'Curseur', n: 0, i: I('<path d="M5 3l14 8-6 1.5L10 19z"/>') },
    { id: 'trend', name: 'Ligne de tendance', n: 2, i: I('<path d="M4 19L20 5"/><circle cx="4" cy="19" r="1.8"/><circle cx="20" cy="5" r="1.8"/>') },
    { id: 'ray', name: 'Rayon', n: 2, i: I('<path d="M4 19L22 4"/><circle cx="4" cy="19" r="1.8"/><circle cx="12" cy="12.3" r="1.8"/>') },
    { id: 'ext', name: 'Ligne étendue', n: 2, i: I('<path d="M2 21L22 3"/><circle cx="8" cy="15.6" r="1.8"/><circle cx="16" cy="8.4" r="1.8"/>') },
    { id: 'hline', name: 'Ligne horizontale', n: 1, i: I('<path d="M2 12h20"/><circle cx="12" cy="12" r="1.8"/>') },
    { id: 'hray', name: 'Rayon horizontal', n: 1, i: I('<path d="M6 12h16"/><circle cx="6" cy="12" r="1.8"/>') },
    { id: 'vline', name: 'Ligne verticale', n: 1, i: I('<path d="M12 2v20"/><circle cx="12" cy="12" r="1.8"/>') },
    { id: 'channel', name: 'Canal parallèle', n: 2, i: I('<path d="M3 15L17 5M7 20L21 10"/>') },
    { id: 'rect', name: 'Rectangle (zone)', n: 2, i: I('<rect x="4" y="6" width="16" height="12" rx="1"/>') },
    { id: 'fib', name: 'Retracement de Fibonacci', n: 2, i: I('<path d="M3 5h18M3 10h18M3 14h18M3 19h18"/>') },
    { id: 'arrow', name: 'Flèche', n: 2, i: I('<path d="M5 19L19 5M10 5h9v9"/>') },
    { id: 'text', name: 'Texte', n: 1, i: I('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>') },
    { id: 'measure', name: 'Mesure (prix et durée)', n: 2, i: I('<path d="M4 20V4M4 20h16M8 16l8-8M13 8h3v3"/>') },
    { id: 'long', name: 'Position longue', n: 2, i: I('<path d="M4 4h16v8H4z" fill="#08998144"/><path d="M4 12h16v7H4z" fill="#f2364544"/>') },
    { id: 'short', name: 'Position courte', n: 2, i: I('<path d="M4 4h16v7H4z" fill="#f2364544"/><path d="M4 11h16v8H4z" fill="#08998144"/>') },
    { id: 'brush', name: 'Pinceau', n: -1, i: I('<path d="M3 17c3-4 5 2 8-2s4-8 7-7 2 6-1 9"/>') }
  ];
  const TB = Object.fromEntries(TOOLS.map(t => [t.id, t]));
  const DEF_COLOR = { trend: '#2962ff', ray: '#2962ff', ext: '#2962ff', hline: '#f7b924', hray: '#f7b924', vline: '#787b86', channel: '#2962ff',
    rect: '#9c27b0', fib: '#787b86', arrow: '#2962ff', text: '#d1d4dc', measure: '#2962ff', long: '#089981', short: '#f23645', brush: '#ff9800' };
  const FIB = [[0, '#787b86'], [0.236, '#f23645'], [0.382, '#ff9800'], [0.5, '#4caf50'], [0.618, '#089981'], [0.786, '#00bcd4'], [1, '#787b86'], [1.618, '#2962ff'], [2.618, '#f23645']];

  const D = { sym: null, list: [], sel: null, tool: 'cursor', magnet: false, hidden: false, undo: [], draft: null, req: null, axis: [] };
  const fmt = v => ctx.fmt(v);
  const ts = () => chart.timeScale();
  const bars = () => ctx.getBars();
  const clone = o => JSON.parse(JSON.stringify(o));
  const col = (c, a) => c.slice(0, 7) + Math.round(a * 255).toString(16).padStart(2, '0');

  /* ---------- Conversions temps/prix <-> écran ---------- */
  function tToL(t) {
    const b = bars(), n = b.length, tf = ctx.tfSec(); if (!n) return 0;
    if (t <= b[0].time) return (t - b[0].time) / tf;
    if (t >= b[n - 1].time) return n - 1 + (t - b[n - 1].time) / tf;
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (b[m].time <= t) lo = m; else hi = m; }
    return lo + (t - b[lo].time) / (b[hi].time - b[lo].time);
  }
  function lToT(l) {
    const b = bars(), n = b.length, tf = ctx.tfSec();
    if (l <= 0) return Math.round(b[0].time + l * tf);
    if (l >= n - 1) return Math.round(b[n - 1].time + (l - (n - 1)) * tf);
    const i = Math.floor(l); return Math.round(b[i].time + (l - i) * (b[i + 1].time - b[i].time));
  }
  const X = t => ts().logicalToCoordinate(tToL(t));
  const Y = p => series.priceToCoordinate(p);
  const xy = q => { const x = X(q.t), y = Y(q.p); return x == null || y == null ? null : { x, y }; };
  function toPt(x, y) {
    let l = ts().coordinateToLogical(x), p = series.coordinateToPrice(y); if (l == null || p == null) return null;
    if (D.magnet) {
      const b = bars(), i = Math.round(l);
      if (b[i]) { let best = null; for (const v of [b[i].open, b[i].high, b[i].low, b[i].close]) { const d = Math.abs(Y(v) - y); if (d < 40 && (!best || d < best.d)) best = { v, d }; }
        if (best) { p = best.v; l = i; } }
    }
    return { t: lToT(l), p };
  }
  const priceOnLine = (a, b, t) => { const la = tToL(a.t), lb = tToL(b.t); return la === lb ? a.p : a.p + (b.p - a.p) * (tToL(t) - la) / (lb - la); };
  const far = (A, B, k = 2000) => ({ x: A.x + (B.x - A.x) * k, y: A.y + (B.y - A.y) * k });

  /* ---------- Rendu ---------- */
  function dur(s) { s = Math.abs(s); const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? `${d}j ${h}h` : h ? `${h}h ${m}m` : `${m}m`; }
  function label(c, txt, x, y, fg, bg, align = 'left') {
    c.font = '600 11px -apple-system,system-ui,Roboto,sans-serif';
    const lines = String(txt).split('\n'), w = Math.max(...lines.map(l => c.measureText(l).width)) + 10, h = lines.length * 14 + 6;
    let x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    x0 = Math.max(2, Math.min(x0, viewW - w - 2)); // reste visible au bord de l'écran
    c.fillStyle = bg; c.beginPath(); c.roundRect ? c.roundRect(x0, y, w, h, 4) : c.rect(x0, y, w, h); c.fill();
    c.fillStyle = fg; c.textBaseline = 'top'; lines.forEach((l, i) => c.fillText(l, x0 + 5, y + 4 + i * 14));
    return { x: x0, y, w, h };
  }
  function line(c, A, B, color, w, dash) { c.strokeStyle = color; c.lineWidth = w; c.setLineDash(dash ? [6, 4] : []); c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); c.stroke(); c.setLineDash([]); }
  function geom(d) { // points écran utiles au rendu et au clic
    if ((d.type === 'channel' || d.type === 'long' || d.type === 'short') && d.pts.length < 3) return null;
    const P = d.pts.map(xy); if (P.some(p => !p)) return null; const g = { P };
    if (d.type === 'channel') { const dp = d.pts[2].p - priceOnLine(d.pts[0], d.pts[1], d.pts[2].t); g.Q = [xy({ t: d.pts[0].t, p: d.pts[0].p + dp }), xy({ t: d.pts[1].t, p: d.pts[1].p + dp })]; if (g.Q.some(q => !q)) return null; }
    return g;
  }
  function drawOne(c, m, d) {
    const g = geom(d); if (!g) return; const [A, B, Cc] = g.P, w = d.w || 1.5, color = d.color, dash = d.dash;
    switch (d.type) {
      case 'trend': line(c, A, B, color, w, dash); break;
      case 'ray': line(c, A, far(A, B), color, w, dash); break;
      case 'ext': line(c, far(B, A), far(A, B), color, w, dash); break;
      case 'arrow': { line(c, A, B, color, w, dash); const a = Math.atan2(B.y - A.y, B.x - A.x), L = 12; c.fillStyle = color; c.beginPath(); c.moveTo(B.x, B.y);
        c.lineTo(B.x - L * Math.cos(a - 0.4), B.y - L * Math.sin(a - 0.4)); c.lineTo(B.x - L * Math.cos(a + 0.4), B.y - L * Math.sin(a + 0.4)); c.closePath(); c.fill(); break; }
      case 'hline': line(c, { x: 0, y: A.y }, { x: m.width, y: A.y }, color, w, dash); break;
      case 'hray': line(c, A, { x: m.width, y: A.y }, color, w, dash); break;
      case 'vline': line(c, { x: A.x, y: 0 }, { x: A.x, y: m.height }, color, w, dash); break;
      case 'channel': { const [A2, B2] = g.Q; c.fillStyle = col(color, 0.08); c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); c.lineTo(B2.x, B2.y); c.lineTo(A2.x, A2.y); c.closePath(); c.fill();
        line(c, A, B, color, w, dash); line(c, A2, B2, color, w, dash); line(c, { x: (A.x + A2.x) / 2, y: (A.y + A2.y) / 2 }, { x: (B.x + B2.x) / 2, y: (B.y + B2.y) / 2 }, col(color, 0.6), 1, true); break; }
      case 'rect': c.fillStyle = col(color, 0.15); c.fillRect(Math.min(A.x, B.x), Math.min(A.y, B.y), Math.abs(B.x - A.x), Math.abs(B.y - A.y));
        c.strokeStyle = color; c.lineWidth = w; c.setLineDash(dash ? [6, 4] : []); c.strokeRect(Math.min(A.x, B.x), Math.min(A.y, B.y), Math.abs(B.x - A.x), Math.abs(B.y - A.y)); c.setLineDash([]); break;
      case 'fib': { const x0 = Math.min(A.x, B.x), x1 = Math.max(A.x, B.x) + (d.extend ? m.width : 0); let prev = null;
        line(c, A, B, col('#787b86', 0.6), 1, true);
        for (const [lv, fc] of FIB) { const pr = d.pts[1].p + (d.pts[0].p - d.pts[1].p) * lv, y = Y(pr); if (y == null) continue;
          if (prev != null) { c.fillStyle = col(fc, 0.07); c.fillRect(x0, Math.min(prev, y), x1 - x0, Math.abs(y - prev)); }
          line(c, { x: x0, y }, { x: x1, y }, fc, 1); c.font = '11px -apple-system,system-ui,sans-serif'; c.fillStyle = fc; c.textBaseline = 'bottom';
          c.fillText(`${lv} (${fmt(pr)})`, x0 + 3, y - 2); prev = y; } break; }
      case 'text': d._bb = label(c, d.text || 'Texte', A.x, A.y - 10, color, 'rgba(19,23,34,.85)'); c.strokeStyle = col(color, 0.5); c.lineWidth = 1; c.strokeRect(d._bb.x, d._bb.y, d._bb.w, d._bb.h); break;
      case 'measure': { const dp = d.pts[1].p - d.pts[0].p, up = dp >= 0, fc = up ? '#2962ff' : '#f23645', nb = Math.round(tToL(d.pts[1].t) - tToL(d.pts[0].t));
        c.fillStyle = col(fc, 0.18); c.fillRect(Math.min(A.x, B.x), Math.min(A.y, B.y), Math.abs(B.x - A.x), Math.abs(B.y - A.y));
        const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2; line(c, { x: mx, y: A.y }, { x: mx, y: B.y }, fc, 1); line(c, { x: A.x, y: my }, { x: B.x, y: my }, fc, 1);
        label(c, `${up ? '+' : ''}${fmt(dp)} (${up ? '+' : ''}${(dp / d.pts[0].p * 100).toFixed(2)} %)\n${nb} barres · ${dur(d.pts[1].t - d.pts[0].t)}`, mx, (up ? Math.min(A.y, B.y) - 40 : Math.max(A.y, B.y) + 6), '#fff', fc, 'center'); break; }
      case 'long': case 'short': { const yS = Cc.y, x0 = Math.min(A.x, B.x), x1 = Math.max(A.x, B.x), e = d.pts[0].p, tp = d.pts[1].p, sl = d.pts[2].p;
        c.fillStyle = 'rgba(8,153,129,.22)'; c.fillRect(x0, Math.min(A.y, B.y), x1 - x0, Math.abs(B.y - A.y));
        c.fillStyle = 'rgba(242,54,69,.22)'; c.fillRect(x0, Math.min(A.y, yS), x1 - x0, Math.abs(yS - A.y));
        line(c, { x: x0, y: A.y }, { x: x1, y: A.y }, '#787b86', 1);
        const pct = v => `${v >= e ? '+' : ''}${((v - e) / e * 100).toFixed(2)} %`, rr = Math.abs(sl - e) ? Math.abs(tp - e) / Math.abs(sl - e) : 0;
        const cx = (x0 + x1) / 2;
        label(c, `Objectif ${fmt(tp)} (${pct(tp)})`, cx, B.y < A.y ? B.y - 22 : B.y + 4, '#fff', '#089981', 'center');
        label(c, `Stop ${fmt(sl)} (${pct(sl)})`, cx, yS < A.y ? yS - 22 : yS + 4, '#fff', '#f23645', 'center');
        label(c, `${d.type === 'long' ? 'Long' : 'Short'} · Entrée ${fmt(e)} · R/R ${rr.toFixed(2)}`, cx, A.y - 11, '#fff', '#2a2e39ee', 'center'); break; }
      case 'brush': c.strokeStyle = color; c.lineWidth = w * 1.4; c.lineJoin = c.lineCap = 'round'; c.beginPath(); g.P.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.stroke(); break;
    }
  }
  function handles(d) {
    const g = geom(d); if (!g) return [];
    if (d.type === 'brush' || d.type === 'text') return [];
    if (d.type === 'long' || d.type === 'short') return [{ ...g.P[0], i: 0 }, { ...g.P[1], i: 1 }, { x: g.P[1].x, y: g.P[2].y, i: 2 }];
    if (d.type === 'channel') return [{ ...g.P[0], i: 0 }, { ...g.P[1], i: 1 }, { x: (g.Q[0].x + g.Q[1].x) / 2, y: (g.Q[0].y + g.Q[1].y) / 2, i: 2 }];
    return g.P.map((p, i) => ({ ...p, i }));
  }
  let viewW = 9999;
  function render(c, m) {
    viewW = m.width; if (D.hidden) return;
    for (const d of D.list) drawOne(c, m, d);
    if (D.draft) drawOne(c, m, D.draft);
    if (D.sel && !D.hidden) for (const h of handles(D.sel)) {
      c.fillStyle = '#131722'; c.strokeStyle = D.sel.locked ? '#787b86' : '#2962ff'; c.lineWidth = 2; c.beginPath(); c.arc(h.x, h.y, 6, 0, 7); c.fill(); c.stroke();
    }
  }
  const prim = { attached(p) { D.req = p.requestUpdate; }, detached() { D.req = null; }, updateAllViews() {},
    paneViews: () => [{ zOrder: () => 'top', renderer: () => ({ draw: t => t.useMediaCoordinateSpace(({ context, mediaSize }) => render(context, mediaSize)) }) }] };
  series.attachPrimitive(prim);
  const redraw = () => { D.req && D.req(); syncAxis(); };

  /* ---------- Étiquettes sur l'axe des prix (lignes horizontales) ---------- */
  function syncAxis() {
    D.axis.forEach(l => series.removePriceLine(l)); D.axis = [];
    if (D.hidden) return;
    for (const d of D.list.concat(D.draft ? [D.draft] : [])) if (d.type === 'hline' || d.type === 'hray')
      D.axis.push(series.createPriceLine({ price: d.pts[0].p, color: d.color, lineVisible: false, axisLabelVisible: true, title: '' }));
  }

  /* ---------- Clic / sélection ---------- */
  function segDist(p, a, b) { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy; const t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)) : 0; return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy); }
  const inBox = (p, A, B, pad = 0) => p.x >= Math.min(A.x, B.x) - pad && p.x <= Math.max(A.x, B.x) + pad && p.y >= Math.min(A.y, B.y) - pad && p.y <= Math.max(A.y, B.y) + pad;
  function hitBody(d, p, W) {
    const g = geom(d); if (!g) return false; const [A, B, Cc] = g.P, tol = 12;
    switch (d.type) {
      case 'trend': case 'arrow': return segDist(p, A, B) < tol;
      case 'ray': return segDist(p, A, far(A, B)) < tol;
      case 'ext': return segDist(p, far(B, A), far(A, B)) < tol;
      case 'hline': return Math.abs(p.y - A.y) < tol;
      case 'hray': return p.x >= A.x - tol && Math.abs(p.y - A.y) < tol;
      case 'vline': return Math.abs(p.x - A.x) < tol;
      case 'channel': return segDist(p, A, B) < tol || segDist(p, g.Q[0], g.Q[1]) < tol || (p.x >= Math.min(A.x, B.x) && p.x <= Math.max(A.x, B.x) && (p.y - (A.y + (B.y - A.y) * (p.x - A.x) / ((B.x - A.x) || 1))) * (p.y - (g.Q[0].y + (g.Q[1].y - g.Q[0].y) * (p.x - g.Q[0].x) / ((g.Q[1].x - g.Q[0].x) || 1))) <= 0);
      case 'rect': case 'measure': return inBox(p, A, B, 4);
      case 'fib': { const y1 = Y(d.pts[1].p + (d.pts[0].p - d.pts[1].p) * FIB[FIB.length - 1][0]); return inBox(p, { x: Math.min(A.x, B.x), y: Math.min(A.y, B.y, y1 ?? A.y) }, { x: Math.max(A.x, B.x) + (d.extend ? W : 0), y: Math.max(A.y, B.y, y1 ?? A.y) }, 4); }
      case 'long': case 'short': return inBox(p, { x: A.x, y: Math.min(B.y, Cc.y, A.y) }, { x: B.x, y: Math.max(B.y, Cc.y, A.y) }, 4);
      case 'text': return d._bb && inBox(p, { x: d._bb.x, y: d._bb.y }, { x: d._bb.x + d._bb.w, y: d._bb.y + d._bb.h }, 4);
      case 'brush': return g.P.some((q, i) => i && segDist(p, g.P[i - 1], q) < tol);
    } return false;
  }
  function hitAt(p) {
    if (D.hidden) return null;
    if (D.sel) for (const h of handles(D.sel)) if (Math.hypot(h.x - p.x, h.y - p.y) < 20) return { d: D.sel, i: h.i };
    const W = ts().width();
    for (let k = D.list.length - 1; k >= 0; k--) if (hitBody(D.list[k], p, W)) return { d: D.list[k], i: -1 };
    return null;
  }

  /* ---------- Gestes ---------- */
  let drag = null, block = false, pending = null;
  function local(e) {
    const pe = chart.panes()[0].getHTMLElement(), mr = mainEl.getBoundingClientRect(), r = pe ? pe.getBoundingClientRect() : mr;
    const x = e.clientX - mr.left, y = e.clientY - r.top;
    return { x, y, inside: x >= 0 && x <= ts().width() && y >= 0 && y <= chart.panes()[0].getHeight() };
  }
  function newDrawing(type, p) {
    const d = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), type, color: DEF_COLOR[type], w: 1.5, dash: false, pts: [p] };
    if (TB[type].n === 2 || type === 'brush') d.pts.push({ ...p });
    return d;
  }
  function afterSecond(d) { // points dérivés une fois le 2e point posé
    if (d.type === 'channel') { const r = Math.abs(d.pts[1].p - d.pts[0].p) || d.pts[0].p * 0.01; d.pts[2] = { t: d.pts[0].t, p: d.pts[0].p - r * 0.5 }; }
    if (d.type === 'long' || d.type === 'short') {
      const e = d.pts[0].p; let diff = d.pts[1].p - e; if (!diff) diff = e * 0.01;
      if ((d.type === 'long' && diff < 0) || (d.type === 'short' && diff > 0)) diff = -diff;
      d.pts[1].p = e + diff; if (d.pts[1].t <= d.pts[0].t) d.pts[1].t = d.pts[0].t + ctx.tfSec() * 20;
      d.pts[2] = { t: d.pts[1].t, p: e - diff / 2 };
    }
  }
  function commit(d) {
    pushUndo(); D.list.push(d); D.draft = null; D.sel = d; pending = null;
    if (d.type === 'text') { askText(d.text || '', t => { if (!t) { D.list.pop(); D.sel = null; } else d.text = t; save(); redraw(); selUi(); }); }
    setTool('cursor'); save(); redraw(); selUi();
  }
  function onDown(e) {
    if (e.target.closest && e.target.closest('.lgd, .dsel, .dlg')) return;
    const p = local(e); if (!p.inside || !bars().length) return;
    if (D.tool !== 'cursor') {
      block = true; e.stopPropagation(); e.preventDefault();
      const q = toPt(p.x, p.y); if (!q) return;
      if (pending) { pending.pts[1] = q; afterSecond(pending); commit(pending); return; }
      const d = newDrawing(D.tool, q);
      if (TB[D.tool].n === 1) { commit(d); return; }
      D.draft = d; drag = { mode: 'create', d, x: p.x, y: p.y }; redraw(); return;
    }
    const h = hitAt(p);
    if (h) {
      block = true; e.stopPropagation(); e.preventDefault();
      D.sel = h.d; selUi(); redraw();
      if (!h.d.locked) drag = { mode: h.i >= 0 ? 'handle' : 'move', d: h.d, i: h.i, start: toPt(p.x, p.y), orig: clone(h.d.pts), moved: false };
    } else if (D.sel) { D.sel = null; selUi(); redraw(); }
  }
  function onMove(e) {
    if (!drag) return; e.preventDefault();
    const p = local(e), q = toPt(p.x, p.y); if (!q) return; const d = drag.d;
    if (drag.mode === 'create') {
      if (d.type === 'brush') { const last = xy(d.pts[d.pts.length - 1]); if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 3) d.pts.push(q); }
      else { d.pts[1] = q; if (d.type === 'channel' || d.type === 'long' || d.type === 'short') afterSecond(d); }
    } else {
      if (!drag.moved) { pushUndo(); drag.moved = true; }
      if (drag.mode === 'move') {
        const dl = tToL(q.t) - tToL(drag.start.t), dp = q.p - drag.start.p;
        d.pts = drag.orig.map(o => ({ t: lToT(tToL(o.t) + dl), p: o.p + dp }));
      } else if ((d.type === 'long' || d.type === 'short') && drag.i === 2) d.pts[2] = { t: d.pts[1].t, p: q.p };
      else if (d.type === 'channel' && drag.i === 2) d.pts[2] = { t: Math.round((d.pts[0].t + d.pts[1].t) / 2), p: q.p }; // décalage = q.p − prix de la ligne au milieu
      else d.pts[drag.i] = q;
    }
    redraw();
  }
  function onUp(e) {
    if (drag) {
      const d = drag.d;
      if (drag.mode === 'create') {
        const p = local(e), small = Math.hypot(p.x - drag.x, p.y - drag.y) < 6;
        if (d.type === 'brush') { if (d.pts.length > 2) commit(d); else { D.draft = null; redraw(); } }
        else if (small) { pending = d; ctx.toast('Touchez le 2e point'); }
        else { afterSecond(d); commit(d); }
      } else if (drag.moved) save();
      drag = null;
    }
    setTimeout(() => { block = false; }, 0);
  }
  mainEl.addEventListener('pointerdown', onDown, true);
  window.addEventListener('pointermove', onMove, { capture: true, passive: false });
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('pointercancel', onUp, true);
  for (const ev of ['touchstart', 'touchmove', 'mousedown', 'mousemove'])
    mainEl.addEventListener(ev, e => { if (block || (D.tool !== 'cursor' && !(e.target.closest && e.target.closest('.lgd, .dsel, .dlg')))) { e.stopPropagation(); if (ev.startsWith('touch') && e.cancelable) e.preventDefault(); } }, { capture: true, passive: false });

  /* ---------- Stockage / annuler ---------- */
  const strip = l => l.map(({ _bb, ...d }) => d);
  function save() { if (D.sym) ctx.store.set('draw.' + D.sym, strip(D.list)); }
  function pushUndo() { D.undo.push(JSON.stringify(strip(D.list))); if (D.undo.length > 60) D.undo.shift(); }
  function undo() { if (!D.undo.length) return ctx.toast('Rien à annuler'); D.list = JSON.parse(D.undo.pop()); D.sel = null; save(); redraw(); selUi(); }

  /* ---------- Barres d'outils ---------- */
  const tb = ctx.toolbar;
  function renderTb() {
    tb.innerHTML = TOOLS.map(t => `<button class="${D.tool === t.id ? 'on' : ''}" data-tool="${t.id}" title="${t.name}" aria-label="${t.name}">${t.i}</button>`).join('')
      + `<span class="sep"></span><button data-act="magnet" class="${D.magnet ? 'on' : ''}" title="Aimant (accroche aux prix O/H/B/C)">🧲</button>`
      + `<button data-act="undo" title="Annuler">↶</button><button data-act="hide" class="${D.hidden ? 'on' : ''}" title="Masquer les dessins">${D.hidden ? '🙈' : '👁'}</button>`
      + `<button data-act="clear" title="Tout effacer">🗑</button>`;
  }
  function setTool(id) {
    D.tool = id; pending = null; D.draft = null; renderTb(); redraw(); mainEl.classList.toggle('drawing', id !== 'cursor');
    if (id !== 'cursor') { D.sel = null; selUi(); const n = TB[id].n; ctx.toast(TB[id].name + ' : ' + (n === 1 ? 'touchez le graphique' : n === -1 ? 'dessinez avec le doigt' : 'glissez, ou touchez 2 points')); }
  }
  tb.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tool) return setTool(D.tool === b.dataset.tool && b.dataset.tool !== 'cursor' ? 'cursor' : b.dataset.tool);
    const a = b.dataset.act;
    if (a === 'magnet') { D.magnet = !D.magnet; ctx.store.set('magnet', D.magnet); ctx.toast(D.magnet ? 'Aimant activé' : 'Aimant désactivé'); }
    if (a === 'undo') undo();
    if (a === 'hide') { D.hidden = !D.hidden; D.sel = null; selUi(); redraw(); }
    if (a === 'clear' && D.list.length && confirm(`Effacer les ${D.list.length} dessins de ${D.sym} ?`)) { pushUndo(); D.list = []; D.sel = null; save(); redraw(); selUi(); }
    renderTb();
  });

  // barre de la sélection : couleur, épaisseur, style, texte, verrou, dupliquer, supprimer
  const sel = document.createElement('div'); sel.className = 'dsel'; sel.hidden = true; mainEl.appendChild(sel);
  function selUi() {
    const d = D.sel; if (!d || D.hidden) { sel.hidden = true; return; }
    sel.hidden = false;
    const noStyle = d.type === 'long' || d.type === 'short' || d.type === 'measure';
    sel.innerHTML = `<span class="dname">${TB[d.type].name}</span>`
      + (noStyle ? '' : `<input type="color" data-a="color" value="${d.color.slice(0, 7)}" aria-label="Couleur"><button data-a="w" title="Épaisseur">${d.w}px</button><button data-a="dash" title="Style">${d.dash ? '- -' : '—'}</button>`)
      + (d.type === 'text' ? `<button data-a="txt">✎ Texte</button>` : '') + (d.type === 'fib' ? `<button data-a="ext" class="${d.extend ? 'on' : ''}">⟶ Étendre</button>` : '')
      + `<button data-a="lock" title="Verrouiller">${d.locked ? '🔒' : '🔓'}</button><button data-a="dup" title="Dupliquer">⧉</button><button data-a="del" class="danger" title="Supprimer">🗑</button>`;
  }
  sel.addEventListener('input', e => { if (e.target.dataset.a === 'color' && D.sel) { D.sel.color = e.target.value; save(); redraw(); } });
  sel.addEventListener('click', e => {
    const b = e.target.closest('button'), d = D.sel; if (!b || !d) return; const a = b.dataset.a;
    if (a === 'w') { const ws = [1, 1.5, 2, 3, 4]; d.w = ws[(ws.indexOf(d.w) + 1) % ws.length]; }
    if (a === 'dash') d.dash = !d.dash;
    if (a === 'ext') d.extend = !d.extend;
    if (a === 'lock') d.locked = !d.locked;
    if (a === 'txt') return askText(d.text, t => { if (t) { d.text = t; save(); redraw(); } });
    if (a === 'dup') { pushUndo(); const c2 = clone(strip([d])[0]); c2.id += 'c'; c2.locked = false; const dl = 5;
      c2.pts = c2.pts.map(o => ({ t: lToT(tToL(o.t) + dl), p: o.p })); D.list.push(c2); D.sel = c2; }
    if (a === 'del') { pushUndo(); D.list = D.list.filter(x => x !== d); D.sel = null; }
    save(); redraw(); selUi();
  });

  // petite boîte de saisie de texte (remplace prompt)
  function askText(v, cb) {
    const w = document.createElement('div'); w.className = 'dlg';
    w.innerHTML = `<div><textarea rows="3" placeholder="Votre texte…"></textarea><div class="btns"><button data-x>Annuler</button><button class="on" data-ok>OK</button></div></div>`;
    document.body.appendChild(w); const ta = w.querySelector('textarea'); ta.value = v || ''; ta.focus();
    w.addEventListener('click', e => { if (e.target.dataset.ok !== undefined) { cb(ta.value.trim()); w.remove(); } else if (e.target === w || e.target.dataset.x !== undefined) { cb(v || ''); w.remove(); } });
  }

  D.magnet = !!ctx.store.get('magnet', false);
  renderTb();
  return {
    setSymbol(sym) { if (sym === D.sym) { redraw(); return; } D.sym = sym; D.list = ctx.store.get('draw.' + sym, []); D.sel = null; D.undo = []; D.draft = null; pending = null; selUi(); redraw(); },
    refresh: redraw, count: () => D.list.length, _D: D, _toPt: toPt, _xy: xy
  };
}
