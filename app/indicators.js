/* MiniView — bibliothèque d'indicateurs (formules alignées sur les indicateurs intégrés de TradingView).
 * Chaque indicateur est déclaratif : params, plots, levels, calc(bars, params, ctx) -> { clé: tableau aligné sur les bougies }.
 * Les valeurs absentes sont `null`. Un tableau `clé$` donne l'index de couleur par point (histogrammes).
 */
'use strict';
const MVI = (() => {
  /* ---------- Primitives (null = valeur absente) ---------- */
  const nul = n => new Array(n).fill(null);
  const Z = (f, ...as) => as[0].map((_, i) => { for (const a of as) if (a[i] == null) return null; return f(...as.map(a => a[i])); });
  const lag = (v, n = 1) => v.map((_, i) => i - n >= 0 ? v[i - n] : null);
  const change = (v, n = 1) => Z((a, b) => a - b, v, lag(v, n));

  function sma(v, n) {
    const o = nul(v.length); let s = 0, c = 0;
    for (let i = 0; i < v.length; i++) {
      const x = v[i]; if (x == null) { s = 0; c = 0; continue; }
      s += x; c++; if (c > n) { s -= v[i - n]; c = n; }
      if (c === n) o[i] = s / n;
    } return o;
  }
  function ema(v, n, alpha) { // amorcée par une SMA, comme ta.ema
    const a = alpha ?? 2 / (n + 1), o = nul(v.length); let e = null, s = 0, c = 0;
    for (let i = 0; i < v.length; i++) {
      const x = v[i]; if (x == null) continue;
      if (e == null) { s += x; c++; if (c === n) { e = s / n; o[i] = e; } }
      else { e = a * x + (1 - a) * e; o[i] = e; }
    } return o;
  }
  const rma = (v, n) => ema(v, n, 1 / n);
  function win(v, n, f) { // fenêtre glissante complète (sans null)
    const o = nul(v.length); let run = 0;
    for (let i = 0; i < v.length; i++) { run = v[i] == null ? 0 : run + 1; if (run >= n) o[i] = f(i - n + 1, i); }
    return o;
  }
  const wma = (v, n) => win(v, n, (a, b) => { let s = 0; for (let j = a, w = 1; j <= b; j++, w++) s += v[j] * w; return s / (n * (n + 1) / 2); });
  const sum = (v, n) => win(v, n, (a, b) => { let s = 0; for (let j = a; j <= b; j++) s += v[j]; return s; });
  const highest = (v, n) => win(v, n, (a, b) => { let m = -Infinity; for (let j = a; j <= b; j++) m = Math.max(m, v[j]); return m; });
  const lowest = (v, n) => win(v, n, (a, b) => { let m = Infinity; for (let j = a; j <= b; j++) m = Math.min(m, v[j]); return m; });
  const stdev = (v, n) => win(v, n, (a, b) => { let m = 0; for (let j = a; j <= b; j++) m += v[j]; m /= n; let q = 0; for (let j = a; j <= b; j++) q += (v[j] - m) ** 2; return Math.sqrt(q / n); });
  const dev = (v, n) => win(v, n, (a, b) => { let m = 0; for (let j = a; j <= b; j++) m += v[j]; m /= n; let q = 0; for (let j = a; j <= b; j++) q += Math.abs(v[j] - m); return q / n; });
  const linreg = (v, n, off = 0) => win(v, n, (a, b) => {
    let sx = 0, sy = 0, sxy = 0, sxx = 0;
    for (let j = a, x = 0; j <= b; j++, x++) { sx += x; sy += v[j]; sxy += x * v[j]; sxx += x * x; }
    const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), icpt = (sy - slope * sx) / n;
    return icpt + slope * (n - 1 - off);
  });
  const hma = (v, n) => wma(Z((a, b) => 2 * a - b, wma(v, Math.max(1, Math.floor(n / 2))), wma(v, n)), Math.max(1, Math.floor(Math.sqrt(n))));
  function alma(v, n, off, sig) {
    const m = off * (n - 1), s = n / sig, w = []; let ws = 0;
    for (let k = 0; k < n; k++) { w[k] = Math.exp(-((k - m) ** 2) / (2 * s * s)); ws += w[k]; }
    return win(v, n, (a) => { let r = 0; for (let k = 0; k < n; k++) r += v[a + k] * w[k]; return r / ws; });
  }
  const cum = v => { let s = 0; return v.map(x => (s += x ?? 0)); };
  const barsSince = (v, n, cmp) => win(v, n, (a, b) => { let bi = b; for (let j = b; j >= a; j--) if (cmp(v[j], v[bi])) bi = j; return b - bi; });

  /* ---------- Séries de base ---------- */
  const SRC = { close: 'Clôture', open: 'Ouverture', high: 'Haut', low: 'Bas', hl2: '(H+B)/2', hlc3: '(H+B+C)/3', ohlc4: '(O+H+B+C)/4' };
  const src = (b, k) => b.map(x => k === 'hl2' ? (x.high + x.low) / 2 : k === 'hlc3' ? (x.high + x.low + x.close) / 3 : k === 'ohlc4' ? (x.open + x.high + x.low + x.close) / 4 : x[k]);
  const C = b => b.map(x => x.close), H = b => b.map(x => x.high), L = b => b.map(x => x.low), V = b => b.map(x => x.vol);
  const tr = b => b.map((x, i) => i === 0 ? x.high - x.low : Math.max(x.high - x.low, Math.abs(x.high - b[i - 1].close), Math.abs(x.low - b[i - 1].close)));
  const atr = (b, n) => rma(tr(b), n);
  const mfm = b => b.map(x => x.high === x.low ? 0 : ((x.close - x.low) - (x.high - x.close)) / (x.high - x.low));
  const MA = { SMA: sma, EMA: ema, WMA: wma, RMA: rma, HMA: hma };
  const bb = (b, p) => { const s = src(b, p.src), m = sma(s, p.len), d = stdev(s, p.len); return { m, u: Z((a, c) => a + p.mult * c, m, d), l: Z((a, c) => a - p.mult * c, m, d), s }; };

  /* ---------- Paramètres réutilisables ---------- */
  const P = {
    len: (d, l = 'Longueur') => ({ k: 'len', l, d, min: 1 }),
    src: (d = 'close') => ({ k: 'src', l: 'Source', d, t: 'sel', o: SRC }),
    num: (k, l, d, step = 1, min = 0) => ({ k, l, d, step, min }),
    sel: (k, l, d, o) => ({ k, l, d, t: 'sel', o })
  };
  const ln = (k, name, color, x = {}) => ({ k, name, type: 'line', color, ...x });
  const hist = (k, name, colors, x = {}) => ({ k, name, type: 'hist', colors, ...x });
  const LV = (...v) => () => v.map(x => typeof x === 'number' ? { v: x } : x);
  const maStudy = (id, name, f, x = {}) => ({ id, name, short: id.toUpperCase(), cat: 'Moyennes mobiles', pane: false,
    params: x.params || [P.len(x.d || 20), P.src()], plots: [ln('v', id.toUpperCase(), x.c || '#2962ff')], calc: (b, p) => ({ v: f(src(b, p.src), p) }) });

  /* ---------- Registre ---------- */
  const REG = [
    /* Volume (superposé au graphique, échelle propre) */
    { id: 'vol', name: 'Volume', short: 'Vol', cat: 'Volume', pane: false, fmt: 'vol', params: [P.len(20, 'Moyenne du volume')],
      plots: [hist('v', 'Volume', ['#26a69a80', '#ef535080'], { scale: 'vol' }), ln('ma', 'MM volume', '#2962ff', { scale: 'vol', width: 1 })],
      calc: (b, p) => ({ v: V(b), v$: b.map(x => x.close >= x.open ? 0 : 1), ma: sma(V(b), p.len) }) },

    /* Moyennes mobiles */
    maStudy('sma', 'Moyenne mobile simple (SMA)', (s, p) => sma(s, p.len), { c: '#2962ff' }),
    maStudy('ema', 'Moyenne mobile exponentielle (EMA)', (s, p) => ema(s, p.len), { c: '#f7b924' }),
    maStudy('wma', 'Moyenne mobile pondérée (WMA)', (s, p) => wma(s, p.len), { c: '#e91e63', d: 9 }),
    maStudy('hma', 'Moyenne mobile de Hull (HMA)', (s, p) => hma(s, p.len), { c: '#00bcd4', d: 9 }),
    maStudy('smma', 'Moyenne mobile lissée (SMMA/RMA)', (s, p) => rma(s, p.len), { c: '#ab47bc', d: 7 }),
    maStudy('dema', 'Double EMA (DEMA)', (s, p) => { const e = ema(s, p.len); return Z((a, c) => 2 * a - c, e, ema(e, p.len)); }, { c: '#43a047', d: 9 }),
    maStudy('tema', 'Triple EMA (TEMA)', (s, p) => { const e1 = ema(s, p.len), e2 = ema(e1, p.len), e3 = ema(e2, p.len); return Z((a, c, d) => 3 * a - 3 * c + d, e1, e2, e3); }, { c: '#ff7043', d: 9 }),
    maStudy('alma', 'Moyenne mobile Arnaud Legoux (ALMA)', (s, p) => alma(s, p.len, p.off, p.sig), { c: '#26c6da', d: 9,
      params: [P.len(9), P.src(), P.num('off', 'Décalage', 0.85, 0.05), P.num('sig', 'Sigma', 6, 0.5, 0.5)] }),
    maStudy('lsma', 'Moyenne mobile des moindres carrés (LSMA)', (s, p) => linreg(s, p.len), { c: '#8d6e63', d: 25 }),
    { id: 'vwma', name: 'Moyenne mobile pondérée par volume (VWMA)', short: 'VWMA', cat: 'Moyennes mobiles', pane: false,
      params: [P.len(20), P.src()], plots: [ln('v', 'VWMA', '#5c6bc0')],
      calc: (b, p) => { const s = src(b, p.src); return { v: Z((a, c) => a / c, sma(s.map((x, i) => x * b[i].vol), p.len), sma(V(b), p.len)) }; } },
    { id: 'ribbon', name: 'Ruban de moyennes mobiles (EMA 20/50/100/200)', short: 'Ruban MM', cat: 'Moyennes mobiles', pane: false,
      params: [P.sel('type', 'Type', 'EMA', { SMA: 'SMA', EMA: 'EMA', WMA: 'WMA' }), P.num('a', 'MM 1', 20, 1, 1), P.num('b', 'MM 2', 50, 1, 1), P.num('c', 'MM 3', 100, 1, 1), P.num('d', 'MM 4', 200, 1, 1)],
      plots: [ln('a', 'MM 1', '#f7b924'), ln('b', 'MM 2', '#ff9800'), ln('c', 'MM 3', '#f4511e'), ln('d', 'MM 4', '#c62828')],
      calc: (b, p) => { const c = C(b), f = MA[p.type]; return { a: f(c, p.a), b: f(c, p.b), c: f(c, p.c), d: f(c, p.d) }; } },

    /* Bandes et canaux */
    { id: 'bb', name: 'Bandes de Bollinger', short: 'BB', cat: 'Bandes et canaux', pane: false,
      params: [P.len(20), P.src(), P.num('mult', 'Écart-type', 2, 0.1, 0.1)],
      plots: [ln('u', 'Supérieure', '#2962ff', { width: 1 }), ln('m', 'Base', '#ff6d00', { width: 1 }), ln('l', 'Inférieure', '#2962ff', { width: 1 })],
      calc: (b, p) => bb(b, p) },
    { id: 'kc', name: 'Canaux de Keltner', short: 'KC', cat: 'Bandes et canaux', pane: false,
      params: [P.len(20), P.num('mult', 'Multiplicateur', 2, 0.1, 0.1), P.num('atr', 'Longueur ATR', 10, 1, 1)],
      plots: [ln('u', 'Supérieure', '#2962ff', { width: 1 }), ln('m', 'Base', '#2962ff', { width: 1 }), ln('l', 'Inférieure', '#2962ff', { width: 1 })],
      calc: (b, p) => { const m = ema(C(b), p.len), a = atr(b, p.atr); return { m, u: Z((x, y) => x + p.mult * y, m, a), l: Z((x, y) => x - p.mult * y, m, a) }; } },
    { id: 'dc', name: 'Canaux de Donchian', short: 'DC', cat: 'Bandes et canaux', pane: false, params: [P.len(20)],
      plots: [ln('u', 'Haut', '#2962ff', { width: 1 }), ln('m', 'Base', '#ff6d00', { width: 1 }), ln('l', 'Bas', '#2962ff', { width: 1 })],
      calc: (b, p) => { const u = highest(H(b), p.len), l = lowest(L(b), p.len); return { u, l, m: Z((a, c) => (a + c) / 2, u, l) }; } },
    { id: 'env', name: 'Enveloppe', short: 'Env', cat: 'Bandes et canaux', pane: false,
      params: [P.len(20), P.num('pct', 'Pourcentage', 10, 0.5, 0.1), P.src(), P.sel('type', 'Type', 'SMA', { SMA: 'SMA', EMA: 'EMA' })],
      plots: [ln('u', 'Supérieure', '#f23645', { width: 1 }), ln('m', 'Base', '#ff6d00', { width: 1 }), ln('l', 'Inférieure', '#089981', { width: 1 })],
      calc: (b, p) => { const m = MA[p.type](src(b, p.src), p.len); return { m, u: m.map(x => x == null ? null : x * (1 + p.pct / 100)), l: m.map(x => x == null ? null : x * (1 - p.pct / 100)) }; } },

    /* Tendance */
    { id: 'ichi', name: 'Nuage Ichimoku', short: 'Ichimoku', cat: 'Tendance', pane: false,
      params: [P.num('t', 'Tenkan (conversion)', 9, 1, 1), P.num('k', 'Kijun (base)', 26, 1, 1), P.num('s', 'Senkou B', 52, 1, 1), P.num('d', 'Décalage', 26, 1, 1)],
      plots: [ln('t', 'Tenkan', '#2962ff', { width: 1 }), ln('k', 'Kijun', '#b71c1c', { width: 1 }), ln('c', 'Chikou', '#43a047', { width: 1, shift: p => -(p.d - 1) }),
        ln('a', 'Senkou A', '#26a69a', { width: 1, shift: p => p.d - 1 }), ln('b', 'Senkou B', '#ef5350', { width: 1, shift: p => p.d - 1 })],
      calc: (b, p) => { const mid = n => Z((a, c) => (a + c) / 2, highest(H(b), n), lowest(L(b), n)); const t = mid(p.t), k = mid(p.k); return { t, k, c: C(b), a: Z((x, y) => (x + y) / 2, t, k), b: mid(p.s) }; } },
    { id: 'psar', name: 'SAR parabolique', short: 'SAR', cat: 'Tendance', pane: false,
      params: [P.num('st', 'Départ', 0.02, 0.01, 0.001), P.num('inc', 'Incrément', 0.02, 0.01, 0.001), P.num('max', 'Maximum', 0.2, 0.05, 0.01)],
      plots: [{ k: 'v', name: 'SAR', type: 'dots', color: '#2962ff' }],
      calc: (b, p) => {
        const o = nul(b.length); if (b.length < 2) return { v: o };
        let up = b[1].close >= b[0].close, sar = up ? b[0].low : b[0].high, ep = up ? b[0].high : b[0].low, af = p.st;
        for (let i = 1; i < b.length; i++) {
          sar = sar + af * (ep - sar);
          if (up) {
            sar = Math.min(sar, b[i - 1].low, i > 1 ? b[i - 2].low : b[i - 1].low);
            if (b[i].low < sar) { up = false; sar = ep; ep = b[i].low; af = p.st; }
            else if (b[i].high > ep) { ep = b[i].high; af = Math.min(af + p.inc, p.max); }
          } else {
            sar = Math.max(sar, b[i - 1].high, i > 1 ? b[i - 2].high : b[i - 1].high);
            if (b[i].high > sar) { up = true; sar = ep; ep = b[i].high; af = p.st; }
            else if (b[i].low < ep) { ep = b[i].low; af = Math.min(af + p.inc, p.max); }
          }
          o[i] = sar;
        } return { v: o };
      } },
    { id: 'st', name: 'Supertrend', short: 'Supertrend', cat: 'Tendance', pane: false,
      params: [P.num('atr', 'Longueur ATR', 10, 1, 1), P.num('f', 'Facteur', 3, 0.1, 0.1)],
      plots: [ln('u', 'Tendance haussière', '#089981'), ln('d', 'Tendance baissière', '#f23645')],
      calc: (b, p) => {
        const a = atr(b, p.atr), u = nul(b.length), d = nul(b.length); let lo = null, hi = null, dir = 1, st = null;
        for (let i = 0; i < b.length; i++) {
          if (a[i] == null) continue;
          const m = (b[i].high + b[i].low) / 2; let nl = m - p.f * a[i], nh = m + p.f * a[i]; const pc = i ? b[i - 1].close : b[i].close;
          if (lo != null) { nl = (nl > lo || pc < lo) ? nl : lo; nh = (nh < hi || pc > hi) ? nh : hi; }
          if (st == null) dir = 1; else if (st === hi) dir = b[i].close > nh ? -1 : 1; else dir = b[i].close < nl ? 1 : -1;
          lo = nl; hi = nh; st = dir === -1 ? nl : nh; (dir === -1 ? u : d)[i] = st;
        } return { u, d };
      } },
    { id: 'vwap', name: 'VWAP (prix moyen pondéré par volume)', short: 'VWAP', cat: 'Tendance', pane: false,
      params: [P.sel('anc', 'Ancrage', 'D', { D: 'Session (jour)', W: 'Semaine', M: 'Mois' }), P.src('hlc3'), P.num('m', 'Bandes (écart-type, 0 = aucune)', 1, 0.5, 0)],
      plots: [ln('v', 'VWAP', '#2962ff'), ln('u', 'Bande sup.', '#4caf50', { width: 1 }), ln('l', 'Bande inf.', '#4caf50', { width: 1 })],
      calc: (b, p) => {
        const s = src(b, p.src), v = nul(b.length), u = nul(b.length), l = nul(b.length); let key, pv = 0, vv = 0, p2 = 0;
        b.forEach((x, i) => {
          const k = period(x.time, p.anc); if (k !== key) { key = k; pv = vv = p2 = 0; }
          pv += s[i] * x.vol; vv += x.vol; p2 += s[i] * s[i] * x.vol; if (!vv) return;
          v[i] = pv / vv; const sd = Math.sqrt(Math.max(0, p2 / vv - v[i] ** 2));
          if (p.m > 0) { u[i] = v[i] + p.m * sd; l[i] = v[i] - p.m * sd; }
        }); return { v, u, l };
      } },
    { id: 'pivot', name: 'Points pivots standard', short: 'Pivots', cat: 'Tendance', pane: false,
      params: [P.sel('per', 'Période', 'auto', { auto: 'Auto', D: 'Jour', W: 'Semaine', M: 'Mois' })],
      plots: [ln('p', 'P', '#ff9800', { width: 1, step: 1 }), ln('r1', 'R1', '#f23645', { width: 1, step: 1 }), ln('s1', 'S1', '#089981', { width: 1, step: 1 }),
        ln('r2', 'R2', '#f2364599', { width: 1, step: 1 }), ln('s2', 'S2', '#08998199', { width: 1, step: 1 }), ln('r3', 'R3', '#f2364560', { width: 1, step: 1 }), ln('s3', 'S3', '#08998160', { width: 1, step: 1 })],
      calc: (b, p, ctx) => {
        const per = p.per !== 'auto' ? p.per : ctx.tfSec < 86400 ? 'D' : ctx.tfSec < 604800 ? 'W' : 'M';
        const o = { p: [], r1: [], s1: [], r2: [], s2: [], r3: [], s3: [] }; let key, cur = null, prev = null;
        b.forEach(x => {
          const k = period(x.time, per); let first = false;
          if (k !== key) { key = k; prev = cur; cur = { h: x.high, l: x.low, c: x.close }; first = true; } else { cur.h = Math.max(cur.h, x.high); cur.l = Math.min(cur.l, x.low); cur.c = x.close; }
          if (!prev || first) { Object.values(o).forEach(a => a.push(null)); return; }
          const P0 = (prev.h + prev.l + prev.c) / 3, R = prev.h - prev.l;
          o.p.push(P0); o.r1.push(2 * P0 - prev.l); o.s1.push(2 * P0 - prev.h); o.r2.push(P0 + R); o.s2.push(P0 - R); o.r3.push(prev.h + 2 * (P0 - prev.l)); o.s3.push(prev.l - 2 * (prev.h - P0));
        }); return o;
      } },

    /* Oscillateurs */
    { id: 'rsi', name: 'Indice de force relative (RSI)', short: 'RSI', cat: 'Oscillateurs', pane: true, params: [P.len(14), P.src(), P.num('ma', 'MM du RSI (0 = aucune)', 14, 1, 0)],
      plots: [ln('v', 'RSI', '#7e57c2'), ln('m', 'MM', '#f7b924', { width: 1 })], levels: LV(70, { v: 50, dim: 1 }, 30),
      calc: (b, p) => { const s = src(b, p.src), c = change(s), up = rma(c.map(x => x == null ? null : Math.max(x, 0)), p.len), dn = rma(c.map(x => x == null ? null : Math.max(-x, 0)), p.len);
        const v = Z((u, d) => d === 0 ? 100 : u === 0 ? 0 : 100 - 100 / (1 + u / d), up, dn); return { v, m: p.ma > 0 ? sma(v, p.ma) : nul(b.length) }; } },
    { id: 'macd', name: 'MACD', short: 'MACD', cat: 'Oscillateurs', pane: true,
      params: [P.num('f', 'Rapide', 12, 1, 1), P.num('s', 'Lente', 26, 1, 1), P.src(), P.num('sig', 'Signal', 9, 1, 1)],
      plots: [hist('h', 'Histogramme', ['#26a69a', '#b2dfdb', '#ffcdd2', '#ff5252']), ln('m', 'MACD', '#2962ff'), ln('sg', 'Signal', '#ff6d00')], levels: LV({ v: 0, dim: 1 }),
      calc: (b, p) => { const s = src(b, p.src), m = Z((a, c) => a - c, ema(s, p.f), ema(s, p.s)), sg = ema(m, p.sig), h = Z((a, c) => a - c, m, sg);
        return { m, sg, h, h$: h.map((x, i) => x == null ? 0 : x >= 0 ? (h[i - 1] != null && h[i - 1] > x ? 1 : 0) : (h[i - 1] != null && h[i - 1] < x ? 2 : 3)) }; } },
    { id: 'stoch', name: 'Stochastique', short: 'Stoch', cat: 'Oscillateurs', pane: true,
      params: [P.num('k', 'Longueur %K', 14, 1, 1), P.num('sk', 'Lissage %K', 1, 1, 1), P.num('d', 'Lissage %D', 3, 1, 1)],
      plots: [ln('k', '%K', '#2962ff'), ln('d', '%D', '#ff6d00')], levels: LV(80, { v: 50, dim: 1 }, 20),
      calc: (b, p) => { const hh = highest(H(b), p.k), ll = lowest(L(b), p.k), k = sma(Z((c, h, l) => h === l ? 50 : 100 * (c - l) / (h - l), C(b), hh, ll), p.sk); return { k, d: sma(k, p.d) }; } },
    { id: 'srsi', name: 'RSI stochastique', short: 'Stoch RSI', cat: 'Oscillateurs', pane: true,
      params: [P.num('k', 'Lissage K', 3, 1, 1), P.num('d', 'Lissage D', 3, 1, 1), P.num('r', 'Longueur RSI', 14, 1, 1), P.num('s', 'Longueur stoch.', 14, 1, 1), P.src()],
      plots: [ln('k', 'K', '#2962ff'), ln('d', 'D', '#ff6d00')], levels: LV(80, { v: 50, dim: 1 }, 20),
      calc: (b, p) => { const r = byId.rsi.calc(b, { len: p.r, src: p.src, ma: 0 }).v, hh = highest(r, p.s), ll = lowest(r, p.s);
        const k = sma(Z((x, h, l) => h === l ? 0 : 100 * (x - l) / (h - l), r, hh, ll), p.k); return { k, d: sma(k, p.d) }; } },
    { id: 'cci', name: 'Indice du canal des matières premières (CCI)', short: 'CCI', cat: 'Oscillateurs', pane: true, params: [P.len(20), P.src('hlc3')],
      plots: [ln('v', 'CCI', '#2962ff')], levels: LV(100, { v: 0, dim: 1 }, -100),
      calc: (b, p) => { const s = src(b, p.src); return { v: Z((x, m, d) => d === 0 ? 0 : (x - m) / (0.015 * d), s, sma(s, p.len), dev(s, p.len)) }; } },
    { id: 'wpr', name: 'Williams %R', short: '%R', cat: 'Oscillateurs', pane: true, params: [P.len(14), P.src()],
      plots: [ln('v', '%R', '#7e57c2')], levels: LV(-20, { v: -50, dim: 1 }, -80),
      calc: (b, p) => ({ v: Z((c, h, l) => h === l ? 0 : 100 * (c - h) / (h - l), src(b, p.src), highest(H(b), p.len), lowest(L(b), p.len)) }) },
    { id: 'mom', name: 'Momentum', short: 'Mom', cat: 'Oscillateurs', pane: true, params: [P.len(10), P.src()],
      plots: [ln('v', 'Momentum', '#2962ff')], levels: LV({ v: 0, dim: 1 }), calc: (b, p) => ({ v: change(src(b, p.src), p.len) }) },
    { id: 'roc', name: 'Taux de variation (ROC)', short: 'ROC', cat: 'Oscillateurs', pane: true, params: [P.len(9), P.src()],
      plots: [ln('v', 'ROC', '#2962ff')], levels: LV({ v: 0, dim: 1 }),
      calc: (b, p) => { const s = src(b, p.src); return { v: Z((a, c) => 100 * (a - c) / c, s, lag(s, p.len)) }; } },
    { id: 'ao', name: 'Oscillateur génial (Awesome Oscillator)', short: 'AO', cat: 'Oscillateurs', pane: true, params: [],
      plots: [hist('v', 'AO', ['#089981', '#f23645'])], levels: LV({ v: 0, dim: 1 }),
      calc: b => { const s = src(b, 'hl2'), v = Z((a, c) => a - c, sma(s, 5), sma(s, 34)); return { v, v$: v.map((x, i) => i && v[i - 1] != null && x < v[i - 1] ? 1 : 0) }; } },
    { id: 'uo', name: 'Oscillateur ultime', short: 'UO', cat: 'Oscillateurs', pane: true,
      params: [P.num('a', 'Rapide', 7, 1, 1), P.num('b', 'Moyenne', 14, 1, 1), P.num('c', 'Lente', 28, 1, 1)],
      plots: [ln('v', 'UO', '#f23645')], levels: LV(70, 30),
      calc: (b, p) => { const pc = lag(C(b)), bp = b.map((x, i) => x.close - Math.min(x.low, pc[i] ?? x.low)), t = b.map((x, i) => Math.max(x.high, pc[i] ?? x.high) - Math.min(x.low, pc[i] ?? x.low));
        const av = n => Z((x, y) => y === 0 ? 0 : x / y, sum(bp, n), sum(t, n)); return { v: Z((x, y, z) => 100 * (4 * x + 2 * y + z) / 7, av(p.a), av(p.b), av(p.c)) }; } },
    { id: 'trix', name: 'TRIX', short: 'TRIX', cat: 'Oscillateurs', pane: true, params: [P.len(18)],
      plots: [ln('v', 'TRIX', '#f23645')], levels: LV({ v: 0, dim: 1 }),
      calc: (b, p) => ({ v: change(ema(ema(ema(C(b).map(Math.log), p.len), p.len), p.len)).map(x => x == null ? null : x * 10000) }) },
    { id: 'aroon', name: 'Aroon', short: 'Aroon', cat: 'Oscillateurs', pane: true, params: [P.len(14)],
      plots: [ln('u', 'Aroon haut', '#ff6d00'), ln('d', 'Aroon bas', '#2962ff')], levels: LV({ v: 50, dim: 1 }),
      calc: (b, p) => ({ u: barsSince(H(b), p.len + 1, (a, c) => a > c).map(x => x == null ? null : 100 * (p.len - x) / p.len),
        d: barsSince(L(b), p.len + 1, (a, c) => a < c).map(x => x == null ? null : 100 * (p.len - x) / p.len) }) },
    { id: 'adx', name: 'Indice de mouvement directionnel (ADX / DMI)', short: 'DMI', cat: 'Oscillateurs', pane: true,
      params: [P.num('di', 'Longueur DI', 14, 1, 1), P.num('adx', 'Lissage ADX', 14, 1, 1)],
      plots: [ln('a', 'ADX', '#f23645'), ln('p', '+DI', '#2962ff', { width: 1 }), ln('m', '−DI', '#ff6d00', { width: 1 })], levels: LV({ v: 25, dim: 1 }),
      calc: (b, p) => {
        const up = b.map((x, i) => i ? x.high - b[i - 1].high : null), dn = b.map((x, i) => i ? b[i - 1].low - x.low : null);
        const pdm = Z((u, d) => u > d && u > 0 ? u : 0, up, dn), mdm = Z((u, d) => d > u && d > 0 ? d : 0, up, dn), t = rma(tr(b).map((x, i) => i ? x : null), p.di);
        const pl = Z((a, c) => c === 0 ? 0 : 100 * a / c, rma(pdm, p.di), t), mi = Z((a, c) => c === 0 ? 0 : 100 * a / c, rma(mdm, p.di), t);
        return { p: pl, m: mi, a: rma(Z((a, c) => a + c === 0 ? 0 : 100 * Math.abs(a - c) / (a + c), pl, mi), p.adx) };
      } },
    { id: 'cmo', name: 'Oscillateur de momentum de Chande (CMO)', short: 'CMO', cat: 'Oscillateurs', pane: true, params: [P.len(9), P.src()],
      plots: [ln('v', 'CMO', '#2962ff')], levels: LV(50, { v: 0, dim: 1 }, -50),
      calc: (b, p) => { const m = change(src(b, p.src)), u = sum(m.map(x => x == null ? null : Math.max(x, 0)), p.len), d = sum(m.map(x => x == null ? null : Math.max(-x, 0)), p.len);
        return { v: Z((a, c) => a + c === 0 ? 0 : 100 * (a - c) / (a + c), u, d) }; } },
    { id: 'bbp', name: 'Puissance haussière/baissière (Elder)', short: 'BBP', cat: 'Oscillateurs', pane: true, params: [P.len(13)],
      plots: [hist('v', 'BBP', ['#089981', '#f23645'])], levels: LV({ v: 0, dim: 1 }),
      calc: (b, p) => { const e = ema(C(b), p.len), v = Z((h, l, m) => h + l - 2 * m, H(b), L(b), e); return { v, v$: v.map(x => x < 0 ? 1 : 0) }; } },
    { id: 'dpo', name: 'Oscillateur de prix sans tendance (DPO)', short: 'DPO', cat: 'Oscillateurs', pane: true, params: [P.len(21)],
      plots: [ln('v', 'DPO', '#43a047')], levels: LV({ v: 0, dim: 1 }),
      calc: (b, p) => ({ v: Z((c, m) => c - m, C(b), lag(sma(C(b), p.len), Math.floor(p.len / 2) + 1)) }) },
    { id: 'fisher', name: 'Transformée de Fisher', short: 'Fisher', cat: 'Oscillateurs', pane: true, params: [P.len(9)],
      plots: [ln('f', 'Fisher', '#2962ff'), ln('t', 'Déclencheur', '#ff6d00', { width: 1 })], levels: LV(1.5, { v: 0, dim: 1 }, -1.5),
      calc: (b, p) => { const s = src(b, 'hl2'), hh = highest(s, p.len), ll = lowest(s, p.len), f = nul(b.length), t = nul(b.length); let v = 0, fp = 0;
        for (let i = 0; i < b.length; i++) { if (hh[i] == null) continue; const r = hh[i] === ll[i] ? 0 : (s[i] - ll[i]) / (hh[i] - ll[i]) - 0.5;
          v = Math.max(-0.999, Math.min(0.999, 0.66 * r + 0.67 * v)); t[i] = fp; fp = 0.5 * Math.log((1 + v) / (1 - v)) + 0.5 * fp; f[i] = fp; } return { f, t }; } },
    { id: 'coppock', name: 'Courbe de Coppock', short: 'Coppock', cat: 'Oscillateurs', pane: true,
      params: [P.num('w', 'Longueur WMA', 10, 1, 1), P.num('l', 'ROC long', 14, 1, 1), P.num('s', 'ROC court', 11, 1, 1)],
      plots: [ln('v', 'Coppock', '#2962ff')], levels: LV({ v: 0, dim: 1 }),
      calc: (b, p) => { const c = C(b), roc = n => Z((a, d) => 100 * (a - d) / d, c, lag(c, n)); return { v: wma(Z((a, d) => a + d, roc(p.l), roc(p.s)), p.w) }; } },

    /* Volume (panneaux) */
    { id: 'obv', name: 'Volume équilibré (OBV)', short: 'OBV', cat: 'Volume', pane: true, fmt: 'vol', params: [],
      plots: [ln('v', 'OBV', '#2962ff')], calc: b => ({ v: cum(b.map((x, i) => i === 0 ? 0 : Math.sign(x.close - b[i - 1].close) * x.vol)) }) },
    { id: 'mfi', name: 'Indice de flux monétaire (MFI)', short: 'MFI', cat: 'Volume', pane: true, params: [P.len(14)],
      plots: [ln('v', 'MFI', '#7e57c2')], levels: LV(80, { v: 50, dim: 1 }, 20),
      calc: (b, p) => { const tp = src(b, 'hlc3'), ch = change(tp), mf = tp.map((x, i) => x * b[i].vol);
        const pos = sum(Z((c, m) => c > 0 ? m : 0, ch, mf), p.len), neg = sum(Z((c, m) => c < 0 ? m : 0, ch, mf), p.len);
        return { v: Z((a, c) => c === 0 ? 100 : 100 - 100 / (1 + a / c), pos, neg) }; } },
    { id: 'cmf', name: 'Flux monétaire de Chaikin (CMF)', short: 'CMF', cat: 'Volume', pane: true, params: [P.len(20)],
      plots: [ln('v', 'CMF', '#43a047')], levels: LV({ v: 0, dim: 1 }),
      calc: (b, p) => ({ v: Z((a, c) => c === 0 ? 0 : a / c, sum(mfm(b).map((x, i) => x * b[i].vol), p.len), sum(V(b), p.len)) }) },
    { id: 'ad', name: 'Accumulation/Distribution', short: 'A/D', cat: 'Volume', pane: true, fmt: 'vol', params: [],
      plots: [ln('v', 'A/D', '#999999')], calc: b => ({ v: cum(mfm(b).map((x, i) => x * b[i].vol)) }) },
    { id: 'cho', name: 'Oscillateur de Chaikin', short: 'ChaikinOsc', cat: 'Volume', pane: true, fmt: 'vol',
      params: [P.num('f', 'Rapide', 3, 1, 1), P.num('s', 'Lente', 10, 1, 1)], plots: [ln('v', 'Chaikin', '#ec407a')], levels: LV({ v: 0, dim: 1 }),
      calc: (b, p) => { const ad = cum(mfm(b).map((x, i) => x * b[i].vol)); return { v: Z((a, c) => a - c, ema(ad, p.f), ema(ad, p.s)) }; } },
    { id: 'efi', name: 'Indice de force d\'Elder', short: 'EFI', cat: 'Volume', pane: true, fmt: 'vol', params: [P.len(13)],
      plots: [ln('v', 'EFI', '#f23645')], levels: LV({ v: 0, dim: 1 }), calc: (b, p) => ({ v: ema(change(C(b)).map((x, i) => x == null ? null : x * b[i].vol), p.len) }) },
    { id: 'vo', name: 'Oscillateur de volume', short: 'VolOsc', cat: 'Volume', pane: true,
      params: [P.num('s', 'Court', 5, 1, 1), P.num('l', 'Long', 10, 1, 1)], plots: [ln('v', 'Osc. volume %', '#2962ff')], levels: LV({ v: 0, dim: 1 }),
      calc: (b, p) => ({ v: Z((a, c) => c === 0 ? 0 : 100 * (a - c) / c, ema(V(b), p.s), ema(V(b), p.l)) }) },
    { id: 'pvt', name: 'Tendance prix-volume (PVT)', short: 'PVT', cat: 'Volume', pane: true, fmt: 'vol', params: [],
      plots: [ln('v', 'PVT', '#2962ff')], calc: b => ({ v: cum(b.map((x, i) => i ? (x.close - b[i - 1].close) / b[i - 1].close * x.vol : 0)) }) },
    { id: 'eom', name: 'Facilité de mouvement (EOM)', short: 'EOM', cat: 'Volume', pane: true, params: [P.len(14), P.num('div', 'Diviseur', 10000, 1000, 1)],
      plots: [ln('v', 'EOM', '#43a047')], levels: LV({ v: 0, dim: 1 }),
      calc: (b, p) => ({ v: sma(Z((c, x) => x.vol === 0 ? 0 : p.div * c * (x.high - x.low) / x.vol, change(src(b, 'hl2')), b), p.len) }) },

    /* Volatilité */
    { id: 'atr', name: 'Moyenne de l\'amplitude réelle (ATR)', short: 'ATR', cat: 'Volatilité', pane: true,
      params: [P.len(14), P.sel('ma', 'Lissage', 'RMA', { RMA: 'RMA', SMA: 'SMA', EMA: 'EMA', WMA: 'WMA' })],
      plots: [ln('v', 'ATR', '#f23645')], calc: (b, p) => ({ v: MA[p.ma](tr(b), p.len) }) },
    { id: 'bbpb', name: 'Bandes de Bollinger %B', short: '%B', cat: 'Volatilité', pane: true, params: [P.len(20), P.src(), P.num('mult', 'Écart-type', 2, 0.1, 0.1)],
      plots: [ln('v', '%B', '#26a69a')], levels: LV(1, { v: 0.5, dim: 1 }, 0),
      calc: (b, p) => { const r = bb(b, p); return { v: Z((s, u, l) => u === l ? 0.5 : (s - l) / (u - l), r.s, r.u, r.l) }; } },
    { id: 'bbw', name: 'Largeur des bandes de Bollinger', short: 'BBW', cat: 'Volatilité', pane: true, params: [P.len(20), P.src(), P.num('mult', 'Écart-type', 2, 0.1, 0.1)],
      plots: [ln('v', 'BBW', '#2962ff')], calc: (b, p) => { const r = bb(b, p); return { v: Z((u, l, m) => m === 0 ? 0 : (u - l) / m, r.u, r.l, r.m) }; } },
    { id: 'hv', name: 'Volatilité historique', short: 'HV', cat: 'Volatilité', pane: true, params: [P.len(10)],
      plots: [ln('v', 'HV %', '#2962ff')],
      calc: (b, p, ctx) => { const per = ctx.tfSec <= 86400 ? 1 : 7, r = Z((a, c) => Math.log(a / c), C(b), lag(C(b))); return { v: stdev(r, p.len).map(x => x == null ? null : 100 * x * Math.sqrt(365 / per)) }; } },
    { id: 'sd', name: 'Écart-type', short: 'StdDev', cat: 'Volatilité', pane: true, params: [P.len(20), P.src()],
      plots: [ln('v', 'Écart-type', '#2962ff')], calc: (b, p) => ({ v: stdev(src(b, p.src), p.len) }) },
    { id: 'chop', name: 'Indice de choppiness', short: 'CHOP', cat: 'Volatilité', pane: true, params: [P.len(14)],
      plots: [ln('v', 'CHOP', '#2962ff')], levels: LV(61.8, { v: 50, dim: 1 }, 38.2),
      calc: (b, p) => ({ v: Z((s, h, l) => h === l ? null : 100 * Math.log10(s / (h - l)) / Math.log10(p.len), sum(tr(b), p.len), highest(H(b), p.len), lowest(L(b), p.len)) }) }
  ];

  function period(t, k) { // clé de période UTC : D jour, W semaine (lundi), M mois
    const d = Math.floor(t / 86400);
    if (k === 'D') return d;
    if (k === 'W') return Math.floor((d + 3) / 7);
    const x = new Date(t * 1000); return x.getUTCFullYear() * 12 + x.getUTCMonth();
  }

  const byId = Object.fromEntries(REG.map(x => [x.id, x]));
  const CATS = ['Moyennes mobiles', 'Bandes et canaux', 'Tendance', 'Oscillateurs', 'Volume', 'Volatilité'];
  const defaults = id => Object.fromEntries(byId[id].params.map(p => [p.k, p.d]));
  function label(st) {
    const d = byId[st.id]; if (!d) return st.id;
    const vals = d.params.filter(p => p.t !== 'sel' || (p.k === 'src' && st.p[p.k] !== 'close') || p.k === 'type' || p.k === 'anc' || p.k === 'per')
      .map(p => p.t === 'sel' ? (p.k === 'src' ? p.o[st.p[p.k]] : st.p[p.k]) : st.p[p.k]);
    return (d.short + ' ' + vals.join(' ')).trim();
  }
  return { list: REG, byId, CATS, defaults, label, _t: { sma, ema, rma, wma, hma, stdev, highest, lowest, linreg } };
})();
if (typeof module !== 'undefined') module.exports = MVI;
