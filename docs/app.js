// Interfaz: carga la plantilla, aplica filtros, genera fichas y descarga PDFs. Todo en el navegador.
import { ABS, MAX_NIVEL, crearRng, generar, mod, sg } from './motor.js';
import { crearPDF, unirAplanados } from './pdf.js';

const $ = (s) => document.querySelector(s);
const estado = { datos: null, plantilla: null, nombrePlantilla: '', fichas: [], filtros: null, personajes: [], ocupado: false };

// ---------- almacenamiento local de la plantilla (IndexedDB) ----------
const BD = 'fichas-dnd';
function abrirBD() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(BD, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('archivos');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function guardarPlantilla(nombre, bytes) {
  try {
    const db = await abrirBD();
    await new Promise((res, rej) => {
      const t = db.transaction('archivos', 'readwrite');
      t.objectStore('archivos').put({ nombre, bytes }, 'plantilla');
      t.oncomplete = res; t.onerror = () => rej(t.error);
    });
  } catch (e) { /* sin almacenamiento: se usa solo durante la sesión */ }
}
async function leerPlantilla() {
  try {
    const db = await abrirBD();
    return await new Promise((res, rej) => {
      const q = db.transaction('archivos').objectStore('archivos').get('plantilla');
      q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error);
    });
  } catch (e) { return null; }
}
async function borrarPlantilla() {
  try {
    const db = await abrirBD();
    await new Promise((res) => {
      const t = db.transaction('archivos', 'readwrite');
      t.objectStore('archivos').delete('plantilla'); t.oncomplete = res; t.onerror = res;
    });
  } catch (e) { /* nada */ }
}

// ---------- utilidades ----------
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'personaje';
function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nombre; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const aviso = (t) => { $('#aviso').textContent = t || ''; };
function ocupado(si) {
  estado.ocupado = si;
  document.querySelectorAll('button').forEach((b) => { if (si) b.dataset.antes = b.disabled; b.disabled = si ? true : b.dataset.antes === 'true'; });
  if (!si) actualizarBotones();
}
function actualizarBotones() {
  const hay = !!estado.plantilla;
  $('#generar').disabled = !hay || !estado.datos;
  $('#quitar-plantilla').hidden = !hay;
  const hayFichas = estado.fichas.length > 0 && hay;
  $('#descargar-zip').disabled = !hayFichas;
  $('#descargar-unico').disabled = !hayFichas;
}

// ---------- plantilla ----------
function mostrarPlantilla() {
  const el = $('#estado-plantilla');
  if (estado.plantilla) { el.textContent = `Plantilla lista: ${estado.nombrePlantilla}`; el.className = 'estado ok'; }
  else { el.textContent = 'Aún no hay plantilla cargada.'; el.className = 'estado'; }
  actualizarBotones();
}
async function cargarArchivo(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    const doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
    const campos = doc.getForm().getFields().length;
    if (doc.getPageCount() < 2 || campos < 100) throw new Error('No parece la ficha editable de D&D 2024 (faltan páginas o campos).');
  } catch (e) {
    aviso(`Ese PDF no sirve como plantilla: ${e.message}`);
    $('#archivo').value = '';
    return;
  }
  aviso('');
  estado.plantilla = bytes; estado.nombrePlantilla = file.name;
  await guardarPlantilla(file.name, bytes);
  mostrarPlantilla();
}

// ---------- filtros ----------
function construirLista(id, objeto, contId) {
  const cont = $(id);
  cont.innerHTML = '';
  const todos = document.createElement('button');
  todos.type = 'button'; todos.className = 'secundario todos'; todos.textContent = 'Marcar / desmarcar todas';
  todos.addEventListener('click', () => {
    const cajas = cont.querySelectorAll('input');
    const marcar = [...cajas].some((c) => !c.checked);
    cajas.forEach((c) => { c.checked = marcar; });
    contar(cont, contId);
  });
  cont.append(todos);
  for (const [clave, v] of Object.entries(objeto)) {
    const l = document.createElement('label');
    const c = document.createElement('input');
    c.type = 'checkbox'; c.value = clave; c.checked = true;
    c.addEventListener('change', () => contar(cont, contId));
    l.append(c, document.createTextNode(v.nombre));
    cont.append(l);
  }
  contar(cont, contId);
}
function contar(cont, contId) {
  const cajas = cont.querySelectorAll('input');
  const n = [...cajas].filter((c) => c.checked).length;
  $(contId).textContent = `(${n} de ${cajas.length})`;
}
function seleccion(id) {
  const cajas = [...document.querySelectorAll(`${id} input`)];
  const marcadas = cajas.filter((c) => c.checked).map((c) => c.value);
  if (marcadas.length === 0) throw new Error('Deja al menos un trasfondo disponible.');
  return marcadas.length === cajas.length ? [] : marcadas;   // [] = sin filtro
}
function leerFiltros() {
  return {
    nivel: Number($('#nivel').value), estilo: $('#estilo').value, metodo: $('#metodo').value,
    trasfondos: seleccion('#lista-trasfondos'),
  };
}

function crearCampoPersonaje(titulo, campo, opciones, anterior = '') {
  const label = document.createElement('label');
  label.append(document.createTextNode(titulo));
  const select = document.createElement('select');
  select.dataset.campo = campo;
  for (const [valor, texto] of opciones) select.add(new Option(texto, valor));
  select.value = opciones.some(([valor]) => valor === anterior) ? anterior : '';
  label.append(select);
  return select;
}

function nivelPersonaje(indice) {
  return Number($('#modo-nivel').value === 'individual'
    ? $('#niveles-individuales').querySelectorAll('select')[indice]?.value || $('#nivel').value
    : $('#nivel').value);
}

function pintarNivelesIndividuales() {
  const cont = $('#niveles-individuales');
  const cantidad = Math.max(1, Math.min(20, Number($('#cantidad').value) || 1));
  const anteriores = [...cont.querySelectorAll('select')].map((s) => s.value);
  cont.innerHTML = '';
  for (let i = 0; i < cantidad; i++) {
    const label = document.createElement('label');
    label.textContent = `Personaje ${String(i + 1).padStart(2, '0')} · nivel`;
    const select = document.createElement('select');
    for (let nivel = 1; nivel <= MAX_NIVEL; nivel++) {
      select.add(new Option(`Nivel ${nivel}`, nivel));
    }
    select.value = anteriores[i] || $('#nivel').value;
    select.addEventListener('change', pintarConfiguracionGrupo);
    label.append(select);
    cont.append(label);
  }
}

function actualizarEspecialidades(select, clase, nivel, anterior = '') {
  const datosClase = estado.datos.clases[clase];
  const especialidades = Object.keys(datosClase?.subclases || {});
  select.replaceChildren();
  if (!datosClase) {
    select.add(new Option('Elige primero una clase', ''));
    select.disabled = true;
  } else if (especialidades.length === 0) {
    select.add(new Option('Sin especialidades disponibles', ''));
    select.disabled = true;
  } else {
    const desde = Number(datosClase.nivel_subclase || 3);
    if (nivel < desde) {
      select.add(new Option(`Disponible desde nivel ${desde}`, ''));
      select.disabled = true;
    } else {
      select.disabled = false;
      select.add(new Option('Aleatoria', ''));
      for (const nombre of especialidades) select.add(new Option(nombre, nombre));
      select.value = especialidades.includes(anterior) ? anterior : '';
    }
  }
}

function pintarConfiguracionGrupo() {
  const cont = $('#lista-personajes');
  if (!estado.datos) return;
  const cantidad = Math.max(1, Math.min(20, Number($('#cantidad').value) || 1));
  const anteriores = [...cont.children].map((tarjeta) => Object.fromEntries(
    [...tarjeta.querySelectorAll('select')].map((s) => [s.dataset.campo, s.value]),
  ));
  cont.innerHTML = '';
  for (let i = 0; i < cantidad; i++) {
    const anterior = anteriores[i] || {};
    const nivel = nivelPersonaje(i);
    const tarjeta = document.createElement('article');
    tarjeta.className = 'config-personaje';
    const titulo = document.createElement('h4');
    titulo.textContent = `Personaje ${String(i + 1).padStart(2, '0')}`;
    const campos = document.createElement('div');
    campos.className = 'campos-personaje';

    const clases = Object.entries(estado.datos.clases)
      .filter(([, clase]) => $('#estilo').value === 'cualquiera' || (clase.estilo || []).includes($('#estilo').value))
      .map(([clave, clase]) => [clave, clase.nombre]);
    const especies = Object.entries(estado.datos.especies).map(([clave, especie]) => [clave, especie.nombre]);
    const campoClase = crearCampoPersonaje('Clase', 'clase', [['', 'Aleatoria'], ...clases], anterior.clase || '');
    const campoEspecie = crearCampoPersonaje('Raza / especie', 'especie', [['', 'Aleatoria'], ...especies], anterior.especie || '');
    const campoEspecialidad = crearCampoPersonaje('Especialidad / subclase', 'subclase', [], anterior.subclase || '');
    campos.append(campoClase.parentElement, campoEspecie.parentElement, campoEspecialidad.parentElement);
    actualizarEspecialidades(campoEspecialidad, campoClase.value, nivel, anterior.subclase || '');
    campoClase.addEventListener('change', () => actualizarEspecialidades(campoEspecialidad, campoClase.value, nivelPersonaje(i)));
    tarjeta.append(titulo, campos);
    cont.append(tarjeta);
  }
}

function actualizarModoNivel() {
  const individual = $('#modo-nivel').value === 'individual';
  $('#nivel-comun').hidden = individual;
  $('#editor-niveles').hidden = !individual;
  pintarNivelesIndividuales();
  pintarConfiguracionGrupo();
}

function leerPersonajes() {
  return [...$('#lista-personajes').children].map((tarjeta, indice) => {
    const cfg = { nivel: nivelPersonaje(indice) };
    for (const campo of ['clase', 'especie', 'subclase']) {
      const valor = tarjeta.querySelector(`[data-campo="${campo}"]`).value;
      if (valor) cfg[campo] = valor;
    }
    return cfg;
  });
}

// ---------- tarjetas ----------
function pintarTarjetas() {
  const cont = $('#tarjetas');
  cont.innerHTML = '';
  estado.fichas.forEach((c, i) => {
    const t = document.createElement('article');
    t.className = 'tarjeta';
    const nombre = document.createElement('input');
    nombre.type = 'text'; nombre.value = c.name; nombre.setAttribute('aria-label', 'Nombre del personaje');
    nombre.addEventListener('input', () => { c.name = nombre.value.trim() || 'Sin nombre'; });
    const linea = document.createElement('p');
    linea.className = 'linea';
    linea.textContent = `${c.cls} ${c.nivel} · ${c.species}${c.sub !== '—' ? ` · ${c.sub}` : ''} · ${c.bg}`;
    const car = document.createElement('div');
    car.className = 'caract';
    ABS.forEach((a, k) => { const d = document.createElement('div'); d.innerHTML = `${a}<b>${c.stats[k]}</b>${sg(mod(c.stats[k]))}`; car.append(d); });
    const vit = document.createElement('div');
    vit.className = 'vitales';
    vit.innerHTML = `<span>CA <b>${c.ca}</b></span><span>PG <b>${c.pg}</b></span><span>Inic. <b>${c.init}</b></span><span>Vel. <b>${c.speed}</b></span>`;
    const acc = document.createElement('div');
    acc.className = 'acciones';
    const mk = (txt, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.addEventListener('click', fn); acc.append(b); };
    mk('Descargar PDF', () => accion(async () => descargar(await blobFicha(c), `${String(i + 1).padStart(2, '0')}_${slug(c.name)}.pdf`)));
    mk('Abrir', () => accion(async () => { window.open(URL.createObjectURL(await blobFicha(c)), '_blank'); }));
    mk('Volver a sortear', () => {
      estado.fichas[i] = generar(estado.datos, { ...estado.filtros, ...estado.personajes[i] }, crearRng(''));
      pintarTarjetas();
    });
    mk('Quitar', () => { estado.fichas.splice(i, 1); estado.personajes.splice(i, 1); pintarTarjetas(); });
    t.append(nombre, linea, car, vit, acc);
    cont.append(t);
  });
  $('#paso-resultado').hidden = estado.fichas.length === 0;
  actualizarBotones();
}

async function docFicha(c) { return crearPDF(PDFLib, estado.plantilla, c); }
async function blobFicha(c) {
  const doc = await docFicha(c);
  return new Blob([await doc.save({ updateFieldAppearances: false, useObjectStreams: false })], { type: 'application/pdf' });
}
async function accion(fn) {
  ocupado(true); aviso('');
  try { await fn(); } catch (e) { console.error(e); aviso(`No se pudo crear el PDF: ${e.message}`); } finally { ocupado(false); }
}

// ---------- arranque ----------
async function iniciar() {
  const niveles = $('#nivel');
  for (let n = 1; n <= MAX_NIVEL; n++) niveles.add(new Option(`Nivel ${n}`, n, n === MAX_NIVEL, n === MAX_NIVEL));
  try {
    const r = await fetch('datos/2024.json');
    if (!r.ok) throw new Error(r.status);
    estado.datos = await r.json();
  } catch (e) {
    aviso('No se pudieron cargar los datos de reglas. Abre la página desde GitHub Pages o con un servidor local (no con doble clic).');
  }
  if (estado.datos) {
    construirLista('#lista-trasfondos', estado.datos.trasfondos, '#cont-trasfondos');
  }
  const guardada = await leerPlantilla();
  if (guardada) {
    estado.plantilla = guardada.bytes;
    estado.nombrePlantilla = guardada.nombre;
  } else {
    try {
      const r = await fetch('DND2024_FICHA_EDITABLE.pdf');
      if (!r.ok) throw new Error(`No se pudo cargar la plantilla incluida (${r.status}).`);
      estado.plantilla = new Uint8Array(await r.arrayBuffer());
      estado.nombrePlantilla = 'DND2024_FICHA_EDITABLE.pdf';
    } catch (e) {
      aviso(e.message);
    }
  }
  mostrarPlantilla();

  $('#archivo').addEventListener('change', (e) => { if (e.target.files[0]) cargarArchivo(e.target.files[0]); });
  $('#quitar-plantilla').addEventListener('click', async () => {
    await borrarPlantilla(); estado.plantilla = null; estado.nombrePlantilla = ''; $('#archivo').value = ''; mostrarPlantilla();
  });
  $('#modo-nivel').addEventListener('change', actualizarModoNivel);
  $('#cantidad').addEventListener('input', () => {
    pintarNivelesIndividuales();
    pintarConfiguracionGrupo();
  });
  $('#estilo').addEventListener('change', pintarConfiguracionGrupo);
  $('#nivel').addEventListener('change', () => {
    if ($('#modo-nivel').value === 'mismo') {
      $('#niveles-individuales').querySelectorAll('select').forEach((select) => { select.value = $('#nivel').value; });
    }
    pintarConfiguracionGrupo();
  });
  pintarNivelesIndividuales();
  pintarConfiguracionGrupo();
  actualizarModoNivel();
  $('#generar').addEventListener('click', () => {
    aviso('');
    try {
      estado.filtros = leerFiltros();
      const rng = crearRng($('#semilla').value.trim());
      estado.personajes = leerPersonajes();
      estado.fichas = estado.personajes.map((cfg) => generar(estado.datos, { ...estado.filtros, ...cfg }, rng));
      pintarTarjetas();
      $('#paso-resultado').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) { aviso(e.message); }
  });
  $('#descargar-zip').addEventListener('click', () => accion(async () => {
    const zip = new JSZip();
    for (const [i, c] of estado.fichas.entries()) zip.file(`${String(i + 1).padStart(2, '0')}_${slug(c.name)}.pdf`, await blobFicha(c));
    descargar(await zip.generateAsync({ type: 'blob' }), 'fichas_dnd.zip');
  }));
  $('#descargar-unico').addEventListener('click', () => accion(async () => {
    const docs = [];
    for (const c of estado.fichas) docs.push(await docFicha(c));
    const todo = await unirAplanados(PDFLib, docs);
    descargar(new Blob([await todo.save({ updateFieldAppearances: false, useObjectStreams: false })], { type: 'application/pdf' }), 'fichas_dnd_todas.pdf');
  }));
  actualizarBotones();
}
iniciar();
