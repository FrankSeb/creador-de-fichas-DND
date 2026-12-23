// Rellena la ficha oficial editable con pdf-lib. Espejo de fichas/pdf.py.
// Recibe la librería PDFLib como parámetro para funcionar igual en el navegador y en Node.
import { ABS, mod, sg } from './motor.js';

const SAVE_CB = { FUE: 'Check Box19', DES: 'Check Box18', CON: 'Check Box8', INT: 'Check Box21', SAB: 'Check Box9', CAR: 'Check Box7' };
// habilidad -> [campo de texto, casilla de competencia, característica]
const SK = {
  'Atletismo': ['FUE ATL', 'Check Box20', 'FUE'],
  'Arcana': ['INT ARCANO', 'Check Box22', 'INT'], 'Historia': ['INT HISTORIA', 'Check Box23', 'INT'],
  'Investigación': ['INT INVESTIGACION', 'Check Box24', 'INT'], 'Naturaleza': ['INT NATURALEZA', 'Check Box25', 'INT'],
  'Religión': ['INT RELIGION', 'Check Box26', 'INT'],
  'Acrobacias': ['DES ACROBAT', 'Check Box17', 'DES'], 'Juego de Manos': ['DES SLEIGH', 'Check Box16', 'DES'],
  'Sigilo': ['DES SIGILO', 'Check Box15', 'DES'],
  'Trato con Animales': ['SAB ANIMAL', 'Check Box10', 'SAB'], 'Medicina': ['SAB MEDICINA', 'Check Box11', 'SAB'],
  'Percepción': ['SAB PERCEP', 'Check Box12', 'SAB'], 'Perspicacia': ['SAB PERSP', 'Check Box13', 'SAB'],
  'Supervivencia': ['SAB SURV', 'Check Box14', 'SAB'],
  'Engaño': ['CAR BLUFF', 'Check Box3', 'CAR'], 'Interpretación': ['CAR PERFORM', 'Check Box4', 'CAR'],
  'Intimidación': ['CAR INTIM', 'Check Box5', 'CAR'], 'Persuasión': ['CAR PERS', 'Check Box6', 'CAR'],
};
const SUFIJOS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '11', '22', '33', '44', '55', '66', '77', '88',
  '99', '00', '111', '222', '333', '444', '555', '666', '777', '888', '999', '000'];

export async function crearPDF(PDFLib, plantilla, c) {
  const { PDFDocument, StandardFonts, PDFCheckBox, PDFRadioGroup, PDFName, PDFHexString } = PDFLib;
  const doc = await PDFDocument.load(plantilla, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const form = doc.getForm();
  const ancho = (t, s) => font.widthOfTextAtSize(t, s);

  function envolver(text, width, size) {
    const out = [];
    for (const para of text.split('\n')) {
      if (!para.trim()) { out.push(''); continue; }
      const sangria = para.startsWith('• ') ? '  ' : '';
      let line = '';
      for (const w of para.split(' ')) {
        const t = line ? `${line} ${w}` : w;
        if (ancho(t, size) <= width) line = t;
        else { out.push(line); line = sangria + w; }
      }
      out.push(line);
    }
    return out;
  }

  function ajustar(text, W, H, tamanos = [10, 9.5, 9, 8.5, 8, 7.5, 7]) {
    let ls = [];
    let s = tamanos[0];
    for (s of tamanos) {
      ls = envolver(text, W - 14, s * 2);
      if (ls.length * s * 2 * 1.2 <= H - 6) break;
    }
    return [ls.join('\n'), s];
  }

  const rect = (campo) => campo.acroField.getWidgets()[0].getRectangle();

  // Bytes WinAnsi de una línea de texto (la viñeta • es 0x95).
  const bytes = (t) => Uint8Array.from([...t].map((ch) => (ch === '•' ? 0x95 : ch.charCodeAt(0) < 256 ? ch.charCodeAt(0) : 0x3f)));
  const esc = (arr) => {
    const out = [];
    for (const b of arr) { if (b === 0x28 || b === 0x29 || b === 0x5c) out.push(0x5c); out.push(b); }
    return out;
  };

  // Escribe el valor y construye la apariencia a mano (pdf-lib regeneraría todo y taparía los marcos).
  function T(name, valor, size = 12, { multi = false, centro = false } = {}) {
    let campo;
    try { campo = form.getTextField(name); } catch (e) { return; }
    const texto = String(valor);
    const w0 = campo.acroField.getWidgets()[0];
    const { width: W, height: H } = w0.getRectangle();
    const esMulti = multi || texto.includes('\n') || name === 'HISTORIA' || name === 'INVENTARIO' || campo.isMultiline();
    const lineas = texto.split('\n');
    let tam = size * 2;
    if (!esMulti) {
      tam = Math.min(tam, H - 4);
      while (tam > 5 && ancho(lineas[0], tam) > W - 4) tam -= 0.5;
    }
    const q = centro ? 1 : campo.getAlignment();   // 0 izq, 1 centro, 2 der
    const lead = tam * 1.2;
    const y0 = esMulti ? H - 3 - tam * 0.92 : (H - tam) / 2 + tam * 0.22;
    const ops = ['/Tx BMC', 'q', 'BT', `/Helv ${tam} Tf`, '0 g'];
    lineas.forEach((l, i) => {
      const tw = ancho(l, tam);
      const x = esMulti ? 4 : q === 1 ? (W - tw) / 2 : q === 2 ? W - 2 - tw : 2;
      ops.push(i === 0 ? `${x.toFixed(2)} ${y0.toFixed(2)} Td` : `0 ${(-lead).toFixed(2)} Td`);
      const dentro = esc(bytes(l));
      ops.push(`(${String.fromCharCode(...dentro)}) Tj`);
    });
    ops.push('ET', 'Q', 'EMC');
    const data = Uint8Array.from([...ops.join('\n')].map((ch) => ch.charCodeAt(0)));
    const stream = doc.context.stream(data, {
      Type: 'XObject', Subtype: 'Form', BBox: [0, 0, W, H], Resources: { Font: { Helv: font.ref } },
    });
    w0.dict.set(PDFName.of('AP'), doc.context.obj({ N: doc.context.register(stream) }));
    campo.acroField.setValue(PDFHexString.fromText(texto));
    campo.acroField.setDefaultAppearance(`/Helv ${tam} Tf 0 g`);
    if (esMulti && (name === 'HISTORIA' || name === 'INVENTARIO')) campo.enableMultiline();
  }

  // Marca una casilla sin regenerar su dibujo (conserva el estilo de la plantilla).
  function marcar(name) {
    let f;
    try { f = form.getField(name); } catch (e) { return; }
    const acro = f.acroField;
    if (f instanceof PDFCheckBox) { const on = acro.getOnValue(); if (on) acro.setValue(on); }
    else if (f instanceof PDFRadioGroup) { const on = acro.getOnValues()[0]; if (on) acro.setValue(on); }
  }

  const sc = Object.fromEntries(ABS.map((a, i) => [a, c.stats[i]]));
  for (const a of ABS) {
    T(a, sc[a], 14);
    T(`${a} MOD`, sg(mod(sc[a])), 20);
    T(`${a} TS`, sg(mod(sc[a]) + (c.saves.includes(a) ? c.prof : 0)), 11);
    if (c.saves.includes(a)) marcar(SAVE_CB[a]);
  }
  const skv = {};
  for (const [nombre, [campo, cb, ab]] of Object.entries(SK)) {
    let v = mod(sc[ab]);
    if (c.skills.includes(nombre)) v += c.prof;
    if ((c.expertise || []).includes(nombre)) v += c.prof;
    skv[nombre] = v;
    T(campo, sg(v), 11);
    if (c.skills.includes(nombre)) marcar(cb);
  }
  T('NOMBRE', c.name, 14); T('TRASFONDO', c.bg); T('CLASE', c.cls); T('ESPECIE', c.species); T('SUBCLASE', c.sub);
  T('NIVEL', c.nivel, 20); T('CA', c.ca, 24); T('PG', c.pg, 24); T('PG MAX', c.pg); T('DG MAX', `${c.nivel}d${c.dg}`);
  T('INIT', c.init, 18); T('VELOCIDAD', c.speed, 13); T('SIZE', c.size, 13);
  T('PASIVE PER', 10 + skv['Percepción'], 18); T('COMPETENCIA', sg(c.prof), 22);
  if (c.shield_ca) marcar('CA ESCUDO');
  ['LIGERA', 'MEDIA', 'PESADA', 'ESCUDO'].forEach((k, i) => { if (c.armor[i]) marcar(k); });
  c.attacks.slice(0, 6).forEach(([n, b, d, o], i) => {
    T(`${i + 1}_1`, n, 11); T(`${i + 1}_2`, b, 12, { centro: true }); T(`${i + 1}_3`, d, 10, { centro: true }); T(`${i + 1}_4`, o, 9);
  });

  // rasgos de clase en dos columnas
  const cw = 365; const ch = 437;
  let ls = []; let tam = 10; let cap = 1;
  for (tam of [10, 9.5, 9, 8.5, 8, 7.5, 7]) {
    ls = envolver(c.class_txt, cw - 14, tam * 2);
    cap = Math.floor((ch - 6) / (tam * 2 * 1.2));
    if (ls.length <= cap * 2) break;
  }
  T('RASGOS CLASE 1', ls.slice(0, cap).join('\n'), tam, { multi: true });
  if (ls.length > cap) T('RASGOS CLASE 2', ls.slice(cap).join('\n'), tam, { multi: true });
  for (const [k, t, W, H] of [['RASGOS DE ESPECIE', c.sp_txt, 347, 358], ['DOTES', c.feat_txt, 369, 360],
    ['COMP ARMAS', c.weapons, 380, 106], ['COMP HERRAMIENTAS', c.tools, 380, 73]]) {
    if (t) { const [tx, s] = ajustar(t, W, H); T(k, tx, s, { multi: true }); }
  }

  // página 2
  const sp = c.spells;
  if (sp) {
    T('MOD CAR', sg(sp.mod), 22); T('CD SALVACIÓN', sp.dc, 22); T('ATAQUE', sg(sp.atk), 22);
    for (const [lv, n] of Object.entries(sp.slots)) T(`T${lv}`, n, 12, { centro: true });
    sp.list.slice(0, 30).forEach(([lv, nm, nota], i) => {
      const s = SUFIJOS[i];
      T(i === 0 ? '1' : `L${s}`, lv, 11); T(`N${s}`, nm, 10);
      if (nota) T(`O${s}`, nota, 9);
    });
  }
  T('undefined_4', c.align);
  for (const [k, t, W, H] of [['HISTORIA', c.pers, 364, 298], ['INVENTARIO', c.inv, 365, 364]]) {
    const [tx, s] = ajustar(t, W, H, [11, 10.5, 10, 9.5, 9, 8.5, 8]);
    T(k, tx, s, { multi: true });
  }

  return doc;
}

// Une varios documentos ya rellenados en uno (aplanados: listo para imprimir, no editable).
export async function unirAplanados(PDFLib, docs) {
  const salida = await PDFLib.PDFDocument.create();
  const { PDFName } = PDFLib;
  for (const d of docs) {
    const form = d.getForm();
    // los campos vacíos de la plantilla no traen apariencia; se les da una vacía para poder aplanar
    for (const f of form.getFields()) {
      for (const w of f.acroField.getWidgets()) {
        const ap = w.dict.lookup(PDFName.of('AP'));
        if (ap && ap.lookup(PDFName.of('N'))) continue;
        const { width, height } = w.getRectangle();
        const vacio = d.context.stream('', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, width, height] });
        w.dict.set(PDFName.of('AP'), d.context.obj({ N: d.context.register(vacio) }));
      }
    }
    // casillas sin marcar: su dibujo ya está en la página; se les da una apariencia "Off" vacía
    const { PDFCheckBox, PDFRadioGroup, PDFDict } = PDFLib;
    for (const f of form.getFields()) {
      if (!(f instanceof PDFCheckBox || f instanceof PDFRadioGroup)) continue;
      for (const w of f.acroField.getWidgets()) {
        const st = w.getAppearanceState();
        const ap = w.dict.lookup(PDFName.of('AP'));
        const N = ap && ap.lookup(PDFName.of('N'));
        if (st && N instanceof PDFDict && !N.has(st)) {
          const { width, height } = w.getRectangle();
          N.set(st, d.context.register(d.context.stream('', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, width, height] })));
        }
      }
    }
    form.flatten({ updateFieldAppearances: false });
    const copiadas = await salida.copyPages(d, d.getPageIndices());
    copiadas.forEach((p) => salida.addPage(p));
  }
  return salida;
}
