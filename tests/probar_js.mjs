// Prueba en Node: genera fichas con el mismo código que usa la página.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { crearRng, generar } from '../docs/motor.js';
import { crearPDF, unirAplanados } from '../docs/pdf.js';
const require = createRequire(import.meta.url);
const PDFLib = require('../docs/vendor/pdf-lib.min.js');
const datos = JSON.parse(fs.readFileSync(new URL('../docs/datos/2024.json', import.meta.url)));
const plantilla = fs.readFileSync(process.argv[2]);
const salida = process.argv[3] || 'salida';
fs.mkdirSync(salida, { recursive: true });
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
