/* GOATrack — interface : onglets, vues, import du fichier. */
(function () {
  'use strict';
  const GT = window.GT;
  const h = GT.h, fmt = GT.fmt, DAY = GT.DAY;

  const TABS = [
    ['accueil', 'Accueil'], ['poids', 'Poids'], ['seances', 'Séances'],
    ['exercices', 'Exercices'], ['sommeil', 'Sommeil'], ['retro', 'Rétro'], ['goat', 'Niveau GOAT'], ['donnees', 'Données'],
  ];
  const BOTTOM = [['accueil', 'Accueil', 'M4 11L12 4L20 11V20H4Z'], ['poids', 'Poids', 'M4 17L10 11L14 14L20 6'], ['seances', 'Séances', 'M3 12H21M6 7V17M18 7V17'], ['sommeil', 'Sommeil', 'M19 14A8 8 0 1 1 10 5A6.5 6.5 0 0 0 19 14Z'], ['plus', 'Plus', 'M5 7H19M5 12H19M5 17H19']];
  const RANGES = [['3m', '3 mois', 3], ['6m', '6 mois', 6], ['1a', '1 an', 12], ['tout', 'Tout', null]];
  const MAIN_GROUPS = ['Pectoraux', 'Dos', 'Jambes', 'Épaules', 'Biceps', 'Triceps'];

  const state = {
    model: null, base: null, meta: null, tab: 'accueil',
    poidsRange: 'tout', seancesRange: '1a', seancesCat: '', exo: null, recGroup: '', sessionsShown: 30, showWeight: false, retroYear: null,
  };

  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const C = () => ({ s1: css('--series-1'), s2: css('--series-2'), s3: css('--series-3') });
  const $main = () => document.getElementById('main');
  // Les graphiques se dessinent une fois la mise en page terminée (largeur exacte des cartes)
  let queue = [];
  const draw = (fn, el, opts) => { el.__chart = { fn, opts }; queue.push(() => fn(el, opts)); };
  const kgOrT = (v) => (Math.abs(v) >= 1000 ? `${fmt(v / 1000, 1)} t` : `${fmt(v)} kg`);

  /* ---------- Petits composants ---------- */
  function card(parent, { title, sub, cls, table, legend, expand = true } = {}) {
    const el = h('section', 'card' + (cls ? ' ' + cls : ''), null, parent);
    const head = h('header', 'card-head', null, el);
    const titles = h('div', null, null, head);
    if (title) h('h3', null, title, titles);
    if (sub) h('p', 'sub', sub, titles);
    const actions = h('div', 'card-actions', null, head);
    const body = h('div', 'card-body', null, el);
    if (expand) {
      const xb = h('button', 'ghost small icon', '⤢', actions);
      xb.type = 'button';
      xb.title = 'Agrandir';
      xb.setAttribute('aria-label', `Agrandir ${title || 'la carte'}`);
      xb.addEventListener('click', () => openExpand(el, title, sub));
    }
    if (legend) {
      const lg = h('div', 'legend', null, el);
      el.insertBefore(lg, body);
      legend.forEach((l) => { const it = h('span', 'legend-item', null, lg); const k = h('span', 'legend-key' + (l.dash ? ' dash' : ''), null, it); k.style.background = l.dash ? '' : l.color; h('span', null, l.name, it); });
    }
    if (table) {
      const btn = h('button', 'ghost small', 'Tableau', actions);
      actions.insertBefore(btn, actions.firstChild);
      btn.type = 'button';
      btn.setAttribute('aria-pressed', 'false');
      const tbl = h('div', 'card-table', null, el);
      tbl.hidden = true;
      btn.addEventListener('click', () => {
        const show = tbl.hidden;
        if (show && !tbl.childElementCount) { const t = table(); GT.table(tbl, t.cols, t.rows); }
        tbl.hidden = !show;
        body.hidden = show;
        btn.textContent = show ? 'Graphique' : 'Tableau';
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

  function tile(parent, { label, value, unit, delta, good, note }) {
    const el = h('div', 'tile', null, parent);
    h('div', 'tile-label', label, el);
    const v = h('div', 'tile-value', null, el);
    h('span', null, value, v);
    if (unit) h('span', 'unit', unit, v);
    if (delta) {
      const cls = good === true ? 'good' : good === false ? 'bad' : 'neutral';
      h('div', 'tile-delta ' + cls, delta, el);
    }
    if (note) h('div', 'tile-note', note, el);
    return el;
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
    h('h2', 'section-title', 'Tes objectifs, période par période', root);
    const grid = h('div', 'grid two', null, root);
    [...list].reverse().forEach((p) => {
      const st = phaseStats(m, p, now);
      const status = st.reached ? 'Objectif atteint 🏆' : st.done ? (st.best ? `${Math.abs(p.cible - st.best.poids) < 1 ? 'Presque : à' : 'À'} ${fmt(Math.abs(p.cible - st.best.poids), 1)} kg de l’objectif` : 'Terminée') : 'En cours';
      const c = card(grid, { title: `${p.phase} · ${GT.fmtDate(p.debut)} → ${p.fin ? GT.fmtDate(p.fin) : '…'}`, sub: p.notes || '' });
      const head = c.parentElement.querySelector('.card-head');
      head.querySelector('h3').prepend(Object.assign(document.createElement('span'), { className: 'phase-dot', style: `background: var(${phaseVar(p)})` }));
      h('span', 'pill' + (st.reached ? ' gold' : ''), status, head.querySelector('.card-actions'));
      const dl = h('dl', 'facts', null, c);
      const row = (k, v) => { h('dt', null, k, dl); h('dd', null, v, dl); };
      row('Objectif', `${p.depart !== null ? fmt(p.depart, 1) + ' → ' : ''}${fmt(p.cible, 1)} kg${p.rythme !== null ? ` (${GT.fmtSigned(p.rythme, 2)} kg/sem. visés)` : ''}`);
      if (st.last) row(st.done ? 'Résultat' : 'Aujourd’hui', `${fmt(st.last.poids, 1)} kg le ${GT.fmtDate(st.last.t)}${st.change !== null ? ` (${GT.fmtSigned(st.change)} kg)` : ''}`);
      if (st.best && st.best !== st.last) row(p.dir > 0 ? 'Poids le plus haut' : 'Poids le plus bas', `${fmt(st.best.poids, 1)} kg le ${GT.fmtDate(st.best.t)}`);
      if (st.rate !== null) row('Rythme réel', `${GT.fmtSigned(st.rate, 2)} kg/sem.`);
      if (st.fat !== null || st.lean !== null) row('Composition', `graisse ${GT.fmtSigned(st.fat)} kg · masse maigre ${GT.fmtSigned(st.lean)} kg`);
      row('Séances', `${fmt(st.sessions)} (${fmt(st.perWeek, 1)} par semaine${p.seances ? `, objectif ${p.seances}` : ''})`);
      if (!st.done && p.cible !== null && st.last) {
        const gs = goalState(m, st.last.poids);
        if (gs && gs.p === p) meter(c, gs.frac, 'Progression de la phase');
      }
    });
  }
  const eventBands = (m, labels = true) => m.events.map((e) => ({ x0: GT.dayStart(e.debut), x1: GT.dayStart(e.fin), name: e.titre, label: labels ? e.titre : '' }));
  const CAT_ORDER = ['Push (Pecs / Épaules / Triceps)', 'Pull (Dos / Biceps)', 'Jambes', 'Haut du corps / Super set', 'Cardio', 'Abdos / Poids du corps / Divers'];
  const catSlot = (c) => { const i = CAT_ORDER.indexOf(c); return i >= 0 ? i + 1 : 7; };
  function eventsCard(root, evs, title, sub) {
    if (!evs.length) return;
    const ec = card(root, { title, sub, expand: false });
    const ul = h('ul', 'events', null, ec);
    [...evs].reverse().forEach((e) => {
      const li = h('li', null, null, ul);
      h('strong', null, `📌 ${e.titre}`, li);
      h('span', 'muted small', e.fin > e.debut ? `du ${GT.fmtDate(e.debut)} au ${GT.fmtDate(e.fin)}` : `le ${GT.fmtDate(e.debut)}`, li);
      if (e.note) h('p', null, e.note, li);
    });
  }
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
  function openEntry(tab) {
    state.entryTab = tab; state.sleepOffset = 0; go('donnees');
    const el = document.getElementById('saisie'); if (el) el.scrollIntoView({ block: 'start' });
  }

  function todos(m) {
    const now = GT.nowNaive(), today = GT.dayStart(now), wk = GT.weekStart(now), out = [];
    const done = m.sessions.filter((s) => s.start >= wk).length;
    if (m.goalSessions && done < m.goalSessions) out.push({ t: 'Séances de la semaine', d: done ? 'Colle le texte Hevy après chaque séance' : 'Déjà commencé ? Colle le texte Hevy', pips: [done, m.goalSessions], a: 'Ajouter', f: () => { go('donnees'); const el = document.getElementById('hevy-text'); if (el) el.closest('form').scrollIntoView({ block: 'center' }); } });
    const we = m.weights.filter((x) => x.t >= wk).length;
    if (we < 3) out.push({ t: 'Pesées de la semaine', d: 'Le matin à jeun, pour mesurer ton rythme', pips: [we, 3], a: 'Importer', f: () => go('donnees') });
    const tt = lastMeasure(m, 'taille'), td = tt ? Math.round((today - GT.dayStart(tt.t)) / DAY) : null;
    if (td === null || td >= 7) out.push({ t: 'Tour de taille', d: td === null ? 'Une première mesure pour suivre ta prise' : `Dernière mesure il y a ${td} jours`, a: 'Saisir', f: () => openEntry('mesure') });
    const ln = m.sleep[m.sleep.length - 1], sd = ln ? Math.round((today - ln.jour) / DAY) : null;
    if (sd === null || sd >= 7) out.push({ t: 'Nuits de la semaine', d: sd === null ? 'Recopie tes nuits depuis Samsung Health' : `Dernière nuit saisie il y a ${sd} jours`, a: 'Saisir', f: () => openEntry('sommeil') });
    const uncl = Object.values(state.base.groups).filter((g) => g === 'À classer').length;
    if (uncl) out.push({ t: 'Exercices à classer', d: `${plural(uncl, 'nouvel exercice', 'nouveaux exercices')} sans groupe musculaire`, a: 'Classer', f: () => go('donnees') });
    const b = backupState();
    if (b.pending) out.push({ t: 'Sauvegarde Excel', d: b.at ? `Dernière sauvegarde il y a ${plural(b.age, 'jour', 'jours')}` : 'Aucune sauvegarde pour l’instant', a: 'Sauvegarder', f: () => go('donnees') });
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
    h('p', 'eyebrow', s.categorie, box);
    h('h2', null, s.titre || 'Séance', box);
    h('p', 'sub', `${GT.fmtDate(s.start, 'long')} · ${GT.fmtDate(s.start, 'time')}${s.end ? ' – ' + GT.fmtDate(s.end, 'time') : ''}`, box);
    if (s.description) h('p', 'quote', s.description, box);
    const tiles = h('div', 'tiles compact', null, box);
    tile(tiles, { label: 'Durée', value: s.duree !== null ? minToH(s.duree) : '–' });
    tile(tiles, { label: 'Exercices', value: fmt(s.exercices) });
    tile(tiles, { label: 'Séries', value: fmt(s.series), note: `${s.echec} à l'échec` });
    tile(tiles, { label: 'Volume', value: kgOrT(s.volume) });
    if (s.distance) tile(tiles, { label: 'Distance', value: fmt(s.distance, 2), unit: 'km' });
    if (s.fc) tile(tiles, { label: 'Fréquence cardiaque', value: fmt(s.fc), unit: 'bpm', note: 'moyenne de la séance' });
    // Saisie de ce que Hevy n'exporte pas : fréquence cardiaque moyenne et ressenti
    const raw = state.base && state.base.sessions.find((x) => x.id === s.id);
    if (raw) {
      const f = h('form', 'qform inline', null, box);
      const lf = h('label', 'qfield', null, f); h('span', null, 'FC moyenne (bpm)', lf);
      const fi = h('input', null, null, lf); fi.type = 'number'; fi.inputMode = 'numeric'; fi.min = 40; fi.max = 220; fi.value = raw.fc ?? '';
      const lr = h('label', 'qfield', null, f); h('span', null, 'Ressenti (1-5)', lr);
      const ri = h('select', null, null, lr);
      [['', '–'], ['1', '1 · nul'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5 · GOAT']].forEach(([v, l]) => { const o = h('option', null, l, ri); o.value = v; if (String(raw.ressenti ?? '') === v) o.selected = true; });
      const sb = h('button', 'ghost', 'Enregistrer', f); sb.type = 'submit';
      f.onsubmit = async (e) => {
        e.preventDefault();
        raw.fc = fi.value === '' ? null : +fi.value;
        raw.ressenti = ri.value === '' ? null : +ri.value;
        await commit();
        openSession(s.id);
      };
    }
    const prs = state.model.prs.filter((p) => p.sid === s.id);
    if (prs.length) {
      const p = h('div', 'pr-strip', null, box);
      h('strong', null, `🏆 ${plural(prs.length, 'record', 'records')} : `, p);
      h('span', null, prs.map((r) => `${r.exercice} (${fmt(r.value, 1)} kg)`).join(' · '), p);
    }
    const byExo = new Map();
    s.sets.forEach((x) => { if (!byExo.has(x.exercice)) byExo.set(x.exercice, []); byExo.get(x.exercice).push(x); });
    byExo.forEach((sets, name) => {
      const block = h('div', 'exo-block', null, box);
      const hd = h('div', 'exo-head', null, block);
      h('h4', null, name, hd);
      h('span', 'pill', sets[0].groupe, hd);
      const note = sets.find((x) => x.note);
      if (note) h('p', 'quote small', note.note, block);
      const cols = [
        { label: 'Série', get: (x) => (x.n !== null ? x.n + 1 : '') },
        { label: 'Type', get: 'type' },
        { label: 'Charge', num: true, get: (x) => (x.charge !== null ? fmt(x.charge, x.charge % 1 ? 1 : 0) + ' kg' : '') },
        { label: 'Reps', num: true, get: (x) => (x.reps !== null ? fmt(x.reps) : '') },
        { label: 'Distance', num: true, get: (x) => (x.distance ? fmt(x.distance, 2) + ' km' : '') },
        { label: 'Durée', num: true, get: (x) => (x.duree ? minToH(x.duree / 60) : '') },
        { label: '1RM estimé', num: true, get: (x) => (x.e1rm !== null ? fmt(x.e1rm, 1) + ' kg' : '') },
      ];
      // Ne garder que les colonnes remplies pour cet exercice
      GT.table(block, cols.filter((c, i) => i < 2 || sets.some((x) => c.get(x) !== '')), sets);
    });
    if (!dlg.open) dlg.showModal();
  }

  /* ---------- Vue : Accueil ---------- */
  function viewAccueil(root) {
    const m = state.model, g = m.goat, w = m.weights, now = GT.nowNaive();
    const hero = h('section', 'peak', null, root), l = w[w.length - 1] || null, gs = l ? goalState(m, l.poids) : null;
    const txt = h('div', 'peak-text', null, hero);
    if (l) {
      h('h1', null, `${fmt(l.poids, 1)} kg`, txt);
      const p = gs && gs.p, up = p && p.dir >= 0;
      h('p', 'peak-goal', !gs ? 'Fixe un objectif dans Données pour voir ton sommet.' : gs.reached ? 'Objectif atteint. Respect.' : `Encore ${fmt(Math.abs(gs.rest), 1)} kg ${up ? 'jusqu’au sommet' : 'à perdre'}${p.fin ? `, d’ici le ${new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(p.fin)).replace(/^1 /, '1er ')}` : ''}.`, txt);
      h('p', 'peak-date', `Pesée ${daysAgo(l.t, now) === 'hier' ? 'd’hier' : daysAgo(l.t, now) === "aujourd'hui" ? 'du jour' : daysAgo(l.t, now)}`, txt);
      const map = h('div', 'peak-map', null, hero);
      const ev = m.events.filter((e) => e.fin - e.debut >= 7 * DAY && e.debut > w[0].t && e.fin < now).pop();
      draw(GT.mountain, map, { weights: w, height: innerWidth >= 800 ? 400 : 330, note: ev ? { t: (ev.debut + ev.fin) / 2 + 3 * DAY, label: ev.titre } : null,
        goal: gs && !gs.reached ? { x: p.fin || now + 90 * DAY, y: p.cible, label: `${fmt(p.cible, p.cible % 1 ? 1 : 0)} kg` } : null, label: `Relief de ton poids, de ${fmt(w[0].poids, 1)} à ${fmt(l.poids, 1)} kg` });
    } else { h('h1', null, 'Au pied de la montagne', txt); h('p', 'peak-goal', 'Importe une première pesée pour commencer à grimper.', txt); }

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

  /** Derniers records battus (onglet Séances). */
  function recordList(parent, m) {
    const ul = h('ul', 'list', null, parent);
    [...m.prs].reverse().slice(0, 6).forEach((p) => {
      const b = h('button', 'list-item', null, h('li', null, null, ul)); b.type = 'button';
      const l = h('span', 'li-main', null, b);
      h('strong', null, p.exercice, l);
      h('span', 'muted', `${GT.fmtDate(p.t, 'day')}, ${fmt(p.set.charge, p.set.charge % 1 ? 1 : 0)} kg × ${p.set.reps}`, l);
      h('span', 'li-side', `${fmt(p.value, 1)} kg`, b);
      h('span', 'li-delta good', GT.fmtSigned(p.value - p.prev) + ' kg', b);
      b.addEventListener('click', () => { state.exo = p.exercice; go('exercices'); });
    });
    if (!m.prs.length) h('p', 'empty', 'Pas encore de record.', parent);
  }

  /** Haut de l'onglet Séances : la semaine en cours, puis ce qu'il faut retenir. */
  function trainingNow(root, m, now) {
    const S = m.sessions, wk = GT.weekStart(now), cur = S.filter((s) => s.start >= wk), goal = m.goalSessions || Math.max(3, cur.length);
    const top = h('div', 'home-cols', null, root), c = h('section', 'week', null, top);
    h('h2', null, 'Cette semaine', c);
    h('p', 'week-n', `${cur.length} sur ${goal} séances`, c);
    const row = h('div', 'week-slots', null, c);
    for (let i = 0; i < Math.max(goal, cur.length); i++) {
      const s = cur[i], b = h(s ? 'button' : 'div', 'slot' + (s ? ' on' : ''), null, row);
      if (s) { b.type = 'button'; b.style.setProperty('--slot', `var(--series-${catSlot(s.categorie)})`); h('b', null, CAT_SHORT[s.categorie] || s.categorie.split(' / ')[0], b); h('span', null, new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long' }).format(new Date(s.start)), b); b.addEventListener('click', () => openSession(s.id)); } else h('span', null, 'à faire', b);
    }
    const mo = S.filter((s) => s.start >= GT.monthStart(now)), g = m.goat;
    h('p', 'week-more', `Ce mois-ci : ${plural(mo.length, 'séance', 'séances')} et ${kgOrT(mo.reduce((a, s) => a + s.volume, 0))} soulevés. Au total : ${plural(S.length, 'séance', 'séances')}, ${fmt(g.volume / 1000, 0)} t et ${fmt(g.minutes / 60, 0)} heures.`, c);
    const ins = sportInsights(m);
    if (ins.watch.length || ins.good.length) { const k = h('section', null, null, top); h('h2', null, 'À retenir', k); insightGroups(k, ins); }
  }

  /** Onglet « Plus » (téléphone) : les sections moins fréquentes et le thème. */
  function viewPlus(root) {
    const list = h('ul', 'more', null, root);
    [['exercices', 'Exercices', 'Progression et records par exercice'], ['goat', 'Niveau GOAT', 'XP, niveaux et badges'], ['retro', 'Rétro', 'Ton année en chiffres'], ['donnees', 'Données', 'Importer, saisir et sauvegarder']].forEach(([k, a, d]) => {
      const b = h('button', null, null, h('li', null, null, list)); b.type = 'button'; h('b', null, a, b); h('span', null, d, b); b.addEventListener('click', () => go(k));
    });
    if (!installed()) {
      const b = h('button', null, null, h('li', null, null, list)); b.type = 'button'; h('b', null, 'Installer l’app', b); h('span', null, 'GOATrack sur ton téléphone, en plein écran et hors connexion', b); b.addEventListener('click', installApp);
    }
    const dark = getComputedStyle(document.documentElement).colorScheme.includes('dark');
    const b = h('button', null, null, h('li', null, null, list)); b.type = 'button'; h('b', null, dark ? 'Passer en thème clair' : 'Passer en thème sombre', b); h('span', null, 'Suit ton téléphone tant que tu n’as pas choisi', b);
    b.addEventListener('click', () => document.getElementById('theme-btn').click());
  }

  function levelBlock(parent, g, compact) {
    const top = h('div', 'level-top', null, parent);
    h('span', 'level-name', g.level.name, top);
    h('span', 'level-xp', `${fmt(g.xp)} XP`, top);
    h('p', 'level-tag', g.level.tag, parent);
    if (g.next) {
      meter(parent, g.progress, 'Progression vers le niveau suivant').classList.add('gold');
      h('p', 'tiny muted', `${fmt(g.next.xp - g.xp)} XP avant ${g.next.name}`, parent);
    } else h('p', 'tiny', 'Niveau maximum atteint. Respect.', parent);
    if (compact) {
      const done = g.badges.filter((b) => b.done).length;
      const a = h('button', 'link', `${done}/${g.badges.length} badges débloqués →`, parent);
      a.type = 'button';
      a.addEventListener('click', () => go('goat'));
    }
  }

  /* ---------- Vue : Poids ---------- */
  function viewPoids(root) {
    const m = state.model, now = GT.nowNaive(), col = C();
    const filters = h('div', 'filters', null, root);
    segmented(filters, RANGES, state.poidsRange, (k) => { state.poidsRange = k; render(); }, 'Période');
    const from = rangeStart(state.poidsRange, now);
    const w = m.weights.filter((x) => x.t >= from);
    if (!w.length) { h('p', 'empty card', 'Aucune pesée sur cette période.', root); return; }
    const f = w[0], l = w[w.length - 1];
    const lo = w.reduce((a, b) => (b.poids < a.poids ? b : a)), hi = w.reduce((a, b) => (b.poids > a.poids ? b : a));
    const tiles = h('div', 'tiles', null, root);
    tile(tiles, { label: 'Dernière pesée', value: fmt(l.poids, 1), unit: 'kg', note: GT.fmtDate(l.t) });
    tile(tiles, { label: 'Variation sur la période', value: GT.fmtSigned(l.poids - f.poids), unit: 'kg', note: `depuis le ${GT.fmtDate(f.t)}` });
    tile(tiles, { label: 'Plus bas', value: fmt(lo.poids, 1), unit: 'kg', note: GT.fmtDate(lo.t) });
    tile(tiles, { label: 'Plus haut', value: fmt(hi.poids, 1), unit: 'kg', note: GT.fmtDate(hi.t) });
    tile(tiles, { label: 'Moyenne', value: fmt(w.reduce((a, b) => a + b.poids, 0) / w.length, 1), unit: 'kg', note: plural(w.length, 'pesée', 'pesées') });
    const gs = goalState(m, l.poids);
    if (gs) tile(tiles, { label: `Objectif (${gs.p.phase.toLowerCase()})`, value: fmt(gs.p.cible, 1), unit: 'kg', note: gs.reached ? 'atteint 🏆' : `encore ${GT.fmtSigned(gs.rest)} kg${gs.p.fin ? ' d’ici le ' + GT.fmtDate(gs.p.fin) : ''}` });
    if (gs && gs.p.rythme !== null) tile(tiles, { label: 'Rythme sur 4 semaines', value: m.rate.value !== null ? GT.fmtSigned(m.rate.value, 2) : '–', unit: 'kg/sem.', note: `cible ${GT.fmtSigned(gs.p.rythme, 2)} kg/sem.${m.rate.value === null ? ' · pèse-toi 3-4 fois par semaine' : ''}` });

    const ov = weightOverlay(m, from, now);
    const xDomain = [Math.min(f.t, isFinite(from) ? from : f.t), Math.max(l.t, ov.xEnd)];
    const xData = [xDomain[0], Math.max(l.t, now)];
    const wc = card(root, {
      title: 'Évolution du poids', sub: m.phases.some((p) => p.fin) ? 'kg · les pointillés montrent la trajectoire visée pour chaque objectif' : 'kg · une mesure par pesée',
      table: () => ({ cols: [{ label: 'Date', get: (x) => GT.fmtDate(x.t) }, { label: 'Heure', get: (x) => GT.fmtDate(x.t, 'time') }, { label: 'Poids (kg)', num: true, get: (x) => fmt(x.poids, 1) }], rows: [...w].reverse() }),
    });
    draw(GT.lineChart, wc, { series: [{ name: 'Poids', color: col.s1, points: w.map((x) => ({ x: x.t, y: x.poids })), area: false }], unit: 'kg', refLines: ov.refLines, paths: ov.paths, markers: ov.markers, bands: eventBands(m), xDomain, height: 300 });

    eventsCard(root, m.events.filter((e) => e.fin >= from), 'Événements', 'ce qui explique certaines variations · à compléter dans l’onglet Événements du fichier');

    h('h2', 'section-title', 'Composition corporelle', root);
    h('p', 'section-sub', 'Mesures de ta balance (impédancemètre). Elles varient avec l’hydratation : regarde la tendance, pas une pesée isolée.', root);
    const grid = h('div', 'grid pairs', null, root);
    const METRICS = [
      ['graissePct', 'Graisse', '%', 1, false],
      ['graisseKg', 'Masse grasse', 'kg', 1, false],
      ['maigre', 'Masse maigre', 'kg', 1, true],
      ['msqKg', 'Muscle squelettique', 'kg', 1, true],
      ['eauPct', 'Eau', '%', 1, null],
      ['imc', 'IMC', '', 1, null],
      ['metab', 'Métabolisme de base', 'kcal', 0, null],
      ['ageMetab', 'Âge métabolique', 'ans', 0, false],
      ['obesite', "Degré d'obésité", '%', 1, null],
      ['prot', 'Protéines', '%', 1, null],
      ['visc', 'Graisse viscérale', '', 1, false],
    ];
    METRICS.forEach(([k, name, unit, dec, upGood]) => {
      const pts = w.filter((x) => x[k] !== null && x[k] !== undefined).map((x) => ({ x: x.t, y: x[k] }));
      if (!pts.length) return;
      const d = pts[pts.length - 1].y - pts[0].y;
      const good = upGood === null || Math.abs(d) < 1e-9 ? null : (d > 0) === upGood;
      const c = card(grid, {
        title: name, sub: `${fmt(pts[pts.length - 1].y, dec)} ${unit}`.trim(),
        table: () => ({ cols: [{ label: 'Date', get: (p) => GT.fmtDate(p.x) }, { label: `${name}${unit ? ' (' + unit + ')' : ''}`, num: true, get: (p) => fmt(p.y, dec) }], rows: [...pts].reverse() }),
      });
      const dl = h('p', 'mini-delta ' + (pts.length > 1 && good === true ? 'good' : pts.length > 1 && good === false ? 'bad' : 'neutral'), pts.length > 1 ? `${GT.fmtSigned(d, dec)} ${unit === '%' ? 'pt' : unit} sur la période`.replace('  ', ' ') : `première mesure le ${GT.fmtDate(pts[0].x)}`, c.parentElement.querySelector('.card-head div'));
      dl.title = good === null ? '' : good ? 'dans le bon sens' : 'dans le mauvais sens';
      draw(GT.lineChart, c, { series: [{ name, color: col.s1, points: pts }], yDec: dec, unit, height: 210, xDomain: xData, bands: eventBands(m, false), endLabel: false, maxDots: 40, tipDate: (t) => GT.fmtDate(t) });
    });
    evenGrid(grid);

    phasesSection(root);
    mensurations(root, from, now);

    const tc = card(root, { title: 'Toutes les pesées', sub: 'de la plus récente à la plus ancienne · la couleur de la ligne indique la phase' });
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

  function mensurations(root, from, now) {
    const m = state.model, col = C();
    h('h2', 'section-title', 'Mensurations', root);
    h('p', 'section-sub', 'Le tour de taille dit si la prise de masse reste propre ; épaules, poitrine et bras montrent la carrure qui se construit.', root);
    const all = m.mesures;
    if (!all.length) {
      const c = card(root, { title: 'Pas encore de mesure' });
      h('p', null, 'Ajoute une ligne par semaine dans l’onglet Mensurations de ton fichier Excel, puis réimporte-le depuis l’onglet Données.', c);
      const ul = h('ul', 'rules', null, c);
      h('li', null, 'Tour de taille : au niveau du nombril, le matin à jeun, ventre relâché.', ul);
      h('li', null, 'Épaules : tour complet au point le plus large, bras le long du corps.', ul);
      h('li', null, 'Bras : contracté, au plus gros du biceps. Poitrine et cuisse : au plus large.', ul);
      return;
    }
    const ms = all.filter((x) => x.t >= from);
    // Ratio épaules / taille : la silhouette en V, mesurée le même jour
    const both = all.filter((x) => x.epaules !== null && x.taille !== null);
    if (both.length) {
      const last = both[both.length - 1], firstR = both[0];
      const r = last.epaules / last.taille, r0 = firstR.epaules / firstR.taille;
      const tiles = h('div', 'tiles', null, root);
      tile(tiles, { label: 'Ratio épaules / taille', value: fmt(r, 2), note: `${fmt(last.epaules, 1)} ÷ ${fmt(last.taille, 1)} cm · plus il monte, plus la silhouette est en V`, delta: both.length > 1 ? `${GT.fmtSigned(r - r0, 2)} depuis le ${GT.fmtDate(firstR.t)}` : null, good: both.length > 1 ? r >= r0 : null });
      const lp = lastMeasure(m, 'poitrine');
      if (lp) tile(tiles, { label: 'Poitrine', value: fmt(lp.poitrine, 1), unit: 'cm', note: `mesurée le ${GT.fmtDate(lp.t)}` });
      const lt = lastMeasure(m, 'taille');
      if (lt) tile(tiles, { label: 'Tour de taille', value: fmt(lt.taille, 1), unit: 'cm', note: `mesuré le ${GT.fmtDate(lt.t)} · repère pour garder les abdos` });
    }
    const KEYS = [['taille', 'Tour de taille', false], ['epaules', 'Épaules', true], ['poitrine', 'Poitrine', true], ['cuisse', 'Cuisse', true]];
    const grid = h('div', 'grid pairs', null, root);
    // Bras : droit et gauche sur le même graphique (même unité, une seule échelle)
    const bD = ms.filter((x) => x.brasD !== null).map((x) => ({ x: x.t, y: x.brasD }));
    const bG = ms.filter((x) => x.brasG !== null).map((x) => ({ x: x.t, y: x.brasG }));
    if (bD.length || bG.length) {
      const series = [{ name: 'Bras droit', color: col.s1, points: bD }, { name: 'Bras gauche', color: col.s2, points: bG }].filter((s) => s.points.length);
      const lastBoth = [...ms].reverse().find((x) => x.brasD !== null && x.brasG !== null);
      const c = card(grid, {
        title: 'Bras', sub: series.map((s) => `${s.name.replace('Bras ', '')} ${fmt(s.points[s.points.length - 1].y, 1)} cm`).join(' · '), legend: series.length > 1 ? series : null,
        table: () => ({ cols: [{ label: 'Date', get: (x) => GT.fmtDate(x.t) }, { label: 'Droit (cm)', num: true, get: (x) => (x.brasD !== null ? fmt(x.brasD, 1) : '') }, { label: 'Gauche (cm)', num: true, get: (x) => (x.brasG !== null ? fmt(x.brasG, 1) : '') }], rows: ms.filter((x) => x.brasD !== null || x.brasG !== null).reverse() }),
      });
      if (lastBoth) h('p', 'mini-delta neutral', `écart droit / gauche : ${fmt(Math.abs(lastBoth.brasD - lastBoth.brasG), 1)} cm${Math.abs(lastBoth.brasD - lastBoth.brasG) <= 1.5 ? ' (normal)' : ' (à surveiller)'}`, c.parentElement.querySelector('.card-head div'));
      draw(GT.lineChart, c, { series, yDec: 1, unit: 'cm', height: 210, endLabel: false, tipDate: (t) => GT.fmtDate(t) });
    }
    KEYS.forEach(([k, name, upGood]) => {
      const pts = ms.filter((x) => x[k] !== null).map((x) => ({ x: x.t, y: x[k] }));
      if (!pts.length) return;
      const d = pts[pts.length - 1].y - pts[0].y;
      const good = Math.abs(d) < 0.05 ? null : (d > 0) === upGood;
      const c = card(grid, {
        title: name, sub: `${fmt(pts[pts.length - 1].y, 1)} cm`,
        table: () => ({ cols: [{ label: 'Date', get: (p) => GT.fmtDate(p.x) }, { label: `${name} (cm)`, num: true, get: (p) => fmt(p.y, 1) }], rows: [...pts].reverse() }),
      });
      h('p', 'mini-delta ' + (good === true ? 'good' : good === false ? 'bad' : 'neutral'), pts.length > 1 ? `${GT.fmtSigned(d, 1)} cm sur la période` : `première mesure le ${GT.fmtDate(pts[0].x)}`, c.parentElement.querySelector('.card-head div'));
      draw(GT.lineChart, c, { series: [{ name, color: col.s1, points: pts }], yDec: 1, unit: 'cm', height: 210, endLabel: false, tipDate: (t) => GT.fmtDate(t) });
    });
    evenGrid(grid);
  }

  /* ---------- Vue : Séances ---------- */
  function viewSeances(root) {
    const m = state.model, now = GT.nowNaive(), col = C();
    if (m.sessions.length) { trainingNow(root, m, now); h('h2', 'section-title', 'Tes séances en détail', root); }
    const filters = h('div', 'filters', null, root);
    segmented(filters, RANGES, state.seancesRange, (k) => { state.seancesRange = k; state.sessionsShown = 30; render(); }, 'Période');
    const cats = [...new Set(m.sessions.map((s) => s.categorie))].sort();
    const sel = h('select', 'select', null, filters);
    sel.setAttribute('aria-label', 'Catégorie');
    [['', 'Toutes les catégories'], ...cats.map((c) => [c, c])].forEach(([v, l]) => { const o = h('option', null, l, sel); o.value = v; if (v === state.seancesCat) o.selected = true; });
    sel.addEventListener('change', () => { state.seancesCat = sel.value; state.sessionsShown = 30; render(); });

    const from = rangeStart(state.seancesRange, now);
    const S = m.sessions.filter((s) => s.start >= from && (!state.seancesCat || s.categorie === state.seancesCat));
    if (!S.length) { h('p', 'empty card', 'Aucune séance sur cette période.', root); return; }
    const first = isFinite(from) ? from : S[0].start;
    const weeks = Math.max(1, (now - first) / (7 * DAY));
    const vol = S.reduce((a, s) => a + s.volume, 0);
    const durs = S.filter((s) => s.duree !== null);
    const ids = new Set(S.map((s) => s.id));
    const prs = m.prs.filter((p) => ids.has(p.sid));
    const tiles = h('div', 'tiles', null, root);
    tile(tiles, { label: 'Séances', value: fmt(S.length) });
    tile(tiles, { label: 'Par semaine', value: fmt(S.length / weeks, 1), note: 'en moyenne' });
    tile(tiles, { label: 'Durée moyenne', value: durs.length ? minToH(durs.reduce((a, s) => a + s.duree, 0) / durs.length) : '–' });
    tile(tiles, { label: 'Volume', value: fmt(vol / 1000, 0), unit: 'tonnes', note: `${kgOrT(vol / S.length)} par séance` });
    tile(tiles, { label: 'Séries', value: fmt(S.reduce((a, s) => a + s.series, 0)), note: `${fmt(S.reduce((a, s) => a + s.echec, 0))} à l'échec` });
    tile(tiles, { label: 'Records battus', value: fmt(prs.length) });

    // Calendrier
    const days = new Map();
    S.forEach((s) => {
      const d = GT.dayStart(s.start);
      const cur = days.get(d) || { v: 0, rows: [] };
      cur.v += s.volume || 1;
      cur.rows.push({ color: col.s1, value: s.titre || 'Séance', label: `${s.duree !== null ? minToH(s.duree) + ' · ' : ''}${kgOrT(s.volume)}` });
      days.set(d, cur);
    });
    const cc = card(root, {
      title: 'Calendrier d’entraînement', sub: 'une case par jour · plus la case est foncée, plus le volume est élevé',
      table: () => ({ cols: [{ label: 'Date', get: (s) => GT.fmtDate(s.start) }, { label: 'Séance', get: 'titre' }, { label: 'Volume (kg)', num: true, get: (s) => fmt(s.volume) }], rows: [...S].reverse() }),
    });
    const evIn = m.events.filter((e) => e.fin >= first);
    const inEvent = (day) => evIn.some((e) => day >= GT.dayStart(e.debut) && day <= GT.dayStart(e.fin));
    draw(GT.calendar, cc, { start: first, end: now, values: days, label: 'Calendrier des séances', marked: evIn.length ? inEvent : null, markedLabel: 'Événement (voir ci-dessous)' });
    eventsCard(root, evIn, 'Événements sur la période', 'ils expliquent les semaines plus creuses');

    const grid = h('div', 'grid two', null, root);
    const byMonth = (now - first) / DAY > 200;
    const buckets = [];
    if (byMonth) {
      for (let t = GT.monthStart(first); t <= now; t = GT.addMonths(t, 1)) buckets.push({ t, end: GT.addMonths(t, 1), label: GT.fmtDate(t, 'monthLong'), short: GT.fmtDate(t, 'month').replace('.', '').split(' ')[0] });
    } else {
      for (let t = GT.weekStart(first); t <= now; t += 7 * DAY) buckets.push({ t, end: t + 7 * DAY, label: `Semaine du ${GT.fmtDate(t, 'day')}`, short: GT.fmtDate(t, 'day').replace('.', '') });
    }
    buckets.forEach((b) => { const ss = S.filter((s) => s.start >= b.t && s.start < b.end); b.n = ss.length; b.vol = ss.reduce((a, s) => a + s.volume, 0); b.min = ss.reduce((a, s) => a + (s.duree || 0), 0); });
    const unitLbl = byMonth ? 'mois' : 'semaine';
    const fc = card(grid, {
      title: `Séances par ${unitLbl}`, sub: byMonth ? 'nombre de séances chaque mois' : 'nombre de séances chaque semaine',
      table: () => ({ cols: [{ label: byMonth ? 'Mois' : 'Semaine', get: 'label' }, { label: 'Séances', num: true, get: 'n' }, { label: 'Temps', get: (b) => minToH(b.min) }], rows: [...buckets].reverse() }),
    });
    const avgN = buckets.reduce((a, b) => a + b.n, 0) / buckets.length;
    draw(GT.columnChart, fc, { data: buckets.map((b) => ({ label: b.label, short: b.short, value: b.n, tip: `${plural(b.n, 'séance', 'séances')} · ${minToH(b.min)}` })), color: col.s1, yFmt: (v) => fmt(v), avgLine: { y: avgN, label: 'Moyenne', fmt: (v) => fmt(v, 1) }, goalLine: m.goalSessions ? { y: byMonth ? Math.round((m.goalSessions * 52) / 12) : m.goalSessions, label: 'Objectif' } : null });
    const vc = card(grid, {
      title: `Volume par ${unitLbl}`, sub: 'tonnes soulevées (charge × reps, échauffement compris)',
      table: () => ({ cols: [{ label: byMonth ? 'Mois' : 'Semaine', get: 'label' }, { label: 'Volume (t)', num: true, get: (b) => fmt(b.vol / 1000, 1) }], rows: [...buckets].reverse() }),
    });
    draw(GT.columnChart, vc, { data: buckets.map((b) => ({ label: b.label, short: b.short, value: b.vol / 1000, tip: `${fmt(b.vol / 1000, 1)} t` })), color: col.s1, yFmt: (v) => fmt(v) + ' t' });

    const grid2 = h('div', 'grid two', null, root);
    // Types de séance : chaque catégorie garde toujours la même couleur
    const catCount = {};
    S.forEach((s) => (catCount[s.categorie] = (catCount[s.categorie] || 0) + 1));
    const catData = Object.entries(catCount).sort((a, b) => b[1] - a[1]).map(([k, v]) => {
      const slot = catSlot(k);
      return { label: k, value: v, color: `var(--series-${slot})`, dark: slot === 4, display: plural(v, 'séance', 'séances') };
    });
    const kc = card(grid2, { title: 'Types de séance', sub: 'part de chaque type dans tes séances', table: () => ({ cols: [{ label: 'Catégorie', get: 'label' }, { label: 'Séances', num: true, get: 'value' }, { label: 'Part', num: true, get: (d) => fmt((d.value / S.length) * 100) + ' %' }], rows: catData }) });
    draw(GT.segbar, kc, { data: catData });
    const dow = [0, 0, 0, 0, 0, 0, 0];
    S.forEach((s) => dow[(new Date(s.start).getUTCDay() + 6) % 7]++);
    const names = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
    const dc = card(grid2, { title: 'Jours d’entraînement', sub: 'nombre de séances par jour de la semaine', table: () => ({ cols: [{ label: 'Jour', get: 'label' }, { label: 'Séances', num: true, get: 'value' }], rows: names.map((n, i) => ({ label: n, value: dow[i] })) }) });
    draw(GT.columnChart, dc, { data: names.map((n, i) => ({ label: n, short: n.slice(0, 3), value: dow[i], tip: plural(dow[i], 'séance', 'séances') })), color: col.s1, yFmt: (v) => fmt(v), height: 250, labelEvery: 1, capLabels: true });

    const grp = {};
    let totalSets = 0;
    S.forEach((s) => s.sets.forEach((x) => { if (x.type !== 'échauffement') { grp[x.groupe] = (grp[x.groupe] || 0) + 1; totalSets++; } }));
    const grpData = Object.entries(grp).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v, display: `${fmt(v)} · ${fmt((v / totalSets) * 100)} %` }));
    const gc = card(root, { title: 'Groupes musculaires', sub: `séries de travail (hors échauffement) · ${fmt(weeks > 0 ? totalSets / weeks : 0, 0)} par semaine en moyenne`, table: () => ({ cols: [{ label: 'Groupe', get: 'label' }, { label: 'Séries', num: true, get: 'value' }, { label: 'Par semaine', num: true, get: (d) => fmt(d.value / weeks, 1) }], rows: grpData }) });
    draw(GT.hbars, gc, { data: grpData, color: col.s1, big: true, columns: true });

    const rcb = card(root, { title: 'Derniers records', sub: '1RM estimé : la charge que tu pourrais soulever une seule fois' });
    recordList(rcb, m);
    const lc = card(root, { title: 'Historique des séances', sub: 'clique sur une séance pour voir le détail des exercices' });
    const rows = [...S].reverse();
    GT.table(lc, [
      { label: 'Date', get: (s) => GT.fmtDate(s.start) }, { label: 'Séance', get: 'titre' }, { label: 'Catégorie', get: 'categorie' },
      { label: 'Durée', num: true, get: (s) => (s.duree !== null ? minToH(s.duree) : '') }, { label: 'Exercices', num: true, get: 'exercices' },
      { label: 'Séries', num: true, get: 'series' }, { label: 'Volume', num: true, get: (s) => fmt(s.volume) + ' kg' },
      { label: 'FC moy.', num: true, get: (s) => (s.fc ? fmt(s.fc) + ' bpm' : '') },
    ], rows.slice(0, state.sessionsShown), {
      onRow: (tr, s) => {
        tr.tabIndex = 0;
        tr.classList.add('clickable');
        tr.addEventListener('click', () => openSession(s.id));
        tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSession(s.id); } });
      },
    });
    if (rows.length > state.sessionsShown) {
      const more = h('button', 'ghost', `Afficher plus (${rows.length - state.sessionsShown} restantes)`, lc);
      more.type = 'button';
      more.addEventListener('click', () => { state.sessionsShown += 50; render(); });
    }
  }

  /* ---------- Vue : Exercices ---------- */
  function viewExercices(root) {
    const m = state.model, col = C();
    const exos = [...m.exos.values()];
    if (!exos.length) { h('p', 'empty card', 'Aucun exercice enregistré.', root); return; }
    if (!state.exo || !m.exos.has(state.exo)) {
      state.exo = exos.filter((e) => e.best !== null).sort((a, b) => b.seances - a.seances)[0]?.name || exos[0].name;
    }
    const e = m.exos.get(state.exo);
    const filters = h('div', 'filters', null, root);
    const sel = h('select', 'select wide', null, filters);
    sel.setAttribute('aria-label', 'Exercice');
    const byGroup = {};
    exos.forEach((x) => (byGroup[x.groupe] = byGroup[x.groupe] || []).push(x));
    Object.keys(byGroup).sort().forEach((g) => {
      const og = h('optgroup', null, null, sel);
      og.label = g;
      byGroup[g].sort((a, b) => b.seances - a.seances).forEach((x) => { const o = h('option', null, `${x.name} (${x.seances})`, og); o.value = x.name; if (x.name === state.exo) o.selected = true; });
    });
    sel.addEventListener('change', () => { state.exo = sel.value; render(); });

    const hist = e.history;
    const head = h('div', 'exo-title', null, root);
    h('h2', null, e.name, head);
    h('span', 'pill', e.groupe, head);
    const tiles = h('div', 'tiles', null, root);
    const withBest = hist.filter((x) => x.best !== null);
    if (e.best !== null) {
      tile(tiles, { label: 'Meilleur 1RM estimé', value: fmt(e.best, 1), unit: 'kg', note: GT.fmtDate(e.bestDate) });
      if (withBest.length >= 4) {
        const k = Math.min(3, Math.floor(withBest.length / 2));
        const a = withBest.slice(0, k).reduce((s, x) => s + x.best, 0) / k;
        const b = withBest.slice(-k).reduce((s, x) => s + x.best, 0) / k;
        tile(tiles, { label: 'Progression', value: GT.fmtSigned(((b - a) / a) * 100, 0), unit: '%', note: `${k} premières vs ${k} dernières séances`, delta: null });
      }
    }
    if (e.chargeMax !== null) tile(tiles, { label: 'Charge max', value: fmt(e.chargeMax, e.chargeMax % 1 ? 1 : 0), unit: 'kg' });
    tile(tiles, { label: 'Séances', value: fmt(e.seances), note: plural(e.series, 'série', 'séries') });
    tile(tiles, { label: 'Dernière fois', value: GT.fmtDate(e.last, 'day'), note: daysAgo(e.last, GT.nowNaive()) });
    const totalDist = hist.reduce((a, x) => a + x.distance, 0);
    if (totalDist) tile(tiles, { label: 'Distance totale', value: fmt(totalDist, 1), unit: 'km' });

    let series, unit = 'kg', dec = 1, sub;
    if (e.best !== null) {
      series = [
        { name: '1RM estimé', color: col.s1, points: withBest.map((x) => ({ x: x.t, y: x.best })) },
        { name: 'Charge max', color: col.s2, points: hist.filter((x) => x.chargeMax !== null).map((x) => ({ x: x.t, y: x.chargeMax })) },
      ];
      sub = 'kg · meilleure série de chaque séance';
    } else if (totalDist) {
      series = [{ name: 'Distance', color: col.s1, points: hist.map((x) => ({ x: x.t, y: x.distance })) }]; unit = 'km'; dec = 2; sub = 'km par séance';
    } else if (hist.some((x) => x.duree)) {
      series = [{ name: 'Durée', color: col.s1, points: hist.filter((x) => x.duree).map((x) => ({ x: x.t, y: x.duree / 60 })) }]; unit = 'min'; dec = 1; sub = 'minutes par séance';
    } else {
      series = [{ name: 'Reps max', color: col.s1, points: hist.filter((x) => x.repsMax !== null).map((x) => ({ x: x.t, y: x.repsMax })) }]; unit = 'reps'; dec = 0; sub = 'meilleure série (reps) de chaque séance';
    }
    const pc = card(root, {
      title: 'Progression', sub, legend: series.length > 1 ? series : null,
      table: () => ({ cols: [
        { label: 'Date', get: (x) => GT.fmtDate(x.t) }, { label: 'Séries', num: true, get: 'series' },
        { label: 'Meilleure série', get: (x) => (x.bestSet ? `${fmt(x.bestSet.charge, x.bestSet.charge % 1 ? 1 : 0)} kg × ${x.bestSet.reps}` : '') },
        { label: '1RM estimé', num: true, get: (x) => (x.best !== null ? fmt(x.best, 1) : '') }, { label: 'Charge max', num: true, get: (x) => (x.chargeMax !== null ? fmt(x.chargeMax, 1) : '') },
        { label: 'Reps', num: true, get: 'reps' }, { label: 'Volume (kg)', num: true, get: (x) => fmt(x.volume) },
      ], rows: [...hist].reverse() }),
    });
    // Même fenêtre de temps pour la progression et pour le poids, pour les comparer ligne à ligne
    const xDom = [hist[0].t, hist[hist.length - 1].t];
    if (xDom[1] - xDom[0] < 6 * DAY) { xDom[0] -= 3 * DAY; xDom[1] += 3 * DAY; }
    draw(GT.lineChart, pc, { series, unit, yDec: dec, height: 300, endLabel: series.length === 1 && !state.showWeight, maxDots: 60, xDomain: xDom });
    const card$ = pc.parentElement;
    if (e.best !== null) {
      h('p', 'caption', '1RM estimé : la charge que tu pourrais soulever une seule fois, calculée sur ta meilleure série de 1 à 12 reps avec la formule d’Epley, charge × (1 + reps ÷ 30). Exemple : 60 kg × 10 reps → 80 kg. Charge max : la charge la plus lourde réellement soulevée, quel que soit le nombre de reps.', card$);
    }
    const toggle = h('label', 'toggle', null, card$);
    const cb = h('input', null, null, toggle);
    cb.type = 'checkbox';
    cb.checked = state.showWeight;
    h('span', null, 'Afficher la variation de mon poids sur la même période', toggle);
    cb.addEventListener('change', () => { state.showWeight = cb.checked; render(); });
    if (state.showWeight) {
      const wp = m.weights.filter((x) => x.t >= xDom[0] - DAY && x.t <= xDom[1] + DAY);
      const box = h('div', 'card-extra', null, card$);
      if (wp.length >= 2) {
        const dW = wp[wp.length - 1].poids - wp[0].poids;
        const head = h('p', 'extra-title', null, card$);
        card$.insertBefore(head, box);
        h('strong', null, 'Ton poids sur la même période', head);
        let txt = ` · ${fmt(wp[0].poids, 1)} → ${fmt(wp[wp.length - 1].poids, 1)} kg (${GT.fmtSigned(dW)} kg)`;
        const wb = withBest.filter((x) => x.t >= wp[0].t - DAY && x.t <= wp[wp.length - 1].t + DAY);
        if (wb.length >= 2) txt += ` · 1RM estimé sur ces dates : ${GT.fmtSigned(((wb[wb.length - 1].best - wb[0].best) / wb[0].best) * 100, 0)} %`;
        h('span', 'muted', txt, head);
        if (wp[0].t > xDom[0] + 14 * DAY) h('span', 'muted', ` · pesées disponibles à partir du ${GT.fmtDate(wp[0].t)}`, head);
        draw(GT.lineChart, box, { series: [{ name: 'Poids', color: col.s3, points: wp.map((x) => ({ x: x.t, y: x.poids })) }], unit: 'kg', height: 170, endLabel: false, maxDots: 60, xDomain: xDom, bands: eventBands(m, false) });
      } else h('p', 'muted small', 'Pas assez de pesées sur cette période pour comparer.', box);
    }

    const prs = m.prs.filter((p) => p.exercice === e.name);
    if (prs.length) {
      const rc = card(root, { title: `Records sur cet exercice (${prs.length})` });
      GT.table(rc, [
        { label: 'Date', get: (p) => GT.fmtDate(p.t) }, { label: 'Série', get: (p) => `${fmt(p.set.charge, p.set.charge % 1 ? 1 : 0)} kg × ${p.set.reps}` },
        { label: '1RM estimé', num: true, get: (p) => fmt(p.value, 1) + ' kg' }, { label: 'Gain', num: true, get: (p) => GT.fmtSigned(p.value - p.prev) + ' kg' },
      ], [...prs].reverse());
    }

    h('h2', 'section-title', 'Tous tes records', root);
    const f2 = h('div', 'filters', null, root);
    const gsel = h('select', 'select', null, f2);
    gsel.setAttribute('aria-label', 'Groupe musculaire');
    [['', 'Tous les groupes'], ...Object.keys(byGroup).sort().map((g) => [g, g])].forEach(([v, l]) => { const o = h('option', null, l, gsel); o.value = v; if (v === state.recGroup) o.selected = true; });
    gsel.addEventListener('change', () => { state.recGroup = gsel.value; render(); });
    const rc = card(root, { sub: 'clique sur un exercice pour voir sa progression' });
    const list = exos.filter((x) => !state.recGroup || x.groupe === state.recGroup).sort((a, b) => (b.best || 0) - (a.best || 0) || b.seances - a.seances);
    GT.table(rc, [
      { label: 'Exercice', get: 'name' }, { label: 'Groupe', get: 'groupe' },
      { label: '1RM estimé', num: true, get: (x) => (x.best !== null ? fmt(x.best, 1) + ' kg' : '') }, { label: 'Le', get: (x) => (x.bestDate ? GT.fmtDate(x.bestDate) : '') },
      { label: 'Charge max', num: true, get: (x) => (x.chargeMax !== null ? fmt(x.chargeMax, x.chargeMax % 1 ? 1 : 0) + ' kg' : '') },
      { label: 'Séances', num: true, get: 'seances' }, { label: 'Dernière fois', get: (x) => GT.fmtDate(x.last) },
    ], list, {
      onRow: (tr, x) => {
        tr.tabIndex = 0;
        tr.classList.add('clickable');
        const pick = () => { state.exo = x.name; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
        tr.addEventListener('click', pick);
        tr.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') pick(); });
      },
    });
  }

  /* ---------- Vue : Niveau GOAT ---------- */
  function viewGoat(root) {
    const g = state.model.goat, col = C();
    const top = h('div', 'grid two', null, root);
    const lc = card(top, { title: 'Ton niveau', cls: 'level-card big' });
    levelBlock(lc, g, false);
    const xc = card(top, { title: 'D’où viennent tes XP', table: () => ({ cols: [{ label: 'Source', get: 'label' }, { label: 'XP', num: true, get: 'value' }, { label: 'Règle', get: 'per' }], rows: GT.XP_RULES.map((r) => ({ ...r, value: g.parts[r.key] })) }) });
    GT.hbars(xc, { data: GT.XP_RULES.map((r) => ({ label: r.label, value: g.parts[r.key], display: `${fmt(g.parts[r.key])} XP`, tip: r.per })), color: col.s1 });
    const rules = h('ul', 'rules', null, xc);
    GT.XP_RULES.forEach((r) => h('li', null, `${r.label} : ${r.per}`, rules));

    const ladder = card(root, { title: 'Les niveaux' });
    const ol = h('ol', 'ladder', null, ladder);
    GT.LEVELS.forEach((l, i) => {
      const li = h('li', i < g.index ? 'done' : i === g.index ? 'current' : '', null, ol);
      h('span', 'ladder-mark', i <= g.index ? '✓' : String(i + 1), li).setAttribute('aria-hidden', 'true');
      const t = h('span', 'ladder-main', null, li);
      h('strong', null, l.name, t);
      h('span', 'muted', l.tag, t);
      h('span', 'ladder-xp', `${fmt(l.xp)} XP`, li);
      if (i === g.index) h('span', 'pill gold', 'Tu es ici', li);
    });

    const done = g.badges.filter((b) => b.done).length;
    h('h2', 'section-title', `Badges (${done}/${g.badges.length})`, root);
    const grid = h('div', 'badges', null, root);
    [...g.badges].sort((a, b) => (b.done - a.done) || (b.value / b.goal - a.value / a.goal)).forEach((b) => {
      const el = h('div', 'badge' + (b.done ? ' done' : ''), null, grid);
      h('span', 'badge-icon', b.icon, el).setAttribute('aria-hidden', 'true');
      h('strong', null, b.name, el);
      h('span', 'muted small', b.desc, el);
      if (!b.done) {
        meter(el, b.value / b.goal, b.name);
        h('span', 'tiny muted', b.progressText || `${fmt(Math.min(b.value, b.goal))} / ${fmt(b.goal)}${b.fmt ? ' ' + b.fmt : ''}`, el);
      } else h('span', 'tiny done-label', '✓ Débloqué', el);
    });
  }

  /* ---------- Vue : Sommeil ---------- */
  const hmDur = (min) => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')}`;
  const clock = (min) => { const v = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, '0')} h ${String(v % 60).padStart(2, '0')}`; };
  const medianOf = (arr) => { const v = [...arr].sort((a, b) => a - b), k = Math.floor(v.length / 2); return v.length % 2 ? v[k] : (v[k - 1] + v[k]) / 2; };

  function viewSommeil(root) {
    const m = state.model, now = GT.nowNaive(), col = C(), GOAL = GT.SLEEP_GOAL;
    const all = m.sleep;
    if (!all.length) {
      const c = card(root, { title: 'Pas encore de nuit enregistrée', expand: false });
      h('p', null, 'Une fois par semaine, recopie tes 7 dernières nuits depuis l’écran Sommeil de Samsung Health : heure de coucher, heure de lever et score. Ça prend environ une minute.', c);
      const b = h('button', 'primary', 'Saisir ma semaine de sommeil', c); b.type = 'button';
      b.addEventListener('click', () => { state.entryTab = 'sommeil'; state.sleepOffset = 0; go('donnees'); });
      return;
    }
    const filters = h('div', 'filters', null, root);
    const SR = [['1m', '1 mois', 1], ['3m', '3 mois', 3], ['6m', '6 mois', 6], ['tout', 'Tout', null]];
    state.sleepRange = state.sleepRange || '1m';
    segmented(filters, SR, state.sleepRange, (k) => { state.sleepRange = k; render(); }, 'Période');
    const addB = h('button', 'ghost', '+ Saisir des nuits', filters); addB.type = 'button';
    addB.addEventListener('click', () => { state.entryTab = 'sommeil'; state.sleepOffset = 0; go('donnees'); });
    const r = SR.find((x) => x[0] === state.sleepRange);
    const from = r[2] ? GT.addMonths(now, -r[2]) : -Infinity;
    const N = all.filter((x) => x.jour >= from);
    if (!N.length) { h('p', 'empty card', 'Aucune nuit sur cette période.', root); return; }

    const avg = N.reduce((a, x) => a + x.duree, 0) / N.length;
    const okN = N.filter((x) => x.duree >= GOAL).length;
    const cMed = medianOf(N.map((x) => x.coucherMin)), lMed = medianOf(N.map((x) => x.leverMin));
    const sd = Math.sqrt(N.reduce((a, x) => a + (x.coucherMin - cMed) ** 2, 0) / N.length);
    const scores = N.filter((x) => x.score !== null && x.score !== undefined);
    const tiles = h('div', 'tiles', null, root);
    tile(tiles, { label: 'Durée moyenne', value: hmDur(avg), delta: `${avg >= GOAL ? '+' : '−'}${Math.abs(avg - GOAL) < 60 ? Math.round(Math.abs(avg - GOAL)) + ' min' : hmDur(Math.abs(avg - GOAL))} vs objectif 7 h 30`, good: avg >= GOAL - 10 });
    tile(tiles, { label: 'Nuits à l’objectif', value: `${okN} / ${N.length}`, note: `${fmt((okN / N.length) * 100)} % des nuits ≥ 7 h 30` });
    tile(tiles, { label: 'Coucher', value: clock(cMed), note: 'heure médiane' });
    tile(tiles, { label: 'Lever', value: clock(lMed), note: 'heure médiane' });
    tile(tiles, { label: 'Régularité du coucher', value: `± ${fmt(sd)} min`, note: sd <= 30 ? 'régulier 👍' : sd <= 60 ? 'assez irrégulier' : 'très irrégulier', good: sd <= 30 ? true : sd > 60 ? false : null, delta: null });
    if (scores.length) tile(tiles, { label: 'Score moyen', value: fmt(scores.reduce((a, x) => a + x.score, 0) / scores.length), note: `sur ${plural(scores.length, 'nuit', 'nuits')}` });

    const lab = (x) => GT.fmtDate(x.jour, 'day').replace('.', '');
    const nights = N.map((x) => ({ ...x, label: lab(x), long: `Nuit du ${GT.fmtDate(x.jour - DAY, 'day')} au ${GT.fmtDate(x.jour, 'long')}`, short: x.duree < GOAL }));
    const tableRows = () => ({ cols: [{ label: 'Réveil', get: (x) => GT.fmtDate(x.jour) }, { label: 'Coucher', get: (x) => clock(x.coucherMin) }, { label: 'Lever', get: (x) => clock(x.leverMin) }, { label: 'Durée', num: true, get: (x) => hmDur(x.duree) }, { label: 'Score', num: true, get: (x) => x.score ?? '' }], rows: [...nights].reverse() });
    // Longues périodes : une barre par semaine ou par mois (médiane), sinon une barre par nuit
    const mean = (arr) => arr.reduce((a, v) => a + v, 0) / arr.length;
    const span = (N[N.length - 1].jour - N[0].jour) / DAY;
    const mode = N.length <= 100 ? 'nuit' : span <= 400 ? 'semaine' : 'mois';
    let bars = nights;
    if (mode !== 'nuit') {
      const by = new Map();
      nights.forEach((x) => { const k = mode === 'mois' ? GT.monthStart(x.jour) : GT.weekStart(x.jour); if (!by.has(k)) by.set(k, []); by.get(k).push(x); });
      bars = [...by].map(([k, a]) => {
        const du = Math.round(mean(a.map((x) => x.duree)));
        return { jour: k, duree: du, short: du < GOAL, coucherMin: Math.round(medianOf(a.map((x) => x.coucherMin))), leverMin: Math.round(medianOf(a.map((x) => x.leverMin))), score: null, n: a.length,
          label: mode === 'mois' ? GT.fmtDate(k, 'month').replace('.', '') : GT.fmtDate(k, 'day').replace('.', ''), long: `${mode === 'mois' ? GT.fmtDate(k, 'monthLong') : 'Semaine du ' + GT.fmtDate(k, 'day')} (${plural(a.length, 'nuit', 'nuits')})` };
      });
    }
    const per = mode === 'nuit' ? 'nuit' : mode;
    const g = h('div', 'grid two', null, root);
    const dc = card(g, { title: mode === 'nuit' ? 'Durée de chaque nuit' : `Durée moyenne par ${mode}`, sub: 'heures · en orange, sous l’objectif de 7 h 30', table: tableRows });
    draw(GT.columnChart, dc, { data: bars.map((x) => ({ label: x.long, short: x.label, value: x.duree / 60, tip: hmDur(x.duree), color: x.short ? col.s2 : col.s1 })), yFmt: (v) => fmt(v, v % 1 ? 1 : 0) + ' h', goalLine: { y: GOAL / 60, label: 'Objectif', fmt: () => '7 h 30' }, avgLine: { y: avg / 60, label: 'Moyenne', fmt: () => hmDur(avg) }, height: 250 });
    const hc = card(g, { title: 'Horaires', sub: `une barre par ${per}, du coucher (en haut) au lever (en bas)${mode === 'nuit' ? '' : ' · médianes'}`, table: tableRows });
    draw(GT.sleepChart, hc, { nights: bars, color: col.s1, colorShort: col.s2, label: 'Heures de coucher et de lever' });

    // Phases de sommeil (montre)
    const ph = N.filter((x) => x.leger !== null && x.leger !== undefined && x.rem !== null && x.rem !== undefined);
    if (ph.length) {
      const av = (k) => Math.round(mean(ph.map((x) => x[k] || 0)));
      const data = [['Profond', 'profond', 1], ['Léger', 'leger', 2], ['Paradoxal (rêves)', 'rem', 3], ['Éveil', 'eveil', 4]].map(([label, k, s]) => ({ label, value: av(k), color: `var(--series-${s})`, dark: s === 4, display: hmDur(av(k)) }));
      const pc = card(root, { title: 'Phases de sommeil', sub: `nuit moyenne sur ${plural(ph.length, 'nuit mesurée', 'nuits mesurées')} par la montre`, table: () => ({ cols: [{ label: 'Phase', get: 'label' }, { label: 'Durée moyenne', num: true, get: 'display' }], rows: data }) });
      draw(GT.segbar, pc, { data });
    }

    // Score et récupération : une courbe par mesure
    const METR = [['score', 'Score de sommeil', '', 'donné par Samsung Health'], ['energie', 'Score d’énergie', '', 'forme du jour estimée par Samsung Health'], ['fcNuit', 'Cœur pendant le sommeil', 'bpm', 'plus bas = mieux récupéré, en général'], ['vfc', 'Variabilité cardiaque (VFC)', 'ms', 'plus haut = mieux récupéré, en général']];
    const mg = h('div', 'grid pairs', null, root);
    METR.forEach(([k, title, unit, sub]) => {
      const src = N.filter((x) => x[k] !== null && x[k] !== undefined);
      if (src.length < 2) return;
      let pts = src.map((x) => ({ x: x.jour, y: x[k] }));
      if (mode !== 'nuit') { const by = new Map(); src.forEach((x) => { const q = mode === 'mois' ? GT.monthStart(x.jour) : GT.weekStart(x.jour); if (!by.has(q)) by.set(q, []); by.get(q).push(x[k]); }); pts = [...by].map(([q, a]) => ({ x: q, y: mean(a) })); }
      const mc = card(mg, { title, sub: `${sub} · moyenne ${fmt(mean(src.map((x) => x[k])))}${unit ? ' ' + unit : ''}${mode === 'nuit' ? '' : ` · un point par ${mode}`}`, table: () => ({ cols: [{ label: 'Date', get: (p) => GT.fmtDate(p.x) }, { label: title, num: true, get: (p) => fmt(p.y) }], rows: [...pts].reverse() }) });
      draw(GT.lineChart, mc, { series: [{ name: title, color: col.s1, points: pts }], yDec: 0, unit, height: 200, maxDots: 40, endLabel: false, tipDate: (t) => (mode === 'mois' ? GT.fmtDate(t, 'monthLong') : mode === 'semaine' ? 'Semaine du ' + GT.fmtDate(t, 'day') : GT.fmtDate(t)) });
    });
    evenGrid(mg);

    // Sommeil et séances : la séance du jour comparée selon la nuit d'avant
    const byDay = new Map(all.map((x) => [x.jour, x]));
    const pairs = m.sessions.map((s) => ({ s, n: byDay.get(GT.dayStart(s.start)) })).filter((p) => p.n && p.n.fin <= p.s.start);
    const lc = card(root, { title: 'Sommeil et séances', sub: 'la séance du jour selon la nuit d’avant · sur tout l’historique', expand: false });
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
    const m = state.model, col = C();
    const years = [...new Set(m.sessions.map((s) => yearOf(s.start)))].sort();
    if (!years.length) { h('p', 'empty card', 'Pas encore de séance.', root); return; }
    if (!state.retroYear || !years.includes(state.retroYear)) state.retroYear = years[years.length - 1];
    const y = state.retroYear;
    const filters = h('div', 'filters', null, root);
    segmented(filters, years.map((v) => [v, String(v)]), y, (k) => { state.retroYear = k; render(); }, 'Année');
    const st = yearStats(m, y);
    const prev = years.includes(y - 1) ? yearStats(m, y - 1) : null;
    const S = st.S;
    if (!S.length) { h('p', 'empty card', 'Aucune séance cette année.', root); return; }
    const partial = y === yearOf(GT.nowNaive());
    const first = S[0].start;

    // 1. Le bilan
    const hero = h('section', 'retro-hero', null, root);
    h('p', 'eyebrow', `Rétrospective ${y}${partial ? ' · année en cours' : ''}`, hero);
    h('h1', null, `Ton année ${y} en chiffres`, hero);
    if (first > Date.UTC(y, 0, 15)) h('p', 'sub', `depuis ta première séance de l’année, le ${GT.fmtDate(first)}`, hero);
    const grid = h('div', 'retro-stats', null, hero);
    const stat = (label, v, cur, old, f = (x) => fmt(x)) => {
      const c = h('div', 'retro-stat', null, grid);
      h('span', 'retro-num', v, c);
      h('span', 'retro-lab', label, c);
      if (old !== undefined && old !== null && old > 0) {
        const d = ((cur - old) / old) * 100;
        h('span', 'retro-delta ' + (d >= 0 ? 'up' : 'down'), `${d >= 0 ? '▲' : '▼'} ${fmt(Math.abs(d))} % vs ${y - 1}`, c);
      }
    };
    stat('séances', fmt(st.count), st.count, prev && prev.count);
    stat('heures', fmt(st.hours, 0), st.hours, prev && prev.hours);
    stat('séries', fmt(st.series), st.series, prev && prev.series);
    stat('répétitions', fmt(st.reps), st.reps, prev && prev.reps);
    stat('records battus', fmt(st.prs.length), st.prs.length, prev && prev.prs.length);
    stat("semaines d'affilée", fmt(st.streak), st.streak, prev && prev.streak);
    stat('tonnes soulevées', fmt(st.volume / 1000, 0), st.volume, prev && prev.volume);
    if (prev) h('p', 'tiny muted', `Comparaison avec ${y - 1}${yearOf(m.sessions[0].start) === y - 1 && m.sessions[0].start > Date.UTC(y - 1, 0, 15) ? ` (commencée le ${GT.fmtDate(m.sessions[0].start)})` : ''}.`, hero);

    // 2. Créneau et jour favoris
    const g2 = h('div', 'grid two', null, root);
    const hours = Array(24).fill(0);
    S.forEach((s) => hours[new Date(s.start).getUTCHours()]++);
    const SLOTS = [['Le matin', 5, 11], ['Le midi', 11, 14], ["L'après-midi", 14, 18], ['Le soir', 18, 24]];
    const slotN = SLOTS.map(([l, a, b]) => ({ l, a, b, n: hours.slice(a, b).reduce((x, v) => x + v, 0) }));
    const fav = slotN.reduce((a, b) => (b.n > a.n ? b : a));
    const cc = card(g2, {
      title: 'Ton créneau favori', sub: 'heure de début de tes séances',
      table: () => ({ cols: [{ label: 'Créneau', get: 'l' }, { label: 'Séances', num: true, get: 'n' }, { label: 'Part', num: true, get: (x) => fmt((x.n / S.length) * 100) + ' %' }], rows: slotN }),
    });
    // Médiane plutôt que moyenne : les séances du midi ne tirent pas la valeur vers le bas
    const median = (arr) => { const v = [...arr].sort((a, b) => a - b), k = Math.floor(v.length / 2); return v.length % 2 ? v[k] : (v[k - 1] + v[k]) / 2; };
    const startMin = median(S.map((s) => { const d = new Date(s.start); return d.getUTCHours() * 60 + d.getUTCMinutes(); }));
    const hm = (mins) => `${Math.floor(mins / 60)} h ${String(Math.round(mins % 60)).padStart(2, '0')}`;
    draw(GT.clock, cc, { hours, color: col.s1, arc: [fav.a, fav.b], avg: startMin / 60, center: [fav.l, `${fmt((fav.n / S.length) * 100)} % de tes séances`], label: 'Séances par heure de début' });
    const durs = S.filter((s) => s.duree !== null);
    const avgRow = h('div', 'retro-avg', null, cc.parentElement);
    const avgItem = (icon, label, value) => { const d = h('div', null, null, avgRow); h('span', 'retro-avg-icon', icon, d).setAttribute('aria-hidden', 'true'); h('strong', null, value, d); h('span', 'muted small', label, d); };
    avgItem('🕒', 'heure médiane de début (aiguille dorée) : la moitié de tes séances commence avant', hm(startMin));
    if (durs.length) avgItem('⏱️', 'durée médiane d’une séance', hm(median(durs.map((s) => s.duree))));
    const dow = [0, 0, 0, 0, 0, 0, 0];
    S.forEach((s) => dow[(new Date(s.start).getUTCDay() + 6) % 7]++);
    const names = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
    const top = Math.max(...dow);
    const favDays = names.filter((_, i) => dow[i] === top);
    const dc = card(g2, {
      title: 'Ton jour préféré', sub: `${favDays.join(' et ')} · ${plural(top, 'séance', 'séances')}`,
      table: () => ({ cols: [{ label: 'Jour', get: 'l' }, { label: 'Séances', num: true, get: 'n' }], rows: names.map((l, i) => ({ l, n: dow[i] })) }),
    });
    h('div', 'retro-big', favDays.join(' & '), dc);
    const dcol = h('div', null, null, dc);
    draw(GT.columnChart, dcol, { data: names.map((n, i) => ({ label: n, short: n.slice(0, 3), value: dow[i], tip: plural(dow[i], 'séance', 'séances'), color: dow[i] === top ? css('--sign-bar') : col.s1 })), yFmt: (v) => fmt(v), height: 200, labelEvery: 1, capLabels: true });

    // 3. Les muscles qui ont porté la charge (séries de travail)
    const AX = [['Dos', ['Dos']], ['Torse', ['Pectoraux']], ['Tronc', ['Abdos / gainage']], ['Épaules', ['Épaules']], ['Bras', ['Biceps', 'Triceps', 'Avant-bras / prise']], ['Jambes', ['Jambes']]];
    const work = st.sets.filter((x) => x.type !== 'échauffement');
    const axes = AX.map(([label, gs]) => ({ label, value: work.filter((x) => gs.includes(x.groupe)).length }));
    const totalW = axes.reduce((a, x) => a + x.value, 0) || 1;
    const ranked = [...axes].sort((a, b) => b.value - a.value);
    ranked.slice(0, 3).forEach((a) => (a.top = true));
    axes.forEach((a) => (a.display = `${fmt(a.value)} séries · ${fmt((a.value / totalW) * 100)} %`));
    const g3 = h('div', 'grid two', null, root);
    const rc = card(g3, {
      title: 'Ils ont porté la charge', sub: `${ranked.slice(0, 3).map((a) => a.label).join(', ')} · séries de travail par zone`,
      table: () => ({ cols: [{ label: 'Zone', get: 'label' }, { label: 'Séries', num: true, get: 'value' }, { label: 'Part', num: true, get: (a) => fmt((a.value / totalW) * 100) + ' %' }], rows: ranked }),
    });
    draw(GT.radar, rc, { axes, color: col.s1, label: 'Séries de travail par zone musculaire' });
    const weakest = ranked[ranked.length - 1];
    h('p', 'caption', `Zone la moins travaillée : ${weakest.label} (${fmt((weakest.value / totalW) * 100)} % des séries).`, rc.parentElement);

    // 4. Les exercices phares
    const perEx = {};
    st.sets.forEach((x) => (perEx[x.exercice] = (perEx[x.exercice] || 0) + 1));
    const topEx = Object.entries(perEx).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const ec = card(g3, { title: 'Tes exercices phares', sub: 'nombre de séries dans l’année', table: () => ({ cols: [{ label: 'Exercice', get: 0 }, { label: 'Séries', num: true, get: 1 }], rows: topEx }) });
    const list = h('ol', 'retro-top', null, ec);
    topEx.forEach(([name, n], i) => {
      const li = h('li', i === 0 ? 'first' : '', null, list);
      h('span', 'retro-rank', String(i + 1), li);
      const mid = h('span', 'retro-ex', null, li);
      h('strong', null, name, mid);
      const bar = h('span', 'retro-bar', null, mid);
      bar.style.width = (n / topEx[0][1]) * 100 + '%';
      h('span', 'retro-n', `${fmt(n)} séries`, li);
    });

    // 5. Les plus grosses progressions de charge (1re séance de l'année → charge max de l'année)
    const prog = [];
    m.exos.forEach((e) => {
      const hy = e.history.filter((x) => yearOf(x.t) === y && x.chargeMax !== null && x.chargeMax > 0);
      if (hy.length < 2) return;
      const startC = hy[0].chargeMax;
      const best = hy.reduce((a, b) => (b.chargeMax > a.chargeMax ? b : a));
      if (best.chargeMax > startC) prog.push({ name: e.name, from: startC, to: best.chargeMax, d: best.chargeMax - startC, pct: (best.chargeMax - startC) / startC, t: best.t });
    });
    prog.sort((a, b) => b.d - a.d);
    const g4 = h('div', 'grid two', null, root);
    const pc = card(g4, { title: `${plural(st.prs.length, 'record battu', 'records battus')}`, sub: 'tes plus grosses progressions de charge sur l’année', table: () => ({ cols: [{ label: 'Exercice', get: 'name' }, { label: 'Début d’année', num: true, get: (p) => fmt(p.from, 1) + ' kg' }, { label: 'Max', num: true, get: (p) => fmt(p.to, 1) + ' kg' }, { label: 'Gain', num: true, get: (p) => GT.fmtSigned(p.d) + ' kg' }], rows: prog }) });
    const pl = h('ul', 'retro-prog', null, pc);
    prog.slice(0, 5).forEach((p) => {
      const li = h('li', null, null, pl);
      h('span', 'medal', '🏅', li).setAttribute('aria-hidden', 'true');
      const mid = h('span', null, null, li);
      h('strong', null, p.name, mid);
      const line = h('span', 'retro-fromto', null, mid);
      h('span', 'muted', `${fmt(p.from, p.from % 1 ? 1 : 0)} → `, line);
      h('b', null, `${fmt(p.to, p.to % 1 ? 1 : 0)} kg`, line);
      h('span', 'gain', `${GT.fmtSigned(p.d)} kg`, li);
    });

    // 6. Les séances marquantes
    const prBy = {};
    st.prs.forEach((p) => (prBy[p.sid] = (prBy[p.sid] || 0) + 1));
    const mostPr = Object.entries(prBy).sort((a, b) => b[1] - a[1])[0];
    const longest = S.filter((s) => s.duree !== null).reduce((a, b) => (b.duree > a.duree ? b : a), S[0]);
    const heaviest = S.reduce((a, b) => (b.volume > a.volume ? b : a));
    const mc = card(g4, { title: 'Séances marquantes', sub: 'clique pour revoir le détail', expand: false });
    const ml = h('div', 'retro-moments', null, mc);
    const moment = (icon, label, value, s) => {
      if (!s) return;
      const b = h('button', 'retro-moment', null, ml);
      b.type = 'button';
      h('span', 'retro-moment-icon', icon, b).setAttribute('aria-hidden', 'true');
      h('span', 'retro-lab', label, b);
      h('strong', 'retro-moment-val', value, b);
      h('span', 'muted small', `${s.titre} · ${GT.fmtDate(s.start, 'day')}`, b);
      b.addEventListener('click', () => openSession(s.id));
    };
    if (mostPr) moment('🏆', 'Le plus de records', plural(mostPr[1], 'record', 'records'), m.byId.get(+mostPr[0]));
    moment('⏱️', 'La plus longue', minToH(longest.duree || 0), longest);
    moment('🏋️', 'La plus lourde', kgOrT(heaviest.volume), heaviest);

    // 7. Mois par mois
    const months = Array.from({ length: 12 }, (_, i) => {
      const ss = S.filter((s) => new Date(s.start).getUTCMonth() === i);
      return { i, n: ss.length, vol: ss.reduce((a, s) => a + s.volume, 0) };
    });
    const bestM = months.reduce((a, b) => (b.n > a.n ? b : a));
    const mName = (i) => GT.fmtDate(Date.UTC(y, i, 1), 'monthLong').split(' ')[0];
    const yc = card(root, {
      title: 'Mois par mois', sub: `ton mois le plus actif : ${mName(bestM.i)} (${plural(bestM.n, 'séance', 'séances')})`,
      table: () => ({ cols: [{ label: 'Mois', get: (x) => mName(x.i) }, { label: 'Séances', num: true, get: 'n' }, { label: 'Volume (t)', num: true, get: (x) => fmt(x.vol / 1000, 1) }], rows: months }),
    });
    draw(GT.columnChart, yc, { data: months.map((x) => ({ label: mName(x.i), short: GT.fmtDate(Date.UTC(y, x.i, 1), 'month').split(' ')[0].replace('.', ''), value: x.n, tip: `${plural(x.n, 'séance', 'séances')} · ${kgOrT(x.vol)}`, color: x.i === bestM.i ? css('--sign-bar') : col.s1 })), yFmt: (v) => fmt(v), height: 230, capLabels: true });
    retroSleep(root, m, y);
    eventsCard(root, m.events.filter((e) => yearOf(e.debut) === y || yearOf(e.fin) === y), `Ce qui a marqué ${y}`, 'tes événements de l’année');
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
    const col = C(), GOAL = GT.SLEEP_GOAL;
    const mean = (arr) => arr.reduce((a, v) => a + v, 0) / arr.length;
    const dur = (arr) => mean(arr.map((x) => x.duree)), okP = (arr) => (arr.filter((x) => x.duree >= GOAL).length / arr.length) * 100, bed = (arr) => medianOf(arr.map((x) => x.coucherMin));
    const cmp = P.length >= 150; // comparaison seulement si l'année d'avant est assez complète
    const mins = (d) => `${d >= 0 ? '+' : '−'}${Math.round(Math.abs(d))} min vs ${y - 1}`;
    h('h2', 'section-title', `Tes nuits en ${y}`, root);
    h('p', 'section-sub', `Sur ${plural(N.length, 'nuit enregistrée', 'nuits enregistrées')} : les nuits sans montre ne comptent pas.`, root);
    const tiles = h('div', 'tiles', null, root);
    tile(tiles, { label: 'Nuit moyenne', value: hmDur(dur(N)), delta: cmp ? mins(dur(N) - dur(P)) : null, good: Math.abs(dur(N) - (cmp ? dur(P) : dur(N))) < 1 ? null : dur(N) > dur(P) });
    tile(tiles, { label: 'Temps passé au lit', value: fmt((dur(N) * N.length) / 1440, 0), unit: 'jours', note: `${fmt((dur(N) * N.length) / 60, 0)} heures` });
    tile(tiles, { label: 'Nuits à l’objectif', value: `${fmt(okP(N))} %`, note: `${N.filter((x) => x.duree >= GOAL).length} nuits d’au moins 7 h 30${cmp ? ` · ${fmt(okP(P))} % en ${y - 1}` : ''}` });
    tile(tiles, { label: 'Heure de coucher', value: clock(bed(N)), note: `médiane${cmp ? ` · ${clock(bed(P))} en ${y - 1}` : ''}` });
    const isWe = (x) => { const d = new Date(x.jour).getUTCDay(); return d === 0 || d === 6; };
    const we = N.filter(isWe), wd = N.filter((x) => !isWe(x));
    if (we.length && wd.length) tile(tiles, { label: 'Coucher le week-end', value: clock(bed(we)), note: `contre ${clock(bed(wd))} en semaine` });
    const sc = N.filter((x) => x.score !== null && x.score !== undefined);
    if (sc.length) tile(tiles, { label: 'Score moyen', value: fmt(mean(sc.map((x) => x.score))), note: `sur ${plural(sc.length, 'nuit', 'nuits')}` });

    const g = h('div', 'grid two', null, root);
    const months = Array.from({ length: 12 }, (_, i) => { const a = N.filter((x) => new Date(x.jour).getUTCMonth() === i); return { i, n: a.length, d: a.length ? dur(a) : 0, c: a.length ? bed(a) : null }; });
    const solid = months.filter((x) => x.n >= 10), best = solid.length ? solid.reduce((a, b) => (b.d > a.d ? b : a)) : null;
    const mName = (i) => GT.fmtDate(Date.UTC(y, i, 1), 'monthLong').split(' ')[0];
    const mc = card(g, { title: 'Ton sommeil mois par mois', sub: best ? `durée moyenne · ton meilleur mois : ${mName(best.i)} (${hmDur(best.d)})` : 'durée moyenne', table: () => ({ cols: [{ label: 'Mois', get: (x) => mName(x.i) }, { label: 'Nuits', num: true, get: 'n' }, { label: 'Durée moyenne', num: true, get: (x) => (x.n ? hmDur(x.d) : '') }, { label: 'Coucher', num: true, get: (x) => (x.n ? clock(x.c) : '') }], rows: months }) });
    draw(GT.columnChart, mc, { data: months.map((x) => ({ label: mName(x.i), short: GT.fmtDate(Date.UTC(y, x.i, 1), 'month').split(' ')[0].replace('.', ''), value: x.d / 60, tip: x.n ? `${hmDur(x.d)} · ${plural(x.n, 'nuit', 'nuits')}` : 'aucune nuit', color: best && x.i === best.i ? css('--sign-bar') : col.s1 })), yFmt: (v) => fmt(v, v % 1 ? 1 : 0) + ' h', height: 230, goalLine: { y: GOAL / 60, label: 'Objectif', fmt: () => '7 h 30' } });

    const nc = card(g, { title: 'Nuits marquantes', sub: 'les extrêmes de l’année', expand: false });
    const box = h('div', 'retro-moments two', null, nc);
    const night = (icon, label, value, x) => {
      const b = h('div', 'retro-moment static', null, box);
      h('span', 'retro-moment-icon', icon, b).setAttribute('aria-hidden', 'true');
      h('span', 'retro-lab', label, b);
      h('strong', 'retro-moment-val', value, b);
      h('span', 'muted small', `${GT.fmtDate(x.jour - DAY, 'day')} → ${GT.fmtDate(x.jour, 'day')} · ${clock(x.coucherMin)} – ${clock(x.leverMin)}`, b);
    };
    const pick = (arr, k, max = true) => arr.reduce((a, b) => ((max ? b[k] > a[k] : b[k] < a[k]) ? b : a));
    // Nuit la plus courte : sans celles où la montre a perdu le suivi (trou de plus de 90 min)
    const whole = N.filter((x) => (x.fin - x.debut) / 60000 - x.duree <= 90);
    const long = pick(N, 'duree'), short = pick(whole.length ? whole : N, 'duree', false);
    night('🛌', 'La plus longue', hmDur(long.duree), long);
    night('🥱', 'La plus courte', hmDur(short.duree), short);
    if (sc.length) { const s = pick(sc, 'score'); night('😴', 'Le meilleur score', `${fmt(s.score)} / 100`, s); }
    const en = N.filter((x) => x.energie); if (en.length) { const s = pick(en, 'energie'); night('⚡', 'Le plus d’énergie au réveil', `${fmt(s.energie)} / 100`, s); }
  }

  /* ---------- Vue : Données ---------- */
  function viewDonnees(root) {
    const m = state.model, meta = state.meta || {};
    if (!m) { viewWelcome(root); return; }

    // 1. Nouveaux exports
    const ic = card(root, { title: 'Ajouter mes nouveaux exports', sub: 'En fichier ou en texte : seul ce qui manque est ajouté.', expand: false });
    exportsZone(ic);
    const help = h('details', 'help', null, ic);
    h('summary', null, 'Comment exporter depuis le téléphone ?', help);
    const ul = h('ul', 'rules', null, help);
    h('li', null, 'Hevy : Profil → Réglages (⚙️) → Exporter et importer des données → Exporter les entraînements. Enregistre le fichier, puis choisis-le ici.', ul);
    h('li', null, 'Balance : dans l’app de la balance, exporte tes mesures (fichier okok-…-weight.xls), puis choisis-le ici.', ul);
    h('li', null, 'Sommeil Samsung Health (facultatif, l’export est long) : Réglages → Télécharger les données personnelles, puis choisis ensemble les fichiers …shealth.sleep…, …sleep_stage… et …vitality_score… du dossier Download/Samsung Health.', ul);
    h('li', null, 'Tu peux choisir plusieurs fichiers en même temps.', ul);

    // 2. Sauvegarde
    const bs = backupState();
    const sc = card(root, { title: 'Sauvegarde Excel', sub: 'Une copie complète de tes données, à ranger dans Google Drive pour la retrouver sur PC.', expand: false });
    const st = h('p', 'backup-status ' + (bs.pending ? (bs.age === null || bs.age >= 7 ? 'warn' : 'todo') : 'ok'), null, sc);
    st.textContent = bs.at
      ? `${bs.pending ? '⚠️ Des modifications ne sont pas encore sauvegardées.' : '✓ Tout est sauvegardé.'} Dernière sauvegarde : ${new Date(bs.at).toLocaleString('fr-FR')}.`
      : '⚠️ Aucune sauvegarde pour l’instant.';
    const row = h('div', 'btn-row', null, sc);
    const canShare = !!(navigator.canShare && window.File && navigator.canShare({ files: [new File([''], 'x.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })] }));
    const msg = h('p', 'import-msg', null, sc);
    msg.setAttribute('role', 'status');
    const run = async (share) => {
      msg.className = 'import-msg'; msg.textContent = 'Préparation du fichier…';
      try { await makeBackup(share); msg.textContent = '✓ Sauvegarde prête : GOATrack_base.xlsx'; msg.classList.add('ok'); setTimeout(render, 900); }
      catch (err) { if (err && err.name === 'AbortError') { msg.textContent = 'Partage annulé.'; return; } msg.textContent = '✗ ' + (err.message || 'Échec de la sauvegarde.'); msg.classList.add('err'); }
    };
    if (canShare) { const b1 = h('button', 'primary', 'Envoyer vers Drive…', row); b1.type = 'button'; b1.addEventListener('click', () => run(true)); }
    const b2 = h('button', canShare ? 'ghost' : 'primary', 'Télécharger le fichier', row); b2.type = 'button'; b2.addEventListener('click', () => run(false));
    h('p', 'tiny muted', canShare
      ? '« Envoyer vers Drive » ouvre le menu de partage : choisis Drive. Le fichier s’appelle toujours GOATrack_base.xlsx ; dans Drive, supprime l’ancien pour ne garder que le dernier.'
      : 'Le fichier s’appelle toujours GOATrack_base.xlsx. Le téléphone peut ajouter « (1) » s’il existe déjà : garde le plus récent.', sc);

    // 3. Exercices à classer
    const todo = Object.keys(state.base.groups).filter((e) => state.base.groups[e] === 'À classer').sort();
    if (todo.length) {
      const tc = card(root, { title: `Exercices à classer (${todo.length})`, sub: 'Choisis le groupe musculaire des nouveaux exercices.', expand: false });
      todo.forEach((e) => {
        const r = h('div', 'classify', null, tc);
        h('span', null, e, r);
        const sel = h('select', 'select', null, r);
        sel.setAttribute('aria-label', `Groupe musculaire de ${e}`);
        [['À classer', 'Choisir…'], ...GT.GROUPS.map((g) => [g, g])].forEach(([v, l]) => { const o = h('option', null, l, sel); o.value = v; });
        sel.addEventListener('change', () => { if (sel.value !== 'À classer') { state.base.groups[e] = sel.value; commit(); } });
      });
    }

    // 4. Saisie rapide
    quickEntry(root);

    // 5. Installation
    if (!installed()) {
      const nc = card(root, { title: 'Installer l’app', sub: 'GOATrack parmi tes applications, en plein écran et hors connexion. Tes données déjà enregistrées dans ce navigateur sont conservées.', expand: false });
      const b = h('button', 'primary', 'Installer GOATrack', nc); b.type = 'button'; b.addEventListener('click', installApp);
    }

    // 6. Restauration et infos
    const rc = card(root, { title: 'Restaurer depuis un fichier Excel', sub: 'Remplace toutes les données de cet appareil par celles du fichier (par exemple ta sauvegarde depuis Drive, ou le fichier modifié sur PC).', expand: false });
    importZone(rc, true);
    const c = card(root, { title: 'Données sur cet appareil', expand: false });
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
    clear.addEventListener('click', async () => {
      if (confirm('Effacer toutes les données de cet appareil ? Seule ta sauvegarde Excel permettra de les retrouver.')) {
        await GT.clear(); state.model = null; state.base = null; state.meta = null; go('accueil');
      }
    });
    const pc = card(root, { title: 'Confidentialité', expand: false });
    h('p', null, 'Tes données restent sur cet appareil, dans la base du navigateur. Rien n’est envoyé sur internet : l’app en ligne ne fournit que le code. La sauvegarde Excel va uniquement là où tu l’envoies.', pc);
  }

  /** Enregistre si besoin, puis affiche le compte rendu de l'import. */
  async function finish(lines, changed) {
    if (changed) await commit();
    const box = document.querySelector('.import-result') ;
    box.replaceChildren();
    lines.forEach((l) => {
      const d = h('div', 'import-line ' + (l.ok ? (l.warn ? 'warn' : 'ok') : 'err'), null, box);
      h('strong', null, (l.ok ? '✓ ' : '✗ ') + l.text, d);
      if (l.items && l.items.length) { const u = h('ul', null, null, d); l.items.slice(0, 12).forEach((x) => h('li', null, x, u)); if (l.items.length > 12) h('li', 'muted', `… et ${l.items.length - 12} autres`, u); }
    });
    if (!changed && lines.every((l) => l.ok)) h('p', 'muted small', 'Rien de nouveau : tout était déjà là.', box);
    if (changed) h('p', 'muted small', 'Pense à faire une sauvegarde Excel (juste en dessous).', box);
    box.scrollIntoView({ block: 'nearest' });
  }

  /** Texte copié depuis Hevy : lecture en direct, durée et FC à compléter, puis ajout. */
  function hevyText(parent) {
    const f = h('form', 'paste', null, parent);
    const lab = h('label', null, 'Ou colle le texte de tes séances Hevy', f); lab.htmlFor = 'hevy-text';
    h('p', 'muted small', 'Dans Hevy, ouvre la séance, puis Partager → Copier le texte. Tu peux en coller plusieurs à la suite.', f);
    const ta = h('textarea', null, null, f);
    ta.id = 'hevy-text'; ta.rows = 4; ta.spellcheck = false; ta.placeholder = 'Dos / Biceps\nLe mardi 15 déc. 2026 à 17:38\n…';
    const prev = h('div', 'paste-prev', null, f); prev.setAttribute('aria-live', 'polite');
    const row = h('div', 'btn-row', null, f);
    if (navigator.clipboard && navigator.clipboard.readText) {
      const b = h('button', 'ghost', 'Coller', row); b.type = 'button';
      b.addEventListener('click', async () => {
        try { const s = await navigator.clipboard.readText(); ta.value = ta.value.trim() ? ta.value.trimEnd() + '\n\n' + s : s; read(); }
        catch (e) { ta.focus(); prev.replaceChildren(); h('p', 'muted small', 'Le navigateur bloque ce bouton : appuie longuement dans le cadre, puis « Coller ».', prev); }
      });
    }
    const add = h('button', 'primary', 'Ajouter', row); add.type = 'submit'; add.hidden = true;
    let fresh = [];
    const read = () => {
      const had = new Map(fresh.map((x) => [x.s.start, [x.dur.value, x.fc.value]]));
      prev.replaceChildren(); fresh = []; add.hidden = true;
      if (!ta.value.trim()) return;
      const { sessions, unread } = GT.parseHevyText(ta.value), seen = new Set();
      if (!sessions.length) h('p', 'bad small', 'Aucune séance reconnue. Copie le texte en entier, avec le titre et la date.', prev);
      sessions.forEach((s) => {
        if (seen.has(s.start)) return; seen.add(s.start);
        const known = GT.knownSession(state.base, s.start), c = h('div', 'paste-item', null, prev);
        h('strong', null, s.titre, c);
        h('span', 'muted small', `${GT.fmtDate(s.start)} à ${GT.fmtDate(s.start, 'time')}, ${plural(new Set(s.sets.map((x) => x.exercice)).size, 'exercice', 'exercices')}, ${plural(s.sets.length, 'série', 'séries')}`, c);
        if (known) { h('span', 'small good', '✓ Déjà dans l’app', c); return; }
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
      const lines = [{ ok: true, text: `Hevy : ${plural(res.added.length, 'nouvelle séance', 'nouvelles séances')}`, items: res.added.map((s) => `${GT.fmtDate(s.start)} · ${s.titre} (${plural(s.sets.length, 'série', 'séries')})`) }];
      if (res.newExos.length) lines.push({ ok: true, warn: true, text: `${plural(res.newExos.length, 'nouvel exercice', 'nouveaux exercices')} à classer (plus bas)`, items: res.newExos });
      await finish(lines, res.added.length > 0);
    });
  }

  /* ---------- Installation sur le téléphone ---------- */
  let installEvt = null;
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
  window.addEventListener('appinstalled', () => { installEvt = null; if (state.tab === 'plus' || state.tab === 'donnees') render(); });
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

  /** Zone d'import des exports Hevy (.csv) et balance (.xls) : fusionne sans doublon. */
  function exportsZone(parent) {
    const zone = h('label', 'dropzone', null, parent);
    const input = h('input', null, null, zone);
    input.type = 'file';
    input.multiple = true;
    input.accept = '.csv,text/csv,.xls,application/vnd.ms-excel,text/comma-separated-values';
    h('span', 'drop-icon', '📥', zone).setAttribute('aria-hidden', 'true');
    h('strong', null, 'Choisir les exports', zone);
    h('span', 'muted', 'Hevy (.csv) · balance (.xls) · sommeil Samsung Health (.csv)', zone);
    hevyText(parent);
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
            lines.push({ ok: true, text: `Hevy : ${plural(res.added.length, 'nouvelle séance', 'nouvelles séances')}`, items: res.added.map((s) => `${GT.fmtDate(s.start)} · ${s.titre} (${plural(s.sets.length, 'série', 'séries')})`) });
            if (res.newExos.length) lines.push({ ok: true, warn: true, text: `${plural(res.newExos.length, 'nouvel exercice', 'nouveaux exercices')} à classer (plus bas)`, items: res.newExos });
          } else if (r.kind === 'xls') {
            const rows = Object.values(r.data.sheets)[0] || [];
            const res = GT.mergeBalance(state.base, rows);
            changed = changed || res.added.length > 0;
            lines.push({ ok: true, text: `Balance : ${plural(res.added.length, 'nouvelle pesée', 'nouvelles pesées')}`, items: res.added.map((w) => `${GT.fmtDate(w.t)} ${GT.fmtDate(w.t, 'time')} · ${fmt(w.poids, 1)} kg`) });
          } else {
            lines.push({ ok: false, text: `${f.name} : c’est un fichier GOATrack. Pour remplacer toutes les données, utilise « Restaurer depuis un fichier Excel ».` });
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
  function quickEntry(root) {
    const qc = card(root, { title: 'Saisie rapide', sub: 'Ce qui ne vient ni de Hevy ni de la balance.', expand: false });
    qc.parentElement.id = 'saisie';
    const tabs = [['sommeil', 'Sommeil'], ['mesure', 'Mensurations'], ['event', 'Événement'], ['phase', 'Objectif']];
    state.entryTab = state.entryTab || 'sommeil';
    segmented(qc, tabs, state.entryTab, (k) => { state.entryTab = k; render(); }, 'Type de saisie');
    const form = h('form', 'qform', null, qc);
    const todayStr = new Date().toISOString().slice(0, 10);
    const field = (label, name, type = 'number', attrs = {}) => {
      const l = h('label', 'qfield', null, form);
      h('span', null, label, l);
      const i = h(type === 'textarea' ? 'textarea' : type === 'select' ? 'select' : 'input', null, null, l);
      if (type !== 'textarea' && type !== 'select') i.type = type;
      i.name = name;
      if (type === 'number') { i.step = attrs.step || '0.1'; i.inputMode = 'decimal'; }
      Object.entries(attrs).forEach(([k, v]) => { if (k === 'options') v.forEach((o) => { const op = h('option', null, o, i); op.value = o; }); else if (k !== 'step') i[k] = v; });
      return i;
    };
    const dateMs = (s) => { const [y, mo, d] = s.split('-').map(Number); return Date.UTC(y, mo - 1, d); };
    const num = (v) => (v === '' || v === null || v === undefined ? null : +String(v).replace(',', '.'));
    const listBox = h('div', 'qlist', null, qc);
    const delBtn = (parent, onDel) => { const b = h('button', 'ghost small', 'Supprimer', parent); b.type = 'button'; b.addEventListener('click', () => { if (confirm('Supprimer cette ligne ?')) { onDel(); commit(); } }); };

    if (state.entryTab === 'sommeil') {
      // Ma semaine de sommeil : les 7 dernières nuits, repérées par le jour du réveil
      form.classList.add('sleep-form');
      const off = state.sleepOffset || 0;
      const last = GT.dayStart(GT.nowNaive()) - off * 7 * DAY;
      const nav = h('div', 'sleep-nav', null, form);
      const pb = h('button', 'ghost small', '◀ Semaine précédente', nav); pb.type = 'button';
      pb.addEventListener('click', () => { state.sleepOffset = off + 1; render(); });
      h('span', 'muted small', `Réveils du ${GT.fmtDate(last - 6 * DAY, 'day')} au ${GT.fmtDate(last, 'day')}`, nav);
      if (off > 0) { const nb = h('button', 'ghost small', 'Semaine suivante ▶', nav); nb.type = 'button'; nb.addEventListener('click', () => { state.sleepOffset = off - 1; render(); }); }
      const head = h('div', 'sleep-row head', null, form);
      ['Nuit', 'Coucher', 'Lever', 'Score'].forEach((x) => h('span', null, x, head));
      const hhmm = (ms) => { const d = new Date(ms); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
      const days = [];
      for (let i = 0; i < 7; i++) {
        const wake = last - i * DAY, ex = state.base.sleep.find((x) => GT.dayStart(x.fin) === wake);
        const r = h('div', 'sleep-row' + (ex ? ' done' : ''), null, form);
        h('span', 'sleep-day', `${ex ? '✓ ' : ''}${GT.fmtDate(wake - DAY, 'day')} → ${new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'short', day: 'numeric' }).format(new Date(wake))}`, r);
        const mk = (type, name, val, extra = {}) => { const i2 = h('input', null, null, r); i2.type = type; i2.name = name; if (val !== undefined && val !== null) i2.value = val; Object.assign(i2, extra); i2.setAttribute('aria-label', `${name.slice(0, -1)} nuit ${GT.fmtDate(wake)}`); return i2; };
        mk('time', 'c' + i, ex ? hhmm(ex.debut) : '');
        mk('time', 'l' + i, ex ? hhmm(ex.fin) : '');
        mk('number', 's' + i, ex ? ex.score : '', { min: 0, max: 100, inputMode: 'numeric', placeholder: '–' });
        days.push(wake);
      }
      h('p', 'tiny muted', 'Recopie les heures de l’écran Sommeil de Samsung Health. Le score est facultatif. Une nuit déjà saisie (✓) est remplacée si tu modifies ses heures.', form);
      form.onsubmit = (e) => {
        e.preventDefault();
        const f = new FormData(form);
        const toMin = (s) => { const [hh, mm] = s.split(':').map(Number); return hh * 60 + mm; };
        let n = 0, bad = [];
        days.forEach((wake, i) => {
          const c = f.get('c' + i), l = f.get('l' + i), s = f.get('s' + i);
          if (!c || !l) return;
          const lm = toMin(l), cm = toMin(c);
          const fin = wake + lm * 60000, debut = (cm > lm ? wake - DAY : wake) + cm * 60000;
          const dur = (fin - debut) / 60000;
          if (dur < 60 || dur > 16 * 60) { bad.push(GT.fmtDate(wake)); return; }
          const ex = state.base.sleep.find((x) => GT.dayStart(x.fin) === wake);
          const val = { debut, fin, score: s === '' || s === null ? null : +s };
          if (ex && ex.source === 'montre' && Math.floor(ex.debut / 60000) === Math.floor(debut / 60000) && Math.floor(ex.fin / 60000) === Math.floor(fin / 60000)) ex.score = val.score; // heures inchangées : on garde les mesures de la montre
          else if (ex) Object.assign(ex, val, { duree: null, source: 'saisie', profond: null, leger: null, rem: null, eveil: null });
          else state.base.sleep.push({ ...val, profond: null, notes: '' });
          n++;
        });
        if (bad.length) alert(`Durée invraisemblable pour la nuit du ${bad.join(', ')} : vérifie les heures.`);
        if (n) { state.base.sleep.sort((a, b) => a.fin - b.fin); commit(); }
      };
    } else if (state.entryTab === 'mesure') {
      field('Date', 'date', 'date', { value: todayStr, required: true });
      [['Tour de taille (cm)', 'taille'], ['Épaules (cm)', 'epaules'], ['Poitrine (cm)', 'poitrine'], ['Bras droit (cm)', 'brasD'], ['Bras gauche (cm)', 'brasG'], ['Cuisse (cm)', 'cuisse']].forEach(([l, k]) => field(l, k));
      field('Notes', 'notes', 'text');
      form.onsubmit = (e) => {
        e.preventDefault();
        const f = new FormData(form), t = dateMs(f.get('date'));
        const keys = ['taille', 'epaules', 'poitrine', 'brasD', 'brasG', 'cuisse'];
        const vals = Object.fromEntries(keys.map((k) => [k, num(f.get(k))]));
        if (keys.every((k) => vals[k] === null)) { alert('Renseigne au moins une mesure.'); return; }
        const ex = state.base.mesures.find((x) => x.t === t);
        if (ex) keys.forEach((k) => { if (vals[k] !== null) ex[k] = vals[k]; });
        else state.base.mesures.push({ t, notes: f.get('notes') || '', ...vals });
        if (ex && f.get('notes')) ex.notes = f.get('notes');
        state.base.mesures.sort((a, b) => a.t - b.t);
        commit();
      };
      [...state.base.mesures].reverse().slice(0, 6).forEach((x) => {
        const r = h('div', 'qrow', null, listBox);
        h('span', null, `${GT.fmtDate(x.t)} · ${[['taille', 'taille'], ['epaules', 'épaules'], ['poitrine', 'poitrine'], ['brasD', 'bras D'], ['brasG', 'bras G'], ['cuisse', 'cuisse']].filter(([k]) => x[k] !== null && x[k] !== undefined).map(([k, l]) => `${l} ${fmt(x[k], 1)}`).join(' · ')}`, r);
        delBtn(r, () => { state.base.mesures = state.base.mesures.filter((y) => y !== x); });
      });
    } else if (state.entryTab === 'event') {
      field('Début', 'debut', 'date', { value: todayStr, required: true });
      field('Fin', 'fin', 'date', { value: todayStr });
      field('Titre', 'titre', 'text', { required: true, placeholder: 'Ex. : vacances, malade, cure d’ashwagandha…' });
      field('Note', 'note', 'textarea');
      form.onsubmit = (e) => {
        e.preventDefault();
        const f = new FormData(form), d0 = dateMs(f.get('debut')), d1 = f.get('fin') ? dateMs(f.get('fin')) : d0;
        state.base.events.push({ debut: d0, fin: Math.max(d0, d1), titre: f.get('titre').trim(), note: (f.get('note') || '').trim() });
        state.base.events.sort((a, b) => a.debut - b.debut);
        commit();
      };
      [...state.base.events].reverse().slice(0, 6).forEach((x) => {
        const r = h('div', 'qrow', null, listBox);
        h('span', null, `${GT.fmtDate(x.debut)}${x.fin > x.debut ? ' → ' + GT.fmtDate(x.fin) : ''} · ${x.titre}`, r);
        delBtn(r, () => { state.base.events = state.base.events.filter((y) => y !== x); });
      });
    } else {
      field('Phase', 'phase', 'select', { options: ['Prise de masse', 'Sèche', 'Entretien'] });
      field('Début', 'debut', 'date', { value: todayStr, required: true });
      field('Fin', 'fin', 'date', { required: true });
      field('Poids cible (kg)', 'cible');
      field('Séances par semaine', 'seances', 'number', { step: '1', min: 1, max: 14 });
      field('Notes', 'notes', 'text');
      form.onsubmit = (e) => {
        e.preventDefault();
        const f = new FormData(form);
        state.base.phases.push({ phase: f.get('phase'), debut: dateMs(f.get('debut')), fin: dateMs(f.get('fin')), cible: num(f.get('cible')), seances: num(f.get('seances')), notes: (f.get('notes') || '').trim() });
        state.base.phases.sort((a, b) => a.debut - b.debut);
        commit();
      };
      [...state.base.phases].reverse().forEach((x) => {
        const r = h('div', 'qrow', null, listBox);
        h('span', null, `${x.phase} · ${GT.fmtDate(x.debut)} → ${x.fin ? GT.fmtDate(x.fin) : '…'} · ${x.cible !== null ? fmt(x.cible, 1) + ' kg' : 'sans cible'}${x.seances ? ' · ' + x.seances + ' séances/sem.' : ''}`, r);
        delBtn(r, () => { state.base.phases = state.base.phases.filter((y) => y !== x); });
      });
    }
    const sb = h('button', 'primary', 'Enregistrer', form);
    sb.type = 'submit';
    form.appendChild(sb);
    if (listBox.childElementCount) qc.insertBefore(h('p', 'tiny muted', 'Dernières saisies', null), listBox);
  }

  /** Restauration complète depuis un classeur GOATrack (.xlsx). */
  function importZone(parent, confirmReplace) {
    const zone = h('label', 'dropzone', null, parent);
    const input = h('input', null, null, zone);
    input.type = 'file';
    input.accept = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    h('span', 'drop-icon', '📂', zone).setAttribute('aria-hidden', 'true');
    h('strong', null, 'Choisir le fichier Excel', zone);
    h('span', 'muted', 'GOATrack_base.xlsx', zone);
    const msg = h('p', 'import-msg', null, parent);
    msg.setAttribute('role', 'status');
    const handle = async (file) => {
      if (!file) return;
      if (confirmReplace && state.base && !confirm('Remplacer toutes les données de cet appareil par celles de ce fichier ?')) { input.value = ''; return; }
      msg.className = 'import-msg';
      msg.textContent = 'Lecture du fichier…';
      try {
        const wb = await GT.readXlsx(await file.arrayBuffer());
        const base = GT.extract(wb);
        state.base = base;
        state.model = GT.build(base);
        const now = Date.now();
        state.meta = { ...(state.meta || {}), file: file.name, at: now, changedAt: now, backupAt: now };
        const saved = await GT.save(base, state.meta);
        state.meta.persisted = await GT.persist();
        await GT.save(base, state.meta);
        msg.textContent = `✓ ${plural(base.weights.length, 'pesée', 'pesées')} et ${plural(base.sessions.length, 'séance', 'séances')} chargées.` + (saved ? '' : ' (Attention : impossible de les garder sur cet appareil.)');
        msg.classList.add('ok');
        setTimeout(() => go('accueil'), 600);
      } catch (err) {
        msg.textContent = '✗ ' + (err && err.message ? err.message : 'Fichier illisible.');
        msg.classList.add('err');
      }
    };
    input.addEventListener('change', () => handle(input.files[0]));
    ['dragover', 'dragenter'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => zone.addEventListener(ev, () => zone.classList.remove('over')));
    zone.addEventListener('drop', (e) => { e.preventDefault(); handle(e.dataTransfer.files[0]); });
  }

  function viewWelcome(root) {
    const w = h('section', 'welcome', null, root);
    h('p', 'eyebrow', 'Bienvenue sur GOATrack', w);
    h('h1', null, 'Deviens le GOAT. Chiffres à l’appui.', w);
    h('p', 'lead', 'Pour commencer, charge ton fichier GOATrack_base.xlsx (ta sauvegarde). Ensuite, tu ajouteras tes nouveaux exports Hevy et balance directement ici.', w);
    importZone(w, false);
    if (!installed()) { const b = h('button', 'ghost', 'Installer l’app sur ce téléphone', w); b.type = 'button'; b.addEventListener('click', installApp); }
    h('p', 'tiny muted', 'Rien n’est envoyé sur internet : tout reste sur cet appareil.', w);
  }

  /* ---------- Navigation ---------- */
  const VIEWS = { accueil: viewAccueil, poids: viewPoids, seances: viewSeances, exercices: viewExercices, sommeil: viewSommeil, retro: viewRetro, goat: viewGoat, donnees: viewDonnees, plus: viewPlus };

  function go(tab) {
    state.tab = tab;
    if (location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab);
    render();
    window.scrollTo(0, 0);
  }

  function render() {
    const nav = document.getElementById('tabs');
    nav.replaceChildren();
    const main = $main();
    main.replaceChildren();
    const chip = document.getElementById('level-chip');
    if (!state.model) {
      chip.hidden = true;
      if (state.tab !== 'donnees') { viewWelcome(main); return; }
    } else {
      chip.hidden = false;
      chip.textContent = `${state.model.goat.level.name} · ${fmt(state.model.goat.xp)} XP`;
      TABS.forEach(([k, l]) => {
        const b = h('button', k === state.tab ? 'tab on' : 'tab', l, nav);
        b.type = 'button';
        if (k === state.tab) b.setAttribute('aria-current', 'page');
        b.addEventListener('click', () => go(k));
      });
    }
    // Barre du bas (téléphone)
    const bot = document.getElementById('bottom');
    bot.replaceChildren(); bot.hidden = !state.model;
    if (state.model) BOTTOM.forEach(([k, l, d]) => {
      const on = k === state.tab || (k === 'plus' && !BOTTOM.some((x) => x[0] === state.tab));
      const b = h('button', on ? 'on' : '', null, bot); b.type = 'button';
      if (on) b.setAttribute('aria-current', 'page');
      const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
      const q = document.createElementNS('http://www.w3.org/2000/svg', 'path'); q.setAttribute('d', d); s.appendChild(q); b.appendChild(s);
      h('span', null, l, b); b.addEventListener('click', () => go(k));
    });
    document.body.dataset.tab = state.model ? state.tab : 'accueil-vide';
    document.getElementById('page-title').textContent = state.tab === 'plus' ? 'Plus' : (TABS.find((x) => x[0] === state.tab) || ['', ''])[1];
    const cur = nav.querySelector('.tab.on');
    if (cur && nav.scrollWidth > nav.clientWidth) cur.scrollIntoView({ block: 'nearest', inline: 'center' });
    const title = TABS.find((t) => t[0] === state.tab);
    document.title = `${title ? title[1] + ' · ' : ''}GOATrack`;
    queue = [];
    (VIEWS[state.tab] || viewAccueil)(main);
    const q = queue; queue = [];
    q.forEach((f) => f());
  }

  /* ---------- Thème ---------- */
  function initTheme() {
    const btn = document.getElementById('theme-btn');
    const saved = localStorage.getItem('goatrack:theme');
    if (saved) document.documentElement.dataset.theme = saved;
    const label = () => {
      const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
      btn.textContent = dark ? '☀️' : '🌙';
      btn.setAttribute('aria-label', dark ? 'Passer en thème clair' : 'Passer en thème sombre');
      return dark;
    };
    label();
    btn.addEventListener('click', () => {
      const next = label() ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      localStorage.setItem('goatrack:theme', next);
      label();
      render();
    });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { label(); render(); });
  }

  async function init() {
    initTheme();
    const saved = await GT.load();
    if (saved && saved.base) {
      try {
        const b = saved.base;
        b.phases = b.phases || []; b.mesures = b.mesures || []; b.events = b.events || []; b.groups = b.groups || {}; b.sleep = b.sleep || [];
        state.base = b; state.model = GT.build(b); state.meta = saved.meta || {};
        if (!state.meta.persisted) { state.meta.persisted = await GT.persist(); if (state.meta.persisted) GT.save(state.base, state.meta); }
      } catch (e) { state.model = null; state.base = null; }
    }
    const hash = location.hash.slice(1);
    if (VIEWS[hash]) state.tab = hash;
    ['session-dialog', 'expand-dialog'].forEach((id) => document.getElementById(id).addEventListener('click', (e) => { if (e.target.id === id || e.target.closest('.dialog-close')) e.target.closest('dialog').close(); }));
    let rt, lastW = window.innerWidth;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => { if (Math.abs(window.innerWidth - lastW) > 30) { lastW = window.innerWidth; render(); } }, 200);
    });
    window.addEventListener('hashchange', () => { const k = location.hash.slice(1); if (VIEWS[k] && k !== state.tab) go(k); });
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
    render();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
