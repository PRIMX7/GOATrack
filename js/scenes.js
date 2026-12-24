/* GOATrack — décors. Une seule montagne, une heure du jour par onglet, et chaque relief est une donnée :
   nuits (sommeil), barre chargée (séances), chaîne des mois (rétro), sentier des niveaux. */
(function () {
  'use strict';
  const GT = window.GT, svgEl = GT.svgEl;
  const P = (a) => a.map((p) => p.map((v) => (+v).toFixed(1)).join(',')).join(' ');
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function stage(container, H, label, cls = '') {
    container.replaceChildren();
    const W = Math.max(300, container.clientWidth || 390);
    const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'scene-svg ' + cls, role: 'img', 'aria-label': label || '' }, container);
    return { W, H, svg, text: (x, y, s, c, anchor = 'middle', par = svg) => { const e = svgEl('text', { x, y, 'text-anchor': anchor, class: c }, par); e.textContent = s; return e; } };
  }
  /** Crêtes lointaines, toujours les mêmes d'un onglet à l'autre. */
  function ridge(svg, W, H, base, amp, cls, seed = 0, step = 65) {
    const n = Math.max(5, Math.round(W / step)), a = [[0, base]];
    for (let i = 1; i <= n; i++) a.push([(W * i) / n, base + ((i + seed) % 2 ? -amp : amp * 0.4) * (0.75 + ((i * 7 + seed * 3) % 5) / 10)]);
    svgEl('polygon', { points: `${P(a)} ${W},${H} 0,${H}`, class: cls }, svg);
  }
  function goat(svg, x, y, s, cls = 'm-goat', flip = false) {
    const g = svgEl('g', { class: cls, transform: `translate(${(x + (flip ? 48 : -48) * s).toFixed(1)} ${(y - 87 * s).toFixed(1)}) scale(${flip ? -s : s} ${s})` }, svg);
    GT.GOAT.split('Z').filter(Boolean).forEach((d) => svgEl('path', { d: d + 'Z' }, g));
    return g;
  }
  function flag(svg, text, x, y, label, h = 30, left = true) {
    const w = label.length * 7.4 + 22, d = left ? -1 : 1;
    svgEl('path', { d: `M${x} ${y}V${y - h}`, class: 'm-pole' }, svg);
    svgEl('path', { d: `M${x} ${y - h}h${d * w}l${-d * 8} 10.5l${d * 8} 10.5h${-d * w}Z`, class: 'm-flag' }, svg);
    text(x + d * 8, y - h + 15.5, label, 'm-flag-text small', left ? 'end' : 'start');
  }
  /** Lune dont la part éclairée suit une valeur de 0 à 1. */
  function moon(svg, cx, cy, R, f) {
    const g = svgEl('g', { transform: `translate(${cx} ${cy}) rotate(-24)` }, svg), k = Math.max(0.04, Math.min(1, f));
    svgEl('circle', { r: R, class: 'moon-dark' }, g);
    svgEl('path', { d: `M0 ${-R}A${R} ${R} 0 0 1 0 ${R}A${(R * Math.abs(1 - 2 * k)).toFixed(2)} ${R} 0 0 ${k > 0.5 ? 1 : 0} 0 ${-R}Z`, class: 'moon-lit' }, g);
  }
  function stars(svg, W, y0, y1, n) {
    for (let i = 1; i <= n; i++) { const x = ((i * 0.61803) % 1) * W, y = y0 + ((i * 0.75488 + 0.13) % 1) * (y1 - y0); svgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: i % 6 === 0 ? 1.8 : 1.1, class: 'star', style: `opacity:${0.3 + ((i * 3) % 7) / 10}` }, svg); }
  }

  /** Chaîne de sommets : un sommet par valeur (nuit ou mois).
      items [{ label, sub, v (0 à 1) ou null, value, snow, on }], line { v, label }, goatOn : indice du sommet où se tient la chèvre. */
  GT.sceneRange = function (container, o) {
    const { W, H, svg, text } = stage(container, o.height || 260, o.label, o.cls), n = o.items.length, ground = 46, low = H - ground, top = o.top ?? 64;
    if (o.stars) stars(svg, W, -130, low - 90, Math.round(W / 8));
    if (o.moon !== undefined) moon(svg, W > 1200 ? W / 2 + 500 : W - 60, (W > 700 ? 78 : 40) - container.offsetTop, W > 700 ? 52 : 30, o.moon);
    if (o.sun) svgEl('circle', { cx: W * 0.74, cy: low - 46, r: W > 700 ? 92 : 66, class: 'sun' }, svg);
    ridge(svg, W, H, low - (low - top) * 0.52, 26, 'm-far', 0); ridge(svg, W, H, low - (low - top) * 0.3, 24, 'm-mid', 1);
    const side = W > 1200 ? (W - 1140) / 2 : 10, band = (W - side * 2) / n, cx = (i) => side + band * (i + 0.5), Y = (v) => low - v * (low - top), half = band * (n > 8 ? 0.86 : 0.8), marks = [];
    // Du plus haut au plus bas : les petits sommets passent devant et restent visibles
    [...o.items.keys()].sort((a, b) => (o.items[b].v || 0) - (o.items[a].v || 0)).forEach((i) => {
      const it = o.items[i], x = cx(i);
      if (it.v === null) { svgEl('path', { d: `M${x - half * 0.55} ${low + 1}L${x} ${low - 34}L${x + half * 0.55} ${low + 1}`, class: 'peak-ghost' }, svg); marks.push([i, low - 34]); return; }
      const y = Y(it.v), hgt = low - y, lean = (i % 3) - 1, k = Math.min(half, hgt * 0.9 + 12), g = svgEl('g', { class: 'rock' }, svg);
      const L = [x - k, low + 2], R = [x + k, low + 2], T = [x, y], mid = [x + lean * 5, y + hgt * 0.45], foot = [x + k * 0.22, low + 2];
      svgEl('polygon', { points: P([L, [x - k * 0.52, y + hgt * 0.56], T, mid, foot]), class: 'rock-l' }, g);
      svgEl('polygon', { points: P([T, [x + k * 0.46, y + hgt * 0.5], R, foot, mid]), class: 'rock-r' }, g);
      if (it.snow) { const s = Math.min(0.3, 26 / hgt), at = (p, f) => [T[0] + (p[0] - T[0]) * f, T[1] + (p[1] - T[1]) * f], a = at([x - k * 0.52, y + hgt * 0.56], s / 0.56), b = at([x + k * 0.46, y + hgt * 0.5], s / 0.5); svgEl('polygon', { points: P([T, b, [x + (b[0] - x) * 0.45, b[1] - 6], [x + 1, b[1] + 6], [x + (a[0] - x) * 0.5, a[1] - 5], a]), class: 'm-snow' }, g); }
      marks.push([i, y]);
    });
    svgEl('rect', { x: 0, y: low, width: W, height: ground, class: 'm-done' }, svg);
    if (o.line) { svgEl('path', { d: `M0 ${Y(o.line.v)}H${W}`, class: 'm-trail' }, svg); const lw = o.line.label.length * 7.4 + 24, y = Y(o.line.v); svgEl('path', { d: `M0 ${y - 11}h${lw}l8 11l-8 11h${-lw}Z`, class: 'm-flag' }, svg); text(9, y + 5, o.line.label, 'm-flag-text small', 'start'); }
    marks.forEach(([i, y]) => {
      const it = o.items[i];
      const ly = o.line ? Y(o.line.v) : null, vy = ly !== null && y - 8 > ly - 6 && y - 8 < ly + 16 ? ly - 7 : y - 8; // jamais sur la ligne d'objectif
      if (it.value && i !== o.goatOn) text(cx(i), vy, it.value, 'peak-value');
      text(cx(i), low + (it.sub ? 19 : 27), it.label, 'peak-label'); if (it.sub) text(cx(i), low + 36, it.sub, 'peak-label strong');
      if (it.on) {
        const hit = svgEl('rect', { x: cx(i) - band / 2, y: Math.min(y - 26, low - 60), width: band, height: H - Math.min(y - 26, low - 60), class: 'scene-hit', tabindex: 0, role: 'button', 'aria-label': it.aria || it.label }, svg);
        hit.addEventListener('click', it.on); hit.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); it.on(); } });
      }
    });
    if (o.goatOn !== undefined && o.goatOn >= 0) { const y = Y(o.items[o.goatOn].v), x = cx(o.goatOn); goat(svg, x + 4, y + 3, 0.5, 'm-goat', x > W * 0.6); }
  };

  /** La barre de la semaine : un disque de chaque côté par séance, à la couleur du type. Pointillés : à faire. */
  GT.sceneBar = function (container, o) {
    const { W, H, svg } = stage(container, o.height || 216, o.label), low = H - 34, cx = W / 2;
    ridge(svg, W, H, low - 74, 30, 'm-far', 0); ridge(svg, W, H, low - 40, 26, 'm-mid', 1);
    svgEl('rect', { x: 0, y: low, width: W, height: H - low, class: 'm-done' }, svg);
    const n = o.plates.length, inner = Math.min(84, W * 0.19), sleeve = Math.min(W / 2 - inner - 24, 60 + n * 30), gap = 3, w = Math.min(28, (sleeve - 12) / n - gap), big = 128;
    const hs = o.plates.map((p) => 74 + 54 * Math.sqrt(Math.max(0, Math.min(1, p.size)))), y = low - Math.max(...hs, big * 0.6) / 2;
    svgEl('rect', { x: cx - inner - sleeve, y: y - 5, width: (inner + sleeve) * 2, height: 10, rx: 3, class: 'bar-steel' }, svg);
    svgEl('rect', { x: cx - inner, y: y - 3, width: inner * 2, height: 6, class: 'bar-grip' }, svg);
    [-1, 1].forEach((d) => {
      svgEl('rect', { x: cx + d * inner - 4, y: y - 14, width: 8, height: 28, rx: 2, class: 'bar-steel' }, svg);
      o.plates.forEach((p, i) => {
        const a = inner + 7 + i * (w + gap), x = d > 0 ? cx + a : cx - a - w, ph = hs[i];
        const r = svgEl('rect', { x, y: y - ph / 2, width: w, height: ph, rx: Math.min(6, w / 3), class: p.ghost ? 'plate-ghost' : 'plate' }, svg);
        if (!p.ghost) { r.style.fill = p.color; svgEl('rect', { x: x + w * 0.28, y: y - ph / 2 + 8, width: Math.max(2, w * 0.16), height: ph - 16, rx: 2, class: 'plate-shine' }, svg); if (o.fresh === i && !calm()) [r].forEach((e) => e.animate([{ transform: `translateX(${d * 60}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)' })); }
      });
    });
    goat(svg, cx, y - 2, 0.62);
  };

  /** Sentier des niveaux : un camp par niveau, la chèvre à sa place exacte entre deux camps. */
  GT.sceneLevels = function (container, o) {
    const n = o.levels.length, { W, H, svg, text } = stage(container, o.height || 440, o.label), low = H - 26, top = 92, wide = Math.min(W, 760), x0 = (W - wide) / 2;
    ridge(svg, W, H, H * 0.42, 34, 'm-far', 0); ridge(svg, W, H, H * 0.6, 34, 'm-mid', 1);
    // Lacets : les camps alternent de part et d'autre et se resserrent vers le sommet
    const pt = (i) => { const f = i / (n - 1), y = low - 26 - f * (low - 26 - top), spread = wide * (0.2 - 0.12 * f); return [W / 2 + (i === n - 1 ? 0 : i % 2 ? spread : -spread), y]; };
    const pts = o.levels.map((_, i) => pt(i)), apex = pts[n - 1];
    const face = [[x0 - 30, H], [W / 2 - wide * 0.4, H * 0.76], [W / 2 - wide * 0.3, H * 0.6], [W / 2 - wide * 0.2, H * 0.4], [W / 2 - wide * 0.1, H * 0.3], [apex[0], apex[1] - 6], [W / 2 + wide * 0.13, H * 0.33], [W / 2 + wide * 0.2, H * 0.45], [W / 2 + wide * 0.33, H * 0.62], [W / 2 + wide * 0.39, H * 0.74], [x0 + wide + 30, H]];
    svgEl('polygon', { points: P(face), class: 'm-next' }, svg);
    svgEl('polygon', { points: P([[apex[0], apex[1] - 6], [W / 2 + wide * 0.13, H * 0.33], [W / 2 + wide * 0.2, H * 0.45], [W / 2 + wide * 0.33, H * 0.62], [W / 2 + wide * 0.39, H * 0.74], [x0 + wide + 30, H], [W / 2 + wide * 0.08, H], [W / 2 + 18, H * 0.62], [W / 2 - 10, H * 0.42]]), class: 'm-shade' }, svg);
    svgEl('polygon', { points: P([[apex[0], apex[1] - 6], [W / 2 + wide * 0.1, H * 0.3], [W / 2 + wide * 0.05, H * 0.29], [W / 2 + 6, H * 0.34], [W / 2 - wide * 0.05, H * 0.28], [W / 2 - wide * 0.09, H * 0.295]]), class: 'm-snow' }, svg);
    svgEl('rect', { x: 0, y: H - 18, width: W, height: 18, class: 'm-done' }, svg);
    const here = [pts[o.index][0], pts[o.index][1]]; if (o.index < n - 1) { const b = pts[o.index + 1]; here[0] += (b[0] - here[0]) * o.progress; here[1] += (b[1] - here[1]) * o.progress; }
    svgEl('polyline', { points: P(pts), class: 'm-trail' }, svg);
    svgEl('polyline', { points: P([...pts.slice(0, o.index + 1), here]), class: 'trail-done' }, svg);
    o.levels.forEach((l, i) => {
      const [x, y] = pts[i], state = i < o.index ? 'done' : i === o.index ? 'current' : 'todo', left = i % 2 === 0;
      if (i === n - 1) { flag(svg, text, x, y, l.name, 40, false); return; }
      svgEl('circle', { cx: x, cy: y, r: 9, class: 'camp ' + state }, svg);
      if (state === 'done') svgEl('path', { d: `M${x - 4} ${y}l3 3l5-6`, class: 'camp-tick' }, svg);
      // Plaque du camp : nom et XP, du côté extérieur du lacet
      const big = state === 'current', xp = `${GT.fmt(l.xp)} XP`, w = Math.max(l.name.length * (big ? 9.6 : 8), xp.length * 7.2) + 22, px = Math.max(6, Math.min(W - w - 6, left ? x - 18 - w : x + 18));
      svgEl('rect', { x: px, y: y - 21, width: w, height: 42, rx: 7, class: 'camp-plate ' + state }, svg);
      text(px + w / 2, y - 3, l.name, 'camp-name ' + state); text(px + w / 2, y + 13, xp, 'camp-xp ' + state);
    });
    goat(svg, here[0] + (o.progress < 0.15 && o.index < n - 1 ? 2 : 0), here[1] - 9, 0.5, 'm-goat', o.index % 2 === 1);
  };

  /** Bande fine en haut des onglets sans décor propre : le ciel se fond dans la page par les crêtes. */
  GT.sceneBand = function (container, o = {}) {
    const { W, H, svg } = stage(container, o.height || 74, '', ''); svg.setAttribute('aria-hidden', 'true'); svg.removeAttribute('role');
    ridge(svg, W, H, H * 0.42, 17, 'm-far', 0); ridge(svg, W, H, H * 0.62, 14, 'm-mid', 1); ridge(svg, W, H, H * 0.94, 11, 'm-page', 0, 90);
    if (o.goat) goat(svg, o.goat, H * 0.86, 0.5);
  };
  GT.sceneGoat = goat;

  /** Badge en écusson brodé : forme et couleur par famille, le palier en grand. */
  const FAMILY = { s: ['circle', 'var(--series-1)'], n: ['hex', 'var(--series-7)'], t: ['shield', 'var(--series-2)'], r: ['square', 'var(--series-3)'], p: ['hex', 'var(--series-8)'], h: ['circle', 'var(--series-5)'], o: ['shield', 'var(--series-6)'] };
  const SHAPE = {
    circle: 'M50 3A47 47 0 1 1 50 97A47 47 0 1 1 50 3Z', hex: 'M50 2L93 26V74L50 98L7 74V26Z', square: 'M16 5H84Q95 5 95 16V84Q95 95 84 95H16Q5 95 5 84V16Q5 5 16 5Z', shield: 'M8 6H92V54Q92 80 50 98Q8 80 8 54Z',
  };
  GT.patch = function (parent, b) {
    const [f, big, small] = b.patch.split('|'), [shape, color] = FAMILY[f], svg = svgEl('svg', { viewBox: '0 0 100 100', class: 'patch' + (b.done ? '' : ' locked'), 'aria-hidden': 'true' }, parent);
    svg.style.setProperty('--patch', color);
    const id = 'p' + Math.random().toString(36).slice(2, 8), c = svgEl('clipPath', { id }, svgEl('defs', {}, svg)); svgEl('path', { d: SHAPE[shape] }, c);
    svgEl('path', { d: SHAPE[shape], class: 'patch-bg' }, svg);
    const g = svgEl('g', { 'clip-path': `url(#${id})` }, svg); svgEl('polygon', { points: '0,84 22,68 36,79 54,62 72,78 86,70 100,80 100,100 0,100', class: 'patch-ridge' }, g);
    svgEl('path', { d: SHAPE[shape], class: 'patch-stitch', transform: 'translate(6 6) scale(.88)' }, svg);
    const t = svgEl('text', { x: 50, y: 48, 'text-anchor': 'middle', class: 'patch-big' + (big.length > 4 ? ' long' : '') }, svg); t.textContent = big;
    const u = svgEl('text', { x: 50, y: 62, 'text-anchor': 'middle', class: 'patch-small' }, svg); u.textContent = small;
    return svg;
  };
})();
