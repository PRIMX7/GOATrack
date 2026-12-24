/* GOATrack — modèle de données : lecture des feuilles, calculs, records, niveaux. */
(function () {
  'use strict';
  const GT = (window.GT = window.GT || {});
  const DAY = 86400000;

  /* Les dates sont manipulées comme des heures « murales » stockées en UTC :
     pas de décalage de fuseau, 17:42 dans Excel reste 17:42 à l'écran. */
  const excelToMs = (v, date1904) => Math.round((v - 25569 + (date1904 ? 1462 : 0)) * DAY);
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && isFinite(+v.replace(',', '.')) ? +v.replace(',', '.') : null));
  const str = (v) => (v === null || v === undefined ? '' : String(v).trim());

  function objects(rows) {
    if (!rows || !rows.length) return [];
    const head = (rows[0] || []).map((h) => str(h));
    const out = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r) continue;
      const o = {};
      head.forEach((h, j) => { if (h) o[h] = r[j]; });
      out.push(o);
    }
    return out;
  }

  function need(sheets, name) {
    if (!sheets[name]) throw new Error(`Onglet « ${name} » introuvable. Utilise le fichier GOATrack_base.xlsx (onglets Poids, Séances, Séries, Exercices).`);
    return objects(sheets[name]);
  }

  /** Feuilles brutes -> données de base (ce qui est stocké dans le navigateur). */
  GT.extract = function ({ sheets, date1904 }) {
    const d = (v) => (num(v) === null ? null : excelToMs(num(v), date1904));
    const weights = need(sheets, 'Poids')
      .filter((o) => num(o['Date']) !== null && num(o['Poids (kg)']) !== null)
      .map((o) => ({
        t: d(o['Date']) + Math.round((num(o['Heure']) || 0) * DAY),
        poids: num(o['Poids (kg)']), imc: num(o['IMC']), obesite: num(o["Degré d'obésité (%)"]),
        graissePct: num(o['Graisse (%)']), graisseKg: num(o['Graisse (kg)']), maigre: num(o['Masse maigre (kg)']),
        musclePct: num(o['Muscle (%)']), muscleKg: num(o['Muscle (kg)']),
        msqPct: num(o['Muscle squelettique (%)']), msqKg: num(o['Muscle squelettique (kg)']),
        eauPct: num(o['Eau (%)']), eauKg: num(o['Eau (kg)']), prot: num(o['Protéines (%)']), os: num(o['Os (kg)']),
        metab: num(o['Métabolisme (kcal)']), ageMetab: num(o['Âge métabolique']),
        objectif: num(o['Objectif (kg)']), ecart: num(o["Écart à l'objectif (kg)"]),
        age: num(o['Âge']), taille: num(o['Taille (cm)']), visc: num(o['Graisse viscérale']), source: str(o['Source']) === 'saisie' ? 'saisie' : null,
      }))
      .sort((a, b) => a.t - b.t);

    const sessions = need(sheets, 'Séances')
      .filter((o) => num(o['ID séance']) !== null && num(o['Début']) !== null)
      .map((o) => ({
        id: num(o['ID séance']), start: d(o['Début']), end: d(o['Fin']),
        titre: str(o['Titre']), categorie: str(o['Catégorie']) || 'Non classée',
        description: str(o['Description']), ressenti: num(o['Ressenti (1-5)']), fc: num(o['FC moyenne (bpm)']),
      }))
      .sort((a, b) => a.start - b.start);

    const groups = {};
    if (sheets['Exercices']) {
      objects(sheets['Exercices']).forEach((o) => {
        const e = str(o['Exercice']);
        if (e) groups[e] = str(o['Groupe musculaire']) || 'À classer';
      });
    }

    const sets = need(sheets, 'Séries')
      .filter((o) => num(o['ID séance']) !== null && str(o['Exercice']))
      .map((o) => {
        const exercice = str(o['Exercice']);
        if (!groups[exercice]) groups[exercice] = str(o['Groupe musculaire']) || 'À classer';
        return {
          sid: num(o['ID séance']), exercice, orig: str(o["Exercice (nom d'origine)"]) || exercice, n: num(o['N° série']), type: str(o['Type de série']) || 'normale',
          charge: num(o['Charge (kg)']), reps: num(o['Reps']), distance: num(o['Distance (km)']),
          duree: num(o['Durée (s)']), rpe: num(o['RPE (1-10)']), note: str(o['Note exercice']),
        };
      });

    // Onglets facultatifs : objectifs (phases) et mensurations
    const phases = sheets['Objectifs'] ? objects(sheets['Objectifs'])
      .filter((o) => str(o['Phase']) && num(o['Début']) !== null)
      .map((o) => ({
        phase: str(o['Phase']), debut: d(o['Début']), fin: d(o['Fin']), cible: num(o['Poids cible (kg)']),
        seances: num(o['Séances par semaine']), notes: str(o['Notes']),
      }))
      .sort((a, b) => a.debut - b.debut) : [];
    const MES = [['taille', 'Tour de taille (cm)'], ['epaules', 'Épaules (cm)'], ['poitrine', 'Poitrine (cm)'], ['brasD', 'Bras droit (cm)'], ['brasG', 'Bras gauche (cm)'], ['cuisse', 'Cuisse (cm)']];
    const mesures = sheets['Mensurations'] ? objects(sheets['Mensurations'])
      .filter((o) => num(o['Date']) !== null)
      .map((o) => {
        const m = { t: d(o['Date']), notes: str(o['Notes']) };
        MES.forEach(([k, h]) => (m[k] = num(o[h])));
        if (m.brasD === null && num(o['Bras (cm)']) !== null) m.brasD = num(o['Bras (cm)']); // ancien fichier : une seule colonne Bras
        return m;
      })
      .filter((m) => MES.some(([k]) => m[k] !== null))
      .sort((a, b) => a.t - b.t) : [];

    const events = sheets['Événements'] ? objects(sheets['Événements'])
      .filter((o) => num(o['Début']) !== null && str(o['Titre']))
      .map((o) => ({ debut: d(o['Début']), fin: num(o['Fin']) !== null ? d(o['Fin']) : d(o['Début']), titre: str(o['Titre']), note: str(o['Note']) }))
      .sort((a, b) => a.debut - b.debut) : [];

    // Sommeil : une ligne par nuit, repérée par la date du réveil
    const sleep = sheets['Sommeil'] ? objects(sheets['Sommeil'])
      .filter((o) => num(o['Coucher']) !== null && num(o['Lever']) !== null)
      .map((o) => ({ debut: d(o['Coucher']), fin: d(o['Lever']), duree: num(o['Durée (min)']), score: num(o['Score']), profond: num(o['Sommeil profond (min)']), leger: num(o['Sommeil léger (min)']), rem: num(o['Sommeil paradoxal (min)']), eveil: num(o['Éveil (min)']),
        energie: num(o["Score d'énergie"]), fcNuit: num(o['FC sommeil (bpm)']), vfc: num(o['VFC (ms)']), source: str(o['Source']) || 'saisie', notes: str(o['Notes']) }))
      .filter((x) => x.fin > x.debut)
      .sort((a, b) => a.fin - b.fin) : [];

    if (!weights.length && !sessions.length) throw new Error('Aucune pesée ni séance trouvée dans le fichier.');
    return { weights, sessions, sets, groups, phases, mesures, events, sleep };
  };

  const e1rm = (s) => (s.type !== 'échauffement' && s.charge > 0 && s.reps >= 1 && s.reps <= 12 ? s.charge * (1 + s.reps / 30) : null);

  /* Début du suivi du poids : les pesées plus anciennes restent dans le fichier Excel
     mais ne sont pas affichées (une pesée isolée en juillet 2025, puis 6 mois sans mesure). */
  GT.WEIGHT_START = Date.UTC(2026, 0, 1);

  /** Données de base -> tout ce qu'affiche l'app. */
  GT.build = function (base) {
    const { groups } = base;
    const weights = base.weights.filter((w) => w.t >= GT.WEIGHT_START);
    const sessions = base.sessions.map((s) => ({ ...s, sets: [] }));
    const byId = new Map(sessions.map((s) => [s.id, s]));
    base.sets.forEach((st) => {
      const s = byId.get(st.sid);
      if (s) s.sets.push({ ...st, groupe: groups[st.exercice] || 'À classer', volume: (st.charge || 0) * (st.reps || 0), e1rm: e1rm(st) });
    });

    // Totaux de séance
    sessions.forEach((s) => {
      const t = { series: 0, travail: 0, echec: 0, reps: 0, volume: 0, distance: 0, exercices: 0 };
      s.sets.forEach((x) => {
        t.series++;
        if (x.type !== 'échauffement') t.travail++;
        if (x.type === 'échec') t.echec++;
        if (x.n === 0) t.exercices++;
        t.reps += x.reps || 0;
        t.volume += x.volume;
        t.distance += x.distance || 0;
      });
      Object.assign(s, t);
      s.duree = s.end && s.end > s.start ? Math.round((s.end - s.start) / 60000) : null;
    });

    // Exercices : historique et records (1RM estimé = formule d'Epley)
    const exos = new Map();
    const prs = [];
    sessions.forEach((s) => {
      const per = new Map();
      s.sets.forEach((x) => {
        let p = per.get(x.exercice);
        if (!p) per.set(x.exercice, (p = { series: 0, best: null, bestSet: null, chargeMax: null, volume: 0, reps: 0, repsMax: null, distance: 0, duree: 0 }));
        p.series++;
        p.volume += x.volume;
        p.reps += x.reps || 0;
        p.distance += x.distance || 0;
        p.duree += x.duree || 0;
        if (x.reps !== null && (p.repsMax === null || x.reps > p.repsMax)) p.repsMax = x.reps;
        if (x.charge !== null && x.type !== 'échauffement' && (p.chargeMax === null || x.charge > p.chargeMax)) p.chargeMax = x.charge;
        if (x.e1rm !== null && (p.best === null || x.e1rm > p.best)) { p.best = x.e1rm; p.bestSet = x; }
      });
      per.forEach((p, name) => {
        let e = exos.get(name);
        if (!e) exos.set(name, (e = { name, groupe: groups[name] || 'À classer', history: [], best: null, bestDate: null, chargeMax: null, series: 0, seances: 0, last: null }));
        e.history.push({ t: s.start, sid: s.id, ...p });
        e.series += p.series;
        e.seances++;
        e.last = s.start;
        if (p.chargeMax !== null && (e.chargeMax === null || p.chargeMax > e.chargeMax)) e.chargeMax = p.chargeMax;
        if (p.best !== null) {
          if (e.best !== null && p.best > e.best + 1e-9) prs.push({ t: s.start, sid: s.id, exercice: name, value: p.best, prev: e.best, set: p.bestSet });
          if (e.best === null || p.best > e.best) { e.best = p.best; e.bestDate = s.start; }
        }
      });
    });

    const model = { weights, sessions, groups, exos, prs, byId, mesures: base.mesures || [], events: base.events || [] };
    // Nuits : durée en minutes, date du réveil (jour) et décalage de l'heure de coucher par rapport à minuit
    model.sleep = (base.sleep || []).map((x) => {
      const jour = GT.dayStart(x.fin);
      const c = new Date(x.debut), coucherMin = c.getUTCHours() * 60 + c.getUTCMinutes();
      const l = new Date(x.fin);
      return { ...x, jour, duree: x.source === 'montre' && x.duree ? x.duree : Math.round((x.fin - x.debut) / 60000), coucherMin: coucherMin < 12 * 60 ? coucherMin + 24 * 60 : coucherMin, leverMin: l.getUTCHours() * 60 + l.getUTCMinutes() };
    }).sort((a, b) => a.fin - b.fin);
    planPhases(model, base.phases || []);
    model.rate = GT.weightRate(weights, GT.nowNaive(), 28);
    model.goat = goat(model);
    return model;
  };

  GT.SLEEP_GOAL = 7.5 * 60; // objectif de sommeil : 7 h 30 par nuit

  /* ---------- Objectifs : phases et rythme ---------- */
  function planPhases(model, raw) {
    const w = model.weights, now = GT.nowNaive();
    const weightAt = (t) => {
      const before = w.filter((x) => x.t < GT.dayStart(t) + DAY);
      return before.length ? before[before.length - 1].poids : (w.find((x) => x.t >= t) || {}).poids ?? null;
    };
    const phases = raw.map((p) => {
      const depart = weightAt(p.debut);
      const dir = p.cible !== null && depart !== null ? Math.sign(Math.round((p.cible - depart) * 10)) : /masse/i.test(p.phase) ? 1 : /sèche/i.test(p.phase) ? -1 : 0;
      const rythme = p.cible !== null && depart !== null && p.fin > p.debut ? (p.cible - depart) / ((p.fin - p.debut) / (7 * DAY)) : null;
      return { ...p, depart, dir, rythme };
    });
    // Sans onglet Objectifs : on reprend l'objectif réglé dans la balance
    if (!phases.length && w.length && w[w.length - 1].objectif) {
      const obj = w[w.length - 1].objectif;
      phases.push({ phase: 'Objectif', debut: w[0].t, fin: null, cible: obj, seances: null, notes: '', depart: w[0].poids, dir: Math.sign(obj - w[0].poids), rythme: null });
    }
    const started = phases.filter((p) => p.debut <= now);
    model.phases = phases;
    model.phase = started.length ? started[started.length - 1] : phases[0] || null;
    model.goalSessions = (model.phase && model.phase.seances) || null;
  }

  /** Rythme de poids (kg par semaine) : pente de la droite de tendance sur les N derniers jours. */
  GT.weightRate = function (weights, now, days) {
    const pts = weights.filter((x) => x.t > now - days * DAY);
    if (pts.length < 3 || pts[pts.length - 1].t - pts[0].t < 10 * DAY) return { value: null, n: pts.length };
    const xs = pts.map((p) => p.t / (7 * DAY)), ys = pts.map((p) => p.poids);
    const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
    let sxy = 0, den = 0;
    xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
    return { value: den ? sxy / den : null, n: pts.length };
  };

  /* ---------- Dates ---------- */
  GT.DAY = DAY;
  GT.nowNaive = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()); };
  GT.dayStart = (t) => Math.floor(t / DAY) * DAY;
  GT.weekStart = (t) => { const d0 = GT.dayStart(t); return d0 - ((new Date(d0).getUTCDay() + 6) % 7) * DAY; };
  GT.monthStart = (t) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };
  GT.addMonths = (t, n) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, Math.min(d.getUTCDate(), 28)); };

  /** Semaines consécutives avec au moins une séance. */
  GT.streaks = function (sessions, now) {
    const weeks = new Set(sessions.map((s) => GT.weekStart(s.start)));
    let best = 0, run = 0, prev = null;
    [...weeks].sort((a, b) => a - b).forEach((w) => {
      run = prev !== null && w - prev <= 7 * DAY + 3600000 ? run + 1 : 1;
      best = Math.max(best, run);
      prev = w;
    });
    // Série en cours : la semaine actuelle compte si elle a une séance, sinon on part de la semaine dernière
    let w = GT.weekStart(now);
    if (!weeks.has(w)) w -= 7 * DAY;
    let current = 0;
    while (weeks.has(w)) { current++; w -= 7 * DAY; }
    return { best, current };
  };

  /* ---------- Système GOAT : XP, niveaux, badges ---------- */
  const LEVELS = [
    { name: 'Rookie', xp: 0, tag: 'Tout commence ici.' },
    { name: 'Grinder', xp: 500, tag: 'Tu reviens, encore et encore.' },
    { name: 'Chad', xp: 1500, tag: 'La salle te reconnaît.' },
    { name: 'Sigma', xp: 3000, tag: 'Discipline > motivation.' },
    { name: 'Gigachad', xp: 5500, tag: 'Mâchoire carrée, volume carré.' },
    { name: 'Légende', xp: 9000, tag: 'On parle de toi au vestiaire.' },
    { name: 'GOAT', xp: 14000, tag: 'Greatest Of All Time.' },
  ];
  GT.LEVELS = LEVELS;
  GT.XP_RULES = [
    { key: 'seances', label: 'Séances', per: '10 XP par séance' },
    { key: 'tonnes', label: 'Poids soulevé', per: '1 XP par tonne (échauffement compris)' },
    { key: 'records', label: 'Records battus', per: '5 XP par record de 1RM estimé' },
    { key: 'pesees', label: 'Pesées', per: '2 XP par pesée' },
  ];

  function goat(m) {
    const now = GT.nowNaive();
    const volume = m.sessions.reduce((a, s) => a + s.volume, 0);
    const series = m.sessions.reduce((a, s) => a + s.series, 0);
    const minutes = m.sessions.reduce((a, s) => a + (s.duree || 0), 0);
    const st = GT.streaks(m.sessions, now);
    const parts = {
      seances: m.sessions.length * 10,
      tonnes: Math.floor(volume / 1000),
      records: m.prs.length * 5,
      pesees: m.weights.length * 2,
    };
    const xp = Object.values(parts).reduce((a, b) => a + b, 0);
    let li = 0;
    LEVELS.forEach((l, i) => { if (xp >= l.xp) li = i; });
    const level = LEVELS[li], next = LEVELS[li + 1] || null;
    const progress = next ? (xp - level.xp) / (next.xp - level.xp) : 1;

    const w = m.weights;
    const maxW = w.length ? Math.max(...w.map((x) => x.poids)) : null;
    const minW = w.length ? Math.min(...w.map((x) => x.poids)) : null;
    const ph = m.phase;
    const obj = ph ? ph.cible : null;
    const inPhase = ph ? w.filter((x) => x.t >= GT.dayStart(ph.debut)) : [];
    const goalReached = obj !== null && inPhase.length > 0 && (ph.dir > 0 ? Math.max(...inPhase.map((x) => x.poids)) >= obj : Math.min(...inPhase.map((x) => x.poids)) <= obj);
    const perWeek = {};
    m.sessions.forEach((s) => { const k = GT.weekStart(s.start); perWeek[k] = (perWeek[k] || 0) + 1; });
    const perfectWeeks = Object.values(perWeek).filter((n) => n >= 4).length;
    const bestE1 = Math.max(0, ...[...m.exos.values()].map((e) => e.best || 0));
    const early = m.sessions.filter((s) => new Date(s.start).getUTCHours() < 9).length;

    // patch : famille | chiffre | unité, dessiné en écusson
    const B = (patch, name, desc, value, goal, fmt) => ({ patch, name, desc, value, goal, done: value >= goal, fmt });
    const badges = [
      B('s|1re|séance', 'Premier pas', 'Faire sa première séance', m.sessions.length, 1),
      B('s|100|séances', 'Centurion', '100 séances', m.sessions.length, 100),
      B('s|250|séances', 'Pilier de la salle', '250 séances', m.sessions.length, 250),
      B('s|500|séances', 'Immortel', '500 séances', m.sessions.length, 500),
      B('n|1 000|séries', 'Mille séries', '1 000 séries', series, 1000),
      B('n|5 000|séries', 'Usine', '5 000 séries', series, 5000),
      B('t|100|tonnes', '100 tonnes', '100 t soulevées', volume / 1000, 100, 't'),
      B('t|1 000|tonnes', 'Semi-remorque', '1 000 t soulevées', volume / 1000, 1000, 't'),
      B('t|2 000|tonnes', 'Baleine bleue', '2 000 t soulevées (≈ 13 baleines bleues)', volume / 1000, 2000, 't'),
      B('t|5 000|tonnes', 'Force tellurique', '5 000 t soulevées', volume / 1000, 5000, 't'),
      B('r|4|semaines', 'Régulier', '4 semaines d’affilée avec au moins une séance', st.best, 4, 'sem.'),
      B('r|12|semaines', 'Inarrêtable', '12 semaines d’affilée', st.best, 12, 'sem.'),
      B('r|26|semaines', 'Une saison entière', '26 semaines d’affilée', st.best, 26, 'sem.'),
      B('p|50|records', 'Briseur de records', '50 records battus', m.prs.length, 50),
      B('p|200|records', 'Machine à records', '200 records battus', m.prs.length, 200),
      B('p|100|kg', 'Club des 100', 'Un 1RM estimé ≥ 100 kg', bestE1, 100, 'kg'),
      B('h|9 h|le matin', 'Lève-tôt', '10 séances commencées avant 9 h', early, 10),
      B('h|100|heures', '100 heures', '100 h d’entraînement', minutes / 60, 100, 'h'),
      B('o|−5|kg', 'Moins 5', 'Perdre 5 kg par rapport au poids max', maxW !== null ? maxW - w[w.length - 1].poids : 0, 5, 'kg'),
      B('r|10|parfaites', 'Semaines parfaites', '10 semaines avec au moins 4 séances', perfectWeeks, 10),
      B('o|Cible|de phase', 'Objectif de phase', obj !== null ? `${ph.dir > 0 ? 'Atteindre' : 'Passer sous'} ${String(obj).replace('.', ',')} kg (${ph.phase.toLowerCase()})` : 'Atteindre l’objectif de poids de la phase', goalReached ? 1 : 0, 1),
    ];
    const goalBadge = badges[badges.length - 1];
    if (!goalBadge.done && obj !== null && w.length) goalBadge.progressText = `encore ${ph.dir > 0 ? '+' : ''}${String(Math.abs(w[w.length - 1].poids - obj).toFixed(1)).replace('.', ',')} kg`;
    return { xp, parts, level, next, progress, index: li, badges, streak: st, volume, series, minutes };
  }

  /* ---------- Stockage local ---------- */
  /* Les données vivent dans la base du navigateur (IndexedDB) ; l'ancien stockage (localStorage) sert de secours. */
  const KEY = 'goatrack:data:v1', DB = 'goatrack', STORE = 'kv';
  const idb = () => new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('IndexedDB indisponible'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const idbDo = async (mode, fn) => {
    const db = await idb();
    return new Promise((res, rej) => { const q = fn(db.transaction(STORE, mode).objectStore(STORE)); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  };
  GT.save = async (base, meta) => {
    try { await idbDo('readwrite', (s) => s.put({ base, meta }, KEY)); localStorage.removeItem(KEY); return true; } catch (e) {
      try { localStorage.setItem(KEY, JSON.stringify({ base, meta })); return true; } catch (e2) { return false; }
    }
  };
  GT.load = async () => {
    try { const v = await idbDo('readonly', (s) => s.get(KEY)); if (v) return v; } catch (e) { /* secours ci-dessous */ }
    try { const t = localStorage.getItem(KEY); return t ? JSON.parse(t) : null; } catch (e) { return null; }
  };
  GT.clear = async () => { try { await idbDo('readwrite', (s) => s.delete(KEY)); } catch (e) { /* rien */ } localStorage.removeItem(KEY); };
  /** Demande au navigateur de ne jamais effacer ces données tout seul (accordé surtout aux apps installées). */
  GT.persist = async () => { try { return navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false; } catch (e) { return false; } };
})();
