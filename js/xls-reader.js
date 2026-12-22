/* GOATrack — lecteur minimal de l'ancien format Excel (.xls, BIFF8), sans dépendance.
 * Sert à lire l'export de la balance directement dans le navigateur.
 * Un .xls est un « fichier composé » (plusieurs flux internes) ; on y lit le flux « Workbook »,
 * puis les enregistrements de cellules de la première feuille.
 */
(function () {
  'use strict';
  const GT = (window.GT = window.GT || {});
  const ENDOFCHAIN = 0xfffffffe, FREESECT = 0xffffffff;

  function readCfb(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf);
    if (dv.getUint32(0, true) !== 0xe011cfd0 || dv.getUint32(4, true) !== 0xe11ab1a1) throw new Error("Ce fichier n'est pas un classeur .xls valide.");
    const ssz = 1 << dv.getUint16(30, true), mssz = 1 << dv.getUint16(32, true);
    const nFat = dv.getUint32(44, true), dirStart = dv.getUint32(48, true), cutoff = dv.getUint32(56, true);
    const miniFatStart = dv.getUint32(60, true), difatStart = dv.getUint32(68, true), nDifat = dv.getUint32(72, true);
    const off = (s) => (s + 1) * ssz;
    // Table d'allocation (FAT) à partir du DIFAT
    const fatSectors = [];
    for (let i = 0; i < 109 && fatSectors.length < nFat; i++) fatSectors.push(dv.getUint32(76 + i * 4, true));
    let d = difatStart;
    for (let k = 0; k < nDifat && d !== ENDOFCHAIN && d !== FREESECT; k++) {
      for (let i = 0; i < ssz / 4 - 1 && fatSectors.length < nFat; i++) fatSectors.push(dv.getUint32(off(d) + i * 4, true));
      d = dv.getUint32(off(d) + ssz - 4, true);
    }
    const fat = [];
    fatSectors.forEach((s) => { for (let i = 0; i < ssz / 4; i++) fat.push(dv.getUint32(off(s) + i * 4, true)); });
    const chain = (start, table) => { const out = []; for (let s = start, n = 0; s !== ENDOFCHAIN && s !== FREESECT && n < 1e6; s = table[s], n++) out.push(s); return out; };
    const readStream = (start, size) => {
      const out = new Uint8Array(size); let p = 0;
      for (const s of chain(start, fat)) { const n = Math.min(ssz, size - p); out.set(u8.subarray(off(s), off(s) + n), p); p += n; if (p >= size) break; }
      return out;
    };
    // Répertoire
    const dirSecs = chain(dirStart, fat), entries = [];
    dirSecs.forEach((s) => {
      for (let i = 0; i < ssz / 128; i++) {
        const o = off(s) + i * 128, nl = dv.getUint16(o + 64, true);
        let name = '';
        for (let k = 0; k < Math.max(0, nl / 2 - 1); k++) name += String.fromCharCode(dv.getUint16(o + k * 2, true));
        entries.push({ name, type: u8[o + 66], start: dv.getUint32(o + 116, true), size: dv.getUint32(o + 120, true) });
      }
    });
    const root = entries[0];
    const miniStream = root && root.size ? readStream(root.start, root.size) : new Uint8Array(0);
    const miniFat = [];
    chain(miniFatStart, fat).forEach((s) => { for (let i = 0; i < ssz / 4; i++) miniFat.push(dv.getUint32(off(s) + i * 4, true)); });
    return (name) => {
      const e = entries.find((x) => x.type === 2 && x.name.toLowerCase() === name.toLowerCase());
      if (!e) return null;
      if (e.size >= cutoff) return readStream(e.start, e.size);
      const out = new Uint8Array(e.size); let p = 0;
      for (const s of chain(e.start, miniFat)) { const n = Math.min(mssz, e.size - p); out.set(miniStream.subarray(s * mssz, s * mssz + n), p); p += n; if (p >= e.size) break; }
      return out;
    };
  }

  function rk(v) {
    let n;
    if (v & 2) n = v >> 2;
    else { const b = new DataView(new ArrayBuffer(8)); b.setUint32(4, v & 0xfffffffc, true); n = b.getFloat64(0, true); }
    return v & 1 ? n / 100 : n;
  }

  /** Lit un .xls et renvoie { sheets: { nom: [[cellule, ...], ...] } } (première feuille de données). */
  GT.readXls = function (buffer) {
    const get = readCfb(buffer);
    const wb = get('Workbook') || get('Book');
    if (!wb) throw new Error("Classeur .xls illisible (flux Workbook introuvable).");
    const dv = new DataView(wb.buffer, wb.byteOffset, wb.byteLength);
    const recs = [];
    for (let p = 0; p + 4 <= wb.length;) {
      const type = dv.getUint16(p, true), len = dv.getUint16(p + 2, true);
      recs.push({ type, off: p + 4, len });
      p += 4 + len;
    }
    // Table des chaînes partagées (SST) avec ses enregistrements CONTINUE
    const sst = [];
    const iS = recs.findIndex((r) => r.type === 0x00fc);
    if (iS >= 0) {
      const chunks = [recs[iS]];
      for (let k = iS + 1; k < recs.length && recs[k].type === 0x003c; k++) chunks.push(recs[k]);
      let ci = 0, p = chunks[0].off + 8, end = chunks[0].off + chunks[0].len;
      const next = () => { ci++; p = chunks[ci].off; end = p + chunks[ci].len; };
      const need = (n) => { if (p + n > end && ci + 1 < chunks.length && p >= end) next(); };
      const total = dv.getUint32(chunks[0].off + 4, true);
      for (let s = 0; s < total && ci < chunks.length; s++) {
        need(3);
        const cch = dv.getUint16(p, true); let flags = wb[p + 2]; p += 3;
        let runs = 0, ext = 0;
        if (flags & 8) { runs = dv.getUint16(p, true); p += 2; }
        if (flags & 4) { ext = dv.getUint32(p, true); p += 4; }
        let str = '', left = cch;
        while (left > 0) {
          if (p >= end) { next(); flags = wb[p]; p += 1; }
          const wide = flags & 1, avail = Math.floor((end - p) / (wide ? 2 : 1)), n = Math.min(left, avail);
          for (let k = 0; k < n; k++) str += String.fromCharCode(wide ? dv.getUint16(p + k * 2, true) : wb[p + k]);
          p += n * (wide ? 2 : 1); left -= n;
        }
        let skip = runs * 4 + ext;
        while (skip > 0) { if (p >= end) next(); const n = Math.min(skip, end - p); p += n; skip -= n; }
        sst.push(str);
      }
    }
    // Noms des feuilles et cellules de la première feuille de calcul
    const sheets = {}; let names = [];
    recs.filter((r) => r.type === 0x0085).forEach((r) => {
      const cch = wb[r.off + 6], wide = wb[r.off + 7] & 1; let n = '';
      for (let k = 0; k < cch; k++) n += String.fromCharCode(wide ? dv.getUint16(r.off + 8 + k * 2, true) : wb[r.off + 8 + k]);
      names.push(n);
    });
    let sheetIdx = -1, rows = null;
    const set = (r, c, v) => { (rows[r] = rows[r] || [])[c] = v; };
    for (const r of recs) {
      if (r.type === 0x0809) { // BOF
        const kind = dv.getUint16(r.off + 2, true);
        if (kind === 0x0010) { sheetIdx++; rows = []; }
        continue;
      }
      if (r.type === 0x000a && rows) { sheets[names[sheetIdx] || 'Feuille' + (sheetIdx + 1)] = rows; rows = null; continue; } // EOF
      if (!rows) continue;
      const row = dv.getUint16(r.off, true), col = dv.getUint16(r.off + 2, true);
      if (r.type === 0x00fd) set(row, col, sst[dv.getUint32(r.off + 6, true)]); // LABELSST
      else if (r.type === 0x0203) set(row, col, dv.getFloat64(r.off + 6, true)); // NUMBER
      else if (r.type === 0x027e) set(row, col, rk(dv.getUint32(r.off + 6, true))); // RK
      else if (r.type === 0x00bd) { // MULRK
        const last = dv.getUint16(r.off + r.len - 2, true);
        for (let c = col, q = r.off + 4; c <= last; c++, q += 6) set(row, c, rk(dv.getUint32(q + 2, true)));
      } else if (r.type === 0x0204) { // LABEL
        const cch = dv.getUint16(r.off + 6, true), wide = wb[r.off + 8] & 1; let s = '';
        for (let k = 0; k < cch; k++) s += String.fromCharCode(wide ? dv.getUint16(r.off + 9 + k * 2, true) : wb[r.off + 9 + k]);
        set(row, col, s);
      } else if (r.type === 0x0006) { // FORMULA : résultat numérique seulement
        if (dv.getUint16(r.off + 12, true) !== 0xffff) set(row, col, dv.getFloat64(r.off + 6, true));
      }
    }
    return { sheets };
  };
})();
