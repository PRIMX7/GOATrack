/* GOATrack — interface : onglets, vues, import du fichier. */
(function () {
  'use strict';
  const GT = window.GT;
  const h = GT.h, fmt = GT.fmt, DAY = GT.DAY;

  const TABS = [
    ['accueil', 'Accueil'], ['poids', 'Poids'], ['seances', 'Séances'],
    ['exercices', 'Exercices'], ['sommeil', 'Sommeil'], ['retro', 'Rétro'], ['goat', 'Niveau GOAT'], ['donnees', 'Données'],
  ];
  const BOTTOM = [['accueil', 'Accueil', 'home'], ['poids', 'Poids', 'scale'], null, ['seances', 'Séances', 'dumbbell'], ['sommeil', 'Sommeil', 'moon']];
  const ICONS = {
    home: 'M4 11L12 4L20 11V20H4Z', scale: 'M5.5 4.5H18.5L20 6V18.5L18.5 20H5.5L4 18.5V6ZM8 12A4 4 0 0 1 16 12ZM12 12L13.6 9.6', dumbbell: 'M9 12H15M6.2 6V18M9 8V16M15 8V16M17.8 6V18M3.4 10V14M20.6 10V14',
    moon: 'M19 14A8 8 0 1 1 10 5A6.5 6.5 0 0 0 19 14Z', plus: 'M12 4.5V19.5M4.5 12H19.5', menu: 'M4 7H20M4 12H20M4 17H20', ruler: 'M2.5 8.5H21.5V16H2.5ZM6.5 8.5V12M10.2 8.5V11M13.8 8.5V12M17.5 8.5V11',
    calendar: 'M4.5 6H19.5V20H4.5ZM4.5 10.5H19.5M9 3.5V7.5M15 3.5V7.5', flag: 'M6 21V4H18.5L15 8.5L18.5 13H6', trend: 'M4 17L10 11L13.5 14.5L20 7M15 7H20V12', peaks: 'M2.5 19L9 7.5L13 14.5L15.5 11L21.5 19Z',
    trophy: 'M8 4H16V11A4 4 0 0 1 8 11ZM8 6H4.5A3.5 3.5 0 0 0 8 10M16 6H19.5A3.5 3.5 0 0 1 16 10M12 15V19M8.5 19.5H15.5', data: 'M4 7L12 3.5L20 7L12 10.5ZM4 12L12 15.5L20 12M4 16.5L12 20L20 16.5',
    sun: 'M12 8A4 4 0 1 0 12 16A4 4 0 1 0 12 8ZM12 2.5V4.5M12 19.5V21.5M2.5 12H4.5M19.5 12H21.5M5.3 5.3L6.7 6.7M17.3 17.3L18.7 18.7M18.7 5.3L17.3 6.7M6.7 17.3L5.3 18.7',
    table: 'M4 5H20V19H4ZM4 10H20M4 14.5H20M10 10V19', chart: 'M4 4.5V19.5H20M8 15L11.5 10.5L14.5 13L19 7', expand: 'M14 4H20V10M20 4L14 10M10 20H4V14M4 20L10 14', close: 'M6 6L18 18M18 6L6 18',
    install: 'M12 4V15M7.5 10.5L12 15L16.5 10.5M5 19.5H19', file: 'M6 3.5H14L18.5 8V20.5H6ZM14 3.5V8H18.5M12.2 17.5V11.5M9.5 14L12.2 11.3L15 14', search: 'M10.5 4A6.5 6.5 0 1 0 10.5 17A6.5 6.5 0 1 0 10.5 4ZM15.5 15.5L20 20', down: 'M5 9L12 16L19 9', right: 'M9 5L16 12L9 19', left: 'M15 5L8 12L15 19', heart: 'M12 20L4.5 12A4.6 4.6 0 0 1 12 6.8A4.6 4.6 0 0 1 19.5 12Z', undo: 'M8 5L4 9L8 13M4 9H14A5 5 0 0 1 14 19H9',
  };
  function icon(name, parent, cls) {
    const s = GT.svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'ico' + (cls ? ' ' + cls : '') }, parent);
    GT.svgEl('path', { d: ICONS[name] }, s);
    return s;
  }
  const RANGES = [['3m', '3 mois', 3], ['6m', '6 mois', 6], ['1a', '1 an', 12], ['tout', 'Tout', null]];
  const MAIN_GROUPS = ['Pectoraux', 'Dos', 'Jambes', 'Épaules', 'Biceps', 'Triceps'];

  const state = {
    model: null, base: null, meta: null, tab: 'accueil',
    poidsRange: 'tout', poidsMetric: 'poids', mesMetric: 'taille', seancesRange: '1a', seancesCat: '', exo: null, recGroup: '', sessionsShown: 6, exosShown: 8, exoMetric: 'rm', showWeight: false, retroYear: null,
  };

  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const C = () => ({ s1: css('--series-1'), s2: css('--series-2'), s3: css('--series-3') });
  const $main = () => document.getElementById('main');
  // Les graphiques se dessinent une fois la mise en page terminée (largeur exacte des cartes)
  let queue = [];
  const draw = (fn, el, opts) => { el.__chart = { fn, opts }; queue.push(() => fn(el, opts)); };
  const kgOrT = (v) => (Math.abs(v) >= 1000 ? `${fmt(v / 1000, 1)} t` : `${fmt(v)} kg`);

  /* ---------- Volet, messages et annulation ----------
     Un seul volet pour ajouter, choisir un exercice et ouvrir le menu : on ne quitte jamais la page en cours. */
  const sheet = () => document.getElementById('sheet');
  function openSheet(title, build, cls = '') {
    const d = sheet(), box = d.querySelector('.sheet-body'), again = d.open && d.dataset.kind === title, y = again ? box.scrollTop : 0;
    d.className = 'sheet ' + cls; d.dataset.kind = title; d.querySelector('.sheet-title').textContent = title;
    box.replaceChildren(); box.removeAttribute('id');
    if (!d.open) { d.showModal(); document.documentElement.classList.add('locked'); }
    build(box); box.scrollTop = y;
  }
  const closeSheet = () => { if (sheet().open) sheet().close(); };
  let toastTimer = 0;
  /** Message court en bas de l'écran ; undo : propose de revenir à l'état d'avant. */
  function toast(text, { undo = false, note } = {}) {
    clearTimeout(toastTimer); document.querySelectorAll('.toast').forEach((e) => e.remove());
    const t = h('div', 'toast', null, document.querySelector('dialog[open]') || document.body), s = h('span', null, null, t); t.setAttribute('role', 'status');
    h('strong', null, text, s); if (note) h('small', null, note, s);
    if (undo && state.undo) { const b = h('button', null, 'Annuler', t); b.type = 'button'; b.addEventListener('click', undoLast); }
    toastTimer = setTimeout(() => t.remove(), undo ? 8000 : 4000);
  }
  const copy = (o) => (window.structuredClone ? structuredClone(o) : JSON.parse(JSON.stringify(o)));
  async function undoLast() {
    if (!state.undo) return;
    state.base = state.undo; state.undo = null;
    await commit(); state.undo = null;
    if (sheet().open) closeSheet();
    toast('Annulé');
  }
  /** Question simple avant une action définitive. */
  function askFirst(title, text, label, run) {
    openSheet(title, (box) => {
      h('p', 'sheet-text', text, box);
      const r = h('div', 'btn-row', null, box), a = h('button', 'danger', label, r), b = h('button', 'ghost', 'Ne rien changer', r);
      a.type = b.type = 'button'; a.addEventListener('click', () => { closeSheet(); run(); }); b.addEventListener('click', closeSheet);
    });
  }

  /* ---------- Petits composants ---------- */
  function card(parent, { title, sub, cls, table, legend, expand = true } = {}) {
    const el = h('section', 'card' + (cls ? ' ' + cls : ''), null, parent);
    const head = h('header', 'card-head', null, el);
    const titles = h('div', null, null, head);
    if (title) h('h3', null, title, titles);
    if (sub) h('p', 'sub', sub, titles);
    const actions = h('div', 'card-actions', null, head), act = (ic, label) => { const b = h('button', 'icon-btn', null, actions); b.type = 'button'; b.title = label; b.setAttribute('aria-label', `${label}, ${title || 'carte'}`); icon(ic, b); return b; };
    const body = h('div', 'card-body', null, el);
    const btn = table ? act('table', 'Tableau') : null;
    if (expand) act('expand', 'Agrandir').addEventListener('click', () => openExpand(el, title, sub));
    if (legend) {
      const lg = h('div', 'legend', null, el);
      el.insertBefore(lg, body);
      legend.forEach((l) => { const it = h('span', 'legend-item', null, lg); const k = h('span', 'legend-key' + (l.dash ? ' dash' : ''), null, it); k.style.background = l.dash ? '' : l.color; h('span', null, l.name, it); });
    }
    if (table) {
      btn.setAttribute('aria-pressed', 'false');
      const tbl = h('div', 'card-table', null, el);
      tbl.hidden = true;
      btn.addEventListener('click', () => {
        const show = tbl.hidden;
        if (show && !tbl.childElementCount) { const t = table(); GT.table(tbl, t.cols, t.rows); }
        tbl.hidden = !show;
        body.hidden = show;
        btn.title = show ? 'Graphique' : 'Tableau'; btn.replaceChildren(); icon(show ? 'chart' : 'table', btn);
        btn.setAttribute('aria-pressed', String(show));
      });
    }
    return body;
  }

  /** Agrandit une carte en plein écran : le graphique est redessiné en grand, un tableau s'affiche sans limite de hauteur. */
  function openExpand(el, title, sub) {
    const dlg = document.getElementById('expand-dialog');
    const box = dlg.querySelector('.dialog-body');
    box.replaceChildren();
    if (title) h('h2', null, title, box);
    if (sub) h('p', 'sub', sub, box);
    const lg = el.querySelector(':scope > .legend');
    if (lg) box.appendChild(lg.cloneNode(true));
    const body = el.querySelector(':scope > .card-body');
    const tbl = el.querySelector(':scope > .card-table');
    const holder = h('div', 'expand-content', null, box);
    dlg.showModal();
    const extras = [...el.querySelectorAll(':scope > .card-extra')].filter((c) => c.__chart);
    if (tbl && !tbl.hidden) holder.appendChild(tbl.cloneNode(true));
    else if (body.__chart) {
      const c = h('div', null, null, holder);
      const big = { ...body.__chart.opts, height: Math.max(300, Math.round(window.innerHeight * (extras.length ? 0.45 : 0.62))) };
      body.__chart.fn(c, big);
      extras.forEach((x) => { const c2 = h('div', 'expand-extra', null, holder); x.__chart.fn(c2, { ...x.__chart.opts, height: Math.max(160, Math.round(window.innerHeight * 0.25)) }); });
    } else holder.appendChild(body.cloneNode(true));
  }

  function meter(parent, frac, label) {
    const wrap = h('div', 'meter', null, parent);
    wrap.setAttribute('role', 'progressbar');
    wrap.setAttribute('aria-valuemin', '0');
    wrap.setAttribute('aria-valuemax', '100');
    wrap.setAttribute('aria-valuenow', String(Math.round(frac * 100)));
    if (label) wrap.setAttribute('aria-label', label);
    const f = h('div', 'meter-fill', null, wrap);
    f.style.width = Math.max(0, Math.min(1, frac)) * 100 + '%';
    return wrap;
  }

  function segmented(parent, options, value, onChange, label) {
    const g = h('div', 'segmented', null, parent);
    g.setAttribute('role', 'group');
    if (label) g.setAttribute('aria-label', label);
    options.forEach(([k, l]) => {
      const b = h('button', k === value ? 'on' : '', l, g);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(k === value));
      b.addEventListener('click', () => onChange(k));
    });
    return g;
  }

  function rangeStart(key, now) {
    const r = RANGES.find((x) => x[0] === key);
    return r && r[2] ? GT.addMonths(now, -r[2]) : -Infinity;
  }

  const plural = (n, one, many) => `${fmt(n)} ${n > 1 ? many : one}`;
  const daysAgo = (t, now) => {
    const d = Math.floor((GT.dayStart(now) - GT.dayStart(t)) / DAY);
    return d <= 0 ? "aujourd'hui" : d === 1 ? 'hier' : `il y a ${d} jours`;
  };
  const minToH = (min) => (min >= 60 ? `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')}` : `${Math.round(min)} min`);

  /* ---------- Objectif de la phase en cours ---------- */
  function goalState(m, current) {
    const p = m.phase;
    if (!p || p.cible === null || current === null) return null;
    const rest = p.cible - current;
    const reached = p.dir > 0 ? rest <= 0 : p.dir < 0 ? rest >= 0 : Math.abs(rest) < 0.5;
    const frac = p.depart !== null && Math.abs(p.cible - p.depart) > 0.05 ? (current - p.depart) / (p.cible - p.depart) : reached ? 1 : 0;
    return { p, rest, reached, frac: Math.max(0, Math.min(1, frac)) };
  }
  const phaseLabel = (p) => `${p.phase} : objectif ${fmt(p.cible, 1)} kg${p.fin ? ' le ' + GT.fmtDate(p.fin) : ''}`;

  /** Trajectoire cible, repère de début de phase et fin d'axe du graphique de poids. */
  function weightOverlay(m, from, now) {
    const o = { paths: [], markers: [], refLines: [], xEnd: now };
    // Chaque phase : un repère à son début et sa trajectoire du poids de départ jusqu'à l'objectif
    m.phases.forEach((p) => {
      if (p.cible === null) return;
      if (p.fin && p.depart !== null) {
        o.paths.push({ points: [{ x: p.debut, y: p.depart }, { x: p.fin, y: p.cible }], label: 'Trajectoire cible', endLabel: 'Objectif' });
        o.markers.push({ x: p.debut, label: p.phase });
      } else if (p === m.phase) o.refLines.push({ y: p.cible, label: 'Objectif' });
    });
    const p = m.phase;
    if (p && p.fin && p.fin > now) {
      const span = isFinite(from) ? Math.max(30 * DAY, (now - from) * 0.5) : Infinity;
      o.xEnd = Math.max(now, Math.min(p.fin, now + span));
    }
    return o;
  }

  // Couleur d'une phase (suit la phase, jamais son rang) : sèche orange, prise de masse vert d'eau, entretien bleu
  const phaseVar = (p) => (/masse/i.test(p.phase) ? '--series-3' : /sèche/i.test(p.phase) ? '--series-2' : '--series-1');
  const phaseAt = (m, t) => m.phases.find((p) => t >= GT.dayStart(p.debut) && (!p.fin || t < GT.dayStart(p.fin) + DAY)) || null;
  function phaseLegend(parent, phases) {
    const lg = h('div', 'legend', null, parent);
    phases.forEach((p) => { const it = h('span', 'legend-item', null, lg); h('span', 'legend-swatch', null, it).style.background = `var(${phaseVar(p)})`; h('span', null, p.phase, it); });
    const it = h('span', 'legend-item', null, lg); h('span', 'legend-swatch none', null, it); h('span', null, 'Sans objectif', it);
  }

  /** Bilan d'une phase : résultat, rythme réel, composition, séances. */
  function phaseStats(m, p, now) {
    const end = p.fin && p.fin < now ? p.fin : now;
    const done = !!(p.fin && p.fin < now);
    const w = m.weights.filter((x) => x.t >= GT.dayStart(p.debut) && x.t < GT.dayStart(end) + DAY);
    const first = w[0] || null, last = w[w.length - 1] || null;
    const best = w.length ? (p.dir > 0 ? w.reduce((a, b) => (b.poids > a.poids ? b : a)) : w.reduce((a, b) => (b.poids < a.poids ? b : a))) : null;
    const reached = !!(best && p.cible !== null && (p.dir > 0 ? best.poids >= p.cible : best.poids <= p.cible));
    const weeks = Math.max(1 / 7, (end - p.debut) / (7 * DAY));
    const S = m.sessions.filter((s) => s.start >= GT.dayStart(p.debut) && s.start < GT.dayStart(end) + DAY);
    const comp = (k) => (first && last && first[k] !== null && last[k] !== null && first !== last ? last[k] - first[k] : null);
    return {
      done, first, last, best, reached, weeks, sessions: S.length, perWeek: S.length / weeks,
      change: first && last && p.depart !== null ? last.poids - p.depart : null,
      rate: first && last && last !== first ? (last.poids - first.poids) / Math.max(1 / 7, (last.t - first.t) / (7 * DAY)) : null,
      fat: comp('graisseKg'), lean: comp('maigre'),
    };
  }

  function phasesSection(root) {
    const m = state.model, now = GT.nowNaive();
    const list = m.phases.filter((p) => p.cible !== null && p.debut <= now);
    if (!list.length) return;
    h('h2', 'section-title', 'Tes objectifs', root);
    const grid = h('div', 'goals', null, root), kg = (v) => `${fmt(v, 1)} kg`, date = (t) => GT.fmtDate(t);
    [...list].reverse().forEach((p) => {
      const st = phaseStats(m, p, now), c = h('section', 'goal' + (st.done ? '' : ' current'), null, grid);
      c.style.setProperty('--phase', `var(${phaseVar(p)})`);
      const hd = h('div', 'goal-head', null, c), ht = h('div', null, null, hd);
      h('h3', null, p.phase, ht); h('span', 'muted', p.fin ? `du ${date(p.debut)} au ${date(p.fin)}` : `depuis le ${date(p.debut)}`, ht);
      h('span', 'pill' + (st.reached ? ' gold' : ''), st.reached ? 'Atteint' : st.done ? 'Terminé' : 'En cours', hd);
      // Le chiffre qui compte : ce qui reste à faire, ou le résultat une fois la période finie
      const cur = st.last ? st.last.poids : null, rest = cur === null ? null : p.cible - cur, big = h('p', 'goal-big', null, c);
      if (cur === null) { h('strong', null, kg(p.cible), big); h('span', null, 'à atteindre, aucune pesée sur la période', big); } else if (st.done && st.change !== null) { h('strong', null, `${GT.fmtSigned(st.change)} kg`, big); h('span', null, st.reached ? `objectif de ${kg(p.cible)} atteint` : `fini à ${fmt(Math.abs(rest), 1)} kg de l’objectif`, big); } else if (st.reached || Math.abs(rest) < 0.05) { h('strong', null, kg(cur), big); h('span', null, 'objectif atteint, à tenir', big); } else { h('strong', null, `${fmt(Math.abs(rest), 1)} kg`, big); h('span', null, `encore ${rest > 0 ? 'à prendre' : 'à perdre'}`, big); }

      const early = !st.done && st.weeks < 2, plan = !st.done && p.rythme !== null ? p.depart + p.rythme * st.weeks : null;
      if (p.depart !== null && cur !== null && Math.abs(p.cible - p.depart) > 0.05) {
        const pos = (v) => Math.max(0, Math.min(1, (v - p.depart) / (p.cible - p.depart))) * 100, here = pos(st.done && st.reached && st.best ? st.best.poids : cur);
        const g = h('div', 'goal-track', null, c); g.setAttribute('role', 'img'); g.setAttribute('aria-label', `De ${kg(p.depart)} à ${kg(p.cible)}, parcouru à ${fmt(here)} %`);
        h('i', 'fill', null, g).style.width = `${here}%`; h('i', 'pin', null, g).style.left = `${here}%`;
        const ends = h('div', 'goal-ends', null, c), end = (l, v) => { const e = h('span', null, null, ends); h('small', null, l, e); h('b', null, v, e); };
        end('Départ', kg(p.depart)); end(st.done ? 'À la fin' : `Le ${GT.fmtDate(st.last.t, 'day')}`, kg(cur)); end('Objectif', kg(p.cible));
        if (plan !== null && !st.reached && now < p.fin) {
          const gap = (cur - plan) * (p.dir || 1);
          h('p', 'goal-says', `Le plan prévoit ${kg(plan)} aujourd’hui : ${Math.abs(gap) <= 0.5 ? 'tu es dans les temps.' : `tu as ${fmt(Math.abs(gap), 1)} kg ${gap > 0 ? 'd’avance' : 'de retard'}.`}`, c);
        }
      }
      const tiles = h('div', 'goal-tiles', null, c), tile = (l, v, s, cls) => { const e = h('div', null, null, tiles); h('small', null, l, e); h('b', cls || '', v, e); if (s) h('span', null, s, e); };
      const aim = p.rythme !== null ? `visé ${GT.fmtSigned(p.rythme, 2)}` : '';
      // Moins de deux semaines de pesées : le rythme et la composition ne veulent encore rien dire
      if (early) { if (p.rythme !== null) tile('Rythme visé', `${GT.fmtSigned(p.rythme, 2)} kg`, 'par semaine'); } else if (st.rate !== null) tile('Rythme', `${GT.fmtSigned(st.rate, 2)} kg`, `par semaine${aim ? ', ' + aim : ''}`);
      tile('Séances', fmt(st.perWeek, 1), `par semaine${p.seances ? `, visé ${p.seances}` : ''}`);
      if (!early && st.fat !== null) tile('Graisse', `${GT.fmtSigned(st.fat)} kg`, '', st.fat < 0 ? 'good' : p.dir > 0 ? '' : 'bad');
      if (!early && st.lean !== null) tile('Masse maigre', `${GT.fmtSigned(st.lean)} kg`, '', st.lean > 0 ? 'good' : '');
      if (!st.done && p.fin) tile('Temps restant', plural(Math.ceil((p.fin - now) / (7 * DAY)), 'semaine', 'semaines'));
      if (p.notes) h('p', 'goal-note', p.notes, c);
    });
  }
  const eventBands = (m, labels = true) => m.events.map((e) => ({ x0: GT.dayStart(e.debut), x1: GT.dayStart(e.fin), name: e.titre, label: labels ? e.titre : '' }));
  const CAT_ORDER = ['Push (Pecs / Épaules / Triceps)', 'Pull (Dos / Biceps)', 'Jambes', 'Haut du corps / Super set', 'Cardio', 'Abdos / Poids du corps / Divers'];
  const catSlot = (c) => { const i = CAT_ORDER.indexOf(c); return i >= 0 ? i + 1 : 7; };
  // Grille deux par deux : une carte seule sur la dernière ligne prend toute la largeur
  const evenGrid = (grid) => { if (!grid.children.length) { grid.remove(); return; } if (grid.children.length % 2) grid.lastElementChild.classList.add('span-all'); };
  const lastMeasure = (m, key) => { const ms = m.mesures.filter((x) => x[key] !== null); return ms.length ? ms[ms.length - 1] : null; };

  /* ---------- À retenir : cartes courtes et colorées ----------
     Chaque carte : un chiffre clé, une étiquette courte, un détail. Ton : good (vert), warn (ambre), gold (record), info (bleu). */
  /* ---------- « À faire » et « À retenir » ----------
     À faire : uniquement ce qui reste à saisir ou à importer ; disparaît une fois fait.
     À retenir : trié en deux groupes, 3 lignes au plus chacun, du plus important au moins important. */
  const avgOf = (arr) => arr.reduce((a, v) => a + v, 0) / arr.length;
  const durTxt = (min) => `${Math.floor(Math.round(min) / 60)} h ${String(Math.round(min) % 60).padStart(2, '0')}`;
  const CAT_SHORT = { 'Push (Pecs / Épaules / Triceps)': 'Push', 'Pull (Dos / Biceps)': 'Pull', Jambes: 'Jambes', 'Haut du corps / Super set': 'Haut du corps' };
  const KINDS = [['poids', 'Poids', 'scale'], ['sommeil', 'Sommeil', 'moon'], ['seance', 'Séance', 'dumbbell'], ['mesure', 'Mesures', 'ruler'], ['event', 'Événement', 'calendar'], ['phase', 'Objectif', 'flag']];
  /** Le « + » devine ce que tu viens ajouter : l'onglet ouvert d'abord, sinon ce qui manque aujourd'hui. */
  function guessKind() {
    const m = state.model, today = GT.dayStart(GT.nowNaive()), by = { poids: 'poids', seances: 'seance', exercices: 'seance', sommeil: 'sommeil' }[state.tab];
    if (by) return by;
    if (!m.weights.some((x) => GT.dayStart(x.t) === today)) return 'poids';
    return m.sleep.some((x) => x.jour === today) ? 'seance' : 'sommeil';
  }
  function openAdd(kind, opts = {}) {
    state.entryTab = kind || guessKind(); state.entryFull = state.entryFull || {};
    if (!opts.keep) { state.sleepOffset = opts.off || 0; state.nightDay = opts.day || null; state.editW = opts.edit || null; }
    const T = state.entryTab, now = GT.nowNaive();
    openSheet(state.editW ? 'Modifier la pesée' : 'Ajouter', (box) => {
      box.id = 'saisie';
      if (!state.editW) {
        const nav = h('div', 'kinds', null, box); nav.setAttribute('role', 'group'); nav.setAttribute('aria-label', 'Que veux-tu ajouter ?');
        KINDS.forEach(([k, l, ic]) => { const b = h('button', null, null, nav); b.type = 'button'; b.setAttribute('aria-pressed', String(k === T)); icon(ic, b); h('span', null, l, b); b.addEventListener('click', () => openAdd(k)); });
      }
      if (T === 'seance') hevyText(box);
      else { const form = h('form', 'qform', null, box); form.dataset.kind = T; entryForm[T](form, { B: state.base, now, today: GT.dayStart(now) }); }
      if (!state.editW && FILE_FOR[T]) exportsZone(box, T);
    });
  }
  const redoAdd = () => openAdd(state.entryTab, { keep: true });

  function todos(m) {
    const now = GT.nowNaive(), today = GT.dayStart(now), wk = GT.weekStart(now), out = [];
    const done = m.sessions.filter((s) => s.start >= wk).length;
    if (m.goalSessions && done < m.goalSessions) out.push({ t: 'Séances de la semaine', d: done ? 'Colle le texte Hevy après chaque séance' : 'Déjà commencé ? Colle le texte Hevy', pips: [done, m.goalSessions], a: 'Ajouter', f: () => openAdd('seance') });
    const we = m.weights.filter((x) => x.t >= wk).length;
    if (we < 3) out.push({ t: 'Pesées de la semaine', d: 'Le matin à jeun, pour mesurer ton rythme', pips: [we, 3], a: 'Saisir', f: () => openAdd('poids') });
    const tt = lastMeasure(m, 'taille'), td = tt ? Math.round((today - GT.dayStart(tt.t)) / DAY) : null;
    if (td === null || td >= 7) out.push({ t: 'Tour de taille', d: td === null ? 'Une première mesure pour suivre ta prise' : `Dernière mesure il y a ${td} jours`, a: 'Saisir', f: () => openAdd('mesure') });
    const ln = m.sleep[m.sleep.length - 1], sd = ln ? Math.round((today - ln.jour) / DAY) : null;
    if (sd === null || sd >= 7) out.push({ t: 'Nuits de la semaine', d: sd === null ? 'Recopie tes nuits depuis Samsung Health' : `Dernière nuit saisie il y a ${sd} jours`, a: 'Saisir', f: () => openAdd('sommeil') });
    const uncl = Object.values(state.base.groups).filter((g) => g === 'À classer').length;
    if (uncl) out.push({ t: 'Exercices à classer', d: `${plural(uncl, 'nouvel exercice', 'nouveaux exercices')} sans groupe musculaire`, a: 'Classer', f: openClassify });
    const b = backupState();
    if (b.pending) out.push({ t: 'Sauvegarde Excel', d: b.at ? `Dernière sauvegarde il y a ${plural(b.age, 'jour', 'jours')}` : 'Aucune sauvegarde pour l’instant', a: 'Sauvegarder', f: () => { go('donnees'); const s = document.getElementById('sauvegarde'); if (s) s.scrollIntoView({ block: 'center' }); } });
    return out;
  }

  /** Corps et sommeil (accueil). */
  function bodyInsights(m) {
    const watch = [], good = [], now = GT.nowNaive(), w = m.weights;
    const N = m.sleep, n7 = N.filter((x) => x.jour > GT.dayStart(now) - 7 * DAY), n28 = N.filter((x) => x.jour > now - 28 * DAY), p28 = N.filter((x) => x.jour <= now - 28 * DAY && x.jour > now - 118 * DAY);
    const l = w[w.length - 1], gs = l ? goalState(m, l.poids) : null;
    if (gs && !gs.reached && gs.p.rythme !== null && gs.p.dir !== 0 && m.rate.value !== null) {
      const p = gs.p, rv = m.rate.value;
      const slow = p.dir > 0 ? rv < p.rythme * 0.4 : rv > p.rythme * 0.4, fast = p.dir > 0 ? rv > Math.max(0.5, p.rythme * 2) : rv < Math.min(-1, p.rythme * 2);
      const v = `${GT.fmtSigned(rv, 2)} kg`;
      if (slow) watch.push({ v, t: 'par semaine, c’est trop lent', d: `Essaie ${p.dir > 0 ? 'environ 200 kcal de plus' : 'environ 200 kcal de moins'} par jour`, go: 'poids' });
      else if (fast) watch.push({ v, t: 'par semaine, c’est trop rapide', d: `Essaie ${p.dir > 0 ? 'environ 200 kcal de moins' : 'environ 200 kcal de plus'} par jour`, go: 'poids' });
      else good.push({ v, t: 'par semaine, dans la cible', d: `Rythme visé : ${GT.fmtSigned(p.rythme, 2)} kg`, go: 'poids' });
    }
    if (n7.length >= 3) {
      const av = avgOf(n7.map((x) => x.duree)), short = n7.filter((x) => x.duree < GT.SLEEP_GOAL).length;
      if (av >= GT.SLEEP_GOAL - 10) good.push({ v: durTxt(av), t: 'par nuit cette semaine', d: 'Objectif de 7 h 30 tenu', go: 'sommeil' });
      else watch.push({ v: `${short} sur ${n7.length}`, t: 'nuits trop courtes', d: 'Moins de 7 h 30 sur les 7 derniers jours', go: 'sommeil' });
    }
    const ms = m.mesures.filter((x) => x.taille !== null);
    if (ms.length >= 2 && m.phase) {
      const last = ms[ms.length - 1], base = ms.find((x) => x.t >= GT.dayStart(m.phase.debut) - 7 * DAY) || ms[0], dw = last.taille - base.taille;
      if (last !== base) (dw >= 2 ? watch : good).push({ v: `${GT.fmtSigned(dw)} cm`, t: 'de tour de taille', d: dw >= 2 ? 'La prise devient moins propre' : `Prise propre depuis le ${GT.fmtDate(base.t, 'day')}`, go: 'poids' });
    }
    if (n28.length >= 10 && p28.length >= 20) {
      const a = medianOf(n28.map((x) => x.coucherMin)), b = medianOf(p28.map((x) => x.coucherMin)), d = Math.round(a - b);
      if (d >= 15) watch.push({ v: clock(a), t: 'ton heure de coucher', d: `${d} min plus tard que les 3 mois d’avant`, go: 'sommeil' });
      else if (d <= -15) good.push({ v: clock(a), t: 'ton heure de coucher', d: `${-d} min plus tôt que les 3 mois d’avant`, go: 'sommeil' });
      const e = (arr, k) => { const v = arr.filter((x) => x[k]); return v.length >= 8 ? avgOf(v.map((x) => x[k])) : null; };
      const fa = e(n28, 'fcNuit'), fb = e(p28, 'fcNuit');
      if (fa && fb && fb - fa >= 2) good.push({ v: `${fmt(fa)} bpm`, t: 'pendant ton sommeil', d: `${fmt(fb - fa)} de moins que les 3 mois d’avant, tu récupères mieux`, go: 'sommeil' });
      else if (fa && fb && fa - fb >= 2) watch.push({ v: `${fmt(fa)} bpm`, t: 'pendant ton sommeil', d: `${fmt(fa - fb)} de plus que les 3 mois d’avant`, go: 'sommeil' });
      const ea = e(n28, 'energie'); if (ea && ea >= 80) good.push({ v: `${fmt(ea)} / 100`, t: 'd’énergie au réveil', d: 'Moyenne sur 4 semaines', go: 'sommeil' });
    }
    const nb = m.goat.badges.filter((x) => !x.done && x.goal > 1 && x.value / x.goal >= 0.8).sort((a, b) => b.value / b.goal - a.value / a.goal)[0];
    if (nb) good.push({ v: `${fmt(Math.floor(nb.value))} sur ${fmt(nb.goal)}`, t: `pour « ${nb.name} »`, d: 'Ton prochain badge est tout proche', go: 'goat' });
    return { watch: watch.slice(0, 3), good: good.slice(0, 3) };
  }

  /** Entraînement (onglet Séances). */
  function sportInsights(m) {
    const watch = [], good = [], now = GT.nowNaive(), S = m.sessions;
    if (!S.length) return { watch, good };
    const last = S[S.length - 1], gap = Math.round((GT.dayStart(now) - GT.dayStart(last.start)) / DAY);
    if (gap >= 7) watch.push({ v: `${gap} jours`, t: 'sans séance', d: `Dernière : ${last.titre}` });
    const miss = Object.keys(CAT_SHORT).map((c) => { const a = S.filter((s) => s.categorie === c && s.start > now - 180 * DAY); return { c, n: a.length, d: a.length ? Math.round((GT.dayStart(now) - GT.dayStart(a[a.length - 1].start)) / DAY) : 0 }; }).filter((x) => x.n >= 5 && x.d >= 14).sort((a, b) => b.d - a.d)[0];
    if (miss) watch.push({ v: `${miss.d} jours`, t: `sans séance ${CAT_SHORT[miss.c] === 'Haut du corps' ? 'haut du corps' : CAT_SHORT[miss.c].toLowerCase()}`, d: 'À placer cette semaine' });
    const recent = S.filter((s) => s.start > now - 28 * DAY).length, before = S.filter((s) => s.start > now - 365 * DAY && s.start <= now - 28 * DAY).length;
    if (before) {
      const rate = before / Math.max(1, (Math.min(365, (now - S[0].start) / DAY) - 28) / 7);
      (recent / 4 >= rate * 0.9 ? good : watch).push({ v: fmt(recent / 4, 1), t: 'séances par semaine ce mois-ci', d: `Contre ${fmt(rate, 1)} le reste de l’année` });
    }
    const per = {}; MAIN_GROUPS.forEach((g) => (per[g] = 0));
    S.filter((s) => s.start > now - 30 * DAY).forEach((s) => s.sets.forEach((x) => { if (x.type !== 'échauffement' && per[x.groupe] !== undefined) per[x.groupe]++; }));
    const rk = Object.entries(per).sort((a, b) => a[1] - b[1]), hi = rk[rk.length - 1];
    if (hi[1] >= 20 && rk[0][1] < hi[1] / 2) watch.push({ v: `${rk[0][1]} séries`, t: `de ${rk[0][0].toLowerCase()} en 30 jours`, d: `Contre ${hi[1]} pour ${hi[0] === 'Dos' ? 'le' : 'les'} ${hi[0].toLowerCase()}` });
    const st = m.goat.streak;
    if (st.current >= 2) good.push({ v: `${st.current} semaines`, t: 'd’affilée', d: st.current >= st.best ? 'C’est ton record' : `Ton record est de ${st.best}` });
    const prs = m.prs.filter((p) => p.t > now - 30 * DAY);
    if (prs.length) { const top = prs.reduce((a, b) => (b.value / b.prev > a.value / a.prev ? b : a)); good.push({ v: plural(prs.length, 'record', 'records'), t: 'en 30 jours', d: `Le plus gros : ${top.exercice}`, f: () => { state.exo = top.exercice; go('exercices'); } }); }
    return { watch: watch.slice(0, 3), good: good.slice(0, 3) };
  }

  function insightGroups(root, { watch, good }) {
    if (!watch.length && !good.length) return;
    const box = h('div', 'keep', null, root);
    [['À surveiller', watch, 'watch'], ['Ça va bien', good, 'good-group']].forEach(([title, arr, cls]) => {
      if (!arr.length) return;
      const g = h('section', 'keep-group ' + cls, null, box);
      h('h3', null, title, g);
      const ul = h('ul', null, null, g);
      arr.forEach((i) => {
        const act = i.f || (i.go ? () => go(i.go) : null);
        const r = h(act ? 'button' : 'div', 'keep-row', null, h('li', null, null, ul));
        if (act) { r.type = 'button'; r.addEventListener('click', act); }
        h('strong', 'keep-v', i.v, r);
        const x = h('span', 'keep-t', null, r); h('b', null, i.t, x); h('span', null, i.d, x);
      });
    });
  }

  function pips(parent, n, g) {
    const p = h('span', 'pips', null, parent); p.setAttribute('role', 'img'); p.setAttribute('aria-label', `${n} sur ${g}`);
    for (let i = 0; i < g; i++) h('i', i < n ? 'on' : '', null, p);
  }

  /* ---------- Fenêtre de détail d'une séance ---------- */
  function openSession(id) {
    const s = state.model.byId.get(id);
    if (!s) return;
    const dlg = document.getElementById('session-dialog');
    const box = dlg.querySelector('.dialog-body');
    box.replaceChildren();
    const prs = state.model.prs.filter((p) => p.sid === s.id), kg = (v) => fmt(v, v % 1 ? 1 : 0);
    const top = h('header', 'sess-head', null, box); top.style.setProperty('--slot', typeColor(s.categorie));
    h('h2', null, s.titre || 'Séance', top);
    h('p', null, `${GT.fmtDate(s.start, 'long')}, ${GT.fmtDate(s.start, 'time')}${s.end ? ' à ' + GT.fmtDate(s.end, 'time') : ''}`, top);
    const figs = h('div', 'figs', null, box), fig = (v, l) => { const d = h('div', null, null, figs); h('strong', null, v, d); h('span', null, l, d); };
    if (s.duree !== null) fig(minToH(s.duree), 'de séance');
    fig(kgOrT(s.volume), 'soulevés'); fig(fmt(s.series), s.echec ? `séries, dont ${s.echec} à l’échec` : 'séries');
    fig(fmt(prs.length), prs.length > 1 ? 'records battus' : 'record battu');
    if (s.distance) fig(`${fmt(s.distance, 2)} km`, 'parcourus');
    if (s.description) h('p', 'quote', s.description, box);
    // Ce que Hevy n'exporte pas : ressenti et cœur, enregistrés dès qu'on y touche
    const raw = state.base && state.base.sessions.find((x) => x.id === s.id);
    if (raw) {
      const f = h('div', 'feel', null, box), g = h('div', 'feel-row', null, f);
      h('span', 'feel-label', 'Ton ressenti', g);
      const sg = h('div', 'feel-steps', null, g); sg.setAttribute('role', 'group'); sg.setAttribute('aria-label', 'Ressenti de 1 à 5');
      const keep = async (k, v, msg) => { raw[k] = v; await commit(); openSession(s.id); toast(msg, { undo: true }); };
      ['Nul', 'Bof', 'Correct', 'Fort', 'GOAT'].forEach((l, i) => {
        const on = raw.ressenti === i + 1, b = h('button', null, null, sg); b.type = 'button'; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', `${i + 1} sur 5, ${l}`);
        const v = GT.svgEl('svg', { viewBox: '0 0 40 30', 'aria-hidden': 'true' }, b), y = 24 - i * 5; GT.svgEl('polygon', { points: `4,28 ${17},${y} 22,${y + 6 > 27 ? 27 : y + 4} 36,28` }, v); if (i > 2) GT.svgEl('polygon', { points: `17,${y} 13.5,${y + 6} 17,${y + 4.5} 20.5,${y + 6.5}`, class: 'snow' }, v);
        h('span', null, l, b); b.addEventListener('click', () => keep('ressenti', on ? null : i + 1, on ? 'Ressenti retiré' : `Ressenti : ${l}`));
      });
      const lf = h('label', 'feel-row', null, f); h('span', 'feel-label', 'Cœur moyen', lf);
      const w = h('span', 'feel-fc', null, lf), fi = h('input', null, null, w); fi.type = 'number'; fi.name = 'fc'; fi.inputMode = 'numeric'; fi.min = 40; fi.max = 220; fi.value = raw.fc ?? ''; fi.placeholder = '–'; h('span', null, 'bpm', w);
      fi.addEventListener('change', () => { if (!fi.checkValidity()) { fi.reportValidity(); return; } const v = fi.value === '' ? null : +fi.value; keep('fc', v, v === null ? 'Fréquence retirée' : `Cœur : ${fmt(v)} bpm`); });
    }
    const byExo = new Map();
    s.sets.forEach((x) => { if (!byExo.has(x.exercice)) byExo.set(x.exercice, []); byExo.get(x.exercice).push(x); });
    const isPr = (x) => prs.some((r) => r.exercice === x.exercice && r.set === x);
    const list = h('div', 'exos', null, box);
    byExo.forEach((sets, name) => {
      const block = h('section', 'exo-block', null, list), hd = h('div', 'exo-head', null, block), pr = prs.filter((r) => r.exercice === name).pop();
      h('i', 'row-dot', null, hd).style.background = groupColor(sets[0].groupe);
      h('h3', null, name, hd);
      const best = Math.max(0, ...sets.map((x) => x.e1rm || 0)); if (best) h('span', 'muted', `1RM ${fmt(best, 1)} kg`, hd);
      const note = sets.find((x) => x.note); if (note) h('p', 'quote', note.note, block);
      const ol = h('ol', 'sets', null, block);
      sets.forEach((x) => {
        const main = x.charge !== null && x.charge > 0 ? `${kg(x.charge)} kg` : x.distance ? `${fmt(x.distance, 2)} km` : x.duree && !x.reps ? minToH(x.duree / 60) : '', second = x.reps !== null && x.reps ? (main ? `× ${fmt(x.reps)}` : plural(x.reps, 'rep', 'reps')) : x.distance && x.duree ? minToH(x.duree / 60) : '';
        const warm = x.type === 'échauffement', rec = isPr(x), li = h('li', (warm ? 'warm' : '') + (rec ? ' pr' : ''), null, ol);
        h('strong', null, main || second || '–', li); if (main && second) h('span', null, second, li);
        const tag = rec ? 'record' : warm ? 'échauff.' : x.type !== 'normale' ? x.type : ''; if (tag) h('small', null, tag, li);
      });
      if (pr) h('p', 'exo-pr', `Record battu : 1RM estimé à ${fmt(pr.value, 1)} kg, ${GT.fmtSigned(pr.value - pr.prev)} kg`, block);
    });
    dlg.style.setProperty('--slot', typeColor(s.categorie));
    if (!dlg.open) { dlg.showModal(); document.documentElement.classList.add('locked'); dlg.scrollTop = 0; }
  }

  /* ---------- Vue : Accueil ---------- */
  function viewAccueil(root) {
    const m = state.model, g = m.goat, w = m.weights, now = GT.nowNaive();
    const hero = h('section', 'peak', null, root), l = w[w.length - 1] || null, gs = l ? goalState(m, l.poids) : null;
    const txt = h('div', 'peak-text', null, hero);
    if (l) {
      h('h1', null, `${fmt(l.poids, 1)} kg`, txt);
      const p = gs && gs.p, up = p && p.dir >= 0;
      h('p', 'peak-goal', !gs ? 'Fixe un objectif avec le bouton + pour voir ton sommet.' : gs.reached ? 'Objectif atteint. Respect.' : `Encore ${fmt(Math.abs(gs.rest), 1)} kg ${up ? 'jusqu’au sommet' : 'à perdre'}${p.fin ? `, d’ici le ${new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(p.fin)).replace(/^1 /, '1er ')}` : ''}.`, txt);
      h('p', 'peak-date', `Pesée ${daysAgo(l.t, now) === 'hier' ? 'd’hier' : daysAgo(l.t, now) === "aujourd'hui" ? 'du jour' : daysAgo(l.t, now)}`, txt);
      const map = h('div', 'peak-map', null, hero);
      const ev = m.events.filter((e) => e.fin - e.debut >= 7 * DAY && e.debut > w[0].t && e.fin < now).pop();
      draw(GT.mountain, map, { weights: w, height: innerWidth >= 800 ? 400 : 330, note: ev ? { t: (ev.debut + ev.fin) / 2 + 3 * DAY, label: ev.titre } : null,
        goal: gs && !gs.reached ? { x: p.fin || now + 90 * DAY, y: p.cible, label: `${fmt(p.cible, p.cible % 1 ? 1 : 0)} kg` } : null, label: `Relief de ton poids, de ${fmt(w[0].poids, 1)} à ${fmt(l.poids, 1)} kg` });
    } else { hero.classList.add('welcome'); h('h1', null, 'Au pied de la montagne', txt); h('p', 'peak-goal', 'Ajoute ta première pesée avec le bouton + pour commencer à grimper.', txt); startMountain(hero); }

    // Panneaux : sommeil et niveau
    const post = h('section', 'signs', null, root);
    const sign = (v, t, d, tab, side) => { const b = h('button', 'sign ' + side, null, post); b.type = 'button'; h('strong', null, v, b); h('b', null, t, b); h('span', null, d, b); b.addEventListener('click', () => go(tab)); };
    const n7 = m.sleep.filter((x) => x.jour > GT.dayStart(now) - 7 * DAY);
    if (n7.length) { const av = avgOf(n7.map((x) => x.duree)), df = Math.round(av - GT.SLEEP_GOAL); sign(durTxt(av), 'de sommeil par nuit', Math.abs(df) < 10 ? 'Pile dans l’objectif' : `${Math.abs(df) < 60 ? Math.abs(df) + ' min' : durTxt(Math.abs(df))} ${df < 0 ? 'sous' : 'au-dessus de'} l’objectif`, 'sommeil', 'right'); } else sign('Sommeil', 'à saisir', 'Tes 7 dernières nuits', 'sommeil', 'right');
    sign(g.level.name, `${fmt(g.xp)} XP`, g.next ? `${g.next.name} dans ${fmt(g.next.xp - g.xp)} XP` : 'Le sommet du classement', 'goat', 'left');

    const cols = h('div', 'home-cols', null, root);
    const todo = todos(m), tb = h('section', 'todo', null, cols);
    h('h2', null, 'À faire', tb);
    if (!todo.length) h('p', 'muted', 'Tout est à jour. Reviens après ta prochaine séance.', tb);
    const ul = h('ul', null, null, tb);
    todo.forEach((x) => {
      const li = h('li', null, null, ul), c = h('div', null, null, li);
      h('b', null, x.t, c); h('span', null, x.d, c);
      if (x.pips) pips(c, ...x.pips);
      const b = h('button', 'ghost', x.a, li); b.type = 'button'; b.setAttribute('aria-label', `${x.a} : ${x.t}`); b.addEventListener('click', x.f);
    });
    const ins = bodyInsights(m);
    if (ins.watch.length || ins.good.length) { const kb = h('section', null, null, cols); h('h2', null, 'À retenir', kb); insightGroups(kb, ins); }
  }


  /** Décor d'un onglet : un titre, une phrase, et un paysage dessiné avec les données (voir scenes.js). */
  function scene(root, { title, goal, sub, fn, opts, band }) {
    const s = h('section', 'scene' + (band ? ' band' : fn === GT.sceneRange ? '' : ' center'), null, root);
    if (title) { const x = h('div', 'peak-text', null, s); h('h1', null, title, x); if (goal) h('p', 'peak-goal', goal, x); if (sub) h('p', 'peak-date', sub, x); }
    draw(band ? GT.sceneBand : fn, h('div', 'scene-map', null, s), opts || {});
    return s;
  }

  /** Haut de l'onglet Séances : la semaine en cours, puis ce qu'il faut retenir. */
  function trainingNow(root, m, now) {
    const S = m.sessions, wk = GT.weekStart(now), cur = S.filter((s) => s.start >= wk), goal = m.goalSessions || Math.max(3, cur.length);
    const big = Math.max(1, ...S.filter((s) => s.start > now - 120 * DAY).map((s) => s.volume)), left = Math.max(0, goal - cur.length);
    scene(root, { title: `${cur.length} sur ${goal}`, goal: cur.length >= goal ? 'La semaine est complète. Respect.' : cur.length ? `${plural(left, 'séance', 'séances')} pour finir la semaine.` : 'Première séance de la semaine à placer.', fn: GT.sceneBar,
      opts: { height: innerWidth >= 800 ? 240 : 206, label: `${cur.length} disques sur ${goal}, un par séance de la semaine`, plates: Array.from({ length: Math.max(goal, cur.length) }, (_, i) => (cur[i] ? { color: typeColor(cur[i].categorie), size: cur[i].volume / big } : { ghost: true, size: 0.35 })) } });
    const top = h('div', 'home-cols', null, root), c = h('section', 'week', null, top);
    h('h2', null, 'Ta semaine', c);
    const row = h('div', 'week-slots', null, c), day = (x) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long' }).format(new Date(x)), name = (cat) => CAT_SHORT[cat] || cat.split(' / ')[0];
    const prN = (s) => m.prs.filter((p) => p.sid === s.id).length;
    // Idées pour les cases vides : tes types de séance habituels pas encore faits cette semaine, le plus ancien d'abord
    const usual = CAT_ORDER.map((cat) => S.filter((s) => s.categorie === cat)).filter((l) => l.filter((s) => s.start > now - 90 * DAY).length >= 3 && !cur.some((s) => s.categorie === l[0].categorie)).map((l) => l[l.length - 1]).sort((a, b) => a.start - b.start);
    for (let i = 0; i < Math.max(goal, cur.length); i++) {
      const s = cur[i], idea = s ? null : usual[i - cur.length], ref = s || idea, b = h(ref ? 'button' : 'div', 'slot' + (s ? ' on' : ''), null, row);
      if (!ref) { h('b', null, 'Au choix', b); h('span', null, 'à faire', b); continue; }
      const n = s ? prN(s) : 0;
      b.type = 'button'; b.style.setProperty('--slot', typeColor(ref.categorie)); b.addEventListener('click', () => openSession(ref.id));
      const top2 = h('span', 'slot-top', null, b); h('i', 'row-dot', null, top2).style.background = typeColor(ref.categorie); h('b', null, name(ref.categorie), top2);
      h('span', null, s ? `${day(s.start)}${s.duree !== null ? ', ' + minToH(s.duree) : ''}` : `dernière fois ${daysAgo(ref.start, now)}, ${kgOrT(ref.volume)}`, b);
      h('span', 'slot-fig', s ? `${kgOrT(s.volume)}, ${plural(s.series, 'série', 'séries')}${n ? `, ${plural(n, 'record', 'records')}` : ''}` : 'À faire', b);
    }
    const mo = S.filter((s) => s.start >= GT.monthStart(now)), g = m.goat;
    h('p', 'week-more', `Ce mois-ci : ${plural(mo.length, 'séance', 'séances')} et ${kgOrT(mo.reduce((a, s) => a + s.volume, 0))} soulevés. Au total : ${plural(S.length, 'séance', 'séances')}, ${fmt(g.volume / 1000, 0)} t et ${fmt(g.minutes / 60, 0)} heures.`, c);
    const ins = sportInsights(m);
    if (ins.watch.length || ins.good.length) { const k = h('section', null, null, top); h('h2', null, 'À retenir', k); insightGroups(k, ins); }
  }

  /* ---------- Vue : Poids ---------- */
  function viewPoids(root) {
    const m = state.model, now = GT.nowNaive();
    scene(root, { band: true });
    const filters = h('div', 'filters', null, root);
    segmented(filters, RANGES, state.poidsRange, (k) => { state.poidsRange = k; render(); }, 'Période');
    const from = rangeStart(state.poidsRange, now);
    const w = m.weights.filter((x) => x.t >= from);
    if (!w.length) h('p', 'empty card', 'Aucune pesée sur cette période.', root);
    else {
      const l = w[w.length - 1], gs = goalState(m, l.poids), p = gs && gs.p, x0 = Math.min(w[0].t, isFinite(from) ? from : w[0].t);
      const goal = p && p.fin && p.fin > now && p.depart !== null ? { from: { x: p.debut, y: p.depart }, to: { x: p.fin, y: p.cible } } : p ? { from: { x: x0, y: p.cible }, to: { x: now, y: p.cible } } : null;
      const says = [`Moyenne de ${fmt(avgOf(w.map((x) => x.poids)), 1)} kg sur ${plural(w.length, 'pesée', 'pesées')}.`];
      if (gs) says.push(gs.reached ? `Objectif de ${fmt(p.cible, 1)} kg atteint.` : `Encore ${fmt(Math.abs(gs.rest), 1)} kg ${gs.rest > 0 ? 'à prendre' : 'à perdre'}${p.fin ? ` d’ici le ${GT.fmtDate(p.fin)}` : ''}.`);
      if (gs && p.rythme !== null && !gs.reached) says.push(m.rate.value !== null ? `Ton rythme : ${GT.fmtSigned(m.rate.value, 2)} kg par semaine, pour ${GT.fmtSigned(p.rythme, 2)} visés.` : `Rythme visé : ${GT.fmtSigned(p.rythme, 2)} kg par semaine. Pèse-toi 3 ou 4 fois par semaine pour mesurer le tien.`);
      const est = 'Estimation de la balance, sensible à l’hydratation : regarde la tendance, pas une pesée isolée.';
      const M = (k, name, unit, dec, upGood, more) => ({ k, name, unit, dec, upGood, more, says: est, points: w.filter((x) => x[k] !== null && x[k] !== undefined).map((x) => ({ x: x.t, y: x[k] })) });
      trackPanel(root, 'poidsMetric', [
        { ...M('poids', 'Poids', 'kg', 1, null), says: says.join(' '), goal, xEnd: goal ? weightOverlay(m, from, now).xEnd : now },
        M('graissePct', 'Graisse', '%', 1, false), M('graisseKg', 'Masse grasse', 'kg', 1, false), M('maigre', 'Masse maigre', 'kg', 1, true), M('msqKg', 'Muscle squelettique', 'kg', 1, true),
        M('eauPct', 'Eau', '%', 1, null, true), M('prot', 'Protéines', '%', 1, null, true), M('imc', 'IMC', '', 1, null, true), M('metab', 'Métabolisme de base', 'kcal', 0, null, true),
        M('ageMetab', 'Âge métabolique', 'ans', 0, false, true), M('obesite', "Degré d'obésité", '%', 1, null, true), M('visc', 'Graisse viscérale', '', 1, false, true),
      ], x0, now);
    }

    phasesSection(root);
    mensurations(root, from, now);

    eventsFold(root, m.events.filter((e) => e.fin >= from && e.debut <= now), 'Événements de la période');
    if (!w.length) return;
    const tc = fold(root, `Toutes les pesées (${w.length})`);
    if (m.phases.length) phaseLegend(tc, m.phases.filter((p) => p.debut <= now));
    GT.table(tc, [
      { label: 'Date', get: (x) => GT.fmtDate(x.t) }, { label: 'Heure', get: (x) => GT.fmtDate(x.t, 'time') },
      { label: 'Phase', get: (x) => (phaseAt(m, x.t) || {}).phase || '' },
      { label: 'Poids', num: true, get: (x) => fmt(x.poids, 1) }, { label: 'IMC', num: true, get: (x) => fmt(x.imc, 1) },
      { label: 'Graisse %', num: true, get: (x) => fmt(x.graissePct, 1) }, { label: 'Masse maigre', num: true, get: (x) => fmt(x.maigre, 1) },
      { label: 'Muscle squel. kg', num: true, get: (x) => fmt(x.msqKg, 1) }, { label: 'Eau %', num: true, get: (x) => fmt(x.eauPct, 1) },
      { label: 'Métab. kcal', num: true, get: (x) => fmt(x.metab) }, { label: 'Âge métab.', num: true, get: (x) => fmt(x.ageMetab) },
      { label: 'Obésité %', num: true, get: (x) => fmt(x.obesite, 2) },
    ], [...w].reverse(), {
      onRow: (tr, x) => {
        const p = phaseAt(m, x.t);
        if (p) tr.style.background = `color-mix(in srgb, var(${phaseVar(p)}) 13%, transparent)`;
      },
    });
  }

  /** Bloc replié : le détail reste accessible sans allonger la page. */
  function fold(root, title) {
    const d = h('details', 'card fold', null, root);
    h('summary', null, title, d);
    return h('div', null, null, d);
  }

  /* ---------- Composants communs à tous les onglets ----------
     panneau : un grand graphique (gros chiffre, puis courbe ou barres à parcourir au doigt) et le choix
     de la mesure, en liste dessous ou en onglets. lineRow : la même ligne pour toutes les listes. */
  const typeColor = (c) => `var(--series-${catSlot(c)})`;
  // Une couleur par zone du corps, accordée aux types de séance (dos = Pull, pectoraux = Push, jambes, abdos, cardio)
  const GROUP_SLOT = { Dos: 2, Pectoraux: 1, 'Épaules': 4, Biceps: 7, Triceps: 7, 'Avant-bras / prise': 7, 'Abdos / gainage': 6, Jambes: 3, Cardio: 5 };
  const groupColor = (g) => (GROUP_SLOT[g] ? `var(--series-${GROUP_SLOT[g]})` : 'var(--text-2)');
  const chartH = () => (innerWidth >= 800 ? 380 : 320);

  function lineRow(parent, { color, title, sub, value, note, cls, spark, sparkColor, on }) {
    const b = h(on ? 'button' : 'div', 'track-row' + (color ? ' has-dot' : '') + (spark ? '' : ' no-spark'), null, parent);
    if (color) h('i', 'row-dot', null, b).style.background = color;
    const n = h('span', 'track-name', null, b); h('span', null, title, n); if (sub) h('small', null, sub, n);
    if (spark) GT.spark(b, spark, sparkColor);
    const v = h('span', 'track-val', null, b); if (value) h('strong', null, value, v); if (note) h('span', cls || '', note, v);
    if (on) { b.type = 'button'; b.addEventListener('click', on); }
    return b;
  }
  const rowList = (parent, rows) => { const l = h('div', 'track-list alone', null, parent); rows.forEach((r) => lineRow(l, r)); return l; };

  /** Pastilles de couleur : légende, et filtre si on (touche) est donné. */
  function chips(parent, items, { value, on } = {}) {
    const c = h('div', 'chips', null, parent);
    items.forEach((x) => {
      const b = h(on ? 'button' : 'span', 'chip', null, c);
      if (x.color) h('i', 'row-dot', null, b).style.background = x.color;
      h('span', null, x.label, b); if (x.value !== undefined) h('b', null, x.value, b);
      if (on) { b.type = 'button'; b.setAttribute('aria-pressed', String(value === x.k)); b.addEventListener('click', () => on(x.k)); }
    });
    return c;
  }

  /** list : [{ k, name, value, note, cls, spark, sparkColor, says, legend, table, fn, opts, render, more, expand }] */
  function panel(root, key, list, { tabs = false, label = 'Mesure' } = {}) {
    if (!list.length) return;
    const box = h('div', 'track-panel' + (tabs ? ' tabbed' : ''), null, root), seg = tabs ? h('div', 'panel-tabs', null, box) : null, chart = h('div', null, null, box), btns = new Map();
    const show = (k, live) => {
      const s = list.find((x) => x.k === k) || list[0];
      state[key] = s.k;
      btns.forEach((b, bk) => b.setAttribute('aria-pressed', String(bk === s.k)));
      if (seg) { seg.replaceChildren(); segmented(seg, list.map((x) => [x.k, x.tab || x.name]), s.k, (n) => show(n, true), label); }
      chart.replaceChildren();
      const c = card(chart, { title: s.name, table: s.table, expand: !!s.fn });
      if (s.fn) {
        const opts = { label: s.name, height: chartH(), ...s.opts };
        if (live) { c.__chart = { fn: s.fn, opts }; s.fn(c, opts); } else draw(s.fn, c, opts);
      }
      if (s.render) s.render(c);
      if (s.legend) chips(chart.firstChild, s.legend);
      if (s.says) h('p', 'track-says', s.says, chart.firstChild);
      if (live) { const y = box.getBoundingClientRect().top; if (y < 60) scrollTo({ top: scrollY + y - 70, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
    };
    if (!tabs) {
      const rows = h('div', 'track-list', null, box);
      const row = (parent, s) => btns.set(s.k, lineRow(parent, { title: s.name, value: s.value, note: s.note, cls: s.cls, spark: s.spark || [], sparkColor: s.sparkColor, on: () => show(s.k, true) }));
      list.filter((s) => !s.more).forEach((s) => row(rows, s));
      const more = list.filter((s) => s.more);
      if (more.length) { const d = h('details', 'track-more-list', null, rows); h('summary', null, more.length > 1 ? `${more.length} autres mesures` : '1 autre mesure', d); more.forEach((s) => row(d, s)); if (more.some((s) => s.k === state[key])) d.open = true; }
    }
    show(state[key], false);
  }

  /** Mesures du corps : courbes colorées par phase (sèche, prise de masse). */
  function trackPanel(root, key, all, x0, now) {
    const m = state.model, zones = m.phases.map((p) => ({ x0: GT.dayStart(p.debut), x1: p.fin ? GT.dayStart(p.fin) + DAY : Infinity, label: p.phase, color: `var(${phaseVar(p)})` }));
    const colorAt = (x) => (zones.find((z) => x >= z.x0 && x < z.x1) || {}).color;
    panel(root, key, all.filter((x) => x.points.length).map((s) => {
      const pts = s.points, l = pts[pts.length - 1], d = l.y - pts[0].y, flat = Math.abs(d) < 0.5 / 10 ** s.dec;
      return { ...s, value: `${fmt(l.y, s.dec)} ${s.unit}`.trim(), spark: pts, sparkColor: colorAt,
        note: pts.length < 2 ? '1 mesure' : flat ? 'stable' : `${GT.fmtSigned(d, s.dec)} ${s.unit === '%' ? 'pt' : s.unit}`.trim(), cls: pts.length < 2 || flat || s.upGood === null ? '' : (d > 0) === s.upGood ? 'good' : 'bad',
        table: () => ({ cols: [{ label: 'Date', get: (p) => GT.fmtDate(p.x) }, { label: `${s.name}${s.unit ? ' (' + s.unit + ')' : ''}`, num: true, get: (p) => fmt(p.y, s.dec) }], rows: [...pts].reverse() }),
        fn: GT.trackChart, opts: { points: pts, zones, bands: eventBands(m), goal: s.goal, xDomain: [x0, Math.max(s.xEnd || now, l.x)], unit: s.unit, dec: s.dec } };
    }));
  }

  /** Événements de la période, repliés en bas de page. */
  function eventsFold(root, evs, title) {
    if (!evs.length) return;
    const ul = h('ul', 'events', null, fold(root, `${title} (${evs.length})`));
    [...evs].reverse().forEach((e) => {
      const li = h('li', null, null, ul);
      h('strong', null, e.titre, li);
      h('span', 'muted small', e.fin > e.debut ? `du ${GT.fmtDate(e.debut)} au ${GT.fmtDate(e.fin)}` : `le ${GT.fmtDate(e.debut)}`, li);
      if (e.note) h('p', null, e.note, li);
    });
  }

  /** Mesures d'entraînement en barres empilées par type de séance.
      buckets : [{ t, end, label, short }], prev : mêmes totaux l'année d'avant (facultatif), rate : { n, label } pour les moyennes. */
  function trainingSpecs(S, buckets, { prs, when, rate, goal, prev, prevLabel }) {
    const prBy = {}; prs.forEach((p) => (prBy[p.sid] = (prBy[p.sid] || 0) + 1));
    const cats = CAT_ORDER.filter((c) => S.some((s) => s.categorie === c)).concat([...new Set(S.map((s) => s.categorie))].filter((c) => !CAT_ORDER.includes(c)));
    const total = (f, arr = S) => arr.reduce((a, s) => a + f(s), 0), short = (c) => CAT_SHORT[c] || c.split(' / ')[0];
    const kgT = (v) => `${fmt(v / 1000, v < 10000 ? 1 : 0)} t`, H = (min) => (min >= 600 ? `${fmt(min / 60, 0)} h` : minToH(min));
    const M = [
      ['seances', 'Séances', () => 1, (v) => fmt(v), 1, (v) => `${fmt(v / rate, 1)} par semaine`, 'séance'],
      ['volume', 'Poids soulevé', (s) => s.volume, kgT, 1000, () => `${kgOrT(total((s) => s.volume) / S.length)} par séance`],
      ['temps', 'Temps d’entraînement', (s) => s.duree || 0, H, 60, () => { const d = S.filter((s) => s.duree !== null); return d.length ? `${minToH(total((s) => s.duree, d) / d.length)} par séance` : ''; }],
      ['records', 'Records battus', (s) => prBy[s.id] || 0, (v) => fmt(v), 1, (v) => `${fmt(v / S.length, 1)} par séance`],
      ['series', 'Séries', (s) => s.series, (v) => fmt(v), 1, () => `${fmt(total((s) => s.echec))} à l’échec`, null, true],
      ['reps', 'Répétitions', (s) => s.sets.reduce((a, x) => a + (x.reps || 0), 0), (v) => fmt(v), 1, (v) => `${fmt(v / S.length)} par séance`, null, true],
    ];
    const inB = buckets.map((b) => S.filter((s) => s.start >= b.t && s.start < b.end));
    return M.map(([k, name, f, show, div, avg, one, more]) => {
      const tot = total(f), old = prev ? prev[k] : null, d = old ? ((tot - old) / old) * 100 : null;
      const data = buckets.map((b, i) => {
        const parts = cats.map((c) => ({ c, v: total(f, inB[i].filter((s) => s.categorie === c)) / div, color: typeColor(c) })), v = total(f, inB[i]);
        return { name: b.label, short: b.short, parts, raw: v, value: one ? plural(v, 'séance', 'séances') : show(v), more: parts.filter((p) => p.v > 0).map((p) => `${short(p.c)} ${show(p.v * div)}`).join(', ') || 'Pas de séance' };
      });
      const spark = buckets.map((b, i) => ({ x: b.t, y: data[i].raw }));
      return { k, name, more, value: show(tot), spark, sparkColor: 'var(--text-2)', note: d === null ? avg(tot) : `${d >= 0 ? '+' : '−'}${fmt(Math.abs(d))} % vs ${prevLabel}`, cls: d === null ? '' : d >= 0 ? 'good' : 'bad',
        table: () => ({ cols: [{ label: 'Période', get: 'name' }, { label: name, num: true, get: 'value' }, { label: 'Détail', get: 'more' }], rows: [...data].reverse() }),
        fn: GT.barTrack, opts: { data, rest: { value: one ? plural(tot, 'séance', 'séances') : show(tot), date: when, more: avg(tot) }, lines: k === 'seances' && goal ? [{ y: goal, label: `objectif ${goal}` }] : [] } };
    });
  }
  const typeItems = (S) => Object.entries(S.reduce((o, s) => { o[s.categorie] = (o[s.categorie] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]).map(([c, n]) => ({ k: c, label: CAT_SHORT[c] || c.split(' / ')[0], value: fmt(n), color: typeColor(c) }));
  const sessionRow = (s, extra) => ({ color: typeColor(s.categorie), title: s.titre || 'Séance', sub: `${GT.fmtDate(s.start, 'day')}${s.duree !== null ? ', ' + minToH(s.duree) : ''}`, value: kgOrT(s.volume), note: plural(s.series, 'série', 'séries'), on: () => openSession(s.id), ...extra });
  const prRow = (p) => ({ color: groupColor((state.model.exos.get(p.exercice) || {}).groupe), title: p.exercice, sub: `${GT.fmtDate(p.t, 'day')}, ${fmt(p.set.charge, p.set.charge % 1 ? 1 : 0)} kg × ${p.set.reps}`, value: `${fmt(p.value, 1)} kg`, note: `${GT.fmtSigned(p.value - p.prev)} kg`, cls: 'good', on: () => { state.exo = p.exercice; go('exercices'); scrollTo(0, 0); } });

  /** Mesures de sommeil. bars : une entrée par nuit, semaine ou mois ; prev : nuits de la période d'avant (facultatif). */
  const SLEEP_TIERS = [[450, 'var(--series-3)', '7 h 30 et plus'], [390, 'var(--series-4)', 'de 6 h 30 à 7 h 30'], [-1, 'var(--series-2)', 'moins de 6 h 30']];
  const sleepColor = (min) => SLEEP_TIERS.find(([v]) => min >= v)[1];
  function sleepSpecs(N, { mode, when, prev = [], vs }) {
    const key = (x) => (mode === 'mois' ? GT.monthStart(x.jour) : mode === 'semaine' ? GT.weekStart(x.jour) : x.jour), by = new Map();
    N.forEach((x) => { const k = key(x); if (!by.has(k)) by.set(k, []); by.get(k).push(x); });
    const B = [...by].sort((a, b) => a[0] - b[0]), ok = prev.length >= 5, D = (f) => avgOf(N.map(f)), P = (f) => avgOf(prev.map(f));
    const long = (t) => (mode === 'mois' ? GT.fmtDate(t, 'monthLong') : mode === 'semaine' ? `semaine du ${GT.fmtDate(t, 'day')}` : `nuit du ${GT.fmtDate(t - DAY, 'day')} au ${GT.fmtDate(t, 'day')}`);
    const sh = (t) => (mode === 'mois' ? GT.fmtDate(t, 'month').split(' ')[0] : GT.fmtDate(t, 'day')).replace('.', '');
    const du = D((x) => x.duree), dd = ok ? Math.round(du - P((x) => x.duree)) : null, okN = N.filter((x) => x.duree >= GT.SLEEP_GOAL).length;
    const cM = medianOf(N.map((x) => x.coucherMin)), lM = medianOf(N.map((x) => x.leverMin)), sd = Math.sqrt(avgOf(N.map((x) => (x.coucherMin - cM) ** 2)));
    const we = N.filter((x) => [0, 6].includes(new Date(x.jour).getUTCDay())), wd = N.filter((x) => !we.includes(x));
    const table = () => ({ cols: [{ label: 'Réveil', get: (x) => GT.fmtDate(x.jour) }, { label: 'Coucher', get: (x) => clock(x.coucherMin) }, { label: 'Lever', get: (x) => clock(x.leverMin) }, { label: 'Durée', num: true, get: (x) => hmDur(x.duree) }, { label: 'Score', num: true, get: (x) => x.score ?? '' }], rows: [...N].reverse() });
    const legend = SLEEP_TIERS.map(([v, color, label], i) => ({ color, label, value: fmt(N.filter((x) => x.duree >= v && (!i || x.duree < SLEEP_TIERS[i - 1][0])).length) }));
    const durs = B.map(([t, a]) => ({ t, v: avgOf(a.map((x) => x.duree)), c: medianOf(a.map((x) => x.coucherMin)), l: medianOf(a.map((x) => x.leverMin)), n: a.length, tiers: SLEEP_TIERS.map(([v, color], i) => ({ color, v: (a.filter((x) => x.duree >= v && (!i || x.duree < SLEEP_TIERS[i - 1][0])).length / a.length) * 100 })) }));
    const cnt = (d) => (mode === 'nuit' ? '' : plural(d.n, 'nuit', 'nuits')), join = (...a) => a.filter(Boolean).join(', ');
    const nights = plural(N.length, 'nuit', 'nuits'), hTick = (v) => (v % 1 ? hmDur(v * 60) : `${v} h`);
    const out = [
      { k: 'duree', name: 'Durée des nuits', value: hmDur(du), note: dd === null ? nights : Math.abs(dd) < 1 ? 'stable' : `${dd > 0 ? '+' : '−'}${Math.abs(dd)} min vs ${vs}`, cls: dd === null || Math.abs(dd) < 1 ? '' : dd > 0 ? 'good' : 'bad', spark: durs.map((d) => ({ x: d.t, y: d.v })), sparkColor: 'var(--series-3)', table, legend,
        says: `${okN} nuits sur ${N.length} à l’objectif de 7 h 30, soit ${fmt((okN / N.length) * 100)} %.`, fn: GT.barTrack,
        opts: { data: durs.map((d) => ({ name: long(d.t), short: sh(d.t), parts: mode === 'nuit' ? [{ v: d.v / 60, color: sleepColor(d.v) }] : d.tiers, value: hmDur(Math.round(d.v)), more: join(`${clock(d.c)} à ${clock(d.l)}`, cnt(d)) })), rest: { value: hmDur(du), date: `en moyenne ${when}`, more: `${nights}${mode === 'nuit' ? '' : `, réparties par durée chaque ${mode}`}` }, lines: mode === 'nuit' ? [{ y: GT.SLEEP_GOAL / 60, label: '7 h 30' }] : [], tick: mode === 'nuit' ? hTick : (v) => `${v} %`, wideTicks: true } },
      { k: 'horaires', name: 'Coucher et lever', value: clock(cM), note: `lever ${clock(lM)}`, spark: durs.map((d) => ({ x: d.t, y: d.c })), sparkColor: 'var(--series-7)', table, legend,
        says: `Ton coucher varie de ${fmt(sd)} min en moyenne : ${sd <= 30 ? 'c’est régulier' : sd <= 60 ? 'c’est assez irrégulier' : 'c’est très irrégulier'}.${we.length > 1 && wd.length > 1 ? ` ${clock(medianOf(we.map((x) => x.coucherMin)))} le week-end, ${clock(medianOf(wd.map((x) => x.coucherMin)))} en semaine.` : ''}`, fn: GT.barTrack,
        opts: { invert: true, data: durs.map((d) => ({ name: long(d.t), short: sh(d.t), y0: d.c / 60, y1: (d.l + 1440) / 60, color: sleepColor(d.v), value: `${clock(d.c)} à ${clock(d.l)}`, more: join(hmDur(Math.round(d.v)), cnt(d)) })), rest: { value: `${clock(cM)} à ${clock(lM)}`, date: `heures médianes ${when}`, more: 'Du coucher, en haut, au lever, en bas' }, tick: (v) => hTick(((v % 24) + 24) % 24), wideTicks: true } },
    ];
    [['score', 'Score de sommeil', '', true, 1, 'Donné par Samsung Health, sur 100.'], ['energie', 'Énergie au réveil', '', true, 4, 'Forme du jour estimée par Samsung Health, sur 100.'], ['fcNuit', 'Cœur pendant le sommeil', 'bpm', false, 8, 'Plus il est bas, mieux tu récupères, en général.'], ['vfc', 'Variabilité cardiaque', 'ms', true, 5, 'Plus elle est haute, mieux tu récupères, en général.']].forEach(([k, name, unit, up, slot, says]) => {
      const has = (x) => x[k] !== null && x[k] !== undefined, src = N.filter(has), old = prev.filter(has);
      if (src.length < 2) return;
      const points = B.map(([t, a]) => [t, a.filter(has)]).filter(([, a]) => a.length).map(([t, a]) => ({ x: t, y: avgOf(a.map((x) => x[k])) })), av = avgOf(src.map((x) => x[k])), d = old.length >= 5 ? Math.round(av) - Math.round(avgOf(old.map((x) => x[k]))) : null, u = unit ? ' ' + unit : '', color = `var(--series-${slot})`;
      out.push({ k, name, value: `${fmt(av)}${u}`, note: d === null ? plural(src.length, 'nuit', 'nuits') : d === 0 ? 'stable' : `${GT.fmtSigned(d, 0)} vs ${vs}`, cls: d ? ((d > 0) === up ? 'good' : 'bad') : '', spark: points, sparkColor: color, says,
        table: () => ({ cols: [{ label: 'Date', get: (p) => long(p.x) }, { label: name, num: true, get: (p) => fmt(p.y) }], rows: [...points].reverse() }), fn: GT.trackChart,
        opts: { points, color, unit, dec: 0, bands: eventBands(state.model), longDate: long, day: (t) => (mode === 'mois' ? `en ${GT.fmtDate(t, 'monthLong').split(' ')[0]}` : `le ${GT.fmtDate(t, 'day')}`), rest: { value: `${fmt(av)}${u}`, date: `en moyenne ${when}`, more: plural(src.length, 'nuit mesurée', 'nuits mesurées') } } });
    });
    return out;
  }

  function mensurations(root, from, now) {
    const m = state.model, all = m.mesures;
    h('h2', 'section-title', 'Mensurations', root);
    if (!all.length) {
      const c = card(root, { title: 'Pas encore de mesure', expand: false });
      h('p', null, 'Une mesure par semaine suffit, le matin à jeun.', c);
      const ul = h('ul', 'rules', null, c);
      h('li', null, 'Tour de taille : au niveau du nombril, ventre relâché.', ul);
      h('li', null, 'Épaules : tour complet au point le plus large, bras le long du corps.', ul);
      h('li', null, 'Bras : contracté, au plus gros du biceps. Poitrine et cuisse : au plus large.', ul);
      const b = h('button', 'primary', 'Saisir mes mesures', c); b.type = 'button'; b.addEventListener('click', () => openAdd('mesure'));
      return;
    }
    const inR = all.filter((x) => x.t >= from), ms = inR.length ? inR : all;
    const both = [...all].reverse().find((x) => x.brasD !== null && x.brasG !== null), gap = both ? Math.abs(both.brasD - both.brasG) : null;
    const arms = both ? `Écart entre les deux bras : ${fmt(gap, 1)} cm, ${gap <= 1.5 ? 'c’est normal' : 'à surveiller'}.` : '';
    const M = (k, name, upGood, says, get) => ({ k, name, unit: 'cm', dec: 1, upGood, says, points: ms.map((x) => ({ x: x.t, y: get ? get(x) : x[k] })).filter((q) => q.y !== null) });
    trackPanel(root, 'mesMetric', [
      M('taille', 'Tour de taille', false, 'S’il reste stable pendant la prise de masse, la prise est propre.'),
      M('epaules', 'Épaules', true, 'Elles construisent la carrure.'), M('poitrine', 'Poitrine', true, ''),
      M('brasD', 'Bras droit', true, arms), M('brasG', 'Bras gauche', true, arms), M('cuisse', 'Cuisse', true, ''),
      { ...M('ratio', 'Épaules / taille', true, 'Plus ce ratio monte, plus la silhouette est en V.', (x) => (x.epaules !== null && x.taille ? x.epaules / x.taille : null)), unit: '', dec: 2 },
    ], ms[0].t, now);
  }

  /* ---------- Vue : Séances ---------- */
  function viewSeances(root) {
    const m = state.model, now = GT.nowNaive(), col = C();
    if (m.sessions.length) { trainingNow(root, m, now); h('h2', 'section-title', 'Tes séances en détail', root); }
    const filters = h('div', 'filters', null, root);
    segmented(filters, RANGES, state.seancesRange, (k) => { state.seancesRange = k; state.sessionsShown = 6; render(); }, 'Période');
    const from = rangeStart(state.seancesRange, now), inRange = m.sessions.filter((s) => s.start >= from);
    if (state.seancesCat && !inRange.some((s) => s.categorie === state.seancesCat)) state.seancesCat = '';
    if (!inRange.length) { h('p', 'empty card', 'Aucune séance sur cette période.', root); return; }
    const S = inRange.filter((s) => !state.seancesCat || s.categorie === state.seancesCat);
    // Les types servent de légende et de filtre
    chips(root, [{ k: '', label: 'Toutes', value: fmt(inRange.length) }, ...typeItems(inRange)], { value: state.seancesCat, on: (k) => { state.seancesCat = k === state.seancesCat ? '' : k; state.sessionsShown = 6; render(); } }).classList.add('filter');

    const first = isFinite(from) ? from : inRange[0].start, byMonth = (now - first) / DAY > 200, buckets = [];
    if (byMonth) for (let x = GT.monthStart(first); x <= now; x = GT.addMonths(x, 1)) buckets.push({ t: x, end: GT.addMonths(x, 1), label: GT.fmtDate(x, 'monthLong'), short: GT.fmtDate(x, 'month').replace('.', '').split(' ')[0] });
    else for (let x = GT.weekStart(first); x <= now; x += 7 * DAY) buckets.push({ t: x, end: x + 7 * DAY, label: `semaine du ${GT.fmtDate(x, 'day')}`, short: GT.fmtDate(x, 'day').replace('.', '') });
    const ids = new Set(S.map((s) => s.id)), weeks = Math.max(1, (now - first) / (7 * DAY));
    const when = { '3m': 'sur 3 mois', '6m': 'sur 6 mois', '1a': 'sur 1 an' }[state.seancesRange] || `depuis le ${GT.fmtDate(first)}`;
    panel(root, 'seancesMetric', trainingSpecs(S, buckets, { prs: m.prs.filter((p) => ids.has(p.sid)), when, rate: weeks, goal: m.goalSessions && !state.seancesCat ? (byMonth ? Math.round((m.goalSessions * 52) / 12) : m.goalSessions) : null }));

    const cal = new Map();
    S.forEach((s) => {
      const d = GT.dayStart(s.start), cur = cal.get(d) || { v: 0, top: -1, rows: [] };
      if (s.volume > cur.top) { cur.top = s.volume; cur.color = typeColor(s.categorie); }
      cur.v += s.volume || 1; cur.rows.push({ color: typeColor(s.categorie), value: s.titre || 'Séance', label: kgOrT(s.volume) }); cal.set(d, cur);
    });
    const evIn = m.events.filter((e) => e.fin >= first), grp = {}; let sets = 0;
    S.forEach((s) => s.sets.forEach((x) => { if (x.type !== 'échauffement') { grp[x.groupe] = (grp[x.groupe] || 0) + 1; sets++; } }));
    const gd = Object.entries(grp).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v, color: groupColor(k), display: `${fmt(v)} (${fmt((v / sets) * 100)} %)` }));
    panel(root, 'seancesTab', [
      { k: 'cal', tab: 'Calendrier', name: 'Tes jours d’entraînement', fn: GT.calendar, says: 'Une case par jour. Case claire : repos.',
        opts: { start: first, end: now, values: cal, byType: true, events: evIn.map((e) => ({ name: e.titre, x0: GT.dayStart(e.debut), x1: GT.dayStart(e.fin) })) }, legend: typeItems(S).map(({ value, ...x }) => x) },
      { k: 'muscles', tab: 'Muscles', name: 'Séries par muscle', fn: GT.hbars, opts: { data: gd, big: true, columns: true }, says: `Sans l’échauffement, ${fmt(sets / weeks)} séries par semaine en moyenne.`, table: () => ({ cols: [{ label: 'Groupe', get: 'label' }, { label: 'Séries', num: true, get: 'value' }, { label: 'Par semaine', num: true, get: (d) => fmt(d.value / weeks, 1) }], rows: gd }) },
    ], { tabs: true, label: 'Vue' });

    h('h2', 'section-title', 'Dernières séances', root);
    const rows = [...S].reverse(), box = rowList(root, rows.slice(0, state.sessionsShown).map((s) => sessionRow(s)));
    if (rows.length > state.sessionsShown) { const b = h('button', 'list-more', `Voir plus de séances (${rows.length - state.sessionsShown})`, box); b.type = 'button'; b.addEventListener('click', () => { const y = scrollY; state.sessionsShown += 20; render(); scrollTo(0, y); }); }
    eventsFold(root, evIn, 'Événements de la période');
  }

  /* ---------- Vue : Exercices ---------- */
  function viewExercices(root) {
    const m = state.model;
    const exos = [...m.exos.values()];
    if (!exos.length) { h('p', 'empty card', 'Aucun exercice enregistré.', root); return; }
    if (!state.exo || !m.exos.has(state.exo)) {
      state.exo = exos.filter((e) => e.best !== null).sort((a, b) => b.seances - a.seances)[0]?.name || exos[0].name;
    }
    const e = m.exos.get(state.exo);
    scene(root, { band: true });
    const pick = h('button', 'pick', null, root); pick.type = 'button'; pick.setAttribute('aria-label', `Exercice : ${e.name}. Changer d’exercice`); pick.addEventListener('click', openExoPicker);
    h('i', 'row-dot', null, pick).style.background = groupColor(e.groupe);
    const pn = h('span', null, null, pick); h('strong', null, e.name, pn); h('span', null, `${e.groupe.split(' / ')[0]}, ${plural(e.seances, 'séance', 'séances')}`, pn); icon('down', pick);

    const hist = e.history, color = groupColor(e.groupe), prs = m.prs.filter((p) => p.exercice === e.name), kg = (v) => `${fmt(v, v % 1 ? 1 : 0)} kg`;
    const xDom = [hist[0].t, hist[hist.length - 1].t];
    const withBest = hist.filter((x) => x.best !== null);
    let prog = null;
    if (withBest.length >= 4) { const k = Math.min(3, Math.floor(withBest.length / 2)), a = avgOf(withBest.slice(0, k).map((x) => x.best)), b = avgOf(withBest.slice(-k).map((x) => x.best)); prog = ((b - a) / a) * 100; }
    const table = () => ({ cols: [
      { label: 'Date', get: (x) => GT.fmtDate(x.t) }, { label: 'Séries', num: true, get: 'series' }, { label: 'Meilleure série', get: (x) => (x.bestSet ? `${kg(x.bestSet.charge)} × ${x.bestSet.reps}` : '') },
      { label: '1RM estimé', num: true, get: (x) => (x.best !== null ? fmt(x.best, 1) : '') }, { label: 'Charge max', num: true, get: (x) => (x.chargeMax !== null ? fmt(x.chargeMax, 1) : '') }, { label: 'Reps', num: true, get: 'reps' }, { label: 'Volume (kg)', num: true, get: (x) => fmt(x.volume) },
    ], rows: [...hist].reverse() });
    const spec = (k, name, unit, dec, get, says, more, total) => {
      const points = hist.map((x) => ({ x: x.t, y: get(x) })).filter((p) => p.y !== null && p.y !== undefined && p.y > 0);
      if (!points.length) return null;
      const top = points.reduce((a, p) => (p.y > a.y ? p : a)), sum = points.reduce((a, p) => a + p.y, 0), d = points[points.length - 1].y - points[0].y;
      return { k, name, more, says, table, spark: points, sparkColor: color, value: `${fmt(total ? sum : top.y, dec)} ${unit}`.trim(), note: total ? 'au total' : points.length < 2 ? '1 séance' : Math.abs(d) < 0.05 ? 'stable' : `${GT.fmtSigned(d, dec)} depuis le début`, cls: total || points.length < 2 || Math.abs(d) < 0.05 ? '' : d > 0 ? 'good' : '',
        fn: GT.trackChart, opts: { points, color, unit, dec, xDomain: xDom, rest: { value: `${fmt(top.y, dec)} ${unit}`.trim(), date: `record du ${GT.fmtDate(top.x)}`, more: `${plural(e.seances, 'séance', 'séances')}, la dernière ${daysAgo(e.last, GT.nowNaive())}` } } };
    };
    panel(root, 'exoMetric', [
      spec('rm', '1RM estimé', 'kg', 1, (x) => x.best, `La charge que tu pourrais soulever une seule fois, d’après ta meilleure série : 60 kg × 10 reps donne 80 kg.${prog !== null ? ` Progression entre tes premières et tes dernières séances : ${GT.fmtSigned(prog, 0)} %.` : ''}`),
      spec('charge', 'Charge max', 'kg', 1, (x) => x.chargeMax, 'La charge la plus lourde vraiment soulevée, quel que soit le nombre de reps.'),
      spec('reps', 'Reps sur une série', 'reps', 0, (x) => x.repsMax), spec('volume', 'Poids soulevé par séance', 'kg', 0, (x) => x.volume),
      spec('distance', 'Distance', 'km', 2, (x) => x.distance, '', false, true), spec('duree', 'Durée', 'min', 1, (x) => (x.duree ? x.duree / 60 : null)),
    ].filter(Boolean));

    // Poids du corps sur la même période, pour comparer avec la progression
    const wb = h('section', 'card compare', null, root), toggle = h('label', 'toggle', null, wb), cb = h('input', null, null, toggle);
    cb.type = 'checkbox'; cb.checked = state.showWeight;
    h('span', null, 'Comparer avec mon poids sur la même période', toggle);
    cb.addEventListener('change', () => { const y = scrollY; state.showWeight = cb.checked; render(); scrollTo(0, y); });
    if (state.showWeight) {
      const wp = m.weights.filter((x) => x.t >= xDom[0] - DAY && x.t <= xDom[1] + DAY), box = h('div', null, null, wb);
      if (wp.length >= 2) {
        const r = withBest.filter((x) => x.t >= wp[0].t - DAY && x.t <= wp[wp.length - 1].t + DAY);
        draw(GT.trackChart, box, { points: wp.map((x) => ({ x: x.t, y: x.poids })), unit: 'kg', dec: 1, label: 'Poids', height: 240, xDomain: xDom, bands: eventBands(m), zones: m.phases.map((p) => ({ x0: GT.dayStart(p.debut), x1: p.fin ? GT.dayStart(p.fin) + DAY : Infinity, label: p.phase, color: `var(${phaseVar(p)})` })) });
        if (r.length >= 2) h('p', 'track-says', `Sur ces dates, ton poids fait ${GT.fmtSigned(wp[wp.length - 1].poids - wp[0].poids)} kg et ton 1RM estimé ${GT.fmtSigned(((r[r.length - 1].best - r[0].best) / r[0].best) * 100, 0)} %.`, wb);
      } else h('p', 'muted small', 'Pas assez de pesées sur cette période pour comparer.', box);
    }
    if (prs.length) {
      const l = h('div', 'track-list', null, fold(root, `Records sur cet exercice (${prs.length})`));
      [...prs].reverse().forEach((p) => lineRow(l, { color, title: `${kg(p.set.charge)} × ${p.set.reps}`, sub: GT.fmtDate(p.t), value: `${fmt(p.value, 1)} kg`, note: `${GT.fmtSigned(p.value - p.prev)} kg`, cls: 'good' }));
    }
    if (m.prs.length) { h('h2', 'section-title', 'Derniers records', root); rowList(root, [...m.prs].reverse().slice(0, 5).map(prRow)); }

    const all = h('button', 'ghost wide', `Voir tes ${exos.length} exercices`, root); all.type = 'button'; all.addEventListener('click', openExoPicker);
  }

  /** Choix d'un exercice : recherche, groupes musculaires, puis les plus récents. */
  function openExoPicker() {
    const now = GT.nowNaive(), plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), exos = [...state.model.exos.values()].sort((a, b) => b.seances - a.seances), groups = [...new Set(exos.map((x) => x.groupe))].sort((a, b) => a.localeCompare(b, 'fr'));
    openSheet('Choisir un exercice', (box) => {
      const w = h('label', 'search', null, box); icon('search', w); const q = h('input', null, null, w); q.type = 'search'; q.placeholder = `Chercher parmi ${exos.length} exercices`; q.setAttribute('aria-label', 'Chercher un exercice'); q.autocomplete = 'off';
      const bar = h('div', null, null, box), out = h('div', null, null, box);
      const row = (x) => ({ color: groupColor(x.groupe), title: x.name, sub: `${plural(x.seances, 'séance', 'séances')}, ${daysAgo(x.last, now)}`, value: x.best !== null ? `${fmt(x.best, 1)} kg` : '', note: x.best !== null ? '1RM estimé' : '', on: () => { state.exo = x.name; closeSheet(); if (state.tab === 'exercices') { render(); scrollTo(0, 0); } else go('exercices'); } });
      const list = () => {
        const words = plain(q.value.trim()).split(/\s+/).filter(Boolean), found = exos.filter((x) => (!state.recGroup || x.groupe === state.recGroup) && words.every((v) => plain(`${x.name} ${x.groupe}`).includes(v)));
        bar.replaceChildren(); out.replaceChildren();
        chips(bar, [{ k: '', label: 'Tous' }, ...groups.map((g) => ({ k: g, label: g.split(' / ')[0], color: groupColor(g) }))], { value: state.recGroup, on: (k) => { state.recGroup = k === state.recGroup ? '' : k; list(); } }).classList.add('filter', 'scroll');
        if (!found.length) { h('p', 'empty', 'Aucun exercice à ce nom. Essaie un mot plus court, ou un muscle.', out); return; }
        if (!words.length && !state.recGroup) { h('h3', 'list-title', 'Faits récemment', out); rowList(out, [...exos].sort((a, b) => b.last - a.last).slice(0, 5).map(row)); h('h3', 'list-title', 'Les plus pratiqués', out); }
        rowList(out, found.map(row));
      };
      q.addEventListener('input', list); list();
    }, 'tall');
  }

  /* ---------- Vue : Niveau GOAT ---------- */
  function viewGoat(root) {
    const g = state.model.goat, SRC = { seances: 1, tonnes: 2, records: 4, pesees: 3 };
    scene(root, { title: g.level.name, goal: g.level.tag, sub: g.next ? `${fmt(g.xp)} XP, encore ${fmt(g.next.xp - g.xp)} avant ${g.next.name}` : `${fmt(g.xp)} XP, le sommet du classement`, fn: GT.sceneLevels,
      opts: { levels: GT.LEVELS, index: g.index, progress: g.next ? g.progress : 0, height: innerWidth >= 800 ? 520 : 440, label: `Niveau ${g.index + 1} sur ${GT.LEVELS.length} : ${g.level.name}` } });
    const lc = card(root, { title: 'D’où viennent tes XP', expand: false });
    draw(GT.segbar, h('div', null, null, lc), { data: GT.XP_RULES.map((r) => ({ label: `${r.label} (${r.per.replace(' (échauffement compris)', '')})`, value: g.parts[r.key], color: `var(--series-${SRC[r.key]})`, dark: SRC[r.key] === 4, display: `${fmt(g.parts[r.key])} XP` })) });

    const done = g.badges.filter((b) => b.done), todo = g.badges.filter((b) => !b.done).sort((a, b) => b.value / b.goal - a.value / a.goal);
    if (todo.length) {
      h('h2', 'section-title', 'Prochains badges', root);
      const l = h('div', 'track-list alone', null, root);
      todo.slice(0, 4).concat(state.allBadges ? todo.slice(4) : []).forEach((b) => {
        const r = h('div', 'next-badge', null, l);
        GT.patch(r, b);
        const c = h('div', null, null, r), hd = h('div', 'next-head', null, c);
        h('strong', null, b.name, hd); h('span', null, b.progressText || `${fmt(Math.min(b.value, b.goal))} sur ${fmt(b.goal)}${b.fmt ? ' ' + b.fmt : ''}`, hd);
        h('span', 'muted', b.desc, c); meter(c, b.value / b.goal, b.name);
      });
      if (todo.length > 4 && !state.allBadges) { const b = h('button', 'list-more', `Voir les ${todo.length} badges à gagner`, l); b.type = 'button'; b.addEventListener('click', () => { const y = scrollY; state.allBadges = true; render(); scrollTo(0, y); }); }
    }
    h('h2', 'section-title', `Badges débloqués (${done.length} sur ${g.badges.length})`, root);
    const grid = h('div', 'badges', null, root);
    done.forEach((b) => { const el = h('div', 'badge done', null, grid); GT.patch(el, b); h('strong', null, b.name, el); h('span', 'muted', b.desc, el); });
  }

  /* ---------- Vue : Sommeil ---------- */
  const hmDur = (min) => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')}`;
  const clock = (min) => { const v = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, '0')} h ${String(v % 60).padStart(2, '0')}`; };
  const medianOf = (arr) => { const v = [...arr].sort((a, b) => a - b), k = Math.floor(v.length / 2); return v.length % 2 ? v[k] : (v[k - 1] + v[k]) / 2; };

  function viewSommeil(root) {
    const m = state.model, now = GT.nowNaive(), GOAL = GT.SLEEP_GOAL;
    const all = m.sleep;
    if (!all.length) {
      scene(root, { band: true });
      const c = card(root, { title: 'Pas encore de nuit enregistrée', expand: false });
      h('p', null, 'Une fois par semaine, recopie tes 7 dernières nuits depuis l’écran Sommeil de Samsung Health : heure de coucher, heure de lever et score. Ça prend environ une minute.', c);
      const b = h('button', 'primary', 'Saisir ma semaine de sommeil', c); b.type = 'button';
      b.addEventListener('click', () => openAdd('sommeil'));
      return;
    }
    // Les 7 dernières nuits, un sommet par nuit ; la pointe touche la ligne quand l'objectif est tenu
    const today = GT.dayStart(now), week = Array.from({ length: 7 }, (_, i) => today - (6 - i) * DAY), n7 = week.map((d) => all.find((x) => x.jour === d) || null), got = n7.filter(Boolean), wd = (d) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'short' }).format(new Date(d)).replace('.', '');
    const vOf = (min) => Math.max(0.12, Math.min(1.08, (min - 240) / (600 - 240) * 1.2)), av7 = got.length ? avgOf(got.map((x) => x.duree)) : null, df = av7 === null ? 0 : Math.round(av7 - GOAL), miss = 7 - got.length;
    scene(root, { title: av7 === null ? 'À compléter' : hmDur(av7), goal: av7 === null ? 'Aucune nuit sur les 7 derniers jours. Touche un jour pour la saisir.' : `par nuit cette semaine, ${Math.abs(df) < 5 ? 'pile dans ton objectif' : `${Math.abs(df) < 60 ? Math.abs(df) + ' min' : hmDur(Math.abs(df))} ${df < 0 ? 'sous' : 'au-dessus de'} ton objectif`}.`, sub: miss && av7 !== null ? `${plural(miss, 'nuit manquante', 'nuits manquantes')} : touche le jour pour la saisir` : '', fn: GT.sceneRange,
      opts: { height: innerWidth >= 800 ? 330 : 262, top: 70, stars: true, moon: av7 === null ? 0.05 : Math.min(1, av7 / GOAL), line: { v: vOf(GOAL), label: '7 h 30' }, label: 'Tes 7 dernières nuits',
        items: week.map((d, i) => ({ label: wd(d), v: n7[i] ? vOf(n7[i].duree) : null, value: n7[i] ? hmDur(n7[i].duree).replace(/ h /, 'h') : '', snow: !!n7[i] && n7[i].duree >= GOAL, aria: n7[i] ? `Nuit du ${GT.fmtDate(d - DAY, 'day')} au ${GT.fmtDate(d, 'day')}, ${hmDur(n7[i].duree)}. Modifier` : `Saisir la nuit du ${GT.fmtDate(d - DAY, 'day')} au ${GT.fmtDate(d, 'day')}`, on: () => openAdd('sommeil', { day: d }) })) } });
    const filters = h('div', 'filters', null, root);
    const SR = [['1m', '1 mois', 1], ['3m', '3 mois', 3], ['6m', '6 mois', 6], ['tout', 'Tout', null]];
    state.sleepRange = state.sleepRange || '1m';
    segmented(filters, SR, state.sleepRange, (k) => { state.sleepRange = k; render(); }, 'Période');
    const r = SR.find((x) => x[0] === state.sleepRange);
    const from = r[2] ? GT.addMonths(now, -r[2]) : -Infinity;
    const N = all.filter((x) => x.jour >= from);
    if (!N.length) { h('p', 'empty card', 'Aucune nuit sur cette période.', root); return; }

    const span = (N[N.length - 1].jour - N[0].jour) / DAY, mode = N.length <= 45 ? 'nuit' : span <= 200 ? 'semaine' : 'mois';
    const p0 = r[2] ? GT.addMonths(now, -2 * r[2]) : null, prev = r[2] ? all.filter((x) => x.jour >= p0 && x.jour < from) : [];
    panel(root, 'sleepMetric', sleepSpecs(N, { mode, when: r[2] ? `sur ${r[1]}` : `depuis le ${GT.fmtDate(N[0].jour)}`, prev, vs: r[2] === 1 ? 'le mois d’avant' : 'avant' }));

    // Phases de sommeil (montre)
    const ph = N.filter((x) => x.leger !== null && x.leger !== undefined && x.rem !== null && x.rem !== undefined);
    if (ph.length) {
      const av = (k) => Math.round(avgOf(ph.map((x) => x[k] || 0)));
      const data = [['Profond', 'profond', 7], ['Léger', 'leger', 1], ['Paradoxal (rêves)', 'rem', 5], ['Éveil', 'eveil', 4]].map(([label, k, s]) => ({ label, value: av(k), color: `var(--series-${s})`, dark: s >= 4 && s < 7, display: hmDur(av(k)) }));
      const pc = card(root, { title: 'Une nuit moyenne', sub: `phases mesurées par la montre sur ${plural(ph.length, 'nuit', 'nuits')}`, expand: false });
      draw(GT.segbar, pc, { data });
    }

    // Sommeil et séances : la séance du jour comparée selon la nuit d'avant
    const byDay = new Map(all.map((x) => [x.jour, x]));
    const pairs = m.sessions.map((s) => ({ s, n: byDay.get(GT.dayStart(s.start)) })).filter((p) => p.n && p.n.fin <= p.s.start);
    const lc = fold(root, 'Sommeil et séances : le lien');
    h('p', 'muted', 'La séance du jour selon la nuit d’avant, sur tout l’historique.', lc);
    const groups = [['Nuit ≥ 7 h 30', pairs.filter((p) => p.n.duree >= GOAL)], ['Nuit < 7 h 30', pairs.filter((p) => p.n.duree < GOAL)]];
    if (groups.every(([, arr]) => arr.length >= 2)) {
      const prBy = {};
      m.prs.forEach((p) => (prBy[p.sid] = (prBy[p.sid] || 0) + 1));
      const fcAvg = (arr) => { const v = arr.filter((p) => p.s.fc); return v.length ? fmt(v.reduce((a, p) => a + p.s.fc, 0) / v.length) + ' bpm' : '–'; };
      GT.table(lc, [{ label: 'Après une…', get: 0 }, { label: 'Séances', num: true, get: (g2) => g2[1].length }, { label: 'Records / séance', num: true, get: (g2) => fmt(g2[1].reduce((a, p) => a + (prBy[p.s.id] || 0), 0) / g2[1].length, 1) }, { label: 'Volume moyen', num: true, get: (g2) => kgOrT(g2[1].reduce((a, p) => a + p.s.volume, 0) / g2[1].length) }, { label: 'FC moyenne', num: true, get: (g2) => fcAvg(g2[1]) }], groups);
      h('p', 'tiny muted', 'À lire avec prudence tant qu’il y a peu de séances : la forme dépend aussi du programme, de l’alimentation et du stress.', lc);
    } else {
      h('p', 'muted', `Pas encore assez de données : il faut au moins 2 séances après une bonne nuit et 2 après une nuit courte (actuellement ${groups[0][1].length} et ${groups[1][1].length}).`, lc);
    }
  }

  /* ---------- Vue : Rétrospective de l'année ---------- */
  const yearOf = (t) => new Date(t).getUTCFullYear();
  function yearStats(m, y) {
    const S = m.sessions.filter((s) => yearOf(s.start) === y);
    const ids = new Set(S.map((s) => s.id));
    const sets = S.flatMap((s) => s.sets);
    return {
      S, ids, sets,
      count: S.length,
      hours: S.reduce((a, s) => a + (s.duree || 0), 0) / 60,
      series: sets.length,
      reps: sets.reduce((a, x) => a + (x.reps || 0), 0),
      volume: S.reduce((a, s) => a + s.volume, 0),
      prs: m.prs.filter((p) => ids.has(p.sid)),
      streak: GT.streaks(S, Date.UTC(y, 11, 31)).best,
    };
  }

  function viewRetro(root) {
    const m = state.model;
    const years = [...new Set(m.sessions.map((s) => yearOf(s.start)))].sort();
    if (!years.length) { h('p', 'empty card', 'Pas encore de séance.', root); return; }
    if (!state.retroYear || !years.includes(state.retroYear)) state.retroYear = years[years.length - 1];
    const y = state.retroYear;
    const st = yearStats(m, y);
    const prev = years.includes(y - 1) ? yearStats(m, y - 1) : null;
    const S = st.S;
    const byM = Array.from({ length: 12 }, (_, i) => S.filter((s) => new Date(s.start).getUTCMonth() === i).length), topM = byM.indexOf(Math.max(...byM)), mon = (i, st2) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', month: st2 }).format(new Date(Date.UTC(y, i, 1)));
    scene(root, { title: String(y), goal: `${plural(S.length, 'séance', 'séances')}, ${fmt(st.volume / 1000)} tonnes soulevées et ${fmt(st.hours)} heures à la salle.`, sub: `Ton plus haut sommet : ${mon(topM, 'long')}, ${plural(byM[topM], 'séance', 'séances')}`, fn: GT.sceneRange,
      opts: { height: innerWidth >= 800 ? 340 : 270, top: 78, sun: true, goatOn: topM, label: `Séances par mois en ${y}`, items: byM.map((n, i) => ({ label: innerWidth >= 700 ? mon(i, 'short').replace('.', '') : mon(i, 'narrow'), v: n ? 0.1 + 0.9 * (n / byM[topM]) : null, value: n ? String(n) : '', snow: n >= byM[topM] * 0.8 })) } });
    if (years.length > 1) segmented(h('div', 'filters', null, root), years.map((v) => [v, String(v)]), y, (k) => { state.retroYear = k; render(); }, 'Année');
    const partial = y === yearOf(GT.nowNaive());
    const first = S[0].start;

    // 1. L'année : barres par mois, une couleur par type de séance
    const mName = (i) => GT.fmtDate(Date.UTC(y, i, 1), 'monthLong').split(' ')[0], last = partial ? new Date(GT.nowNaive()).getUTCMonth() : 11;
    const buckets = Array.from({ length: last + 1 }, (_, i) => ({ t: Date.UTC(y, i, 1), end: Date.UTC(y, i + 1, 1), label: `${mName(i)} ${y}`, short: GT.fmtDate(Date.UTC(y, i, 1), 'month').split(' ')[0].replace('.', '') }));
    const weeksY = Math.max(1, ((partial ? GT.nowNaive() : Date.UTC(y + 1, 0, 1)) - first) / (7 * DAY));
    chips(root, typeItems(S));
    const specs = trainingSpecs(S, buckets, { prs: st.prs, when: `depuis le ${GT.fmtDate(first, 'day')}`, rate: weeksY, prevLabel: y - 1, prev: prev && { seances: prev.count, volume: prev.volume, temps: prev.hours * 60, records: prev.prs.length, series: prev.series, reps: prev.reps } });
    specs[0].says = `Jusqu’à ${st.streak} semaines d’affilée avec au moins une séance.${prev && m.sessions[0].start > Date.UTC(y - 1, 0, 15) ? ` La comparaison avec ${y - 1} part du ${GT.fmtDate(m.sessions[0].start, 'day')}, ta toute première séance.` : ''}`;
    panel(root, 'retroMetric', specs);

    // 2. Tes habitudes : créneau, jour, muscles
    h('h2', 'section-title', 'Tes habitudes', root);
    const hours = Array(24).fill(0);
    S.forEach((s) => hours[new Date(s.start).getUTCHours()]++);
    const SLOTS = [['Le matin', 5, 11, 4], ['Le midi', 11, 14, 2], ['L’après-midi', 14, 18, 1], ['Le soir', 18, 24, 7]];
    const slotN = SLOTS.map(([l, a, b, c]) => ({ l, a, b, color: `var(--series-${c})`, n: hours.slice(a, b).reduce((x, v) => x + v, 0) })), fav = slotN.reduce((a, b) => (b.n > a.n ? b : a));
    const startMin = medianOf(S.map((s) => { const d = new Date(s.start); return d.getUTCHours() * 60 + d.getUTCMinutes(); })), durs = S.filter((s) => s.duree !== null);
    const names = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'], dayS = names.map((_, i) => S.filter((s) => (new Date(s.start).getUTCDay() + 6) % 7 === i));
    const maxD = Math.max(...dayS.map((a) => a.length)), favDays = names.filter((_, i) => dayS[i].length === maxD), cap = (s) => s[0].toUpperCase() + s.slice(1);
    const AX = [['Dos', ['Dos'], 2], ['Torse', ['Pectoraux'], 1], ['Tronc', ['Abdos / gainage'], 6], ['Épaules', ['Épaules'], 4], ['Bras', ['Biceps', 'Triceps', 'Avant-bras / prise'], 7], ['Jambes', ['Jambes'], 3]];
    const work = st.sets.filter((x) => x.type !== 'échauffement'), axes = AX.map(([label, gs, c]) => ({ label, color: `var(--series-${c})`, value: work.filter((x) => gs.includes(x.groupe)).length }));
    const totalW = axes.reduce((a, x) => a + x.value, 0) || 1, ranked = [...axes].sort((a, b) => b.value - a.value);
    axes.forEach((a) => { a.top = ranked.indexOf(a) < 3; a.display = `${fmt(a.value)} séries (${fmt((a.value / totalW) * 100)} %)`; });
    panel(root, 'retroHabit', [
      { k: 'heure', tab: 'Heure', name: 'Ton créneau favori', fn: GT.clock, opts: { hours, colorOf: (x) => (slotN.find((q) => x >= q.a && x < q.b) || slotN[3]).color, arc: [fav.a, fav.b], avg: startMin / 60, center: [fav.l, `${fmt((fav.n / S.length) * 100)} % de tes séances`] }, legend: slotN.filter((x) => x.n).map((x) => ({ color: x.color, label: x.l, value: fmt(x.n) })),
        says: `La moitié de tes séances commence avant ${hmDur(startMin)} (aiguille dorée).${durs.length ? ` Durée médiane : ${minToH(medianOf(durs.map((s) => s.duree)))}.` : ''}`, table: () => ({ cols: [{ label: 'Créneau', get: 'l' }, { label: 'Séances', num: true, get: 'n' }], rows: slotN }) },
      { k: 'jour', tab: 'Jour', name: 'Ton jour préféré', fn: GT.barTrack, table: () => ({ cols: [{ label: 'Jour', get: (x) => cap(x) }, { label: 'Séances', num: true, get: (x) => dayS[names.indexOf(x)].length }], rows: names }), legend: typeItems(S).map(({ value, ...x }) => x),
        opts: { data: names.map((n, i) => ({ name: `le ${n}`, short: cap(n.slice(0, 3)), parts: CAT_ORDER.map((c) => ({ v: dayS[i].filter((s) => s.categorie === c).length, color: typeColor(c) })), value: plural(dayS[i].length, 'séance', 'séances'), more: typeItems(dayS[i]).map((x) => `${x.label} ${x.value}`).join(', ') })), rest: { value: cap(favDays.join(' et ')), date: `${plural(maxD, 'séance', 'séances')}${favDays.length > 1 ? ' chacun' : ''}`, more: '' } } },
      { k: 'muscle', tab: 'Muscles', name: 'Ils ont porté la charge', fn: GT.radar, opts: { axes, color: 'var(--text-2)' }, legend: ranked.map((a) => ({ color: a.color, label: a.label, value: fmt(a.value) })), says: `En séries de travail. Zone la moins travaillée : ${ranked[5].label.toLowerCase()}, ${fmt((ranked[5].value / totalW) * 100)} % des séries.`,
        table: () => ({ cols: [{ label: 'Zone', get: 'label' }, { label: 'Séries', num: true, get: 'value' }], rows: ranked }) },
    ], { tabs: true, label: 'Habitude' });

    // 3. Les temps forts : exercices, progressions, séances
    h('h2', 'section-title', 'Tes temps forts', root);
    const perEx = {}; st.sets.forEach((x) => (perEx[x.exercice] = (perEx[x.exercice] || 0) + 1));
    const exoGo = (n) => () => { state.exo = n; go('exercices'); scrollTo(0, 0); }, exoCol = (n) => groupColor((m.exos.get(n) || {}).groupe), kg = (v) => fmt(v, v % 1 ? 1 : 0);
    const prog = [];
    m.exos.forEach((e) => {
      const hy = e.history.filter((x) => yearOf(x.t) === y && x.chargeMax !== null && x.chargeMax > 0);
      if (hy.length < 2) return;
      const a = hy[0].chargeMax, b = Math.max(...hy.map((x) => x.chargeMax));
      if (b > a) prog.push({ name: e.name, from: a, to: b, d: b - a });
    });
    prog.sort((a, b) => b.d - a.d);
    const prBy = {}; st.prs.forEach((p) => (prBy[p.sid] = (prBy[p.sid] || 0) + 1));
    const mostPr = Object.entries(prBy).sort((a, b) => b[1] - a[1])[0], longest = durs.length ? durs.reduce((a, b) => (b.duree > a.duree ? b : a)) : null, heaviest = S.reduce((a, b) => (b.volume > a.volume ? b : a));
    const mo = (s, title, value) => s && sessionRow(s, { title, sub: `${s.titre}, ${GT.fmtDate(s.start, 'day')}`, value, note: '' });
    const L = (rows) => (c) => { const l = h('div', 'track-list', null, c); rows.filter(Boolean).forEach((r) => lineRow(l, r)); };
    panel(root, 'retroBest', [
      { k: 'prog', tab: 'Progressions', name: 'Plus grosses progressions de charge', render: L(prog.slice(0, 5).map((p) => ({ color: exoCol(p.name), title: p.name, sub: `de ${kg(p.from)} à ${kg(p.to)} kg`, value: `${GT.fmtSigned(p.d, p.d % 1 ? 1 : 0)} kg`, on: exoGo(p.name) }))) },
      { k: 'exos', tab: 'Exercices', name: 'Tes exercices phares', render: L(Object.entries(perEx).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, v]) => ({ color: exoCol(n), title: n, value: plural(v, 'série', 'séries'), on: exoGo(n) }))) },
      { k: 'seances', tab: 'Séances', name: 'Séances marquantes', render: L([mostPr && mo(m.byId.get(+mostPr[0]), 'Le plus de records', plural(mostPr[1], 'record', 'records')), longest && mo(longest, 'La plus longue', minToH(longest.duree)), mo(heaviest, 'La plus lourde', kgOrT(heaviest.volume))]) },
    ], { tabs: true, label: 'Temps fort' });
    retroSleep(root, m, y);
    eventsFold(root, m.events.filter((e) => yearOf(e.debut) === y || yearOf(e.fin) === y), `Ce qui a marqué ${y}`);
  }

  /* ---------- Données : base modifiable, sauvegarde ---------- */
  const fileStamp = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const backupState = () => {
    const meta = state.meta || {};
    const pending = !meta.backupAt || (meta.changedAt && meta.changedAt > meta.backupAt);
    const age = meta.backupAt ? Math.floor((Date.now() - meta.backupAt) / DAY) : null;
    return { pending, age, at: meta.backupAt || null };
  };
  /** Enregistre la base modifiée, recalcule tout et réaffiche. */
  async function commit() {
    state.meta = { ...(state.meta || {}), changedAt: Date.now() };
    state.undo = state.snap || null; state.snap = copy(state.base);
    state.model = GT.build(state.base);
    const ok = await GT.save(state.base, state.meta);
    render();
    return ok;
  }
  async function makeBackup(share) {
    const blob = await GT.exportWorkbook(state.base);
    const name = 'GOATrack_base.xlsx';
    const file = new File([blob], name, { type: blob.type });
    if (share && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Sauvegarde GOATrack' });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    state.meta = { ...(state.meta || {}), backupAt: Date.now() };
    await GT.save(state.base, state.meta);
  }


  /** Rétrospective : les nuits de l'année (seulement celles qui sont mesurées ou saisies). */
  function retroSleep(root, m, y) {
    const N = m.sleep.filter((x) => yearOf(x.jour) === y), P = m.sleep.filter((x) => yearOf(x.jour) === y - 1);
    if (N.length < 7) return;
    h('h2', 'section-title', 'Tes nuits', root);
    // Comparaison seulement si l'année d'avant est assez complète
    const specs = sleepSpecs(N, { mode: 'mois', when: `en ${y}`, prev: P.length >= 150 ? P : [], vs: y - 1 }), total = N.reduce((a, x) => a + x.duree, 0);
    specs[0].says += ` Au total, ${fmt(total / 1440, 0)} jours passés au lit. Les nuits sans montre ne comptent pas.`;
    panel(root, 'retroSleep', specs);
    const pick = (arr, k, max = true) => arr.reduce((a, b) => ((max ? b[k] > a[k] : b[k] < a[k]) ? b : a));
    // Nuit la plus courte : sans celles où la montre a perdu le suivi (trou de plus de 90 min)
    const whole = N.filter((x) => (x.fin - x.debut) / 60000 - x.duree <= 90), sc = N.filter((x) => x.score !== null && x.score !== undefined), en = N.filter((x) => x.energie);
    const night = (title, value, x) => ({ color: sleepColor(x.duree), title, sub: `${GT.fmtDate(x.jour - DAY, 'day')} au ${GT.fmtDate(x.jour, 'day')}, ${clock(x.coucherMin)} à ${clock(x.leverMin)}`, value });
    const long = pick(N, 'duree'), short = pick(whole.length ? whole : N, 'duree', false), rows = [night('La plus longue nuit', hmDur(long.duree), long), night('La plus courte', hmDur(short.duree), short)];
    if (sc.length) { const s = pick(sc, 'score'); rows.push(night('Le meilleur score', `${fmt(s.score)} / 100`, s)); }
    if (en.length) { const s = pick(en, 'energie'); rows.push(night('Le plus d’énergie', `${fmt(s.energie)} / 100`, s)); }
    rowList(root, rows);
  }

  /* ---------- Vue : Données ---------- */
  function viewDonnees(root) {
    const m = state.model, meta = state.meta || {};
    if (!m) { viewWelcome(root); return; }

    scene(root, { band: true });
    // 1. Tout ce qui s'ajoute, avec la fraîcheur de chaque donnée
    const now = GT.nowNaive(), lastOf = (a) => (a.length ? a[a.length - 1] : null), ago = (x) => (x === null ? 'rien pour l’instant' : daysAgo(x, now)), B = state.base;
    const lw = lastOf(m.weights), ls = lastOf(m.sleep), lt = lastOf(m.sessions), lm = lastOf(m.mesures), le = lastOf(m.events.filter((e) => e.debut <= now)), lp = m.phase;
    const D = { poids: lw && [`${fmt(lw.poids, 1)} kg`, ago(lw.t)], sommeil: ls && [hmDur(ls.duree), ago(ls.jour)], seance: lt && [lt.titre || 'Séance', ago(lt.start)], mesure: lm && [lm.taille ? `${fmt(lm.taille, 1)} cm de taille` : 'Mensurations', ago(lm.t)], event: le && [le.titre, ago(le.debut)], phase: lp && lp.cible !== null && [`${fmt(lp.cible, 1)} kg`, lp.phase] };
    h('h2', 'section-title', 'Ajouter', root);
    const grid = h('div', 'add-grid', null, root);
    KINDS.forEach(([k, l, ic]) => {
      const b = h('button', null, null, grid), d = D[k]; b.type = 'button'; b.addEventListener('click', () => openAdd(k));
      icon(ic, b); const s = h('span', null, null, b); h('strong', null, l, s); h('span', null, d ? d[0] : 'Rien encore', s); if (d) h('small', null, d[1], s);
    });
    h('h2', 'section-title', 'Importer', root);
    const ic = h('section', 'card', null, root); exportsZone(ic);

    // 2. Sauvegarde
    const bs = backupState();
    h('h2', 'section-title', 'Sauvegarder', root);
    const sc = h('section', 'card', null, root); sc.id = 'sauvegarde';
    const st = h('p', 'backup-status ' + (bs.pending ? (bs.age === null || bs.age >= 7 ? 'warn' : 'todo') : 'ok'), null, sc);
    st.textContent = bs.at
      ? `${bs.pending ? 'Des modifications restent à sauvegarder.' : 'Tout est sauvegardé.'} Dernière copie le ${new Date(bs.at).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.`
      : 'Aucune sauvegarde pour l’instant.';
    const row = h('div', 'btn-row', null, sc);
    const canShare = !!(navigator.canShare && window.File && navigator.canShare({ files: [new File([''], 'x.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })] }));
    const msg = h('p', 'import-msg', null, sc);
    msg.setAttribute('role', 'status');
    const run = async (share) => {
      msg.className = 'import-msg'; msg.textContent = 'Préparation du fichier…';
      try { await makeBackup(share); render(); toast('Sauvegarde prête', { note: 'GOATrack_base.xlsx' }); }
      catch (err) { if (err && err.name === 'AbortError') { msg.textContent = 'Partage annulé.'; return; } msg.textContent = err.message || 'La sauvegarde a échoué. Réessaie.'; msg.classList.add('err'); }
    };
    if (canShare) { const b1 = h('button', 'primary', 'Envoyer vers Drive…', row); b1.type = 'button'; b1.addEventListener('click', () => run(true)); }
    const b2 = h('button', canShare ? 'ghost' : 'primary', 'Télécharger le fichier', row); b2.type = 'button'; b2.addEventListener('click', () => run(false));
    const rd = h('details', 'help', null, sc);
    h('summary', null, 'Restaurer une sauvegarde', rd);
    h('p', 'muted small', 'Remplace toutes les données de cet appareil par celles du fichier : ta copie Drive, ou le fichier modifié sur PC.', rd);
    importZone(rd, true);
    h('p', 'muted small', `La sauvegarde s’appelle toujours GOATrack_base.xlsx.${canShare ? ' « Envoyer vers Drive » ouvre le menu de partage.' : ''} Ne garde que la plus récente.`, rd);

    const todo = toClassify();
    if (todo.length) rowList(root, [{ color: 'var(--sign-bar)', title: plural(todo.length, 'exercice à classer', 'exercices à classer'), sub: 'Choisis leur groupe musculaire', value: 'Classer', on: openClassify }]);

    // Le reste, replié
    const info = fold(root, 'Installation et confidentialité');
    if (!installed()) {
      const nc = h('div', 'info-block', null, info);
      h('h4', null, 'Installer l’app sur ce téléphone', nc);
      h('p', 'muted', 'En plein écran et hors connexion. Tes données déjà enregistrées ici sont conservées.', nc);
      const b = h('button', 'primary', 'Installer GOATrack', nc); b.type = 'button'; b.addEventListener('click', installApp);
    }
    const c = h('div', 'info-block', null, info); h('h4', null, 'Données sur cet appareil', c);
    const dl = h('dl', 'facts', null, c);
    const rowF = (k, v) => { h('dt', null, k, dl); h('dd', null, v, dl); };
    rowF('Pesées', m.weights.length ? `${fmt(state.base.weights.length)} (dernière le ${GT.fmtDate(m.weights[m.weights.length - 1].t)})` : '0');
    rowF('Séances', m.sessions.length ? `${fmt(m.sessions.length)} (dernière le ${GT.fmtDate(m.sessions[m.sessions.length - 1].start)})` : '0');
    rowF('Séries', fmt(m.goat.series));
    rowF('Mensurations', m.mesures.length ? `${fmt(m.mesures.length)} (dernière le ${GT.fmtDate(m.mesures[m.mesures.length - 1].t)})` : 'aucune');
    rowF('Dernière modification', meta.changedAt ? new Date(meta.changedAt).toLocaleString('fr-FR') : '–');
    rowF('Stockage protégé', meta.persisted ? 'oui : le navigateur ne l’effacera pas tout seul' : 'non garanti : installe l’app sur l’écran d’accueil et sauvegarde régulièrement');
    const clear = h('button', 'danger', 'Effacer les données de cet appareil', c);
    clear.type = 'button';
    clear.addEventListener('click', () => askFirst('Effacer toutes les données ?', 'Tout ce que GOATrack garde sur cet appareil sera supprimé. Seule ta sauvegarde Excel permettra de le retrouver.', 'Tout effacer', async () => {
      await GT.clear(); state.model = null; state.base = null; state.meta = null; state.snap = state.undo = null; go('accueil');
    }));
    const pc = h('div', 'info-block', null, info); h('h4', null, 'Confidentialité', pc);
    h('p', null, 'Tes données restent sur cet appareil, dans la base du navigateur. Rien n’est envoyé sur internet : l’app en ligne ne fournit que le code. La sauvegarde Excel va uniquement là où tu l’envoies.', pc);
  }

  const toClassify = () => Object.keys(state.base.groups).filter((e) => state.base.groups[e] === 'À classer').sort();
  function openClassify() {
    openSheet('Classer les exercices', (box) => {
      const todo = toClassify();
      h('p', 'sheet-text', todo.length ? 'Le groupe musculaire sert aux couleurs et aux séries par muscle.' : 'Tous tes exercices ont un groupe.', box);
      todo.forEach((e) => {
        const r = h('div', 'classify', null, box); h('strong', null, e, r);
        chips(r, GT.GROUPS.filter((g) => g !== 'À classer').map((g) => ({ k: g, label: g.split(' / ')[0], color: groupColor(g) })), { on: async (g) => { state.base.groups[e] = g; await commit(); if (toClassify().length) openClassify(); else closeSheet(); toast(`${e} : ${g}`, { undo: true }); } }).classList.add('filter');
      });
    });
  }

  /** Enregistre si besoin, puis affiche le compte rendu de l'import. */
  async function finish(lines, changed) {
    if (changed) await commit();
    // La page vient d'être redessinée : le compte rendu va dans le volet s'il est ouvert, sinon dans la page
    const box = (sheet().open ? sheet() : $main()).querySelector('.import-result');
    if (!box) return;
    box.replaceChildren();
    lines.forEach((l) => {
      const d = h('div', 'import-line ' + (l.ok ? (l.warn ? 'warn' : 'ok') : 'err'), null, box);
      h('strong', null, l.text, d);
      if (l.items && l.items.length) { const u = h('ul', null, null, d); l.items.slice(0, 12).forEach((x) => h('li', null, x, u)); if (l.items.length > 12) h('li', 'muted', `… et ${l.items.length - 12} autres`, u); }
    });
    if (!changed && lines.every((l) => l.ok)) h('p', 'muted small', 'Rien de nouveau : tout était déjà là.', box);
    if (toClassify().length) { const b = h('button', 'primary', 'Classer les nouveaux exercices', box); b.type = 'button'; b.addEventListener('click', openClassify); }
    if (changed) toast('Import terminé', { undo: true });
    box.scrollIntoView({ block: 'nearest' });
  }

  /** Texte copié depuis Hevy : lecture en direct, durée et FC à compléter, puis ajout. */
  function hevyText(parent) {
    const f = h('form', 'paste', null, parent);
    const lab = h('label', null, 'Colle le texte de tes séances Hevy', f); lab.htmlFor = 'hevy-text';
    h('p', 'muted small', 'Dans Hevy, ouvre la séance, puis « Partager » et « Copier le texte ». Tu peux en coller plusieurs à la suite.', f);
    const ta = h('textarea', null, null, f);
    ta.id = 'hevy-text'; ta.rows = 4; ta.spellcheck = false; ta.placeholder = 'Dos / Biceps\nLe mardi 15 déc. 2026 à 17:38\n…';
    const prev = h('div', 'paste-prev', null, f); prev.setAttribute('aria-live', 'polite');
    const row = h('div', 'btn-row', null, f);
    if (navigator.clipboard && navigator.clipboard.readText) {
      const b = h('button', 'primary paste-btn', 'Coller le texte', row); b.type = 'button';
      b.addEventListener('click', async () => {
        try { const s = await navigator.clipboard.readText(); ta.value = ta.value.trim() ? ta.value.trimEnd() + '\n\n' + s : s; read(); }
        catch (e) { ta.focus(); prev.replaceChildren(); h('p', 'muted small', 'Le navigateur bloque ce bouton : appuie longuement dans le cadre, puis « Coller ».', prev); }
      });
    }
    const add = h('button', 'primary', 'Ajouter', row); add.type = 'submit'; add.hidden = true;
    let fresh = [];
    const read = () => {
      const had = new Map(fresh.map((x) => [x.s.start, [x.dur.value, x.fc.value]]));
      prev.replaceChildren(); fresh = []; add.hidden = true; const pb = row.querySelector('.paste-btn'); if (pb) { pb.className = `${ta.value.trim() ? 'ghost' : 'primary'} paste-btn`; pb.textContent = ta.value.trim() ? 'Coller à la suite' : 'Coller le texte'; }
      if (!ta.value.trim()) return;
      const { sessions, unread } = GT.parseHevyText(ta.value), seen = new Set();
      if (!sessions.length) h('p', 'bad small', 'Aucune séance reconnue. Copie le texte en entier, avec le titre et la date.', prev);
      sessions.forEach((s) => {
        if (seen.has(s.start)) return; seen.add(s.start);
        const known = GT.knownSession(state.base, s.start), c = h('div', 'paste-item', null, prev);
        h('strong', null, s.titre, c);
        h('span', 'muted small', `${GT.fmtDate(s.start)} à ${GT.fmtDate(s.start, 'time')}, ${plural(new Set(s.sets.map((x) => x.exercice)).size, 'exercice', 'exercices')}, ${plural(s.sets.length, 'série', 'séries')}`, c);
        if (known) { h('span', 'small good', 'Déjà dans l’app', c); return; }
        const g = h('div', 'paste-fields', null, c);
        const field = (l, min, max, v) => { const w = h('label', 'qfield', null, g); h('span', null, l, w); const i = h('input', null, null, w); i.type = 'number'; i.inputMode = 'numeric'; i.min = min; i.max = max; i.value = v || ''; return i; };
        const old = had.get(s.start) || [];
        fresh.push({ s, dur: field('Durée (min)', 1, 600, old[0]), fc: field('FC moyenne (bpm)', 40, 220, old[1]) });
      });
      if (unread.length) { const w = h('div', 'import-line warn', null, prev); h('strong', null, `${plural(unread.length, 'ligne non comprise', 'lignes non comprises')}, à vérifier dans Hevy`, w); const u = h('ul', null, null, w); unread.slice(0, 6).forEach((x) => h('li', null, x, u)); }
      if (fresh.length) { h('p', 'muted small', 'Durée et FC sont facultatives : Hevy ne les met pas dans le texte.', prev); add.hidden = false; add.textContent = `Ajouter ${plural(fresh.length, 'séance', 'séances')}`; }
    };
    ta.addEventListener('input', read);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!fresh.length) return;
      const list = fresh.map(({ s, dur, fc }) => ({ ...s, end: dur.value ? s.start + dur.value * 60000 : null, fc: fc.value ? +fc.value : null }));
      const res = GT.mergeHevySessions(state.base, list);
      if (!res.added.length) { prev.replaceChildren(); h('p', 'muted small', 'Rien de nouveau : tout était déjà là.', prev); return; }
      await saved(res.added.length > 1 ? `${res.added.length} séances ajoutées` : `${res.added[0].titre} ajoutée`);
      // Le moment de la séance : ses chiffres et ses records, tout de suite
      if (res.newExos.length) openClassify(); else if (res.added.length === 1) openSession(res.added[0].id);
    });
  }

  /* ---------- Installation sur le téléphone ---------- */
  let installEvt = null;
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
  window.addEventListener('appinstalled', () => { installEvt = null; closeSheet(); if (state.tab === 'donnees') render(); });
  async function installApp() {
    if (installEvt) { const e = installEvt; installEvt = null; e.prompt(); await e.userChoice; return; }
    // Le navigateur ne propose pas l'installation directe : on montre le chemin
    const dlg = document.getElementById('expand-dialog'), box = dlg.querySelector('.dialog-body');
    box.replaceChildren();
    h('h2', null, 'Installer GOATrack', box);
    const ios = /iPhone|iPad/.test(navigator.userAgent), sam = /SamsungBrowser/.test(navigator.userAgent), ol = h('ol', 'steps', null, box);
    (ios ? ['Ouvre cette page dans Safari.', 'Appuie sur le bouton Partager.', 'Choisis « Sur l’écran d’accueil », puis Ajouter.']
      : sam ? ['Appuie sur le menu ☰ en bas.', 'Choisis « Ajouter la page à », puis « Écran d’accueil ».']
        : ['Appuie sur le menu ⋮ du navigateur.', 'Choisis « Installer l’application » ou « Ajouter à l’écran d’accueil ».', 'Confirme : l’icône apparaît avec tes autres applications.']).forEach((x) => h('li', null, x, ol));
    h('p', 'muted small', 'Si ce choix n’apparaît pas, l’app est peut-être déjà installée : cherche GOATrack parmi tes applications.', box);
    dlg.showModal();
  }

  /** Import des exports Hevy (.csv), balance (.xls) et Samsung Health (.csv) : fusionne sans doublon. */
  const FILE_FOR = { seance: ['le fichier de Hevy', 'Tout ton historique, en .csv'], poids: ['le fichier de la balance', 'okok-…-weight.xls, sans doublon'], sommeil: ['les fichiers Samsung Health', 'Nuits, phases et scores'] };
  function exportsZone(parent, kind) {
    const zone = h('label', 'dropzone slim', null, parent);
    const input = h('input', null, null, zone);
    input.type = 'file';
    input.multiple = true;
    input.accept = '.csv,text/csv,.xls,application/vnd.ms-excel,text/comma-separated-values';
    icon('file', zone);
    const zt = h('span', null, null, zone);
    h('strong', null, kind ? `Importer ${FILE_FOR[kind][0]}` : 'Choisir des fichiers', zt);
    h('span', 'muted', kind ? FILE_FOR[kind][1] : 'Hevy, balance ou Samsung Health, plusieurs à la fois', zt);
    const help = h('details', 'help', null, parent);
    h('summary', null, kind && kind !== 'sommeil' ? 'Où trouver ce fichier ?' : 'Où trouver ces fichiers ?', help);
    const ul = h('ul', 'rules', null, help);
    if (!kind || kind === 'seance') h('li', null, 'Hevy : Profil → Réglages → Exporter et importer des données → Exporter les entraînements (.csv).', ul);
    if (!kind || kind === 'poids') h('li', null, 'Balance : le fichier okok-…-weight.xls exporté par l’app de la balance. Une image ne peut pas être lue : recopie la pesée à la main.', ul);
    if (!kind || kind === 'sommeil') h('li', null, 'Samsung Health (l’export est long) : Réglages → Télécharger les données personnelles, puis choisis ensemble les fichiers …shealth.sleep…, …sleep_stage… et …vitality_score… du dossier Download/Samsung Health.', ul);
    h('li', null, 'Tu peux choisir plusieurs fichiers à la fois : ce qui est déjà là n’est pas ajouté en double.', ul);
    const out = h('div', 'import-result', null, parent);
    out.setAttribute('role', 'status');
    const handle = async (files) => {
      if (!files || !files.length) return;
      out.replaceChildren();
      const lines = [];
      let changed = false;
      const samsung = [];
      for (const f of files) {
        try {
          const r = await GT.readAnyFile(f);
          if (r.kind === 'samsung') { samsung.push(r.data); continue; }
          if (r.kind === 'csv') {
            const res = GT.mergeHevyCsv(state.base, r.data);
            changed = changed || res.added.length > 0 || res.completed > 0;
            if (res.completed) lines.push({ ok: true, text: `Durée ajoutée à ${plural(res.completed, 'séance', 'séances')}` });
            lines.push({ ok: true, text: `Hevy : ${plural(res.added.length, 'nouvelle séance', 'nouvelles séances')}`, items: res.added.map((s) => `${GT.fmtDate(s.start)}, ${s.titre} (${plural(s.sets.length, 'série', 'séries')})`) });
            if (res.newExos.length) lines.push({ ok: true, warn: true, text: `${plural(res.newExos.length, 'nouvel exercice', 'nouveaux exercices')} à classer`, items: res.newExos });
          } else if (r.kind === 'xls') {
            const rows = Object.values(r.data.sheets)[0] || [];
            const res = GT.mergeBalance(state.base, rows);
            changed = changed || res.added.length + res.completed > 0;
            lines.push({ ok: true, text: `Balance : ${plural(res.added.length, 'nouvelle pesée', 'nouvelles pesées')}${res.completed ? `, ${plural(res.completed, 'saisie complétée', 'saisies complétées')}` : ''}`, items: res.added.map((w) => `${GT.fmtDate(w.t)} ${GT.fmtDate(w.t, 'time')}, ${fmt(w.poids, 1)} kg`) });
          } else {
            lines.push({ ok: false, text: `${f.name} : c’est un fichier GOATrack. Pour remplacer toutes les données, utilise « Restaurer une sauvegarde » dans l’onglet Données.` });
          }
        } catch (err) {
          lines.push({ ok: false, text: `${f.name} : ${err.message || 'fichier illisible'}` });
        }
      }
      if (samsung.length) {
        try {
          const res = GT.mergeSamsung(state.base, samsung);
          if (res.added || res.updated) changed = true;
          if (res.kinds.length) lines.push({ ok: true, text: `Samsung Health : ${plural(res.added, 'nouvelle nuit', 'nouvelles nuits')}`, items: res.updated ? [`phases ou scores renseignés sur ${plural(res.updated, 'nuit', 'nuits')}`] : [] });
          if (res.kinds.length && !res.kinds.includes('sleep') && !res.updated) lines.push({ ok: true, warn: true, text: 'Choisis aussi le fichier com.samsung.shealth.sleep : c’est lui qui contient les nuits.' });
          if (res.ignored.length) lines.push({ ok: true, warn: true, text: 'Fichiers Samsung non utilisés', items: res.ignored });
        } catch (err) { lines.push({ ok: false, text: `Samsung Health : ${err.message || 'fichier illisible'}` }); }
      }
      await finish(lines, changed);
    };
    input.addEventListener('change', () => handle([...input.files]));
    ['dragover', 'dragenter'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => zone.addEventListener(ev, () => zone.classList.remove('over')));
    zone.addEventListener('drop', (e) => { e.preventDefault(); handle([...e.dataTransfer.files]); });
  }

  /* ---------- Saisie rapide : mensurations, événements, objectifs ---------- */
  /* ---------- Saisie à la main ----------
     Le minimum est visible, le reste est dans « Toutes les mesures ». Rien n'est obligatoire dans le détail. */
  const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10), isoTime = (ms) => new Date(ms).toISOString().slice(11, 16);
  const dateMs = (s) => { const [y, mo, d] = s.split('-').map(Number); return Date.UTC(y, mo - 1, d); };
  const hmMin = (s) => { const [a, b] = s.split(':').map(Number); return a * 60 + b; };
  const numOf = (v) => (v === '' || v === null || v === undefined ? null : +String(v).replace(',', '.'));
  // auto : valeur calculée quand la case reste vide, à partir du poids, des % et de la taille
  const W_FIELDS = [
    ['En pourcentage', [['graissePct', 'Graisse (%)', 1, 70], ['msqPct', 'Muscle squel. (%)', 10, 80], ['musclePct', 'Muscle (%)', 10, 99], ['eauPct', 'Eau (%)', 10, 90], ['prot', 'Protéines (%)', 1, 50], ['obesite', 'Degré d’obésité (%)', -60, 200]]],
    ['En kilos', [['graisseKg', 'Graisse (kg)', 0, 200], ['maigre', 'Masse maigre (kg)', 10, 200], ['msqKg', 'Muscle squel. (kg)', 5, 150], ['muscleKg', 'Muscle (kg)', 10, 200], ['eauKg', 'Eau (kg)', 5, 150], ['os', 'Os (kg)', 0.5, 10]]],
    ['Autres', [['imc', 'IMC', 10, 80], ['visc', 'Graisse viscérale', 0, 60], ['metab', 'Métabolisme (kcal)', 500, 5000], ['ageMetab', 'Âge métabolique', 5, 120], ['taille', 'Taille (cm)', 100, 230], ['age', 'Âge', 5, 120]]],
  ];
  const r1 = (v) => Math.round(v * 10) / 10;
  const W_AUTO = {
    graisseKg: (w) => (w.graissePct !== null ? (w.poids * w.graissePct) / 100 : null), maigre: (w) => { const g = w.graisseKg !== null ? w.graisseKg : W_AUTO.graisseKg(w); return g !== null ? w.poids - g : null; },
    msqKg: (w) => (w.msqPct !== null ? (w.poids * w.msqPct) / 100 : null), muscleKg: (w) => (w.musclePct !== null ? (w.poids * w.musclePct) / 100 : null), eauKg: (w) => (w.eauPct !== null ? (w.poids * w.eauPct) / 100 : null),
    imc: (w) => { const t = w.taille !== null ? w.taille : W_AUTO.taille(); return t ? w.poids / (t / 100) ** 2 : null; },
    taille: () => { const l = [...state.base.weights].reverse().find((x) => x.taille); return l ? l.taille : null; },
  };
  const MES_F = [['taille', 'Tour de taille (cm)', 'taille'], ['epaules', 'Épaules (cm)', 'épaules'], ['poitrine', 'Poitrine (cm)', 'poitrine'], ['brasD', 'Bras droit (cm)', 'bras droit'], ['brasG', 'Bras gauche (cm)', 'bras gauche'], ['cuisse', 'Cuisse (cm)', 'cuisse']];

  /* Outils des formulaires */
  function formKit(form) {
    const field = (parent, label, name, type = 'number', attrs = {}) => {
      const l = h('label', 'qfield', null, parent); h('span', null, label, l);
      const special = type === 'textarea' || type === 'select', i = h(special ? type : 'input', null, null, l);
      if (!special) i.type = type;
      i.name = name;
      if (type === 'number') { i.step = 'any'; i.inputMode = 'decimal'; }
      Object.entries(attrs).forEach(([k, v]) => { if (k === 'options') v.forEach((o) => { const op = h('option', null, o, i); op.value = o; }); else if (v !== null && v !== undefined) i[k] = v; });
      return i;
    };
    // Détail replié : reste ouvert d'une saisie à l'autre, et s'ouvre si une case cachée est à corriger
    const full = (title) => {
      const d = h('details', 'entry-full', null, form); h('summary', null, title, d);
      d.open = !!state.entryFull[state.entryTab]; d.addEventListener('toggle', () => { state.entryFull[state.entryTab] = d.open; });
      form.addEventListener('invalid', (e) => { if (d.contains(e.target)) d.open = true; }, true);
      return d;
    };
    const group = (parent, title) => { if (title) h('h4', null, title, parent); return h('div', 'qgrid', null, parent); };
    const err = h('p', 'form-err'); err.setAttribute('role', 'alert');
    const actions = (label, onDelete, onCancel, warn) => {
      form.appendChild(err);
      const row = h('div', 'btn-row', null, form), b = h('button', 'primary', label, row); b.type = 'submit';
      if (onCancel) { const c = h('button', 'ghost', 'Annuler', row); c.type = 'button'; c.addEventListener('click', onCancel); }
      if (onDelete) { const d = h('button', 'ghost', 'Supprimer', row); d.type = 'button'; d.addEventListener('click', () => onDelete(warn)); }
    };
    const recent = (title, rows) => {
      if (!rows.length) return;
      const d = h('details', 'help recent', null, form); h('summary', null, title, d);
      const l = h('div', 'qlist', null, d);
      rows.forEach(({ text, edit, del }) => {
        const r = h('div', 'qrow', null, l); h('span', null, text, r);
        const b = h('button', 'ghost small', edit ? 'Modifier' : 'Supprimer', r); b.type = 'button';
        b.addEventListener('click', edit || (async () => { del(); await commit(); redoAdd(); toast('Ligne supprimée', { undo: true }); }));
      });
    };
    const fail = (m) => { err.textContent = m; };
    return { field, full, group, actions, recent, fail, val: (k) => { const e = form.elements[k]; return e ? e.value : ''; } };
  }
  /** Après un enregistrement : le volet se ferme (sauf saisie en série), un message confirme et permet d'annuler. */
  async function saved(text, { stay, note } = {}) {
    await commit();
    if (stay) redoAdd(); else closeSheet();
    if (navigator.vibrate) navigator.vibrate(12);
    toast(text, { undo: true, note });
  }

  /** Règle graduée à faire glisser, 0,1 kg par cran, calée sur la dernière pesée. Renvoie de quoi la recaler quand on tape. */
  function ruler(parent, input, ref) {
    const PX = 12, lo = Math.max(30, Math.round(ref) - 20), hi = Math.min(300, Math.round(ref) + 20), box = h('div', 'ruler', null, parent), sc = h('div', 'ruler-scroll', null, box), tr = h('div', 'ruler-track', null, sc);
    box.setAttribute('aria-hidden', 'true'); sc.tabIndex = -1; tr.style.width = `${(hi - lo) * 10 * PX}px`;
    for (let k = lo; k <= hi; k++) h('span', null, String(k), tr).style.left = `${(k - lo) * 10 * PX}px`;
    let user = false, idle = 0;
    const at = () => (Math.max(lo, Math.min(hi, numOf(input.value) || ref)) - lo) * 10 * PX, set = () => { user = false; sc.scrollLeft = at(); };
    ['pointerdown', 'wheel', 'touchstart'].forEach((e) => sc.addEventListener(e, () => { user = true; }, { passive: true }));
    // À la souris, on tire la règle comme avec le doigt
    let drag = null;
    sc.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; drag = { x: e.clientX, s: sc.scrollLeft }; sc.setPointerCapture(e.pointerId); });
    sc.addEventListener('pointermove', (e) => { if (drag) sc.scrollLeft = drag.s - (e.clientX - drag.x); });
    ['pointerup', 'pointercancel'].forEach((e) => sc.addEventListener(e, () => { drag = null; }));
    sc.addEventListener('scroll', () => {
      if (!user) return;
      input.value = fmt(lo + sc.scrollLeft / PX / 10, 1);
      const ev = new Event('input', { bubbles: true }); ev.fromRuler = true; input.dispatchEvent(ev);
      clearTimeout(idle); idle = setTimeout(() => { if (!drag) set(); }, 160);
    }, { passive: true });
    requestAnimationFrame(set);
    return set;
  }

  const entryForm = {
    poids(form, { B, now, today }) {
      const K = formKit(form), ed = state.editW ? B.weights.find((w) => w.t === state.editW) : null, fromScale = ed && ed.source !== 'saisie';
      const top = K.group(form), all = W_FIELDS.flatMap(([, f]) => f);
      const lastW = B.weights[B.weights.length - 1], ref = ed ? ed.poids : lastW ? lastW.poids : 70;
      const big = K.field(top, 'Poids en kg', 'poids', 'text', { required: true, inputMode: 'decimal', autocomplete: 'off', enterKeyHint: 'done', value: fmt(ref, 1) }); big.classList.add('main-input'); big.closest('.qfield').classList.add('wide', 'weigh');
      big.addEventListener('focus', () => big.select());
      const setRuler = ruler(big.closest('.qfield'), big, r1(ref));
      h('p', 'ruler-note', ed ? 'Glisse la règle, ou touche le chiffre pour l’écrire.' : lastW ? `Dernière pesée : ${fmt(lastW.poids, 1)} kg, ${daysAgo(lastW.t, now)}. Glisse la règle, ou touche le chiffre.` : 'Glisse la règle, ou touche le chiffre pour l’écrire.', big.closest('.qfield'));
      // Pesée de la balance : date et heure la relient à l'export, on n'y touche pas
      K.field(top, 'Date', 'date', 'date', { required: true, min: isoDay(GT.WEIGHT_START), max: isoDay(today), value: isoDay(ed ? ed.t : now), disabled: !!fromScale });
      K.field(top, 'Heure', 'heure', 'time', { required: true, value: isoTime(ed ? ed.t : now), disabled: !!fromScale });
      const d = K.full('Toutes les mesures de la balance');
      h('p', 'muted small', 'Remplis ce que tu veux. Les valeurs en gris sont calculées pour toi si tu laisses la case vide.', d);
      W_FIELDS.forEach(([title, f]) => { const g = K.group(d, title); f.forEach(([k, l, min, max]) => K.field(g, l, k, 'number', { min, max, value: ed && ed[k] !== null && ed[k] !== undefined ? ed[k] : '' })); });
      const read = () => { const w = { poids: numOf(K.val('poids')) }; all.forEach(([k]) => (w[k] = numOf(K.val(k)))); return w; };
      const auto = (w) => Object.fromEntries(Object.entries(W_AUTO).map(([k, f]) => { const v = w[k] === null && w.poids ? f(w) : null; return [k, v === null || !isFinite(v) ? null : r1(v)]; }));
      const refresh = () => { const a = auto(read()); Object.keys(W_AUTO).forEach((k) => (form.elements[k].placeholder = a[k] === null ? '' : fmt(a[k], 1))); };
      // Une source corrigée annule les valeurs qui en dépendent, sauf si tu les as tapées toi-même
      const DEP = { poids: ['graisseKg', 'maigre', 'msqKg', 'muscleKg', 'eauKg', 'imc'], graissePct: ['graisseKg', 'maigre'], graisseKg: ['maigre'], msqPct: ['msqKg'], musclePct: ['muscleKg'], eauPct: ['eauKg'], taille: ['imc'] };
      form.addEventListener('input', (e) => { const n = e.target.name; e.target.dataset.typed = '1'; (DEP[n] || []).forEach((k) => { const i = form.elements[k]; if (!i.dataset.typed) i.value = ''; }); refresh(); });
      refresh();
      const label = () => { const v = numOf(K.val('poids')), b = form.querySelector('button.primary'); if (b) b.textContent = v ? `Enregistrer ${fmt(v, 1)} kg` : 'Enregistrer'; };
      form.addEventListener('input', (e) => { if (e.target === big && !e.fromRuler) setRuler(); label(); });
      const done = () => { state.editW = null; };
      K.actions(ed ? 'Enregistrer la pesée' : 'Ajouter la pesée', ed && (async (note) => { B.weights = B.weights.filter((w) => w !== ed); done(); await saved('Pesée supprimée', { note }); }), ed && (() => { done(); redoAdd(); }), fromScale ? 'Elle reviendra si tu réimportes l’export de la balance.' : '');
      label();
      form.onsubmit = async (e) => {
        e.preventDefault();
        const w = read(), a = auto(w), t = fromScale ? ed.t : dateMs(K.val('date')) + hmMin(K.val('heure')) * 60000;
        if (!(w.poids >= 30 && w.poids <= 300)) { K.fail('Le poids doit être un nombre entre 30 et 300 kg.'); big.focus(); return; }
        Object.keys(a).forEach((k) => { if (w[k] === null) w[k] = a[k]; });
        if (t > now + 60000) { K.fail('Cette pesée est dans le futur : vérifie la date et l’heure.'); return; }
        const same = B.weights.find((x) => x !== ed && Math.floor(x.t / 60000) === Math.floor(t / 60000));
        if (same) { K.fail('Une pesée existe déjà à cette date et cette heure : modifie-la dans « Dernières pesées ».'); return; }
        if (ed) Object.assign(ed, w, { t, ecart: ed.objectif ? r1(w.poids - ed.objectif) : null });
        else B.weights.push({ ...GT.EMPTY_WEIGHT, ...w, t, source: 'saisie' });
        B.weights.sort((x, y) => x.t - y.t); done();
        await saved(`Pesée du ${GT.fmtDate(t, 'day')} enregistrée : ${fmt(w.poids, 1)} kg`);
      };
      if (!ed) K.recent('Dernières pesées', [...state.model.weights].reverse().slice(0, 8).map((w) => ({ text: `${GT.fmtDate(w.t, 'day')} à ${GT.fmtDate(w.t, 'time')}, ${fmt(w.poids, 1)} kg${w.graissePct !== null ? `, ${fmt(w.graissePct, 1)} % de graisse` : ''}`, edit: () => { state.entryFull.poids = true; openAdd('poids', { edit: w.t }); } })));
    },

    sommeil(form, { B, now, today }) {
      const K = formKit(form), off = state.sleepOffset || 0, last = today - off * 7 * DAY, days = Array.from({ length: 7 }, (_, i) => last - (6 - i) * DAY);
      const nightOf = (day) => B.sleep.find((x) => GT.dayStart(x.fin) === day);
      if (!days.includes(state.nightDay)) state.nightDay = [...days].reverse().find((x) => !nightOf(x)) || last;
      const day = state.nightDay, ex = nightOf(day);
      // Bande de 7 réveils : la couleur dit la durée, un cercle vide dit « à remplir »
      const nav = h('div', 'week-nav', null, form);
      const arrow = (txt, label, d, dis) => { const b = h('button', 'icon-btn', null, nav); icon(txt, b); b.type = 'button'; b.setAttribute('aria-label', label); b.disabled = dis; b.addEventListener('click', () => { state.sleepOffset = off + d; state.nightDay = null; redoAdd(); }); };
      arrow('left', 'Semaine précédente', 1, false);
      h('span', null, `Réveils du ${GT.fmtDate(days[0], 'day')} au ${GT.fmtDate(last, 'day')}`, nav);
      arrow('right', 'Semaine suivante', -1, off === 0);
      const strip = h('div', 'week-strip', null, form);
      days.forEach((x) => {
        const n = nightOf(x), m = n && state.model.sleep.find((q) => q.jour === x), b = h('button', null, null, strip); b.type = 'button';
        b.setAttribute('aria-pressed', String(x === day)); b.setAttribute('aria-label', `Réveil du ${GT.fmtDate(x)}, ${m ? hmDur(m.duree) : 'à remplir'}`);
        h('span', null, new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'short' }).format(new Date(x)).replace('.', ''), b); h('strong', null, String(new Date(x).getUTCDate()), b);
        const dot = h('i', 'row-dot', null, b); if (m) dot.style.background = sleepColor(m.duree); else dot.classList.add('todo-dot');
        b.addEventListener('click', () => { state.nightDay = x; redoAdd(); });
      });
      const t2 = (min) => (min === null || min === undefined ? '' : `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`);
      const nv = (k) => (ex && ex[k] !== null && ex[k] !== undefined ? ex[k] : '');
      h('p', 'entry-night', `Nuit du ${GT.fmtDate(day - DAY, 'day')} au ${GT.fmtDate(day, 'day')}`, form);
      const top = K.group(form);
      K.field(top, 'Coucher', 'coucher', 'time', { required: true, value: ex ? isoTime(ex.debut) : '' });
      K.field(top, 'Lever', 'lever', 'time', { required: true, value: ex ? isoTime(ex.fin) : '' });
      const live = h('p', 'muted small', null, form);
      const d = K.full('Toutes les mesures de la nuit');
      const g1 = K.group(d, 'Notes sur 100');
      K.field(g1, 'Score de sommeil', 'score', 'number', { min: 0, max: 100, step: '1', value: nv('score') }); K.field(g1, 'Score d’énergie', 'energie', 'number', { min: 1, max: 100, step: '1', value: nv('energie') });
      const g2 = K.group(d, 'Phases, en heures et minutes'), PH = [['profond', 'Profond'], ['leger', 'Léger'], ['rem', 'Paradoxal (rêves)'], ['eveil', 'Éveil']];
      PH.forEach(([k, l]) => K.field(g2, l, k, 'time', { value: ex ? t2(ex[k]) : '' }));
      const g3 = K.group(d, 'Récupération');
      K.field(g3, 'Cœur (bpm)', 'fcNuit', 'number', { min: 25, max: 200, step: '1', value: nv('fcNuit') }); K.field(g3, 'Variabilité (ms)', 'vfc', 'number', { min: 1, max: 400, step: '1', value: nv('vfc') });
      const g4 = K.group(d); K.field(g4, 'Remarque', 'notes', 'text', { value: nv('notes'), placeholder: 'Ex. : réveillé par la chaleur' }).parentElement.classList.add('wide');
      const hours = () => { const c = K.val('coucher'), l = K.val('lever'); if (!c || !l) return null; const cm = hmMin(c), lm = hmMin(l), fin = day + lm * 60000, debut = (cm > lm ? day - DAY : day) + cm * 60000; return { debut, fin, dur: (fin - debut) / 60000 }; };
      const same = (q) => ex && Math.floor(ex.debut / 60000) === Math.floor(q.debut / 60000) && Math.floor(ex.fin / 60000) === Math.floor(q.fin / 60000);
      const show = () => { const q = hours(); live.textContent = q ? `${hmDur(q.dur)} au lit${ex && ex.source === 'montre' && same(q) ? ', mesuré par la montre' : ''}` : 'La durée se calcule toute seule.'; };
      form.addEventListener('input', (e) => {
        const n = e.target.name; e.target.dataset.typed = '1';
        // Heures de la montre corrigées : ses phases ne correspondent plus
        if ((n === 'coucher' || n === 'lever') && ex && ex.source === 'montre') PH.forEach(([k]) => { const i = form.elements[k]; if (!i.dataset.typed) { const q = hours(); i.value = q && same(q) ? t2(ex[k]) : ''; } });
        show();
      });
      show();
      K.actions(ex ? 'Enregistrer la nuit' : 'Ajouter la nuit', ex && (async (note) => { B.sleep = B.sleep.filter((x) => x !== ex); await saved('Nuit supprimée', { stay: true, note }); }), null, ex && ex.source === 'montre' ? 'Elle reviendra si tu réimportes Samsung Health.' : '');
      form.onsubmit = async (e) => {
        e.preventDefault();
        const q = hours(), ph = Object.fromEntries(PH.map(([k]) => [k, K.val(k) ? hmMin(K.val(k)) : null])), sum = PH.reduce((a, [k]) => a + (ph[k] || 0), 0);
        if (q.dur < 60 || q.dur > 960) { K.fail(`Cette nuit durerait ${hmDur(q.dur)} : vérifie le coucher et le lever.`); return; }
        if (q.fin > now + 60000) { K.fail('Cette nuit n’est pas encore terminée : vérifie l’heure du lever.'); return; }
        if (sum > q.dur + 10) { K.fail(`Les phases font ${hmDur(sum)} au total, plus que les ${hmDur(q.dur)} passées au lit.`); state.entryFull.sommeil = d.open = true; return; }
        const v = { ...ph, notes: K.val('notes').trim() }; ['score', 'energie', 'fcNuit', 'vfc'].forEach((k) => (v[k] = numOf(K.val(k))));
        if (ex && same(q)) Object.assign(ex, v); // heures inchangées : la durée mesurée par la montre est gardée
        else if (ex) Object.assign(ex, v, { debut: q.debut, fin: q.fin, duree: null, source: 'saisie' });
        else B.sleep.push({ ...v, debut: q.debut, fin: q.fin, duree: null, source: 'saisie' });
        B.sleep.sort((a, b) => a.fin - b.fin);
        const next = [...days].reverse().find((x) => !nightOf(x)); if (!ex && next) state.nightDay = next; // enchaîne sur la prochaine nuit vide
        await saved(`Nuit du ${GT.fmtDate(day - DAY, 'day')} au ${GT.fmtDate(day, 'day')} enregistrée : ${hmDur(q.dur)}`, { stay: !ex && next !== undefined });
      };
    },

    mesure(form, { B, today }) {
      const K = formKit(form), top = K.group(form), F = ([k, l], p) => K.field(p, l, k, 'number', { min: 10, max: 250 });
      F(MES_F[0], top); K.field(top, 'Date', 'date', 'date', { value: isoDay(today), max: isoDay(today), required: true });
      const d = K.full('Toutes les mensurations'), g = K.group(d); MES_F.slice(1).forEach((f) => F(f, g));
      K.field(g, 'Remarque', 'notes', 'text');
      K.actions('Ajouter les mesures');
      form.onsubmit = async (e) => {
        e.preventDefault();
        const t = dateMs(K.val('date')), vals = Object.fromEntries(MES_F.map(([k]) => [k, numOf(K.val(k))])), notes = K.val('notes').trim();
        if (MES_F.every(([k]) => vals[k] === null)) { K.fail('Renseigne au moins une mesure.'); return; }
        const ex = B.mesures.find((x) => x.t === t);
        if (ex) { MES_F.forEach(([k]) => { if (vals[k] !== null) ex[k] = vals[k]; }); if (notes) ex.notes = notes; } else B.mesures.push({ t, notes, ...vals });
        B.mesures.sort((a, b) => a.t - b.t);
        await saved(`Mesures du ${GT.fmtDate(t, 'day')} enregistrées`);
      };
      K.recent('Dernières mesures', [...B.mesures].reverse().slice(0, 8).map((x) => ({ text: `${GT.fmtDate(x.t)} : ${MES_F.filter(([k]) => x[k] !== null && x[k] !== undefined).map(([k, , l]) => `${l} ${fmt(x[k], 1)}`).join(', ')}`, del: () => { B.mesures = B.mesures.filter((y) => y !== x); } })));
    },

    event(form, { B, today }) {
      const K = formKit(form), g = K.group(form);
      K.field(g, 'Titre', 'titre', 'text', { required: true, placeholder: 'Ex. : vacances, malade' }).parentElement.classList.add('wide');
      K.field(g, 'Début', 'debut', 'date', { value: isoDay(today), required: true }); K.field(g, 'Fin', 'fin', 'date', { value: isoDay(today) });
      K.field(g, 'Remarque', 'note', 'text').parentElement.classList.add('wide');
      K.actions('Ajouter l’événement');
      form.onsubmit = async (e) => {
        e.preventDefault();
        const d0 = dateMs(K.val('debut')), d1 = K.val('fin') ? dateMs(K.val('fin')) : d0, titre = K.val('titre').trim();
        if (d1 < d0) { K.fail('La fin est avant le début.'); return; }
        B.events.push({ debut: d0, fin: d1, titre, note: K.val('note').trim() });
        B.events.sort((a, b) => a.debut - b.debut);
        await saved(`Événement ajouté : ${titre}`);
      };
      K.recent('Derniers événements', [...B.events].reverse().slice(0, 8).map((x) => ({ text: `${x.titre}, ${x.fin > x.debut ? `du ${GT.fmtDate(x.debut)} au ${GT.fmtDate(x.fin)}` : `le ${GT.fmtDate(x.debut)}`}`, del: () => { B.events = B.events.filter((y) => y !== x); } })));
    },

    phase(form, { B, today }) {
      const K = formKit(form), g = K.group(form);
      K.field(g, 'Phase', 'phase', 'select', { options: ['Prise de masse', 'Sèche', 'Entretien'] }); K.field(g, 'Poids cible (kg)', 'cible', 'number', { min: 30, max: 300 });
      K.field(g, 'Début', 'debut', 'date', { value: isoDay(today), required: true }); K.field(g, 'Fin', 'fin', 'date', { required: true });
      K.field(g, 'Séances par semaine', 'seances', 'number', { step: '1', min: 1, max: 14 }); K.field(g, 'Remarque', 'notes', 'text');
      K.actions('Ajouter l’objectif');
      form.onsubmit = async (e) => {
        e.preventDefault();
        const debut = dateMs(K.val('debut')), fin = dateMs(K.val('fin')), phase = K.val('phase');
        if (fin <= debut) { K.fail('La fin doit être après le début.'); return; }
        B.phases.push({ phase, debut, fin, cible: numOf(K.val('cible')), seances: numOf(K.val('seances')), notes: K.val('notes').trim() });
        B.phases.sort((a, b) => a.debut - b.debut);
        await saved(`Objectif ajouté : ${phase}`);
      };
      K.recent('Tes objectifs', [...B.phases].reverse().map((x) => ({ text: `${x.phase}, du ${GT.fmtDate(x.debut)}${x.fin ? ` au ${GT.fmtDate(x.fin)}` : ''}${x.cible !== null ? `, ${fmt(x.cible, 1)} kg` : ''}${x.seances ? `, ${x.seances} séances par semaine` : ''}`, del: () => { B.phases = B.phases.filter((y) => y !== x); } })));
    },
  };

  /** Restauration complète depuis un classeur GOATrack (.xlsx). */
  function importZone(parent, confirmReplace) {
    const zone = h('label', 'dropzone', null, parent);
    const input = h('input', null, null, zone);
    input.type = 'file';
    input.accept = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    zone.classList.add('slim'); icon('file', zone); const zt = h('span', null, null, zone);
    h('strong', null, confirmReplace ? 'Choisir la sauvegarde' : 'Charger ma sauvegarde', zt);
    h('span', 'muted', 'GOATrack_base.xlsx', zt);
    const msg = h('p', 'import-msg', null, parent);
    msg.setAttribute('role', 'status');
    const handle = (file) => {
      if (!file) return;
      if (confirmReplace && state.base) askFirst('Remplacer toutes les données ?', `Les données de cet appareil seront remplacées par celles de ${file.name}.`, 'Remplacer', () => load(file)); else load(file);
    };
    const load = async (file) => {
      msg.className = 'import-msg';
      msg.textContent = 'Lecture du fichier…';
      try {
        const wb = await GT.readXlsx(await file.arrayBuffer());
        const base = GT.extract(wb);
        state.base = base; state.snap = copy(base); state.undo = null;
        state.model = GT.build(base);
        const now = Date.now();
        state.meta = { ...(state.meta || {}), file: file.name, at: now, changedAt: now, backupAt: now };
        const saved = await GT.save(base, state.meta);
        state.meta.persisted = await GT.persist();
        await GT.save(base, state.meta);
        msg.textContent = `${plural(base.weights.length, 'pesée', 'pesées')} et ${plural(base.sessions.length, 'séance', 'séances')} chargées.` + (saved ? '' : ' (Attention : impossible de les garder sur cet appareil.)');
        msg.classList.add('ok');
        setTimeout(() => go('accueil'), 600);
      } catch (err) {
        msg.textContent = err && err.message ? err.message : 'Fichier illisible.';
        msg.classList.add('err');
      }
    };
    input.addEventListener('change', () => handle(input.files[0]));
    ['dragover', 'dragenter'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => zone.addEventListener(ev, () => zone.classList.remove('over')));
    zone.addEventListener('drop', (e) => { e.preventDefault(); handle(e.dataTransfer.files[0]); });
  }

  /** La montagne d'avant la première donnée : la chèvre au pied, le drapeau GOAT au sommet. */
  function startMountain(parent) {
    const map = h('div', 'peak-map', null, parent), D0 = GT.nowNaive();
    draw(GT.mountain, map, { weights: [0.2, 0, 0.35, 0.15, 0.5, 0.4].map((y, i) => ({ t: D0 + (i - 5) * 14 * DAY, poids: y })), height: innerWidth >= 800 ? 380 : 320, goal: { x: D0 + 110 * DAY, y: 3, label: 'GOAT' }, label: 'Une montagne à gravir' });
  }

  function viewWelcome(root) {
    const s = h('section', 'peak welcome', null, root), w = h('div', 'peak-text', null, s);
    h('h1', null, 'Au pied de la montagne', w);
    h('p', 'peak-goal', 'Poids, séances, sommeil : chaque effort te fait monter d’un cran, jusqu’au niveau GOAT.', w);
    startMountain(s);
    const c = h('section', 'card start', null, root);
    h('h2', null, 'Commence ici', c); h('p', 'muted', 'Charge ton fichier Excel. Tu ajouteras ensuite pesées, nuits et séances directement dans l’app.', c);
    importZone(c, false);
    if (!installed()) { const b = h('button', 'ghost', 'Installer l’app sur ce téléphone', c); b.type = 'button'; b.addEventListener('click', installApp); }
    h('p', 'muted small', 'Rien n’est envoyé sur internet : tout reste sur cet appareil.', c);
  }

  /* ---------- Navigation ---------- */
  const VIEWS = { accueil: viewAccueil, poids: viewPoids, seances: viewSeances, exercices: viewExercices, sommeil: viewSommeil, retro: viewRetro, goat: viewGoat, donnees: viewDonnees };

  function go(tab) {
    const from = state.tab, show = () => { state.tab = tab; render(); window.scrollTo(0, 0); };
    // Depuis l'accueil on empile, entre onglets on remplace : le bouton retour du téléphone ramène à l'accueil
    if (location.hash !== '#' + tab) history[from === 'accueil' ? 'pushState' : 'replaceState'](null, '', '#' + tab);
    // Fondu d'un ciel à l'autre
    if (from !== tab && document.startViewTransition && !document.querySelector('dialog[open]') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      state.tab = tab; const v = document.startViewTransition(show); [v.ready, v.finished].forEach((q) => q.catch(() => {})); // interrompue par l'onglet suivant : rien à faire
    } else show();
  }

  function openMenu() {
    openSheet('Menu', (box) => {
      const list = h('div', 'menu', null, box), g = state.model.goat;
      const item = (ic, a, d, f, on) => { const b = h('button', on ? 'on' : '', null, list); b.type = 'button'; icon(ic, b); const s = h('span', null, null, b); h('strong', null, a, s); h('span', null, d, s); b.addEventListener('click', f); };
      const to = (k) => () => { closeSheet(); go(k); };
      item('trend', 'Exercices', 'Progression et records', to('exercices'), state.tab === 'exercices');
      item('trophy', 'Niveau GOAT', `${g.level.name}, ${fmt(g.xp)} XP`, to('goat'), state.tab === 'goat');
      item('peaks', 'Rétro', 'Ton année en chiffres', to('retro'), state.tab === 'retro');
      item('data', 'Données', backupState().pending ? 'Sauvegarde à faire' : 'Importer et sauvegarder', to('donnees'), state.tab === 'donnees');
      item(isDark() ? 'sun' : 'moon', isDark() ? 'Thème clair' : 'Thème sombre', 'Changer l’apparence', () => { closeSheet(); toggleTheme(); });
      if (!installed()) item('install', 'Installer l’app', 'Plein écran et hors connexion', () => { closeSheet(); installApp(); });
    });
  }

  function render() {
    const nav = document.getElementById('tabs'), main = $main(), bot = document.getElementById('bottom'), has = !!state.model;
    nav.replaceChildren(); main.replaceChildren(); bot.replaceChildren(); bot.hidden = !has;
    document.body.dataset.tab = has ? state.tab : 'vide';
    ['menu-btn', 'add-btn'].forEach((id) => (document.getElementById(id).hidden = !has));
    if (has) {
      TABS.forEach(([k, l]) => { const b = h('button', k === state.tab ? 'tab on' : 'tab', l, nav); b.type = 'button'; if (k === state.tab) b.setAttribute('aria-current', 'page'); b.addEventListener('click', () => go(k)); });
      // Barre du bas (téléphone) : quatre onglets et le « + » au milieu
      BOTTOM.forEach((it) => {
        const b = h('button', it ? '' : 'add', null, bot); b.type = 'button';
        if (!it) { b.setAttribute('aria-label', 'Ajouter'); icon('plus', b); b.addEventListener('click', () => openAdd()); return; }
        const [k, l, ic] = it, on = k === state.tab || (k === 'seances' && state.tab === 'exercices');
        if (on) { b.className = 'on'; b.setAttribute('aria-current', 'page'); }
        icon(ic, b); h('span', null, l, b); b.addEventListener('click', () => go(k));
      });
    }
    // Titre de page ; Séances et Exercices se partagent la même place
    const title = document.getElementById('page-title'), pair = ['seances', 'exercices'].includes(state.tab); title.replaceChildren();
    if (has && pair) [['seances', 'Séances'], ['exercices', 'Exercices']].forEach(([k, l]) => { const b = h('button', null, l, title); b.type = 'button'; if (k === state.tab) b.setAttribute('aria-current', 'page'); b.addEventListener('click', () => go(k)); });
    else if (has && state.tab !== 'accueil') title.textContent = (TABS.find((x) => x[0] === state.tab) || ['', ''])[1];
    const cur = nav.querySelector('.tab.on');
    if (cur && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = cur.offsetLeft - nav.clientWidth / 2 + cur.offsetWidth / 2;
    document.title = has ? `${(TABS.find((x) => x[0] === state.tab) || ['', 'Accueil'])[1]}, GOATrack` : 'GOATrack';
    queue = [];
    (has ? VIEWS[state.tab] || viewAccueil : viewWelcome)(main);
    const q = queue; queue = [];
    q.forEach((f) => f());
    // La barre du téléphone prend la couleur du ciel
    const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = getComputedStyle(document.body).getPropertyValue('--sky').trim();
  }

  /* ---------- Thème ---------- */
  const isDark = () => (document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
  function labelTheme() { const b = document.getElementById('theme-btn'); b.replaceChildren(); icon(isDark() ? 'sun' : 'moon', b); b.setAttribute('aria-label', isDark() ? 'Passer en thème clair' : 'Passer en thème sombre'); }
  function toggleTheme() {
    const next = isDark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = next; localStorage.setItem('goatrack:theme', next);
    labelTheme(); render();
  }
  function initTheme() {
    const v = localStorage.getItem('goatrack:theme'); if (v) document.documentElement.dataset.theme = v;
    labelTheme();
    document.getElementById('theme-btn').addEventListener('click', toggleTheme);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { labelTheme(); render(); });
  }

  async function init() {
    initTheme();
    const saved = await GT.load();
    if (saved && saved.base) {
      try {
        const b = saved.base;
        b.phases = b.phases || []; b.mesures = b.mesures || []; b.events = b.events || []; b.groups = b.groups || {}; b.sleep = b.sleep || [];
        state.base = b; state.snap = copy(b); state.model = GT.build(b); state.meta = saved.meta || {};
        if (!state.meta.persisted) { state.meta.persisted = await GT.persist(); if (state.meta.persisted) GT.save(state.base, state.meta); }
      } catch (e) { state.model = null; state.base = null; }
    }
    const hash = location.hash.slice(1);
    if (VIEWS[hash]) state.tab = hash;
    document.querySelectorAll('.dialog-close').forEach((b) => icon('close', b));
    icon('menu', document.getElementById('menu-btn')); icon('plus', document.getElementById('add-btn')); h('span', null, 'Ajouter', document.getElementById('add-btn'));
    document.getElementById('menu-btn').addEventListener('click', openMenu); document.getElementById('add-btn').addEventListener('click', () => openAdd());
    GT.sceneGoat(GT.svgEl('svg', { viewBox: '0 0 96 92', 'aria-hidden': 'true' }, document.querySelector('.brand-mark')), 48, 88, 1, 'm-goat');
    document.querySelectorAll('dialog').forEach((d) => d.addEventListener('close', () => { const x = d.querySelector('.toast'); if (x) document.body.appendChild(x); if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('locked'); }));
    ['session-dialog', 'expand-dialog', 'sheet'].forEach((id) => document.getElementById(id).addEventListener('click', (e) => { if (e.target.id === id || e.target.closest('.dialog-close')) e.target.closest('dialog').close(); }));
    let rt, lastW = window.innerWidth;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => { if (Math.abs(window.innerWidth - lastW) > 30) { lastW = window.innerWidth; render(); } }, 200);
    });
    window.addEventListener('hashchange', () => { const k = location.hash.slice(1); if (VIEWS[k] && k !== state.tab) go(k); });
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
    render();
    // Raccourcis de l'icône (appui long) : ouvrir directement la bonne saisie
    const add = new URLSearchParams(location.search).get('ajouter');
    if (add) { history.replaceState(null, '', location.pathname + location.hash); if (state.model && KINDS.some(([k]) => k === add)) openAdd(add); }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
