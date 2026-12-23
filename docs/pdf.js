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

const SKILL_2014 = {
  Acrobacias: ['acrobacias', 'DES'], Atletismo: ['atletismo', 'FUE'], Arcana: ['arcana', 'INT'],
  Engaño: ['engano', 'CAR'], Historia: ['historia', 'INT'], Interpretación: ['interpretacion', 'CAR'],
  Intimidación: ['intimidacion', 'CAR'], Investigación: ['investigacion', 'INT'],
  'Juego de Manos': ['juego_manos', 'DES'], Medicina: ['medicina', 'SAB'], Naturaleza: ['naturaleza', 'INT'],
  Percepción: ['percepcion', 'SAB'], Perspicacia: ['perspicacia', 'SAB'], Persuasión: ['persuasion', 'CAR'],
  Religión: ['religion', 'INT'], Sigilo: ['sigilo', 'DES'], Supervivencia: ['supervivencia', 'SAB'],
  'Trato con Animales': ['animales', 'SAB'],
};

async function crearPDF2014Antigua(PDFLib, plantilla, c) {
  const { PDFDocument, StandardFonts } = PDFLib;
  const doc = await PDFDocument.load(plantilla, { ignoreEncryption: true });
  const form = doc.getForm();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const texto = (nombre, valor) => form.getTextField(nombre).setText(String(valor ?? ''));
  const marcar = (nombre) => form.getCheckBox(nombre).check();
  const scores = Object.fromEntries(ABS.map((a, i) => [a, c.stats[i]]));
  const bonosHabilidad = {};

  texto('personaje', c.name);
  texto('personaje_p2', c.name);
  texto('clase_nivel', `${c.cls} ${c.nivel}`);
  texto('clase_lanzadora', c.spells ? c.cls : '');
  texto('trasfondo', c.bg);
  texto('raza', c.species);
  texto('alineamiento', c.align);
  texto('experiencia', '');
  texto('bonificador_competencia', sg(c.prof));
  texto('ca', c.ca);
  texto('iniciativa', c.init);
  texto('velocidad', c.speed);
  texto('pg_maximos', c.pg);
  texto('pg_actuales', c.pg);
  texto('pg_temporales', '');
  texto('dados_golpe_total', `${c.nivel}d${c.dg}`);
  texto('dados_golpe_restantes', '');

  for (const habilidad of ABS) {
    texto(`${habilidad.toLowerCase()}_score`, scores[habilidad]);
    texto(`${habilidad.toLowerCase()}_mod`, sg(mod(scores[habilidad])));
    const bonoTS = mod(scores[habilidad]) + (c.saves.includes(habilidad) ? c.prof : 0);
    texto(`salvacion_${habilidad.toLowerCase()}_bono`, sg(bonoTS));
    if (c.saves.includes(habilidad)) marcar(`salvacion_${habilidad.toLowerCase()}`);
  }

  for (const [nombre, [clave, atributo]] of Object.entries(SKILL_2014)) {
    let bono = mod(scores[atributo]);
    if (c.skills.includes(nombre)) bono += c.prof;
    if ((c.expertise || []).includes(nombre)) bono += c.prof;
    bonosHabilidad[nombre] = bono;
    texto(`habilidad_${clave}_bono`, sg(bono));
    if (c.skills.includes(nombre)) marcar(`habilidad_${clave}`);
  }
  texto('percepcion_pasiva', 10 + bonosHabilidad['Percepción']);

  const ataques = c.attacks.slice(0, 6);
  ataques.forEach(([nombre, bono, dano], i) => {
    const fila = i + 1;
    texto(`ataque_${fila}_nombre`, nombre);
    texto(`ataque_${fila}_bono`, bono);
    texto(`ataque_${fila}_dano`, dano);
  });
  texto('equipo', c.inv);
  texto('competencias_idiomas', [c.weapons, c.tools].filter(Boolean).join('\n'));
  texto('rasgos_clase', c.class_txt);
  texto('rasgos_adicionales', [c.sp_txt, c.feat_txt].filter(Boolean).join('\n'));
  texto('ideales', c.ideal || '');
  texto('vinculos', c.bond || '');
  texto('defectos', c.flaw || '');

  if (c.spells) {
    const sp = c.spells;
    texto('aptitud_magica', sp.ability);
    texto('cd_conjuros', sp.dc);
    texto('ataque_conjuros', sg(sp.atk));
    const cantrips = sp.list.filter(([nivel]) => nivel === 0);
    cantrips.forEach(([, nombre], i) => texto(`truco_${i + 1}`, nombre));
    const filasNivel = { 1: 11, 2: 11, 3: 9, 4: 11, 5: 11, 6: 9, 7: 11, 8: 4, 9: 7 };
    for (let nivel = 1; nivel <= 9; nivel++) {
      const espacios = sp.slots[nivel] || sp.slots[String(nivel)] || 0;
      texto(`conjuros_nivel_${nivel}_espacios_totales`, espacios || '');
      texto(`conjuros_nivel_${nivel}_espacios_gastados`, '');
      const conjuros = sp.list.filter(([nivelConjuro]) => nivelConjuro === nivel).slice(0, filasNivel[nivel]);
      conjuros.forEach(([, nombre], i) => {
        marcar(`conjuros_nivel_${nivel}_${i + 1}_preparado`);
        texto(`conjuros_nivel_${nivel}_${i + 1}_nombre`, nombre);
      });
    }
  }

  form.updateFieldAppearances(font);
  return doc;
}

const CAMPOS_2014 = {
  caracteristicas: { FUE: ['Fuerza', 'FueMod'], DES: ['Destreza', 'DesMod'], CON: ['Constitucion', 'ConMod'],
    INT: ['Inteligencia', 'IntMod'], SAB: ['Sabiduria', 'SabMod'], CAR: ['Carisma', 'CarMod'] },
  salvaciones: { FUE: ['CheckFue', 'SalFue'], DES: ['CheckDes', 'SalDes'], CON: ['CheckCon', 'SalCon'],
    INT: ['CheckInt', 'SalInt'], SAB: ['CheckSab', 'SalSab'], CAR: ['CheckCar', 'SalCar'] },
  habilidades: {
    'Acrobacias': ['CheckAcrobacias', 'AcroMod'], 'Arcana': ['Check Arcano', 'ArcaMod'],
    'Atletismo': ['CheckAtletismo', 'AtleMod'], 'Engaño': ['Check Engaño', 'EngMod'],
    'Historia': ['Check Historia', 'HisMod'], 'Interpretación': ['Check Interpretacion', 'InterMod'],
    'Intimidación': ['Check Intimidacion', 'IntiMod'], 'Investigación': ['Check Investigacion', 'InveMod'],
    'Juego de Manos': ['Check Juego de Manos', 'JdMMod'], 'Medicina': ['Check Medicina', 'MediMod'],
    'Naturaleza': ['Check Naturaleza', 'NatuMod'], 'Percepción': ['Check Percepcion', 'PercMod'],
    'Perspicacia': ['Check Perspicacia', 'PersMod'], 'Persuasión': ['Check Persuacion', 'PersuMod'],
    'Religión': ['Check Religion', 'ReliMod'], 'Sigilo': ['Check Sigilo', 'SigMod'],
    'Supervivencia': ['Check Supervivencia', 'SuperMod'],
    'Trato con Animales': ['Check Trato con Animales', 'TcAMod'],
  },
  espacios: [
    ['Text65.0.0', 'Text76.0.0'], ['Text65.0.1', 'Text76.0.1'],
    ['Text65.1.1.0', 'Text76.1.1.0'], ['Text65.1.0.0', 'Text76.1.0.0'],
    ['Text65.1.0.1', 'Text76.1.0.1'], ['Text65.1.1.1.0', 'Text76.1.1.1.0'],
    ['Text65.1.1.1.1.0', 'Text76.1.1.1.1.0'],
    ['Text65.1.1.1.1.1.0', 'Text76.1.1.1.1.1.0'],
    ['Text65.1.1.1.1.1.1', 'Text76.1.1.1.1.1.1'],
  ],
};
const FILAS_CONJUROS_2014 = [0, 13, 13, 13, 13, 9, 9, 9, 7, 7];
const ATRIBUTOS_CONJURO_2014 = { FUE: 'FUERZA', DES: 'DESTREZA', CON: 'CONSTITUCION',
  INT: 'INTELIGENCIA', SAB: 'SABIDURIA', CAR: 'CARISMA' };

async function crearPDF2014Nueva(PDFLib, plantilla, c) {
  const { PDFDocument, PDFName, PDFString, PDFHexString, StandardFonts, PDFCheckBox } = PDFLib;
  const doc = await PDFDocument.load(plantilla, { ignoreEncryption: true });
  const form = doc.getForm();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fields = form.getFields();
  const widthOf = (text, size) => font.widthOfTextAtSize(text, size);

  function escribirApariencia(field, text, size) {
    const multiline = (typeof field.isMultiline === 'function' && field.isMultiline()) || text.includes('\n');
    for (const widget of field.acroField.getWidgets()) {
      const { width, height } = widget.getRectangle();
      const lines = text.split('\n');
      let fontSize = Math.min(size, height - 3);
      if (!multiline) {
        while (fontSize > 5 && widthOf(lines[0], fontSize) > width - 4) fontSize -= 0.5;
      }
      const alignment = typeof field.getAlignment === 'function' ? field.getAlignment() : 0;
      const leading = fontSize * 1.2;
      const y = multiline ? height - 3 - fontSize * 0.92 : (height - fontSize) / 2 + fontSize * 0.22;
      const operators = ['/Tx BMC', 'q', 'BT', `/Helv ${fontSize} Tf`, '0 g'];
      lines.forEach((line, index) => {
        const textWidth = widthOf(line, fontSize);
        const x = multiline ? 4 : alignment === 1 ? (width - textWidth) / 2 : alignment === 2 ? width - 2 - textWidth : 2;
        operators.push(index === 0 ? `${x.toFixed(2)} ${y.toFixed(2)} Td` : `0 ${(-leading).toFixed(2)} Td`);
        const bytes = [...line].map((char) => char === '•' ? 0x95 : char.charCodeAt(0) < 256 ? char.charCodeAt(0) : 0x3f);
        const escaped = bytes.map((byte) => byte === 0x28 || byte === 0x29 || byte === 0x5c ? `\\${String.fromCharCode(byte)}` : String.fromCharCode(byte)).join('');
        operators.push(`(${escaped}) Tj`);
      });
      operators.push('ET', 'Q', 'EMC');
      const stream = doc.context.stream(Uint8Array.from([...operators.join('\n')].map((char) => char.charCodeAt(0))), {
        Type: 'XObject', Subtype: 'Form', BBox: [0, 0, width, height], Resources: { Font: { Helv: font.ref } },
      });
      widget.dict.set(PDFName.of('AP'), doc.context.obj({ N: doc.context.register(stream) }));
    }
    field.acroField.dict.set(PDFName.of('DA'), PDFString.of(`/Helv ${size} Tf 0 g`));
  }

  function texto(name, value, size = 8) {
    const field = form.getTextField(name);
    const text = String(value ?? '');
    field.acroField.setValue(PDFHexString.fromText(text));
    escribirApariencia(field, text, size);
  }

  function listaTexto(prefix, value, filter = () => true) {
    const list = fields.filter((field) => field.getName().startsWith(prefix) && filter(field))
      .sort((a, b) => {
        const ra = a.acroField.getWidgets()[0].getRectangle();
        const rb = b.acroField.getWidgets()[0].getRectangle();
        return rb.y - ra.y || ra.x - rb.x;
      });
    const lines = String(value || '').split('\n').filter(Boolean);
    list.forEach((field, index) => texto(field.getName(), lines[index] || '', 7));
  }

  function casilla(name, checked) {
    const field = form.getCheckBox(name);
    if (checked) field.check();
    else field.uncheck();
  }

  function marcarConjuro(level, index) {
    const selector = form.getDropdown(`Conj${level}-${index}`);
    const target = selector.acroField.getWidgets()[0].getRectangle();
    const candidates = fields.filter((field) => field instanceof PDFCheckBox).flatMap((field) => (
      field.acroField.getWidgets().map((widget) => ({ field, rect: widget.getRectangle() }))
    )).filter(({ rect }) => Math.abs(rect.x + rect.width - target.x) < 3);
    const checkbox = candidates.sort((a, b) => {
      const ay = Math.abs(a.rect.y + a.rect.height / 2 - (target.y + target.height / 2));
      const by = Math.abs(b.rect.y + b.rect.height / 2 - (target.y + target.height / 2));
      return ay - by;
    })[0];
    if (!checkbox) throw new Error(`No se encontró la casilla del conjuro ${level}-${index}.`);
    checkbox.field.check();
  }

  function desplegable(name, value) {
    const field = form.getDropdown(name);
    field.clear();
    if (value) {
      const normalize = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const option = field.getOptions().find((candidate) => normalize(candidate) === normalize(value));
      if (option) field.select(option);
      else {
        field.acroField.dict.set(PDFName.of('V'), PDFHexString.fromText(value));
        field.acroField.dict.delete(PDFName.of('I'));
      }
    }
    escribirApariencia(field, value || '', 7);
  }

  for (const field of fields) {
    if (field instanceof PDFCheckBox) field.uncheck();
  }

  texto('Text7', c.name, 10);
  texto('Clase y Nivel', `${c.cls} ${c.nivel}`, 8);
  texto('Trasfondo', c.bg, 8);
  texto('Raza', c.species, 8);
  texto('Alineamiento', c.align, 8);
  texto('Puntos de Experiencia', '');
  texto('Text52', c.name, 10);
  texto('Competencia', sg(c.prof), 10);
  texto('Text18', c.ca, 15);
  texto('Iniciativa', c.init, 11);
  texto('Text27', c.speed, 11);
  texto('Text21', c.pg, 8);
  texto('Text22', c.pg, 8);
  texto('Text23', `${c.nivel}d${c.dg}`, 8);

  const scores = Object.fromEntries(ABS.map((ability, index) => [ability, c.stats[index]]));
  for (const ability of ABS) {
    const [scoreField, modField] = CAMPOS_2014.caracteristicas[ability];
    texto(scoreField, scores[ability], 8);
    texto(modField, sg(mod(scores[ability])), 12);
    const [checkField, saveField] = CAMPOS_2014.salvaciones[ability];
    const proficient = c.saves.includes(ability);
    casilla(checkField, proficient);
    texto(saveField, sg(mod(scores[ability]) + (proficient ? c.prof : 0)), 7);
  }
  for (const [skill, [checkField, bonusField]] of Object.entries(CAMPOS_2014.habilidades)) {
    let bonus = mod(scores[SKILL_2014[skill][1]]);
    if (c.skills.includes(skill)) bonus += c.prof;
    if ((c.expertise || []).includes(skill)) bonus += c.prof;
    casilla(checkField, c.skills.includes(skill));
    texto(bonusField, sg(bonus), 7);
  }
  const perception = mod(scores.SAB) + (c.skills.includes('Percepción') ? c.prof : 0)
    + ((c.expertise || []).includes('Percepción') ? c.prof : 0);
  texto('SabPass', 10 + perception, 10);

  c.attacks.slice(0, 3).forEach(([name, bonus, damage], index) => {
    const row = index + 1;
    texto(`Ataque ${row}`, name, 7);
    texto(`Bonif ataq ${row}`, bonus, 7);
    texto(`Tipo daño ${row}`, damage, 7);
  });
  listaTexto('Text48.', c.class_txt);
  listaTexto('Text49.', c.inv);
  listaTexto('Text51.', [c.weapons, c.tools].filter(Boolean).join('\n'));
  for (const [prefix, value] of [['Text31.', ''], ['Text35.', c.ideal], ['Text38.', c.bond], ['Text41.', c.flaw]]) {
    listaTexto(prefix, value);
  }
  listaTexto('Text55.', [c.sp_txt, c.feat_txt].filter(Boolean).join('\n'), (field) => {
    const rect = field.acroField.getWidgets()[0].getRectangle();
    return rect.y > 200 && rect.y < 430;
  });

  const sp = c.spells;
  texto('Text63', sp ? c.cls : '', 9);
  desplegable('Caradeconj', sp ? ATRIBUTOS_CONJURO_2014[sp.ability] : '');
  texto('Salva de Conj', sp ? sg(sp.dc) : '', 11);
  texto('Text62', sp ? sg(sp.atk) : '', 11);
  const trucos = sp ? sp.list.filter(([level]) => level === 0) : [];
  for (let index = 0; index < 8; index++) desplegable(`Truco${index + 1}`, trucos[index]?.[1] || '');
  for (let level = 1; level <= 9; level++) {
    const spells = sp ? sp.list.filter(([spellLevel]) => spellLevel === level) : [];
    for (let index = 0; index < FILAS_CONJUROS_2014[level]; index++) {
      desplegable(`Conj${level}-${index + 1}`, spells[index]?.[1] || '');
      if (spells[index]) marcarConjuro(level, index + 1);
    }
    const [totales, gastados] = CAMPOS_2014.espacios[level - 1];
    const slots = sp?.slots[level] || sp?.slots[String(level)] || 0;
    texto(gastados, '');
    texto(totales, slots || '');
  }

  return doc;
}

async function crearPDF2014(PDFLib, plantilla, c) {
  const doc = await PDFLib.PDFDocument.load(plantilla, { ignoreEncryption: true });
  const names = new Set(doc.getForm().getFields().map((field) => field.getName()));
  if (names.has('Text7') && names.has('Caradeconj')) return crearPDF2014Nueva(PDFLib, plantilla, c);
  return crearPDF2014Antigua(PDFLib, plantilla, c);
}

export async function crearPDF(PDFLib, plantilla, c, edicion = '2024') {
  if (edicion === '2014') return crearPDF2014(PDFLib, plantilla, c);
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
