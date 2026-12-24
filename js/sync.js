/* GOATrack — imports (Hevy, balance) et sauvegarde Excel, directement dans l'app.
 * Les données vivent dans le navigateur ; le fichier Excel exporté sert de sauvegarde et de passerelle vers le PC.
 */
(function () {
  'use strict';
  const GT = (window.GT = window.GT || {});
  const DAY = 86400000;

  /* ---------- Hevy : export workout_data.csv ---------- */
  const MOIS = { janv: 1, jan: 1, 'févr': 2, fevr: 2, feb: 2, mars: 3, mar: 3, avr: 4, apr: 4, mai: 5, may: 5, juin: 6, jun: 6, juil: 7, jul: 7, 'août': 8, aout: 8, aug: 8, sept: 9, sep: 9, oct: 10, nov: 11, 'déc': 12, dec: 12 };
  const TYPES = { normal: 'normale', failure: 'échec', warmup: 'échauffement', dropset: 'dégressive' };
  // Mêmes regroupements de noms que dans l'historique (onglet Journal du fichier d'origine)
  const RENOMMAGES = {
    'Seated Cable Row - V Grip (Cable)': 'Rowing Poulie Assis - Prise en V',
    'Tirage assis à la poulie - prise en V (poulie)': 'Rowing Poulie Assis - Prise en V',
    'Overhead Triceps Extension (Cable)': 'Extension Triceps au-dessus de la Tête (Poulie)',
    'Extension des triceps au-dessus de la tête (câble)': 'Extension Triceps au-dessus de la Tête (Poulie)',
    'Élévation latérale à un bras (câble)': 'Élévation Latérale Un Bras (Poulie)',
    'Hip Trust': 'Hip Thrust',
    'Tapis de Course': 'Tapis Roulant',
    'Tour Du Monde (Haltère)Dumbbell Lateral Raise to Overhead Press': 'Tour Du Monde (Haltère)',
    'Tirage vers le Visage': 'Tirage vers Visage',
  };
  GT.GROUPS = ['Abdos / gainage', 'Avant-bras / prise', 'Biceps', 'Cardio', 'Dos', 'Épaules', 'Jambes', 'Mobilité', 'Pectoraux', 'Triceps'];
  GT.CATEGORIES = ['Push (Pecs / Épaules / Triceps)', 'Pull (Dos / Biceps)', 'Jambes', 'Haut du corps / Super set', 'Cardio', 'Abdos / Poids du corps / Divers'];

  GT.categorie = function (titre) {
    const t = titre.toLowerCase();
    if (/jambe|leg/.test(t)) return 'Jambes';
    if (/super|haut du corps/.test(t)) return 'Haut du corps / Super set';
    if (/pec|push/.test(t)) return 'Push (Pecs / Épaules / Triceps)';
    if (/dos|pull/.test(t)) return 'Pull (Dos / Biceps)';
    if (/cardio/.test(t)) return 'Cardio';
    return 'Abdos / Poids du corps / Divers';
  };

  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    text = text.replace(/^\ufeff/, '');
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    const head = rows.shift() || [];
    return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i]])));
  }

  function hevyDate(s) {
    const m = /^\s*(\d{1,2})\s+([^\s.]+)\.?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})/.exec(s || '');
    if (!m) return null;
    const mo = MOIS[m[2].toLowerCase().replace(/\.$/, '')];
    return mo ? Date.UTC(+m[3], mo - 1, +m[1], +m[4], +m[5]) : null;
  }
  const n = (v) => { if (v === undefined || v === null) return null; const s = String(v).trim().replace(',', '.').replace('+', ''); return s === '' || !isFinite(+s) ? null : +s; };

  /** Ajoute les séances Hevy absentes (même heure de début). Renvoie { added: [séances], newExos: [noms] }. */
  GT.mergeHevyCsv = function (base, text) {
    const rows = parseCsv(text);
    if (!rows.length || !('start_time' in rows[0]) || !('exercise_title' in rows[0])) throw new Error("Ce fichier n'est pas un export Hevy (workout_data.csv).");
    const byStart = new Map();
    rows.forEach((r) => {
      const start = hevyDate(r.start_time);
      if (start === null) throw new Error(`Date illisible dans l'export Hevy : « ${r.start_time} »`);
      if (!byStart.has(start)) byStart.set(start, { start, end: hevyDate(r.end_time), titre: (r.title || '').trim(), description: (r.description || '').trim(), sets: [] });
      const orig = (r.exercise_title || '').trim();
      byStart.get(start).sets.push({
        exercice: RENOMMAGES[orig] || orig, orig, n: n(r.set_index) ?? 0, type: TYPES[(r.set_type || 'normal').trim()] || 'normale',
        charge: n(r.weight_kg), reps: n(r.reps), distance: n(r.distance_km), duree: n(r.duration_seconds), rpe: n(r.rpe), note: (r.exercise_notes || '').trim(),
      });
    });
    return addSessions(base, [...byStart.values()]);
  };

  const minuteOf = (t) => Math.floor(t / 60000);

  /** Ajoute les séances absentes (même minute de début = même séance). Une séance déjà là mais sans
      durée (ajoutée par texte) est complétée si la nouvelle source la donne. */
  function addSessions(base, list) {
    const known = new Map(base.sessions.map((s) => [minuteOf(s.start), s]));
    let nextId = Math.max(0, ...base.sessions.map((s) => s.id)) + 1, completed = 0;
    const added = [], newExos = [];
    [...list].sort((a, b) => a.start - b.start).forEach((s) => {
      const old = known.get(minuteOf(s.start));
      if (old) {
        if (!old.end && s.end) { old.end = s.end; if (!old.description) old.description = s.description; completed++; }
        return;
      }
      const id = nextId++;
      const rec = { id, start: s.start, end: s.end, titre: s.titre, categorie: GT.categorie(s.titre), description: s.description, ressenti: null, fc: s.fc || null };
      base.sessions.push(rec); known.set(minuteOf(s.start), rec);
      s.sets.forEach((x) => {
        base.sets.push({ sid: id, ...x });
        if (!base.groups[x.exercice]) { base.groups[x.exercice] = 'À classer'; newExos.push(x.exercice); }
      });
      added.push(s);
    });
    base.sessions.sort((a, b) => a.start - b.start);
    return { added, newExos, completed };
  }

  /* ---------- Hevy : texte copié depuis « Partager » ----------
     Titre / « Le mardi 15 déc. 2026 à 17:38 » / exercices / « Série 1: 68.3 kg x 12 [Échec] ».
     Plusieurs séances à la suite sont acceptées. Le texte ne donne ni la durée ni la fréquence cardiaque. */
  const T_DATE = /^(?:Le\s+)?(?:[^\s\d]+\s+)?(\d{1,2})(?:er)?\s+([^\s.\d]+)\.?\s+(\d{4})(?:\s+à|,)?\s+(\d{1,2})\s*[:h]\s*(\d{2})$/i;
  const T_SET = /^Série\s+(\d+)\s*:\s*(.+?)\s*(?:\[([^\]]+)\])?$/i;
  const T_TYPE = (s) => (!s ? 'normale' : /chec/i.test(s) ? 'échec' : /chauff/i.test(s) ? 'échauffement' : /d[ée]gress|drop/i.test(s) ? 'dégressive' : 'normale');

  function setValue(v) {
    const out = { charge: null, reps: null, distance: null, duree: null };
    let rest = v, m;
    const take = (re, f) => { m = re.exec(rest); if (m) { f(m); rest = rest.replace(m[0], ' '); } };
    take(/([+-]?[\d.,]+)\s*kg/i, (x) => { out.charge = Math.abs(n(x[1])); });
    take(/([\d.,]+)\s*km/i, (x) => { out.distance = n(x[1]); });
    take(/(?:[x×]\s*(\d+)(?:\s*(?:répétitions?|reps?))?|(\d+)\s*(?:répétitions?|reps?))/i, (x) => { out.reps = +(x[1] || x[2]); });
    take(/(?=\d)(?:(\d+)\s*h(?:eures?)?\s*)?(?:(\d+)\s*min\s*)?(?:(\d+)\s*s(?:ec)?)?(?=\s|$)/i, (x) => { if (x[1] || x[2] || x[3]) out.duree = (+x[1] || 0) * 3600 + (+x[2] || 0) * 60 + (+x[3] || 0); });
    // Tout doit avoir été compris : sinon la ligne est signalée plutôt qu'enregistrée à moitié
    const ok = /^[\s\-–,·]*$/.test(rest) && Object.values(out).some((x) => x !== null);
    return ok ? out : null;
  }

  /** Lit le texte. Renvoie { sessions, unread: [lignes de série non comprises] }. */
  GT.parseHevyText = function (text) {
    const sessions = [], unread = [];
    let cur = null, exo = null, name = null, notes = [], blank = true;
    // Un nom resté sans série avant le premier exercice est la description de la séance
    const flush = () => { if (name && cur && !cur.sets.length && !exo) cur.description = [cur.description, name, ...notes].filter(Boolean).join(' '); };
    String(text).replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/[\u200b\u200e\u200f\ufeff]/g, '').split(/\r?\n/).forEach((raw) => {
      const l = raw.trim();
      if (!l) { blank = true; return; }
      if (/^(@hevy|https?:\/\/)/i.test(l)) { flush(); name = exo = null; notes = []; blank = true; return; }
      const d = T_DATE.exec(l), mo = d && MOIS[d[2].toLowerCase()];
      if (mo) {
        cur = { start: Date.UTC(+d[3], mo - 1, +d[1], +d[4], +d[5]), end: null, titre: name || 'Séance', description: '', sets: [] };
        sessions.push(cur); name = exo = null; notes = []; blank = true;
        return;
      }
      const s = T_SET.exec(l);
      if (s) {
        if (name) { exo = { nom: name, note: notes.join(' ') }; name = null; notes = []; }
        const v = setValue(s[2]);
        if (!cur || !exo || !v) { unread.push(l); return; }
        cur.sets.push({ exercice: RENOMMAGES[exo.nom] || exo.nom, orig: exo.nom, n: +s[1] - 1, type: T_TYPE(s[3]), ...v, rpe: null, note: exo.note });
        blank = false;
        return;
      }
      if (name && !blank) notes.push(l); else { flush(); name = l; notes = []; }
      blank = false;
    });
    return { sessions: sessions.filter((s) => s.sets.length), unread };
  };
  GT.knownSession = (base, start) => base.sessions.some((s) => minuteOf(s.start) === minuteOf(start));
  GT.mergeHevySessions = (base, list) => addSessions(base, list);

  /* ---------- Balance : export okok-...-weight.xls ---------- */
  const COLS = {
    'Poids(Kg)': 'poids', IMC: 'imc', "Degré d'obésité": 'obesite', 'Pourcentage de Graisse': 'graissePct', 'Poids de graisse corporelle(Kg)': 'graisseKg',
    'Âge': 'age', 'Taille(Cm)': 'taille', 'Protéines(%)': 'prot', 'Muscle(%)': 'musclePct', 'Poids musculaire': 'muscleKg', 'Eau(%)': 'eauPct',
    'Poids de l’eau(Kg)': 'eauKg', "Poids de l'eau(Kg)": 'eauKg', 'Métabolisme': 'metab', 'Os(Kg)': 'os', 'Pourcentage de masse musculaire squelettique': 'msqPct',
    'Poids de la masse musculaire squelettique(Kg)': 'msqKg', 'Âge métabolique': 'ageMetab', 'Poids sans graisse(Kg)': 'maigre', 'Graisse viscérale': 'visc',
  };
  const EMPTY_W = { poids: null, imc: null, obesite: null, graissePct: null, graisseKg: null, maigre: null, musclePct: null, muscleKg: null, msqPct: null, msqKg: null, eauPct: null, eauKg: null, prot: null, os: null, metab: null, ageMetab: null, objectif: null, ecart: null, age: null, taille: null, visc: null, source: null };
  GT.EMPTY_WEIGHT = EMPTY_W;

  /** Ajoute les pesées absentes (même date et heure) d'un export de balance déjà lu. Renvoie { added: [pesées] }. */
  GT.mergeBalance = function (base, rows) {
    const str = (v) => (v === null || v === undefined ? '' : String(v).trim());
    let end = null;
    rows.slice(0, 4).forEach((r) => { const m = /~\s*(\d{4})-(\d{2})-(\d{2})/.exec((r || []).map(str).join(' ')); if (m) end = +m[1]; });
    const iHead = rows.findIndex((r) => r && str(r[0]) === 'Date');
    if (iHead < 0) throw new Error("Ce fichier n'est pas un export de la balance (en-tête « Date » introuvable).");
    const head = rows[iHead].map(str);
    let year = end || new Date().getFullYear(), prev = null;
    const list = [];
    rows.slice(iHead + 1).forEach((r) => {
      if (!r || !/^\d{2}-\d{2}$/.test(str(r[0]))) return;
      const [mo, j] = str(r[0]).split('-').map(Number);
      if (prev !== null && mo > prev) year--; // l'export va du plus récent au plus ancien
      prev = mo;
      const [h, mi] = str(r[1]).split(':').map(Number);
      const w = { ...EMPTY_W, t: Date.UTC(year, mo - 1, j, h || 0, mi || 0) };
      let obj = 0;
      head.forEach((k, i) => {
        if (k === 'Objectif') { w[obj === 0 ? 'ecart' : 'objectif'] = n(r[i]); obj++; }
        else if (COLS[k]) w[COLS[k]] = n(r[i]);
      });
      if (w.poids !== null) list.push(w);
    });
    const min = (w) => Math.floor(w.t / 60000), known = new Set(base.weights.filter((w) => w.source !== 'saisie').map(min));
    // Pesée tapée à la main puis retrouvée dans l'export (même jour, même poids) : complétée, pas doublée
    const manual = new Set(base.weights.filter((w) => w.source === 'saisie')), dayW = (w) => Math.floor(w.t / DAY);
    const fresh = list.filter((w) => !known.has(min(w))), added = []; let completed = 0;
    fresh.forEach((w) => {
      const c = [...manual].filter((m) => dayW(m) === dayW(w) && Math.abs(m.poids - w.poids) < 0.11).sort((a, b) => Math.abs(a.t - w.t) - Math.abs(b.t - w.t))[0] || [...manual].find((m) => min(m) === min(w));
      if (!c) { added.push(w); return; }
      manual.delete(c); completed++;
      Object.keys(w).forEach((k) => { if (w[k] !== null) c[k] = w[k]; });
      c.source = null;
    });
    base.weights.push(...added);
    base.weights.sort((a, b) => a.t - b.t);
    return { added: added.sort((a, b) => a.t - b.t), completed };
  };

  /* ---------- Samsung Health : sommeil (export « Télécharger les données personnelles ») ----------
     Trois fichiers utiles : sleep (nuits), sleep_stage (phases), vitality_score (score d'énergie).
     Les heures y sont en temps universel, avec le décalage local à part : on convertit en heure locale.
     Seules les nuits mesurées par la montre (avec un score) sont gardées, pas les estimations du téléphone. */
  function samsungRows(text) {
    text = text.replace(/^\ufeff/, '');
    const nl = text.indexOf('\n');
    const kind = text.slice(0, nl).split(',')[0].trim();
    if (text.indexOf('"') >= 0) { // champs entre guillemets : lecture complète
      return { kind, rows: parseCsv(text.slice(nl + 1)).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.replace(/^com\.samsung\.s?health\.sleep\./, ''), v]))) };
    }
    const lines = text.slice(nl + 1).split(/\r?\n/);
    const head = lines.shift().split(',').map((h) => h.trim().replace(/^com\.samsung\.s?health\.sleep\./, ''));
    return { kind, rows: lines.filter(Boolean).map((l) => { const c = l.split(','), o = {}; head.forEach((h, i) => { if (h) o[h] = c[i]; }); return o; }) };
  }
  function samsungTime(s, offset) {
    const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(s || ''), z = /([+-])(\d{2})(\d{2})/.exec(offset || '');
    if (!m || !z) return null;
    return Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) + (z[1] === '-' ? -1 : 1) * (+z[2] * 60 + +z[3]) * 60000;
  }
  const dayOfT = (t) => Math.floor(t / DAY) * DAY;
  const STAGES = { 40001: 'eveil', 40002: 'leger', 40003: 'profond', 40004: 'rem' };

  /** texts : contenus des fichiers Samsung choisis ensemble. Renvoie { added, updated, kinds, ignored }. */
  GT.mergeSamsung = function (base, texts) {
    base.sleep = base.sleep || [];
    const files = {}, ignored = [];
    texts.forEach((t) => {
      const { kind, rows } = samsungRows(t);
      if (/\.sleep$/.test(kind)) files.sleep = rows;
      else if (/\.sleep_stage$/.test(kind)) files.stage = rows;
      else if (/\.vitality_score$/.test(kind)) files.vitality = rows;
      else ignored.push(kind);
    });
    const byDay = new Map(base.sleep.map((x) => [dayOfT(x.fin), x]));
    let added = 0; const touched = new Set();

    if (files.sleep) {
      const seg = files.sleep.filter((r) => n(r.sleep_score) !== null)
        .map((r) => ({ a: samsungTime(r.start_time, r.time_offset), b: samsungTime(r.end_time, r.time_offset), score: n(r.sleep_score), combi: r.combined_id || null }))
        .filter((s) => s.a !== null && s.b > s.a).sort((x, y) => x.a - y.a);
      // Nuit coupée en plusieurs morceaux : réunie si Samsung la relie ou si l'interruption dure 90 min au plus
      const nights = [];
      seg.forEach((s) => {
        const p = nights[nights.length - 1];
        if (p && s.a >= p.fin && ((s.combi && s.combi === p.combi) || (s.a - p.fin <= 90 * 60000 && dayOfT(s.b) === dayOfT(p.fin)))) { p.fin = s.b; p.duree += Math.round((s.b - s.a) / 60000); p.score = null; } else if (!p || s.a >= p.fin) nights.push({ debut: s.a, fin: s.b, duree: Math.round((s.b - s.a) / 60000), score: s.score, combi: s.combi });
      });
      const best = new Map(); // une nuit par jour de réveil : la plus longue, les siestes sont laissées de côté
      nights.forEach((x) => { const d = dayOfT(x.fin), o = best.get(d), hr = new Date(x.debut).getUTCHours(); if (hr >= 11 && hr < 19) return; if (x.duree >= 120 && (!o || x.duree > o.duree)) best.set(d, x); });
      best.forEach((x, d) => {
        const ex = byDay.get(d);
        if (!ex) {
          const night = { debut: x.debut, fin: x.fin, duree: x.duree, score: x.score, notes: '', source: 'montre' };
          base.sleep.push(night); byDay.set(d, night); added++;
        } else if (ex.source === 'montre') Object.assign(ex, { debut: x.debut, fin: x.fin, duree: x.duree, score: x.score });
        else if ((ex.score === null || ex.score === undefined) && x.score !== null) { ex.score = x.score; touched.add(ex); } // saisie à la main : heures conservées
      });
    }
    base.sleep.sort((a, b) => a.fin - b.fin);

    if (files.stage) {
      const st = files.stage.map((r) => ({ a: samsungTime(r.start_time, r.time_offset), b: samsungTime(r.end_time, r.time_offset), k: STAGES[r.stage] })).filter((s) => s.k && s.b > s.a).sort((x, y) => x.a - y.a);
      let i = 0;
      base.sleep.forEach((x) => {
        const sum = { eveil: 0, leger: 0, profond: 0, rem: 0 }; let any = false;
        while (i < st.length && st[i].b <= x.debut) i++;
        for (let k = i; k < st.length && st[k].a < x.fin; k++) { const d = Math.min(st[k].b, x.fin) - Math.max(st[k].a, x.debut); if (d > 0) { sum[st[k].k] += d / 60000; any = true; } }
        if (any) { Object.keys(sum).forEach((k) => (x[k] = Math.round(sum[k]))); touched.add(x); }
      });
    }
    if (files.vitality) {
      files.vitality.forEach((r) => {
        const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(r.day_time || ''), x = m && byDay.get(Date.UTC(+m[1], m[2] - 1, +m[3]));
        if (!x) return;
        const v = (k) => { const q = n(r[k]); return q === null || q <= 0 ? null : Math.round(q); };
        [['energie', 'total_score'], ['fcNuit', 'shr_value'], ['vfc', 'shrv_value']].forEach(([a, b]) => { const q = v(b); if (q !== null || x[a] === undefined) x[a] = q; }); touched.add(x);
      });
    }
    return { added, updated: touched.size, kinds: Object.keys(files), ignored };
  };

  /* ---------- Sauvegarde : classeur Excel complet ---------- */
  GT.exportWorkbook = async function (base) {
    const C = (label, width, type) => ({ label, width, type });
    const sid = new Map(base.sessions.map((s) => [s.id, s]));
    const e1 = (x) => (x.type !== 'échauffement' && x.charge > 0 && x.reps >= 1 && x.reps <= 12 ? Math.round(x.charge * (1 + x.reps / 30) * 10) / 10 : null);
    const per = new Map();
    base.sets.forEach((x) => { const p = per.get(x.sid) || { series: 0, travail: 0, echec: 0, reps: 0, volume: 0, exercices: 0 }; p.series++; if (x.type !== 'échauffement') p.travail++; if (x.type === 'échec') p.echec++; if (x.n === 0) p.exercices++; p.reps += x.reps || 0; p.volume += (x.charge || 0) * (x.reps || 0); per.set(x.sid, p); });
    const exStats = {};
    base.sets.forEach((x) => { const s = (exStats[x.exercice] = exStats[x.exercice] || { n: 0, max: null, best: null }); s.n++; if (x.charge !== null && x.type !== 'échauffement') s.max = Math.max(s.max ?? 0, x.charge); const b = e1(x); if (b !== null) s.best = Math.max(s.best ?? 0, b); });
    const exos = Object.keys(base.groups).sort((a, b) => base.groups[a].localeCompare(base.groups[b]) || a.localeCompare(b));
    const dayOf = (t) => Math.floor(t / DAY) * DAY;
    const sheets = [
      { name: 'Lisez-moi', columns: [C('GOATrack — sauvegarde', 110)], rows: [
        [`Sauvegarde générée par l'app GOATrack le ${new Date().toLocaleString('fr-FR')}.`],
        ["Pour restaurer : dans l'app, onglet Données, « Restaurer une sauvegarde »."],
        ["Les colonnes calculées (durée, totaux, volume, 1RM estimé) sont des valeurs : l'app les recalcule elle-même à partir des saisies."],
        ['Tu peux modifier ce fichier sur PC (objectifs, mensurations, événements, groupes des exercices…) puis le réimporter dans l’app.'],
      ] },
      { name: 'Poids', columns: [C('Date', 12, 'date'), C('Heure', 8, 'time'), C('Poids (kg)', 10), C('IMC', 8), C("Degré d'obésité (%)", 11), C('Graisse (%)', 10), C('Graisse (kg)', 10), C('Masse maigre (kg)', 11), C('Muscle (%)', 10), C('Muscle (kg)', 10), C('Muscle squelettique (%)', 12), C('Muscle squelettique (kg)', 12), C('Eau (%)', 9), C('Eau (kg)', 9), C('Protéines (%)', 10), C('Os (kg)', 8), C('Métabolisme (kcal)', 12), C('Âge métabolique', 11), C('Objectif (kg)', 10), C("Écart à l'objectif (kg)", 11), C('Âge', 6), C('Taille (cm)', 8), C('Graisse viscérale', 10), C('Source', 10)],
        rows: base.weights.map((w) => [dayOf(w.t), w.t - dayOf(w.t), w.poids, w.imc, w.obesite, w.graissePct, w.graisseKg, w.maigre, w.musclePct, w.muscleKg, w.msqPct, w.msqKg, w.eauPct, w.eauKg, w.prot, w.os, w.metab, w.ageMetab, w.objectif, w.ecart, w.age, w.taille, w.visc, w.source || 'balance']) },
      { name: 'Séances', columns: [C('ID séance', 8), C('Début', 16, 'datetime'), C('Fin', 16, 'datetime'), C('Durée (min)', 9), C('Titre', 34), C('Catégorie', 30), C('Description', 36), C('Ressenti (1-5)', 9), C('Nb exercices', 9), C('Séries (total)', 9), C('Séries de travail', 9), C("Séries à l'échec", 9), C('Reps (total)', 9), C('Volume (kg)', 10), C('FC moyenne (bpm)', 10)],
        rows: base.sessions.map((s) => { const p = per.get(s.id) || {}; return [s.id, s.start, s.end, s.end && s.end > s.start ? Math.round((s.end - s.start) / 60000) : null, s.titre, s.categorie, s.description, s.ressenti, p.exercices, p.series, p.travail, p.echec, p.reps, p.volume !== undefined ? Math.round(p.volume * 10) / 10 : null, s.fc]; }) },
      { name: 'Séries', columns: [C('ID séance', 8), C('Début séance', 16, 'datetime'), C('Exercice', 38), C("Exercice (nom d'origine)", 38), C('Groupe musculaire', 18), C('N° série', 7), C('Type de série', 13), C('Charge (kg)', 9), C('Reps', 7), C('Distance (km)', 9), C('Durée (s)', 8), C('RPE (1-10)', 8), C('Volume (kg)', 9), C('1RM estimé (kg)', 10), C('Note exercice', 40)],
        rows: base.sets.map((x) => [x.sid, (sid.get(x.sid) || {}).start, x.exercice, x.orig || x.exercice, base.groups[x.exercice] || 'À classer', x.n, x.type, x.charge, x.reps, x.distance, x.duree, x.rpe, x.charge !== null && x.reps !== null ? Math.round(x.charge * x.reps * 10) / 10 : null, e1(x), x.note]) },
      { name: 'Exercices', columns: [C('Exercice', 40), C('Groupe musculaire', 20), C('Séries (total)', 9), C('Charge max (kg)', 10), C('Meilleur 1RM estimé (kg)', 11)],
        rows: exos.map((e) => [e, base.groups[e], (exStats[e] || {}).n, (exStats[e] || {}).max, (exStats[e] || {}).best]) },
      { name: 'Objectifs', columns: [C('Phase', 16), C('Début', 12, 'date'), C('Fin', 12, 'date'), C('Poids cible (kg)', 11), C('Séances par semaine', 11), C('Notes', 60)],
        rows: (base.phases || []).map((p) => [p.phase, p.debut, p.fin, p.cible, p.seances, p.notes]) },
      { name: 'Mensurations', columns: [C('Date', 12, 'date'), C('Tour de taille (cm)', 11), C('Épaules (cm)', 11), C('Poitrine (cm)', 11), C('Bras droit (cm)', 11), C('Bras gauche (cm)', 11), C('Cuisse (cm)', 11), C('Notes', 50)],
        rows: (base.mesures || []).map((m) => [m.t, m.taille, m.epaules, m.poitrine, m.brasD, m.brasG, m.cuisse, m.notes]) },
      { name: 'Événements', columns: [C('Début', 12, 'date'), C('Fin', 12, 'date'), C('Titre', 26), C('Note', 90)],
        rows: (base.events || []).map((e) => [e.debut, e.fin, e.titre, e.note]) },
      { name: 'Sommeil', columns: [C('Date (réveil)', 12, 'date'), C('Coucher', 16, 'datetime'), C('Lever', 16, 'datetime'), C('Durée (min)', 9), C('Score', 8), C('Sommeil profond (min)', 11), C('Sommeil léger (min)', 11), C('Sommeil paradoxal (min)', 11), C('Éveil (min)', 9), C("Score d'énergie", 9), C('FC sommeil (bpm)', 9), C('VFC (ms)', 8), C('Source', 10), C('Notes', 40)],
        rows: (base.sleep || []).map((x) => [Math.floor(x.fin / DAY) * DAY, x.debut, x.fin, x.duree || Math.round((x.fin - x.debut) / 60000), x.score, x.profond, x.leger, x.rem, x.eveil, x.energie, x.fcNuit, x.vfc, x.source || 'saisie', x.notes]) },
    ];
    return GT.writeXlsx(sheets);
  };

  /** Lit un fichier choisi par l'utilisateur et devine son type. */
  GT.readAnyFile = async function (file) {
    const name = file.name.toLowerCase();
    const buf = await file.arrayBuffer();
    const head = new Uint8Array(buf.slice(0, 8));
    if (head[0] === 0x50 && head[1] === 0x4b) return { kind: 'xlsx', data: await GT.readXlsx(buf) };
    if (head[0] === 0xd0 && head[1] === 0xcf) return { kind: 'xls', data: GT.readXls(buf) };
    if (/^\ufeff?com\.samsung\./.test(new TextDecoder('utf-8', { ignoreBOM: true }).decode(buf.slice(0, 60)))) return { kind: 'samsung', data: new TextDecoder().decode(buf) };
    if (name.endsWith('.csv') || /start_time/.test(new TextDecoder().decode(buf.slice(0, 400)))) return { kind: 'csv', data: new TextDecoder().decode(buf) };
    throw new Error('Format non reconnu. Choisis un export Hevy (.csv), un export de balance (.xls) ou un fichier GOATrack (.xlsx).');
  };
})();
