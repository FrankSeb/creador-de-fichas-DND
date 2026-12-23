// Prueba en Node: genera fichas con el mismo código que usa la página.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { crearRng, generar } from '../docs/motor.js';
import { crearPDF, unirAplanados } from '../docs/pdf.js';
const require = createRequire(import.meta.url);
const PDFLib = require('../docs/vendor/pdf-lib.min.js');
const datos = JSON.parse(fs.readFileSync(new URL('../docs/datos/2024.json', import.meta.url)));
const datos2014 = JSON.parse(fs.readFileSync(new URL('../docs/datos/2014.json', import.meta.url)));
const plantilla = fs.readFileSync(process.argv[2]);
const salida = process.argv[3] || 'salida';
fs.mkdirSync(salida, { recursive: true });
for (const [edicion, reglas] of [['2014', datos2014], ['2024', datos]]) {
  const [clase, datosClase] = Object.entries(reglas.clases).find(([, c]) => c.subclases);
  const especialidad = Object.keys(datosClase.subclases).sort()[0];
  const especie = Object.keys(reglas.especies)[0];
  const nivel = datosClase.nivel_subclase || 3;
  const ficha = generar(reglas, { nivel, clase, especie, subclase: especialidad }, crearRng(edicion));
  assert.equal(ficha._clase, clase);
  assert.equal(ficha.species, reglas.especies[especie].nombre);
  assert.equal(ficha.sub, especialidad);
}
if (process.env.DND2014_TEMPLATE) {
  const clase = 'mago';
  const datosClase = datos2014.clases[clase];
  const especialidad = Object.keys(datosClase.subclases).sort()[0];
  const ficha = generar(datos2014, {
    nivel: 5, clase, especie: 'enano_colina', subclase: especialidad,
  }, crearRng('prueba-2014-pdf'));
  const plantilla2014 = fs.readFileSync(process.env.DND2014_TEMPLATE);
  const pdf2014 = await crearPDF(PDFLib, plantilla2014, ficha, '2014');
  assert.equal(pdf2014.getPageCount(), 8);
  const form2014 = pdf2014.getForm();
  const modFuerza = Math.floor((ficha.stats[0] - 10) / 2);
  assert.equal(form2014.getTextField('Text7').getText(), ficha.name);
  assert.equal(form2014.getTextField('Clase y Nivel').getText(), `${ficha.cls} ${ficha.nivel}`);
  assert.equal(form2014.getTextField('FueMod').getText(), `${modFuerza >= 0 ? '+' : ''}${modFuerza}`);
  assert.equal(form2014.getCheckBox('CheckInt').isChecked(), true);
  assert.equal(form2014.getTextField('Salva de Conj').getText(), `+${ficha.spells.dc}`);
  const bytes2014 = await pdf2014.save({ updateFieldAppearances: false, useObjectStreams: false });
  fs.writeFileSync(`${salida}/prueba_2014.pdf`, bytes2014);
  const guardado = await PDFLib.PDFDocument.load(bytes2014);
  assert.equal(guardado.getForm().getTextField('Text7').getText(), ficha.name);
  assert.equal(guardado.getForm().getTextField('Text65.0.0').getText(), String(ficha.spells.slots[1]));
}
const rng = crearRng('semilla-prueba');
const docs = [];
for (let i = 1; i <= 6; i++) {
  const c = generar(datos, { nivel: 3, estilo: 'cualquiera' }, rng);
  const doc = await crearPDF(PDFLib, plantilla, c);
  fs.writeFileSync(`${salida}/${i}_${c._clase}.pdf`, await doc.save({ updateFieldAppearances: false, useObjectStreams: false }));
  console.log(i, c.name, c.cls, c.species, c.sub, 'CA', c.ca, 'PG', c.pg);
  docs.push(doc);
}
const todo = await unirAplanados(PDFLib, docs);
fs.writeFileSync(`${salida}/todos.pdf`, await todo.save({ updateFieldAppearances: false, useObjectStreams: false }));
console.log('páginas unidas:', todo.getPageCount());
