/* GOATrack — graphiques SVG sans dépendance.
 * Règles : traits fins (2 px), une seule échelle par graphique, grille discrète,
 * étiquettes sélectives, infobulle au survol et au clavier, texte jamais coloré
 * avec la couleur des données. Tous les textes passent par textContent.
 */
(function () {
  'use strict';
  const GT = (window.GT = window.GT || {});
  const NS = 'http://www.w3.org/2000/svg';
  const DAY = 86400000;

  const svgEl = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const h = (tag, cls, text, parent) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  };
  GT.h = h;

  /* ---------- Formats ---------- */
  const nf = {};
  GT.fmt = (v, d = 0) => {
    if (v === null || v === undefined || !isFinite(v)) return '–';
    const k = d;
    if (!nf[k]) nf[k] = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
    return nf[k].format(v);
  };
  GT.fmtSigned = (v, d = 1) => (v === null || !isFinite(v) ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + GT.fmt(Math.abs(v), d));
  const df = {};
  GT.fmtDate = (t, style = 'short') => {
    if (t === null || t === undefined) return '–';
    const opts = {
      short: { day: '2-digit', month: '2-digit', year: 'numeric' },
      day: { day: 'numeric', month: 'short' },
      long: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
      month: { month: 'short', year: '2-digit' },
      monthLong: { month: 'long', year: 'numeric' },
      time: { hour: '2-digit', minute: '2-digit' },
      dayTime: { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' },
    }[style];
    if (!df[style]) df[style] = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...opts });
    return df[style].format(new Date(t));
  };
  GT.compact = (v) => {
    const a = Math.abs(v);
    if (a >= 1e6) return GT.fmt(v / 1e6, a >= 1e7 ? 0 : 1) + ' M';
    if (a >= 1e4) return GT.fmt(v / 1e3, 0) + ' k';
    return GT.fmt(v, Number.isInteger(v) ? 0 : 1);
  };

  /* ---------- Échelles ---------- */
  function niceStep(range, target) {
    const raw = range / Math.max(1, target);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / mag;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  }
  function niceScale(min, max, target, zero) {
    if (zero) min = Math.min(0, min);
    if (min === max) { min -= 1; max += 1; }
    const step = niceStep(max - min, target);
    const lo = Math.floor(min / step + 1e-9) * step, hi = Math.ceil(max / step - 1e-9) * step;
    const ticks = [];
    for (let v = lo; v <= hi + step / 1e6; v += step) ticks.push(+v.toFixed(10));
    return { lo, hi: hi === lo ? lo + step : hi, ticks, step };
  }
  function timeTicks(x0, x1, maxTicks) {
    const months = (x1 - x0) / (30.44 * DAY);
    if (months < 2.5) {
      // échelle en semaines (lundis)
      const stepW = Math.max(1, Math.ceil(months * 4.35 / maxTicks));
      const out = [];
      for (let t = GT.weekStart(x0) + 7 * DAY; t <= x1; t += 7 * DAY * stepW) out.push({ t, label: GT.fmtDate(t, 'day') });
      return out;
    }
    const step = [1, 2, 3, 6, 12].find((s) => months / s <= maxTicks) || 12;
    const out = [];
    let t = GT.monthStart(x0);
    if (t < x0) t = GT.addMonths(t, 1);
    while (step > 1 && new Date(t).getUTCMonth() % step !== 0) t = GT.addMonths(t, 1);
    for (; t <= x1; t = GT.addMonths(t, step)) out.push({ t, label: GT.fmtDate(t, 'month').replace('.', '') });
    return out;
  }

  /* ---------- Infobulle ---------- */
  function tooltip(container) {
    const tip = h('div', 'tip', null, container);
    tip.setAttribute('role', 'status');
    tip.hidden = true;
    return {
      show(x, y, title, rows) {
        tip.replaceChildren();
        h('div', 'tip-title', title, tip);
        rows.forEach((r) => {
          const row = h('div', 'tip-row', null, tip);
          if (r.color) { const k = h('span', 'tip-key', null, row); k.style.background = r.color; }
          h('strong', null, r.value, row);
          if (r.label) h('span', 'tip-label', r.label, row);
        });
        tip.hidden = false;
        const cw = container.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight;
        let left = x + 14;
        if (left + tw > cw - 4) left = x - tw - 14;
        tip.style.left = Math.max(4, left) + 'px';
        tip.style.top = Math.max(0, y - th - 10) + 'px';
      },
      hide() { tip.hidden = true; },
    };
  }

  function emptyState(container, msg) {
    container.replaceChildren();
    h('p', 'empty', msg || 'Pas de données sur cette période.', container);
  }

  /* ---------- Courbe (temps en abscisse) ----------
     series: [{ name, color, points: [{ x, y, label? }] }]
     opts: height, yFmt(v), yDec, refLines [{ y, label }], gapDays, zero, xDomain, unit */
  GT.lineChart = function (container, o) {
    container.replaceChildren();
    container.classList.add('chart');
    const series = o.series.filter((s) => s.points.length);
    const all = series.flatMap((s) => s.points);
    if (!all.length) return emptyState(container);
    const H = o.height || 240;
    const W = Math.max(260, container.clientWidth || 600);
    const yFmt = o.yFmt || ((v) => GT.fmt(v, o.yDec ?? 1));
    const single = series.length === 1;
    const m = { l: 46, r: single && o.endLabel !== false ? 62 : 18, t: 16, b: 28 };
    let x0 = o.xDomain ? o.xDomain[0] : Math.min(...all.map((p) => p.x));
    let x1 = o.xDomain ? o.xDomain[1] : Math.max(...all.map((p) => p.x));
    if (x1 - x0 < DAY * 6) { x0 -= DAY * 3; x1 += DAY * 3; }
    let y0 = Math.min(...all.map((p) => p.y)), y1 = Math.max(...all.map((p) => p.y));
    (o.refLines || []).forEach((r) => { y0 = Math.min(y0, r.y); y1 = Math.max(y1, r.y); });
    // Trajectoires cibles (segments inclinés), coupées aux bornes du graphique
    const paths = (o.paths || []).map((pa) => {
      const [a, b] = pa.points;
      const xa = Math.max(a.x, x0), xb = Math.min(b.x, x1);
      if (xb <= xa) return null;
      const at = (x) => a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
      return { ...pa, a: { x: xa, y: at(xa) }, b: { x: xb, y: at(xb) }, clipped: xb < b.x };
    }).filter(Boolean);
    paths.forEach((pa) => { y0 = Math.min(y0, pa.a.y, pa.b.y); y1 = Math.max(y1, pa.a.y, pa.b.y); });
    const pad = (y1 - y0) * 0.08 || Math.abs(y1) * 0.02 || 1;
    const ys = niceScale(o.zero ? 0 : y0 - pad, y1 + pad, H < 190 ? 3 : 5, o.zero);
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const X = (v) => m.l + ((v - x0) / (x1 - x0)) * pw;
    const Y = (v) => m.t + (1 - (v - ys.lo) / (ys.hi - ys.lo)) * ph;

    const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.label || '' }, container);
    const gGrid = svgEl('g', { class: 'grid' }, svg);
    ys.ticks.forEach((v) => {
      svgEl('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, gGrid);
      const t = svgEl('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', class: 'tick' }, gGrid);
      t.textContent = yFmt(v);
    });
    svgEl('line', { x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b, class: 'axis' }, svg);
    timeTicks(x0, x1, Math.max(2, Math.floor(pw / 78))).forEach((tk) => {
      const t = svgEl('text', { x: X(tk.t), y: H - 8, 'text-anchor': 'middle', class: 'tick' }, svg);
      t.textContent = tk.label;
    });

    // Trous dans les données (ex. aucune pesée pendant des mois) : signalés, jamais inventés
    const gap = (o.gapDays || 0) * DAY;
    if (gap) {
      series.forEach((s) => {
        for (let i = 1; i < s.points.length; i++) {
          const a = s.points[i - 1].x, b = s.points[i].x;
          if (b - a > gap) {
            const xa = X(a), xb = X(b);
            svgEl('rect', { x: xa, y: m.t, width: xb - xa, height: ph, class: 'gap-band' }, svg);
            if (xb - xa > 70) {
              const t = svgEl('text', { x: (xa + xb) / 2, y: m.t + 14, 'text-anchor': 'middle', class: 'gap-label' }, svg);
              t.textContent = o.gapLabel || 'pas de données';
            }
          }
        }
      });
    }

    // Événements (voyage, maladie…) : zone légère avec son titre, rappelée dans l'infobulle
    const bands = (o.bands || []).map((b) => ({ ...b, a: Math.max(b.x0, x0), b: Math.min(b.x1 + DAY, x1) })).filter((b) => b.b > b.a);
    const boxes = [];
    bands.forEach((b) => {
      const wpx = X(b.b) - X(b.a);
      svgEl('rect', { x: X(b.a), y: m.t, width: Math.max(2, wpx), height: ph, class: 'event-band' }, svg);
      // Titre en haut de la zone, seulement pour un événement de plusieurs jours et s'il ne chevauche pas un autre titre
      if (b.label && wpx >= 6) {
        const cx = (X(b.a) + X(b.b)) / 2, half = b.label.length * 3.3 + 4;
        if (boxes.some(([l, r]) => cx - half < r && cx + half > l)) return;
        boxes.push([cx - half, cx + half]);
        const t = svgEl('text', { x: Math.min(W - m.r - half, Math.max(m.l + half, cx)), y: m.t + 26, 'text-anchor': 'middle', class: 'event-label' }, svg);
        t.textContent = b.label;
      }
    });
    (o.markers || []).forEach((mk) => {
      // Un repère juste avant le début de l'axe (ex. début de phase le matin de la 1re pesée) est ramené au bord
      const xm = mk.x < x0 && x0 - mk.x < 3 * DAY ? x0 : mk.x;
      if (xm < x0 || xm > x1) return;
      if (xm > x0) svgEl('line', { x1: X(xm), x2: X(xm), y1: m.t, y2: H - m.b, class: 'marker' }, svg);
      const t = svgEl('text', { x: X(xm) + 5, y: m.t + 10, class: 'ref-label' }, svg);
      t.textContent = mk.label;
    });
    paths.forEach((pa) => {
      svgEl('line', { x1: X(pa.a.x), y1: Y(pa.a.y), x2: X(pa.b.x), y2: Y(pa.b.y), class: 'ref' }, svg);
      const up = pa.b.y >= pa.a.y;
      const t = svgEl('text', { x: X(pa.b.x) - 2, y: Y(pa.b.y) + (up ? -8 : 16), 'text-anchor': 'end', class: 'ref-label' }, svg);
      t.textContent = pa.clipped ? pa.label : `${pa.endLabel || pa.label} ${yFmt(pa.b.y)}`;
    });
    (o.refLines || []).forEach((r) => {
      svgEl('line', { x1: m.l, x2: W - m.r, y1: Y(r.y), y2: Y(r.y), class: 'ref' }, svg);
      const t = svgEl('text', { x: m.l + 6, y: Y(r.y) + (Y(r.y) > m.t + ph - 16 ? -6 : 14), 'text-anchor': 'start', class: 'ref-label' }, svg);
      t.textContent = `${r.label} ${yFmt(r.y)}`;
    });

    series.forEach((s) => {
      const segs = [[]];
      s.points.forEach((p, i) => {
        if (i && gap && p.x - s.points[i - 1].x > gap) segs.push([]);
        segs[segs.length - 1].push(p);
      });
      segs.forEach((seg) => {
        if (s.area && seg.length > 1) {
          const d = `M${X(seg[0].x)},${Y(ys.lo)} ` + seg.map((p) => `L${X(p.x)},${Y(p.y)}`).join(' ') + ` L${X(seg[seg.length - 1].x)},${Y(ys.lo)} Z`;
          svgEl('path', { d, fill: s.color, 'fill-opacity': 0.1, stroke: 'none' }, svg);
        }
        if (seg.length > 1) svgEl('path', { d: seg.map((p, i) => `${i ? 'L' : 'M'}${X(p.x)},${Y(p.y)}`).join(' '), class: 'line', stroke: s.color }, svg);
      });
      const showDots = s.points.length <= (o.maxDots || 70);
      s.points.forEach((p, i) => {
        const isLast = i === s.points.length - 1;
        if (showDots || isLast || segs.some((g) => g.length === 1 && g[0] === p)) {
          svgEl('circle', { cx: X(p.x), cy: Y(p.y), r: isLast ? 4.5 : 3.5, fill: s.color, class: 'dot' }, svg);
        }
      });
    });

    if (single && o.endLabel !== false) {
      const p = series[0].points[series[0].points.length - 1];
      const t = svgEl('text', { x: X(p.x) + 9, y: Y(p.y) + 4, class: 'end-label' }, svg);
      t.textContent = yFmt(p.y) + (o.unit ? ' ' + o.unit : '');
    }

    // Survol : la ligne verticale se cale sur la mesure la plus proche
    const xs = [...new Set(all.map((p) => p.x))].sort((a, b) => a - b);
    const cross = svgEl('line', { y1: m.t, y2: H - m.b, class: 'crosshair', visibility: 'hidden' }, svg);
    const hl = series.map((s) => svgEl('circle', { r: 5.5, fill: s.color, class: 'dot hl', visibility: 'hidden' }, svg));
    const tip = tooltip(container);
    const hit = svgEl('rect', { x: m.l, y: m.t, width: pw, height: ph, fill: 'transparent', tabindex: 0, class: 'hit' }, svg);
    hit.setAttribute('aria-label', 'Parcourir les valeurs avec les flèches');
    let idx = -1;
    const showAt = (i) => {
      idx = Math.max(0, Math.min(xs.length - 1, i));
      const xv = xs[idx];
      cross.setAttribute('x1', X(xv)); cross.setAttribute('x2', X(xv)); cross.setAttribute('visibility', 'visible');
      const rows = [];
      let topY = H;
      series.forEach((s, k) => {
        const p = s.points.find((q) => q.x === xv);
        if (!p) { hl[k].setAttribute('visibility', 'hidden'); return; }
        hl[k].setAttribute('cx', X(p.x)); hl[k].setAttribute('cy', Y(p.y)); hl[k].setAttribute('visibility', 'visible');
        topY = Math.min(topY, Y(p.y));
        rows.push({ color: s.color, value: yFmt(p.y) + (o.unit ? ' ' + o.unit : ''), label: series.length > 1 ? s.name : p.label || '' });
      });
      bands.forEach((b) => { if (xv >= b.x0 && xv < b.x1 + DAY) rows.push({ value: '📌 ' + b.name }); });
      tip.show(X(xv), topY, (o.tipDate || ((t) => GT.fmtDate(t, 'long')))(xv), rows);
    };
    const hide = () => { cross.setAttribute('visibility', 'hidden'); hl.forEach((c) => c.setAttribute('visibility', 'hidden')); tip.hide(); };
    hit.addEventListener('pointermove', (ev) => {
      const r = svg.getBoundingClientRect();
      const xv = x0 + ((ev.clientX - r.left - m.l) / pw) * (x1 - x0);
      let best = 0;
      xs.forEach((x, i) => { if (Math.abs(x - xv) < Math.abs(xs[best] - xv)) best = i; });
      showAt(best);
    });
    hit.addEventListener('pointerleave', hide);
    hit.addEventListener('blur', hide);
    hit.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowRight') { showAt(idx < 0 ? 0 : idx + 1); ev.preventDefault(); }
      if (ev.key === 'ArrowLeft') { showAt(idx < 0 ? xs.length - 1 : idx - 1); ev.preventDefault(); }
      if (ev.key === 'Escape') hide();
    });
  };

  /* ---------- Colonnes ----------
     data: [{ label, value, tip }] ; opts: color, height, yFmt, labelEvery, avgLine */
  GT.columnChart = function (container, o) {
    container.replaceChildren();
    container.classList.add('chart');
    const data = o.data;
    if (!data.length) return emptyState(container);
    const H = o.height || 220, W = Math.max(260, container.clientWidth || 600);
    const refs = [o.goalLine, o.avgLine].filter(Boolean);
    const m = { l: 46, r: refs.length ? 92 : 14, t: o.capLabels ? 24 : 18, b: 28 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const yFmt = o.yFmt || ((v) => GT.compact(v));
    const maxV = Math.max(...data.map((d) => d.value), o.avgLine ? o.avgLine.y : 0, o.goalLine ? o.goalLine.y : 0);
    const ys = niceScale(0, maxV || 1, H < 190 ? 3 : 4, true);
    const Y = (v) => m.t + (1 - v / ys.hi) * ph;
    const band = pw / data.length;
    const bw = Math.max(2, Math.min(24, band - 2));
    const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.label || '' }, container);
    const g = svgEl('g', { class: 'grid' }, svg);
    ys.ticks.forEach((v) => {
      svgEl('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, g);
      const t = svgEl('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', class: 'tick' }, g);
      t.textContent = yFmt(v);
    });
    const every = o.labelEvery || Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(pw / 56))));
    const tip = tooltip(container);
    const bars = [];
    data.forEach((d, i) => {
      const cx = m.l + band * (i + 0.5);
      const x = cx - bw / 2, y = Y(d.value), y0 = Y(0);
      const r = Math.min(4, bw / 2, y0 - y);
      if (d.value > 0) {
        const p = `M${x},${y0} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${y0} Z`;
        bars.push(svgEl('path', { d: p, fill: d.color || o.color, class: 'bar' }, svg));
        if (o.capLabels) {
          const t = svgEl('text', { x: cx, y: y - 6, 'text-anchor': 'middle', class: 'cap-label' }, svg);
          t.textContent = yFmt(d.value);
        }
      } else bars.push(null);
      if (i % every === 0) {
        const t = svgEl('text', { x: cx, y: H - 8, 'text-anchor': 'middle', class: 'tick' }, svg);
        t.textContent = d.short || d.label;
      }
      const hit = svgEl('rect', { x: m.l + band * i, y: m.t, width: band, height: ph, fill: 'transparent', tabindex: 0, class: 'hit' }, svg);
      hit.setAttribute('aria-label', `${d.label} : ${d.tip || yFmt(d.value)}`);
      const on = () => { bars.forEach((b) => b && b.classList.remove('on')); if (bars[i]) bars[i].classList.add('on'); tip.show(cx, Math.min(y, y0 - 4), d.label, [{ color: d.color || o.color, value: d.tip || yFmt(d.value) }]); };
      const off = () => { if (bars[i]) bars[i].classList.remove('on'); tip.hide(); };
      hit.addEventListener('pointerenter', on);
      hit.addEventListener('focus', on);
      hit.addEventListener('pointerleave', off);
      hit.addEventListener('blur', off);
    });
    svgEl('line', { x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b, class: 'axis' }, svg);
    // Lignes de référence au-dessus des barres (avec un liseré pour rester lisibles), étiquettes dans la marge droite
    const placed = [];
    refs.forEach((r) => {
      const yy = Y(r.y);
      svgEl('line', { x1: m.l, x2: W - m.r + 4, y1: yy, y2: yy, class: 'ref-halo' }, svg);
      svgEl('line', { x1: m.l, x2: W - m.r + 4, y1: yy, y2: yy, class: r === o.goalLine ? 'ref goal' : 'ref' }, svg);
      let ly = yy + 4;
      placed.forEach((py) => { if (Math.abs(py - ly) < 14) ly = py + (ly <= py ? -14 : 14); });
      placed.push(ly);
      const t = svgEl('text', { x: W - m.r + 8, y: ly, class: 'ref-label side' }, svg);
      const t1 = svgEl('tspan', {}, t); t1.textContent = r.label + ' ';
      const t2 = svgEl('tspan', { class: 'ref-value' }, t); t2.textContent = r.fmt ? r.fmt(r.y) : yFmt(r.y);
    });
  };

  /* ---------- Barre segmentée (répartition d'un tout) ---------- */
  GT.segbar = function (container, o) {
    container.replaceChildren();
    const total = o.data.reduce((a, d) => a + d.value, 0);
    if (!total) return emptyState(container);
    const bar = h('div', 'segbar', null, container);
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', o.data.map((d) => `${d.label} : ${Math.round((d.value / total) * 100)} %`).join(', '));
    const W = container.clientWidth || 300;
    o.data.forEach((d) => {
      if (!d.value) return;
      const share = d.value / total;
      const seg = h('div', 'seg' + (d.dark ? ' dark' : ''), null, bar);
      seg.style.flexGrow = String(d.value);
      seg.style.background = d.color;
      seg.title = `${d.label} : ${GT.fmt(d.value)} (${GT.fmt(share * 100)} %)`;
      if (share * W > 40) h('span', null, `${GT.fmt(share * 100)} %`, seg);
    });
    const leg = h('ul', 'seg-legend', null, container);
    o.data.forEach((d) => {
      const li = h('li', null, null, leg);
      h('span', 'swatch', null, li).style.background = d.color;
      h('span', 'seg-name', d.label, li);
      h('strong', null, d.display || GT.fmt(d.value), li);
    });
  };

  /* ---------- Barres horizontales classées (HTML) ---------- */
  GT.hbars = function (container, o) {
    container.replaceChildren();
    container.classList.add('hbars');
    if (!o.data.length) return emptyState(container);
    const max = Math.max(...o.data.map((d) => d.value)) || 1;
    if (o.big) container.classList.add('big');
    if (o.columns && (container.clientWidth || 0) > 640) {
      container.classList.add('cols');
      container.style.gridTemplateRows = `repeat(${Math.ceil(o.data.length / 2)}, auto)`;
    }
    o.data.forEach((d) => {
      const row = h('div', 'hbar', null, container);
      row.tabIndex = 0;
      row.title = d.tip || '';
      h('span', 'hbar-label', d.label, row);
      const track = h('span', 'hbar-track', null, row);
      const bar = h('span', 'hbar-fill', null, track);
      bar.style.width = Math.max(0.5, (d.value / max) * 100) + '%';
      bar.style.background = d.color || o.color;
      h('span', 'hbar-value', d.display || GT.fmt(d.value), track);
    });
  };

  /* ---------- Calendrier (une case par jour, intensité = volume) ---------- */
  GT.calendar = function (container, o) {
    container.replaceChildren();
    container.classList.add('chart', 'calendar');
    const start = GT.weekStart(o.start), end = GT.dayStart(o.end);
    const weeks = Math.floor((end - start) / (7 * DAY)) + 1;
    // Les cases s'étirent pour occuper toute la largeur, quelle que soit la période
    const m = { l: 26, t: 18 };
    const avail = Math.max(200, (container.clientWidth || 600) - m.l - 2);
    const gapPx = avail / weeks > 12 ? 3 : 2;
    const cw = Math.max(7, avail / weeks - gapPx);
    const cell = Math.min(22, Math.max(12, cw));
    const W = m.l + weeks * (cw + gapPx), H = m.t + 7 * (cell + gapPx);
    const wrap = h('div', 'cal-scroll', null, container);
    const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.label || '' }, wrap);
    ['L', '', 'M', '', 'V', '', 'D'].forEach((l, i) => {
      if (!l) return;
      const t = svgEl('text', { x: 0, y: m.t + i * (cell + gapPx) + 10, class: 'tick' }, svg);
      t.textContent = l;
    });
    const vals = [...o.values.values()].map((v) => v.v).filter((v) => v > 0).sort((a, b) => a - b);
    const q = (p) => vals[Math.min(vals.length - 1, Math.floor(p * vals.length))] || 0;
    const cuts = [q(0.25), q(0.5), q(0.75)];
    const level = (v) => (v <= 0 ? 0 : v <= cuts[0] ? 1 : v <= cuts[1] ? 2 : v <= cuts[2] ? 3 : 4);
    const tip = tooltip(container);
    let lastMonth = -1;
    for (let w = 0; w < weeks; w++) {
      const ws = start + w * 7 * DAY;
      const mo = new Date(ws + 6 * DAY).getUTCMonth();
      if (mo !== lastMonth && new Date(ws + 6 * DAY).getUTCDate() <= 7) {
        const t = svgEl('text', { x: m.l + w * (cw + gapPx), y: 11, class: 'tick' }, svg);
        t.textContent = GT.fmtDate(ws + 6 * DAY, 'month').replace('.', '').split(' ')[0];
        lastMonth = mo;
      }
      for (let d = 0; d < 7; d++) {
        const day = ws + d * DAY;
        if (day < GT.dayStart(o.start) || day > end) continue;
        const v = o.values.get(day);
        const lv = level(v ? v.v : 0), ev = (o.events || []).find((e) => day >= e.x0 && day <= e.x1), rows = [...(v ? v.rows : []), ...(ev ? [{ color: 'var(--text)', value: ev.name, label: 'événement' }] : [])];
        const r = svgEl('rect', { x: m.l + w * (cw + gapPx), y: m.t + d * (cell + gapPx), width: cw, height: cell, rx: 3, class: 'cal-cell l' + lv + (ev ? ' ev' : ''), tabindex: v ? 0 : -1 }, svg);
        if (ev) r.__ev = ev;
        if (v && v.color) r.style.fill = v.color;
        if (rows.length) {
          const on = () => tip.show(m.l + w * (cw + gapPx) + cw / 2 - wrap.scrollLeft, m.t + d * (cell + gapPx), GT.fmtDate(day, 'long'), rows);
          r.addEventListener('pointerenter', on);
          r.addEventListener('focus', on);
          r.addEventListener('pointerleave', () => tip.hide());
          r.addEventListener('blur', () => tip.hide());
          r.setAttribute('aria-label', GT.fmtDate(day, 'long') + ' : ' + rows.map((x) => x.value + ' ' + (x.label || '')).join(', '));
        }
      }
    }
    const leg = h('div', 'cal-legend', null, container);
    if (!o.byType) {
      h('span', null, 'Moins', leg);
      for (let i = 0; i <= 4; i++) h('span', 'cal-swatch l' + i, null, leg);
      h('span', null, 'Plus de volume', leg);
    }
    if (!leg.childElementCount) leg.remove();
    // Événements nommés sous le calendrier : toucher un nom fait ressortir ses jours
    if (o.events && o.events.length) {
      const box = h('div', 'cal-events', null, container), d = (x) => GT.fmtDate(x, 'day');
      let sel = null;
      o.events.forEach((e) => {
        const b = h('button', null, null, box); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
        h('i', 'cal-swatch ev-key', null, b); h('strong', null, e.name, b); h('span', null, e.x1 > e.x0 ? `${d(e.x0)} au ${d(e.x1)}` : d(e.x0), b);
        b.addEventListener('click', () => {
          sel = sel === e ? null : e;
          box.querySelectorAll('button').forEach((q) => q.setAttribute('aria-pressed', String(q === b && !!sel)));
          let first = null;
          svg.querySelectorAll('.cal-cell').forEach((r) => { r.classList.toggle('dim', !!sel && r.__ev !== sel); if (sel && r.__ev === sel && !first) first = r; });
          if (first) wrap.scrollLeft = +first.getAttribute('x') - 40;
        });
      });
    }
    wrap.scrollLeft = wrap.scrollWidth;
  };

  /* ---------- Horloge 24 h : nombre de séances par heure de début ----------
     hours : 24 valeurs ; arc : [heure début, heure fin] du créneau favori ; center : [grand texte, petit texte] */
  GT.clock = function (container, o) {
    container.replaceChildren();
    container.classList.add('chart');
    const S = Math.min(400, Math.max(260, container.clientWidth || 300));
    const c = S / 2, r0 = S * 0.31, r1 = S * 0.48;
    const svg = svgEl('svg', { width: S, height: S, viewBox: `0 0 ${S} ${S}`, role: 'img', 'aria-label': o.label || '', class: 'clock' }, container);
    const ang = (hr) => (hr / 24) * 2 * Math.PI; // 00 h en bas, 06 h à gauche, 12 h en haut, 18 h à droite
    const pt = (hr, r) => [c + r * Math.sin(ang(hr)) * -1, c + r * Math.cos(ang(hr))];
    svgEl('circle', { cx: c, cy: c, r: r0, class: 'clock-face' }, svg);
    for (let hr = 0; hr < 24; hr++) {
      const [x1, y1] = pt(hr, r0 - 4), [x2, y2] = pt(hr, r0 - (hr % 6 ? 8 : 12));
      svgEl('line', { x1, y1, x2, y2, class: 'clock-tick' }, svg);
    }
    [[0, '00'], [6, '06'], [12, '12'], [18, '18']].forEach(([hr, l]) => {
      const [x, y] = pt(hr, r0 - 18);
      const t = svgEl('text', { x, y: y + 4, 'text-anchor': 'middle', class: 'tick' }, svg);
      t.textContent = l;
    });
    if (o.arc) {
      const [a0, a1] = o.arc, rr = r0 + 5;
      const [x0, y0] = pt(a0, rr), [x1, y1] = pt(a1, rr);
      svgEl('path', { d: `M${x0},${y0} A${rr},${rr} 0 ${a1 - a0 > 12 ? 1 : 0} 1 ${x1},${y1}`, class: 'clock-arc' }, svg);
    }
    if (o.avg !== undefined && o.avg !== null) {
      // Aiguille dorée : heure moyenne de début
      const [x1, y1] = pt(o.avg, r0 - 30), [x2, y2] = pt(o.avg, r0 + 2);
      svgEl('line', { x1, y1, x2, y2, class: 'clock-avg' }, svg);
      svgEl('circle', { cx: x2, cy: y2, r: 4.5, class: 'clock-avg-dot' }, svg);
    }
    const max = Math.max(1, ...o.hours);
    const tip = tooltip(container);
    o.hours.forEach((n, hr) => {
      if (!n) return;
      const len = 8 + ((r1 - r0 - 8) * n) / max;
      const [x1, y1] = pt(hr + 0.5, r0 + 10), [x2, y2] = pt(hr + 0.5, r0 + 10 + len);
      const line = svgEl('line', { x1, y1, x2, y2, class: 'clock-bar', style: `stroke:${o.colorOf ? o.colorOf(hr) : o.color}` }, svg);
      const hit = svgEl('line', { x1, y1, x2, y2, class: 'clock-hit', tabindex: 0 }, svg);
      const lab = `${String(hr).padStart(2, '0')} h – ${String(hr + 1).padStart(2, '0')} h`;
      hit.setAttribute('aria-label', `${lab} : ${n} séances`);
      const on = () => { line.classList.add('on'); tip.show(x2, y2, lab, [{ color: o.colorOf ? o.colorOf(hr) : o.color, value: `${n} séance${n > 1 ? 's' : ''}` }]); };
      const off = () => { line.classList.remove('on'); tip.hide(); };
      hit.addEventListener('pointerenter', on); hit.addEventListener('focus', on);
      hit.addEventListener('pointerleave', off); hit.addEventListener('blur', off);
    });
    if (o.center) {
      const t1 = svgEl('text', { x: c, y: c + 2, 'text-anchor': 'middle', class: 'clock-big' }, svg); t1.textContent = o.center[0];
      const t2 = svgEl('text', { x: c, y: c + 22, 'text-anchor': 'middle', class: 'clock-small' }, svg); t2.textContent = o.center[1];
    }
  };

  /* ---------- Radar : une série, valeurs rapportées au maximum ---------- */
  GT.radar = function (container, o) {
    container.replaceChildren();
    container.classList.add('chart');
    const W = Math.max(260, container.clientWidth || 320), H = Math.min(360, W * 0.9);
    const c = [W / 2, H / 2], R = Math.min(W * 0.32, H * 0.36);
    const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.label || '' }, container);
    const n = o.axes.length, max = Math.max(1, ...o.axes.map((a) => a.value));
    const P = (i, r) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; };
    [0.25, 0.5, 0.75, 1].forEach((k) => {
      svgEl('polygon', { points: o.axes.map((_, i) => P(i, R * k).join(',')).join(' '), class: 'radar-ring' }, svg);
    });
    o.axes.forEach((a, i) => {
      const [x, y] = P(i, R);
      svgEl('line', { x1: c[0], y1: c[1], x2: x, y2: y, class: 'radar-ring' }, svg);
      const [lx, ly] = P(i, R + 22);
      const t = svgEl('text', { x: lx, y: ly + 4, 'text-anchor': Math.abs(lx - c[0]) < 4 ? 'middle' : lx > c[0] ? 'start' : 'end', class: 'radar-label' + (a.top ? ' top' : '') }, svg);
      t.textContent = a.label;
    });
    const pts = o.axes.map((a, i) => P(i, Math.max(R * 0.04, (R * a.value) / max)));
    svgEl('polygon', { points: pts.map((p) => p.join(',')).join(' '), fill: o.color, 'fill-opacity': 0.18, stroke: o.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }, svg);
    const tip = tooltip(container);
    pts.forEach(([x, y], i) => {
      const a = o.axes[i];
      svgEl('circle', { cx: x, cy: y, r: 7, class: 'dot', style: `fill:${a.color || o.color}` }, svg);
      const hit = svgEl('circle', { cx: x, cy: y, r: 14, fill: 'transparent', tabindex: 0 }, svg);
      hit.setAttribute('aria-label', `${a.label} : ${a.display || GT.fmt(a.value)}`);
      const on = () => tip.show(x, y, a.label, [{ color: o.color, value: a.display || GT.fmt(a.value) }]);
      hit.addEventListener('pointerenter', on); hit.addEventListener('focus', on);
      hit.addEventListener('pointerleave', () => tip.hide()); hit.addEventListener('blur', () => tip.hide());
    });
  };

  /* ---------- Horaires de sommeil : une barre par nuit, du coucher au lever ----------
     nights : [{ jour, coucherMin (minutes depuis minuit la veille, +1440 si après minuit), leverMin, duree, label }] */
  GT.sleepChart = function (container, o) {
    container.replaceChildren();
    container.classList.add('chart');
    const N = o.nights;
    if (!N.length) return emptyState(container);
    const H = o.height || 260, W = Math.max(260, container.clientWidth || 600);
    const m = { l: 46, r: 14, t: 14, b: 28 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const top = Math.floor((Math.min(...N.map((x) => x.coucherMin)) - 30) / 60) * 60;
    const bot = Math.ceil((Math.max(...N.map((x) => x.leverMin + 1440)) + 30) / 60) * 60;
    const Y = (v) => m.t + ((v - top) / (bot - top)) * ph;
    const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.label || '' }, container);
    const g = svgEl('g', { class: 'grid' }, svg);
    const step = bot - top > 12 * 60 ? 180 : 120;
    for (let v = Math.ceil(top / step) * step; v <= bot; v += step) {
      svgEl('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, g);
      const tx = svgEl('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', class: 'tick' }, g);
      tx.textContent = `${String((v / 60) % 24).padStart(2, '0')} h`;
    }
    const band = pw / N.length, bw = Math.max(3, Math.min(16, band - 3));
    const every = Math.max(1, Math.ceil(N.length / Math.max(2, Math.floor(pw / 52))));
    const tip = tooltip(container);
    const hm = (v) => `${String(Math.floor(v / 60) % 24).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
    N.forEach((x, i) => {
      const cx = m.l + band * (i + 0.5), y0 = Y(x.coucherMin), y1 = Y(x.leverMin + 1440);
      const bar = svgEl('rect', { x: cx - bw / 2, y: y0, width: bw, height: Math.max(2, y1 - y0), rx: Math.min(4, bw / 2), fill: x.short ? o.colorShort : o.color, class: 'bar' }, svg);
      if (i % every === 0) { const tx = svgEl('text', { x: cx, y: H - 8, 'text-anchor': 'middle', class: 'tick' }, svg); tx.textContent = x.label; }
      const hit = svgEl('rect', { x: m.l + band * i, y: m.t, width: band, height: ph, fill: 'transparent', tabindex: 0, class: 'hit' }, svg);
      const txt = `${hm(x.coucherMin)} → ${hm(x.leverMin)} · ${Math.floor(x.duree / 60)} h ${String(x.duree % 60).padStart(2, '0')}`;
      hit.setAttribute('aria-label', `${x.long} : ${txt}`);
      const on = () => { bar.classList.add('on'); tip.show(cx, y0, x.long, [{ color: x.short ? o.colorShort : o.color, value: txt, label: x.score !== null && x.score !== undefined ? `score ${x.score}` : '' }]); };
      const off = () => { bar.classList.remove('on'); tip.hide(); };
      hit.addEventListener('pointerenter', on); hit.addEventListener('focus', on);
      hit.addEventListener('pointerleave', off); hit.addEventListener('blur', off);
    });
  };

  /* ---------- Suivi d'une mesure : une courbe, tout dessus ----------
     La couleur suit la phase (sèche, prise de masse…). En haut, la valeur : la dernière, ou celle
     que le doigt survole. Plus haut et plus bas sont écrits sur la courbe, l'objectif est un drapeau.
     o : points [{x,y}], zones [{x0,x1,label,color}], bands, goal { from, to } | null, xDomain, unit, dec, height, label */
  const NO_PHASE = 'var(--text-2)';
  GT.trackChart = function (container, o) {
    container.replaceChildren();
    container.classList.add('chart', 'track');
    const pts = o.points, last = pts[pts.length - 1], first = pts[0], dec = o.dec ?? 1, u = o.unit ? (o.unit === '%' ? '\u00a0%' : ' ' + o.unit) : '';
    const val = o.fmt || ((v) => GT.fmt(v, dec) + u), du = o.unit === '%' ? ' pt' : u;
    const diff = o.fmtDelta || ((d) => GT.fmtSigned(d, dec) + du), day = o.day || ((x) => `le ${GT.fmtDate(x, 'day')}`);
    const allZones = o.color ? [{ x0: -Infinity, x1: Infinity, color: o.color }] : o.zones || [];
    const head = h('div', 'track-head', null, container), hv = h('strong', null, null, head), hd = h('span', 'track-date', null, head), hc = h('span', 'track-more', null, head);
    const bands = o.bands || [];
    const read = (p, live) => {
      if (!live && o.rest) { hv.textContent = o.rest.value; hd.textContent = o.rest.date; hc.textContent = o.rest.more || ''; return; }
      hv.textContent = val(p.y);
      hd.textContent = live && o.longDate ? o.longDate(p.x) : GT.fmtDate(p.x, live ? 'long' : 'short');
      const ev = bands.filter((b) => p.x >= b.x0 && p.x < b.x1 + DAY).map((b) => b.name);
      hc.textContent = [p !== first ? `${diff(p.y - first.y)} depuis ${day(first.x)}` : 'Première mesure de la période', ...(live ? ev : [])].join(', ');
    };
    read(last, false);
    if (pts.length < 2) { h('p', 'track-empty', 'La courbe apparaîtra dès ta prochaine mesure.', container); return; }

    const H = o.height || 320, W = Math.max(260, container.clientWidth || 600), m = { l: o.tick ? 42 : 34, r: 10, t: o.goal ? 44 : 30, b: allZones.some((z) => z.label) ? 58 : 30 };
    let [x0, x1] = o.xDomain || [first.x, last.x];
    if (x1 - x0 < DAY * 6) { x0 -= DAY * 3; x1 += DAY * 3; }
    const pw = W - m.l - m.r, ph = H - m.t - m.b, X = (v) => m.l + ((v - x0) / (x1 - x0)) * pw;
    let goal = null;
    if (o.goal) {
      const { from: a, to: b } = o.goal, at = (x) => (b.x === a.x ? b.y : a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x));
      const xa = Math.max(a.x, x0), xb = Math.min(b.x, x1);
      if (xb > xa) goal = { a: { x: xa, y: at(xa) }, b: { x: xb, y: at(xb) }, cut: xb < b.x, y: b.y };
    }
    const vals = [...pts.map((p) => p.y), ...(goal ? [goal.a.y, goal.b.y] : [])];
    const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * 0.1 || Math.abs(hi) * 0.02 || 1;
    const ys = niceScale(lo - pad, hi + pad * 0.4, 4), Y = (v) => m.t + (1 - (v - ys.lo) / (ys.hi - ys.lo)) * ph, base = m.t + ph;
    const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${o.label || ''} : ${val(last.y)} le ${GT.fmtDate(last.x)}` }, container);
    const text = (x, y, s, cls, anchor = 'middle') => { const e = svgEl('text', { x, y, 'text-anchor': anchor, class: cls }, svg); e.textContent = s; return e; };
    const g = svgEl('g', { class: 'grid' }, svg), td = ys.step % 1 ? 1 : 0;
    ys.ticks.forEach((v) => { svgEl('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, g); text(m.l - 7, Y(v) + 4, o.tick ? o.tick(v) : GT.fmt(v, td), 'tick', 'end'); });
    timeTicks(x0, x1, Math.max(2, Math.floor(pw / 74))).forEach((k) => { const x = X(k.t); if (x > m.l + 14 && x < W - 20) text(x, base + 18, k.label, 'tick'); });
    bands.forEach((b) => {
      const a = Math.max(b.x0, x0), e = Math.min(b.x1 + DAY, x1); if (e <= a) return;
      svgEl('rect', { x: X(a), y: m.t, width: Math.max(2, X(e) - X(a)), height: ph, class: 'event-band' }, svg);
    });

    // Zones de couleur : les phases, et du neutre entre elles
    const zones = []; let cur = x0;
    allZones.filter((z) => z.x1 > x0 && z.x0 < x1).sort((a, b) => a.x0 - b.x0).forEach((z) => {
      const a = Math.max(z.x0, cur), b = Math.min(z.x1, x1); if (b <= a) return;
      if (a > cur) zones.push({ a: cur, b: a, color: NO_PHASE });
      zones.push({ a, b, color: z.color, label: z.label }); cur = b;
    });
    if (cur < x1) zones.push({ a: cur, b: x1, color: NO_PHASE });
    const uid = 't' + Math.random().toString(36).slice(2, 8), defs = svgEl('defs', {}, svg);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
    const colorAt = (x) => (zones.find((z) => x >= z.a && x <= z.b) || { color: NO_PHASE }).color;
    zones.forEach((z, i) => {
      const xa = i ? X(z.a) : 0, xb = i === zones.length - 1 ? W : X(z.b);
      svgEl('rect', { x: xa, y: 0, width: Math.max(0, xb - xa), height: H }, svgEl('clipPath', { id: `${uid}c${i}` }, defs));
      const gr = svgEl('linearGradient', { id: `${uid}g${i}`, x1: 0, x2: 0, y1: m.t, y2: base, gradientUnits: 'userSpaceOnUse' }, defs);
      svgEl('stop', { offset: 0, 'stop-opacity': 0.42, style: `stop-color:${z.color}` }, gr); svgEl('stop', { offset: 1, 'stop-opacity': 0.04, style: `stop-color:${z.color}` }, gr);
      const c = svgEl('g', { 'clip-path': `url(#${uid}c${i})` }, svg);
      svgEl('path', { d: `${line}L${X(last.x)},${base}L${X(first.x)},${base}Z`, fill: `url(#${uid}g${i})` }, c);
      svgEl('path', { d: line, class: 'track-line', style: `stroke:${z.color}` }, c);
      // Bandeau des phases sous l'axe
      if (z.label) {
        const x = X(z.a), w = X(z.b) - x, fit = [z.label, z.label.split(' ').pop().replace(/^./, (s) => s.toUpperCase())].find((s) => s.length * 7.3 + 10 < w);
        svgEl('rect', { x: x + 1, y: H - 27, width: Math.max(3, w - 2), height: 22, rx: 4, style: `fill:${z.color}` }, svg);
        if (fit) text(x + w / 2, H - 11, fit, 'track-phase');
      }
    });
    if (pw / pts.length >= 9) pts.forEach((p) => svgEl('circle', { cx: X(p.x), cy: Y(p.y), r: 3.5, class: 'dot', style: `fill:${colorAt(p.x)}` }, svg));

    if (goal) {
      const gx = X(goal.b.x), gy = Y(goal.b.y);
      svgEl('path', { d: `M${X(goal.a.x)},${Y(goal.a.y)}L${gx},${gy}`, class: 'track-goal' }, svg);
      const s = `${goal.cut ? 'Vers ' : ''}${GT.fmt(goal.y, goal.y % 1 ? 1 : 0)}${u}`, fw = s.length * 7.6 + 24, px = Math.min(gx, W - 3);
      svgEl('path', { d: `M${px} ${gy}V${gy - 36}`, class: 'm-pole' }, svg);
      svgEl('path', { d: `M${px} ${gy - 36}h${-fw}l8 10.5l-8 10.5h${fw}Z`, class: 'm-flag' }, svg);
      text(px - 8, gy - 20.5, s, 'm-flag-text small', 'end');
    }
    // Plus haut et plus bas, directement sur la courbe
    const top = pts.reduce((a, p) => (p.y > a.y ? p : a)), bot = pts.reduce((a, p) => (p.y < a.y ? p : a));
    if (top.y !== bot.y) [[top, -12], [bot, 21]].forEach(([p, dy]) => {
      svgEl('circle', { cx: X(p.x), cy: Y(p.y), r: 4.5, class: 'dot', style: `fill:${colorAt(p.x)}` }, svg);
      const s = `${o.fmt ? o.fmt(p.y) : GT.fmt(p.y, dec)} ${day(p.x)}`, half = s.length * 3.5;
      text(Math.max(m.l + half, Math.min(W - m.r - half, X(p.x))), Math.min(base - 5, Y(p.y) + dy), s, 'track-ext');
    });
    svgEl('circle', { cx: X(last.x), cy: Y(last.y), r: 6.5, class: 'dot', style: `fill:${colorAt(last.x)}` }, svg);

    // Glisser le doigt (ou les flèches) fait défiler les mesures dans l'en-tête
    const cross = svgEl('line', { y1: m.t, y2: base, class: 'crosshair', visibility: 'hidden' }, svg);
    const mark = svgEl('circle', { r: 7, class: 'dot', visibility: 'hidden' }, svg);
    const hit = svgEl('rect', { x: m.l, y: 0, width: pw + m.r, height: base, fill: 'transparent', tabindex: 0, class: 'hit' }, svg);
    hit.setAttribute('aria-label', 'Parcourir les mesures avec les flèches');
    let idx = pts.length - 1;
    const show = (i) => {
      idx = Math.max(0, Math.min(pts.length - 1, i)); const p = pts[idx];
      cross.setAttribute('x1', X(p.x)); cross.setAttribute('x2', X(p.x)); cross.setAttribute('visibility', 'visible');
      mark.setAttribute('cx', X(p.x)); mark.setAttribute('cy', Y(p.y)); mark.setAttribute('style', `fill:${colorAt(p.x)}`); mark.setAttribute('visibility', 'visible');
      read(p, true);
    };
    const reset = () => { cross.setAttribute('visibility', 'hidden'); mark.setAttribute('visibility', 'hidden'); idx = pts.length - 1; read(last, false); };
    const move = (ev) => { const xv = x0 + ((ev.clientX - svg.getBoundingClientRect().left - m.l) / pw) * (x1 - x0); let b = 0; pts.forEach((p, i) => { if (Math.abs(p.x - xv) < Math.abs(pts[b].x - xv)) b = i; }); show(b); };
    hit.addEventListener('pointerdown', move); hit.addEventListener('pointermove', move);
    ['pointerleave', 'pointercancel', 'blur'].forEach((e) => hit.addEventListener(e, reset));
    hit.addEventListener('keydown', (ev) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (d) { show(idx + d); ev.preventDefault(); } if (ev.key === 'Escape') reset(); });
  };

  /** Mini-courbe d'une ligne de liste (décorative : la valeur est écrite à côté). color : texte ou fonction de x. */
  GT.spark = function (parent, pts, color) {
    const W = 64, H = 26, svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'spark', 'aria-hidden': 'true' }, parent);
    if (!pts || pts.length < 2) return;
    const a = pts[0].x, b = pts[pts.length - 1].x, ys = pts.map((p) => p.y), lo = Math.min(...ys), hi = Math.max(...ys);
    const P = pts.map((p) => [3 + ((p.x - a) / (b - a || 1)) * (W - 6), hi === lo ? H / 2 : H - 4 - ((p.y - lo) / (hi - lo)) * (H - 8)]);
    const col = (x) => (typeof color === 'function' ? color(x) : color) || NO_PHASE;
    // Un tracé par couleur : la mini-courbe reprend les couleurs du grand graphique
    let run = [P[0]], c = col(pts[0].x);
    const flush = () => { if (run.length > 1) svgEl('polyline', { points: run.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' '), style: `stroke:${c}` }, svg); };
    for (let i = 1; i < P.length; i++) { const k = col((pts[i - 1].x + pts[i].x) / 2); if (k !== c) { flush(); run = [P[i - 1]]; c = k; } run.push(P[i]); }
    flush();
    svgEl('circle', { cx: P[P.length - 1][0], cy: P[P.length - 1][1], r: 2.8, style: `fill:${c}` }, svg);
  };

  /* ---------- Barres : même lecture que la courbe de suivi ----------
     o : data [{ name, short, parts: [{ v, color }] } ou { name, short, y0, y1, color }, value, more],
         rest { value, date, more }, tick, lines [{ y, label }], invert, height, label */
  GT.barTrack = function (container, o) {
    container.replaceChildren();
    container.classList.add('chart', 'track');
    const D = o.data, head = h('div', 'track-head', null, container), hv = h('strong', null, null, head), hd = h('span', 'track-date', null, head), hc = h('span', 'track-more', null, head);
    const read = (d) => { hv.textContent = d ? d.value : o.rest.value; hd.textContent = d ? d.name : o.rest.date; hc.textContent = (d ? d.more : o.rest.more) || ''; };
    read(null);
    const H = o.height || 320, W = Math.max(260, container.clientWidth || 600), m = { l: o.wideTicks ? 48 : 34, r: 4, t: 24, b: 28 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b, base = m.t + ph, float = D.some((d) => d.y0 !== undefined);
    const sum = (d) => (d.parts || []).reduce((a, p) => a + p.v, 0), lines = o.lines || [];
    let ys;
    if (float) { const F = D.filter((d) => d.y0 !== undefined && d.y0 !== null); ys = niceScale(Math.min(...F.map((d) => d.y0)), Math.max(...F.map((d) => d.y1)), 5); }
    else ys = niceScale(0, Math.max(...D.map(sum), ...lines.map((l) => l.y), o.min || 0) || 1, 4, true);
    const Y = (v) => { const f = (v - ys.lo) / (ys.hi - ys.lo); return m.t + (o.invert ? f : 1 - f) * ph; };
    const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${o.label || ''} : ${o.rest.value}` }, container);
    const text = (x, y, s, cls, anchor = 'middle') => { const e = svgEl('text', { x, y, 'text-anchor': anchor, class: cls }, svg); e.textContent = s; return e; };
    const g = svgEl('g', { class: 'grid' }, svg);
    ys.ticks.forEach((v) => { svgEl('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, g); text(m.l - 7, Y(v) + 4, (o.tick || ((x) => GT.fmt(x, x % 1 ? 1 : 0)))(v), 'tick', 'end'); });
    const band = pw / D.length, bw = Math.max(2, Math.min(44, band * 0.72)), every = Math.max(1, Math.ceil(D.length / Math.max(2, Math.floor(pw / 46))));
    const bars = D.map((d, i) => {
      const cx = m.l + band * (i + 0.5), b = svgEl('g', { class: 'track-bar' }, svg), r = Math.min(4, bw / 3);
      if (i % every === 0) text(cx, H - 8, d.short, 'tick');
      if (float) { if (d.y0 !== null && d.y0 !== undefined) { const a = Math.min(Y(d.y0), Y(d.y1)); svgEl('rect', { x: cx - bw / 2, y: a, width: bw, height: Math.max(3, Math.abs(Y(d.y1) - Y(d.y0))), rx: r, style: `fill:${d.color}` }, b); } return b; }
      let acc = 0; const P = d.parts.filter((p) => p.v > 0);
      P.forEach((p, k) => {
        const y1 = Y(acc), y0 = Y(acc + p.v), gap = k < P.length - 1 && y1 - y0 > 4 ? 1.5 : 0, x = cx - bw / 2, rr = k === P.length - 1 ? Math.min(r, y1 - y0) : 0; acc += p.v;
        svgEl('path', { d: `M${x},${y1}V${y0 + gap + rr}Q${x},${y0 + gap} ${x + rr},${y0 + gap}H${x + bw - rr}Q${x + bw},${y0 + gap} ${x + bw},${y0 + gap + rr}V${y1}Z`, style: `fill:${p.color}` }, b);
      });
      return b;
    });
    lines.forEach((l) => {
      svgEl('line', { x1: m.l, x2: W - m.r, y1: Y(l.y), y2: Y(l.y), class: 'track-goal' }, svg);
      const fw = l.label.length * 7 + 18, y = Y(l.y), x = W - m.r;
      svgEl('path', { d: `M${x} ${y - 23}h${-fw}l7 9.5l-7 9.5h${fw}Z`, class: 'm-flag' }, svg); text(x - 6, y - 9, l.label, 'm-flag-text small', 'end');
    });
    const hit = svgEl('rect', { x: m.l, y: 0, width: pw + m.r, height: H, fill: 'transparent', tabindex: 0, class: 'hit' }, svg);
    hit.setAttribute('aria-label', 'Parcourir les barres avec les flèches');
    let idx = D.length;
    const show = (i) => { idx = Math.max(0, Math.min(D.length - 1, i)); bars.forEach((b, k) => b.classList.toggle('dim', k !== idx)); read(D[idx]); };
    const reset = () => { idx = D.length; bars.forEach((b) => b.classList.remove('dim')); read(null); };
    const move = (ev) => show(Math.floor((ev.clientX - svg.getBoundingClientRect().left - m.l) / band));
    hit.addEventListener('pointerdown', move); hit.addEventListener('pointermove', move);
    ['pointerleave', 'pointercancel', 'blur'].forEach((e) => hit.addEventListener(e, reset));
    hit.addEventListener('keydown', (ev) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (d) { show(idx + d); ev.preventDefault(); } if (ev.key === 'Escape') reset(); });
  };

  /* ---------- La montagne : la courbe de poids devient un relief ----------
     L'altitude est le poids. La chèvre est à la dernière pesée, le drapeau à l'objectif.
     o : weights [{ t, poids }], goal { y, x } | null, now, note { t, label } | null, height */
  const GOAT = 'M12 40C16 31 34 32 48 32C58 32 62 26 66 18L70 12C74 9 80 10 84 14L93 22C95 25 92 28 88 27L80 27C78 34 76 42 72 50C70 55 66 58 62 59L20 58C12 56 9 48 12 40ZM85 26L83 39L78 27ZM75 12C68-5 48-6 42 9C50 2 62 4 67 17ZM71 16L59 19L69 23ZM14 40L5 31L18 34ZM18 54L18 88L24 88L30 57ZM31 57L34 88L40 88L41 57ZM52 57L52 88L58 88L62 57ZM61 56L68 87L74 86L71 50Z';
  GT.mountain = function (container, o) {
    container.replaceChildren();
    const W = Math.max(300, container.clientWidth || 390), H = o.height || 340, top = 64, low = H - 78;
    const ws = o.weights, last = ws[ws.length - 1], x0 = ws[0].t;
    const x1 = Math.max(o.goal ? o.goal.x : 0, last.t + (last.t - x0) * 0.12, last.t + 20 * DAY);
    const padR = o.goal ? 20 : 0;
    const X = (t) => ((t - x0) / (x1 - x0)) * (W - padR);
    // Relief : poids moyen par tranche de temps, pour garder la tendance et pas chaque pesée
    const step = (x1 - x0) / (W < 600 ? 19 : 26), bins = new Map();
    ws.forEach((w) => { const k = Math.floor((w.t - x0) / step); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(w); });
    let pts = [...bins.values()].map((a) => ({ t: a.reduce((s, w) => s + w.t, 0) / a.length, y: a.reduce((s, w) => s + w.poids, 0) / a.length }));
    const all = [...pts.map((p) => p.y), last.poids, ...(o.goal ? [o.goal.y] : [])];
    const lo = Math.min(...all), hi = Math.max(...all), span = Math.max(1.5, hi - lo);
    const Y = (v) => low - ((v - lo) / span) * (low - top);
    const gx = X(last.t), gy = Y(last.poids);
    const past = pts.map((p) => [X(p.t), Y(p.y)]).filter((p) => p[0] < gx - 6);
    if (past.length) past.unshift([0, past[0][1] - 10]); else past.push([0, gy + 10]);
    past.push([gx, gy]);
    const P = (a) => a.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');
    const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'mountain', role: 'img', 'aria-label': o.label || '' }, container);
    const far = (base, amp, n, cls, seed) => { const a = [[0, base]]; for (let i = 1; i <= n; i++) a.push([(W * i) / n, base + ((i + seed) % 2 ? -amp : amp * 0.4) * (0.75 + ((i * 7 + seed * 3) % 5) / 10)]); svgEl('polygon', { points: `${P(a)} ${W},${H} 0,${H}`, class: cls }, svg); };
    const nR = Math.max(6, Math.round(W / 65));
    far(top + (low - top) * 0.36, 34, nR, 'm-far', 0);
    far(top + (low - top) * 0.62, 34, nR - 1, 'm-mid', 1);
    const uid = 'm' + Math.random().toString(36).slice(2, 7), defs = svgEl('defs', {}, svg);
    const clip = (id, points) => svgEl('polygon', { points }, svgEl('clipPath', { id: uid + id }, defs));
    // Neige : tout ce qui dépasse le haut du relief, bord irrégulier
    const snow = (g, a, b, y) => { const n = Math.max(3, Math.round((b - a) / 17)), e = []; for (let i = 0; i <= n; i++) e.push([a + ((b - a) * i) / n, y + (i % 2 ? 9 : -7) + ((i * 5) % 4) * 2]); svgEl('polygon', { points: `${a},0 ${b},0 ${P(e.reverse())}`, class: 'm-snow' }, g); };
    const snowY = top + (low - top) * 0.26;
    let fut = [[gx, gy], [W, gy + 40]];
    if (o.goal) {
      const fx = X(Math.max(o.goal.x, last.t + 20 * DAY)), fy = Y(o.goal.y), d = [[0.12, 0.02], [0.2, 0.14], [0.27, 0.1], [0.46, 0.48], [0.54, 0.43], [0.84, 0.84]];
      fut = [[gx, gy], ...d.map(([a, b]) => [gx + (fx - gx) * a, gy + (fy - gy) * b]), [fx, fy]];
      clip('f', `${P([...fut, [W, fy + 24]])} ${W},${H} ${gx},${H}`);
    } else clip('f', `${P(fut)} ${W},${H} ${gx},${H}`);
    const gf = svgEl('g', { 'clip-path': `url(#${uid}f)` }, svg);
    svgEl('rect', { x: gx, y: 0, width: W - gx, height: H, class: 'm-next' }, gf);
    snow(gf, gx, W, snowY);
    clip('p', `${P(past)} ${gx.toFixed(1)},${H} 0,${H}`);
    const gp = svgEl('g', { 'clip-path': `url(#${uid}p)` }, svg);
    svgEl('rect', { width: gx, height: H, class: 'm-done' }, gp);
    const face = []; for (let i = 0; i <= 6; i++) face.push([(gx * i) / 6, low - 12 + (i % 2 ? 46 : 0)]);
    svgEl('polygon', { points: `${P(face)} ${gx},${H} 0,${H}`, class: 'm-face' }, gp);
    snow(gp, 0, gx, snowY);
    if (o.goal) {
      svgEl('polyline', { points: P(fut), class: 'm-trail' }, svg);
      const [fx, fy] = fut[fut.length - 1], lab = o.goal.label, fw = lab.length * 8.4 + 26;
      svgEl('path', { d: `M${fx} ${fy}V${fy - 46}`, class: 'm-pole' }, svg);
      svgEl('path', { d: `M${fx} ${fy - 46}h${-fw}l9 11.5l-9 11.5h${fw}Z`, class: 'm-flag' }, svg);
      const tx = svgEl('text', { x: fx - 8, y: fy - 29, 'text-anchor': 'end', class: 'm-flag-text' }, svg); tx.textContent = lab;
    }
    const s = Math.min(0.66, W / 600 + 0.02) < 0.6 ? 0.62 : 0.66;
    const goat = svgEl('g', { class: 'm-goat', transform: `translate(${Math.max(2, gx - 64 * s).toFixed(1)} ${(gy - 86 * s).toFixed(1)}) scale(${s})` }, svg);
    GOAT.split('Z').filter(Boolean).forEach((d) => svgEl('path', { d: d + 'Z' }, goat));
    if (o.note) {
      const near = past.slice(1).reduce((a, p) => (Math.abs(p[0] - X(o.note.t)) < Math.abs(a[0] - X(o.note.t)) ? p : a));
      const half = o.note.label.length * 3.7, cx = Math.max(half + 8, Math.min(gx - 30, near[0]));
      // Le nom se pose dans la roche : sous le point le plus bas du relief sur sa largeur
      const under = past.filter((p) => Math.abs(p[0] - cx) < half + 24).reduce((a, p) => Math.max(a, p[1]), near[1]);
      const tx = svgEl('text', { x: cx, y: Math.min(H - 14, under + 24), 'text-anchor': 'middle', class: 'm-note' }, svg); tx.textContent = o.note.label;
    }
  };

  /* ---------- Tableau (vue accessible de chaque graphique) ---------- */
  GT.table = function (container, cols, rows, opts = {}) {
    const wrap = h('div', 'table-wrap', null, container);
    const t = h('table', 'data-table', null, wrap);
    const tr = h('tr', null, null, h('thead', null, null, t));
    cols.forEach((c) => { const th = h('th', c.num ? 'num' : '', c.label, tr); th.scope = 'col'; });
    const body = h('tbody', null, null, t);
    rows.forEach((r, i) => {
      const row = h('tr', null, null, body);
      cols.forEach((c) => {
        const v = typeof c.get === 'function' ? c.get(r) : r[c.get];
        h('td', c.num ? 'num' : '', v === null || v === undefined || v === '' ? '–' : v, row);
      });
      if (opts.onRow) opts.onRow(row, r, i);
    });
    return t;
  };
})();
