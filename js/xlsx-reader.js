/* GOATrack — lecteur de classeur .xlsx sans dépendance.
 * Un .xlsx est une archive ZIP de fichiers XML : on lit l'archive, on décompresse
 * chaque fichier avec DecompressionStream (natif dans les navigateurs récents),
 * puis on lit les feuilles. Tout reste dans le navigateur : rien n'est envoyé.
 */
(function () {
  'use strict';
  const GT = (window.GT = window.GT || {});

  async function unzip(buffer) {
    const u8 = new Uint8Array(buffer);
    const dv = new DataView(buffer);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error("Ce fichier n'est pas un classeur Excel (.xlsx) valide.");
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const entries = {};
    const dec = new TextDecoder();
    for (let k = 0; k < count; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Archive du classeur illisible.');
      const method = dv.getUint16(p + 10, true);
      const csize = dv.getUint32(p + 20, true);
      const nameLen = dv.getUint16(p + 28, true);
      const extraLen = dv.getUint16(p + 30, true);
      const commLen = dv.getUint16(p + 32, true);
      const off = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nameLen));
      entries[name] = { method, csize, off };
      p += 46 + nameLen + extraLen + commLen;
    }
    return async function read(name) {
      const e = entries[name];
      if (!e) return null;
      const lnl = dv.getUint16(e.off + 26, true);
      const lel = dv.getUint16(e.off + 28, true);
      const start = e.off + 30 + lnl + lel;
      const data = u8.subarray(start, start + e.csize);
      if (e.method === 0) return dec.decode(data);
      if (e.method !== 8) throw new Error('Compression non prise en charge dans le classeur.');
      if (typeof DecompressionStream === 'undefined') {
        throw new Error('Ce navigateur est trop ancien pour lire le fichier. Utilise une version récente de Chrome, Edge, Firefox ou Safari.');
      }
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return await new Response(stream).text();
    };
  }

  const parseXml = (txt) => new DOMParser().parseFromString(txt, 'application/xml');

  function colIndex(ref) {
    let n = 0;
    for (const ch of ref) {
      const c = ch.charCodeAt(0);
      if (c < 65 || c > 90) break;
      n = n * 26 + (c - 64);
    }
    return n - 1;
  }

  function textOf(node) {
    // Concatène tous les <t> (texte enrichi compris)
    const ts = node.getElementsByTagName('t');
    let s = '';
    for (let i = 0; i < ts.length; i++) s += ts[i].textContent;
    return s;
  }

  /** Lit un .xlsx et renvoie { sheets: { nom: [[cellule, ...], ...] }, date1904 } */
  GT.readXlsx = async function (buffer) {
    const read = await unzip(buffer);
    const wbXml = await read('xl/workbook.xml');
    if (!wbXml) throw new Error("Ce fichier n'est pas un classeur Excel (.xlsx) valide.");
    const wb = parseXml(wbXml);
    const pr = wb.getElementsByTagName('workbookPr')[0];
    const date1904 = !!pr && /^(1|true)$/.test(pr.getAttribute('date1904') || '');

    const rels = parseXml((await read('xl/_rels/workbook.xml.rels')) || '<x/>');
    const targets = {};
    const relNodes = rels.getElementsByTagName('Relationship');
    for (let i = 0; i < relNodes.length; i++) {
      let t = relNodes[i].getAttribute('Target');
      t = t.startsWith('/') ? t.slice(1) : 'xl/' + t;
      targets[relNodes[i].getAttribute('Id')] = t;
    }

    const shared = [];
    const ssXml = await read('xl/sharedStrings.xml');
    if (ssXml) {
      const sis = parseXml(ssXml).getElementsByTagName('si');
      for (let i = 0; i < sis.length; i++) shared.push(textOf(sis[i]));
    }

    const sheets = {};
    const sheetNodes = wb.getElementsByTagName('sheet');
    for (let i = 0; i < sheetNodes.length; i++) {
      const name = sheetNodes[i].getAttribute('name');
      const rid = sheetNodes[i].getAttribute('r:id') || sheetNodes[i].getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      const xml = await read(targets[rid]);
      if (!xml) continue;
      const doc = parseXml(xml);
      const rows = [];
      const rowNodes = doc.getElementsByTagName('row');
      for (let r = 0; r < rowNodes.length; r++) {
        const rowIdx = parseInt(rowNodes[r].getAttribute('r'), 10) - 1;
        const out = [];
        const cells = rowNodes[r].getElementsByTagName('c');
        for (let c = 0; c < cells.length; c++) {
          const cell = cells[c];
          const t = cell.getAttribute('t');
          const vNode = cell.getElementsByTagName('v')[0];
          let v = null;
          if (t === 's') v = vNode ? shared[parseInt(vNode.textContent, 10)] : null;
          else if (t === 'inlineStr') v = textOf(cell);
          else if (t === 'str') v = vNode ? vNode.textContent : null;
          else if (t === 'b') v = vNode ? vNode.textContent === '1' : null;
          else if (t === 'e') v = null;
          else if (vNode && vNode.textContent !== '') v = parseFloat(vNode.textContent);
          out[colIndex(cell.getAttribute('r') || '')] = v;
        }
        rows[rowIdx] = out;
      }
      sheets[name] = rows;
    }
    return { sheets, date1904 };
  };
})();
