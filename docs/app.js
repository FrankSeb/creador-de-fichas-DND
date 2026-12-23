// Interfaz: carga la plantilla, aplica filtros, genera fichas y descarga PDFs. Todo en el navegador.
import { ABS, MAX_NIVEL, crearRng, generar, mod, sg } from './motor.js';
import { crearPDF, unirAplanados } from './pdf.js';

const MAX_PERSONAJES = 20;
const $ = (s) => document.querySelector(s);
const estado = { edicion: '2024', datos: null, plantilla: null, nombrePlantilla: '', fichas: [], filtros: null, personajes: [], ocupado: false };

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
async function guardarPlantilla(edicion, nombre, bytes) {
  const db = await abrirBD();
  await new Promise((res, rej) => {
    const t = db.transaction('archivos', 'readwrite');
    t.objectStore('archivos').put({ nombre, bytes }, `plantilla_${edicion}`);
    t.oncomplete = res;
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('La transacción de almacenamiento fue cancelada.'));
  });
}
async function leerPlantilla(edicion) {
  const db = await abrirBD();
  const leer = (clave) => new Promise((res, rej) => {
    const q = db.transaction('archivos').objectStore('archivos').get(clave);
    q.onsuccess = () => res(q.result || null);
    q.onerror = () => rej(q.error);
  });
  return await leer(`plantilla_${edicion}`) || (edicion === '2024' ? await leer('plantilla') : null);
}
async function borrarPlantilla(edicion) {
  const db = await abrirBD();
  await new Promise((res, rej) => {
    const t = db.transaction('archivos', 'readwrite');
    const archivos = t.objectStore('archivos');
    archivos.delete(`plantilla_${edicion}`);
    if (edicion === '2024') archivos.delete('plantilla');
    t.oncomplete = res;
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('La transacción de almacenamiento fue cancelada.'));
  });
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
  else {
    el.textContent = estado.edicion === '2014'
      ? 'Carga tu copia editable 2014 para habilitar la generación.'
      : 'Aún no hay plantilla cargada.';
    el.className = 'estado';
  }
  $('#ayuda-plantilla').textContent = estado.edicion === '2014'
    ? 'En local se busca plantilla/DND2014_FICHA_EDITABLE.pdf; en GitHub Pages carga tu copia editable, que se guarda solo en este navegador.'
    : 'La plantilla 2024 incluida se carga automáticamente. Si cargas otra, se guarda solo en este navegador para no tener que subirla cada vez.';
  actualizarBotones();
}
async function validarPlantilla(bytes, edicion) {
  const doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
  const campos = doc.getForm().getFields().map((campo) => campo.getName());
  if (edicion === '2014') {
    const anterior = doc.getPageCount() === 3 && campos.length >= 300
      && ['personaje', 'fue_score', 'conjuros_nivel_9_1_nombre'].every((n) => campos.includes(n));
    const nueva = doc.getPageCount() === 8
      && ['Text7', 'Fuerza', 'FueMod', 'CheckFue', 'Caradeconj', 'Conj9-7', 'DescConj9-7'].every((n) => campos.includes(n));
    if (!anterior && !nueva) {
      throw new Error('No parece una plantilla editable 2014 compatible (se admite la hoja de 8 páginas o la plantilla anterior).');
    }
  } else if (doc.getPageCount() < 2 || campos.length < 100 || !['NOMBRE', 'NIVEL'].every((n) => campos.includes(n))) {
    throw new Error('No parece la ficha editable de D&D 2024 (faltan páginas o campos).');
  }
}
async function cargarArchivo(file) {
  const edicion = estado.edicion;
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    await validarPlantilla(bytes, edicion);
  } catch (e) {
    aviso(`Ese PDF no sirve como plantilla: ${e.message}`);
    $('#archivo').value = '';
    return;
  }
  aviso('');
  estado.plantilla = bytes; estado.nombrePlantilla = file.name;
  try {
    await guardarPlantilla(edicion, file.name, bytes);
  } catch (e) {
    aviso(`Plantilla lista para esta sesión, pero no se pudo guardar en este navegador: ${e.message}`);
  }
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
  const cantidad = Math.max(1, Math.min(MAX_PERSONAJES, Number($('#cantidad').value) || 1));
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
  const cantidad = Math.max(1, Math.min(MAX_PERSONAJES, Number($('#cantidad').value) || 1));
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

async function docFicha(c) { return crearPDF(PDFLib, estado.plantilla, c, estado.edicion); }
async function blobFicha(c) {
  const doc = await docFicha(c);
  return new Blob([await doc.save({ updateFieldAppearances: false, useObjectStreams: false })], { type: 'application/pdf' });
}
async function accion(fn) {
  ocupado(true); aviso('');
  try { await fn(); } catch (e) { console.error(e); aviso(`No se pudo crear el PDF: ${e.message}`); } finally { ocupado(false); }
}

async function cargarEdicion(edicion) {
  estado.edicion = edicion;
  estado.datos = null;
  estado.plantilla = null;
  estado.nombrePlantilla = '';
  estado.fichas = [];
  estado.personajes = [];
  estado.filtros = null;
  $('#edicion').disabled = true;
  $('#archivo').value = '';
  $('#lista-trasfondos').innerHTML = '';
  $('#lista-personajes').innerHTML = '';
  aviso('');
  pintarTarjetas();
  mostrarPlantilla();

  try {
    const r = await fetch(`datos/${edicion}.json`);
    if (!r.ok) throw new Error(r.status);
    estado.datos = await r.json();
  } catch (e) {
    aviso('No se pudieron cargar los datos de reglas. Abre la página desde GitHub Pages o con un servidor local (no con doble clic).');
  }
  if (estado.datos) {
    construirLista('#lista-trasfondos', estado.datos.trasfondos, '#cont-trasfondos');
  }

  let guardada = null;
  try {
    guardada = await leerPlantilla(edicion);
  } catch (e) {
    aviso(`No se pudo leer la plantilla guardada en este navegador: ${e.message}`);
  }
  if (guardada) {
    estado.plantilla = guardada.bytes;
    estado.nombrePlantilla = guardada.nombre;
  } else if (edicion === '2024') {
    try {
      const r = await fetch('DND2024_FICHA_EDITABLE.pdf');
      if (!r.ok) throw new Error(`No se pudo cargar la plantilla incluida (${r.status}).`);
      estado.plantilla = new Uint8Array(await r.arrayBuffer());
      estado.nombrePlantilla = 'DND2024_FICHA_EDITABLE.pdf';
    } catch (e) {
      aviso(e.message);
    }
  } else if (edicion === '2014' && ['localhost', '127.0.0.1', '::1'].includes(location.hostname)) {
    try {
      const r = await fetch('../plantilla/DND2014_FICHA_EDITABLE.pdf');
      if (!r.ok) throw new Error(`No se pudo cargar la plantilla local (${r.status}).`);
      const bytes = new Uint8Array(await r.arrayBuffer());
      await validarPlantilla(bytes, edicion);
      estado.plantilla = bytes;
      estado.nombrePlantilla = 'DND2014_FICHA_EDITABLE.pdf';
    } catch (e) {
      aviso(`${e.message} Puedes cargar tu copia editable con el selector de archivos.`);
    }
  }
  $('#edicion').disabled = false;
  mostrarPlantilla();
  pintarNivelesIndividuales();
  pintarConfiguracionGrupo();
}

// ---------- arranque ----------
async function iniciar() {
  const niveles = $('#nivel');
  for (let n = 1; n <= MAX_NIVEL; n++) niveles.add(new Option(`Nivel ${n}`, n, n === MAX_NIVEL, n === MAX_NIVEL));

  $('#archivo').addEventListener('change', (e) => { if (e.target.files[0]) cargarArchivo(e.target.files[0]); });
  $('#quitar-plantilla').addEventListener('click', async () => {
    try {
      await borrarPlantilla(estado.edicion);
      estado.plantilla = null; estado.nombrePlantilla = ''; $('#archivo').value = ''; mostrarPlantilla();
    } catch (e) {
      aviso(`No se pudo quitar la plantilla guardada: ${e.message}`);
    }
  });
  $('#edicion').addEventListener('change', () => cargarEdicion($('#edicion').value));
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
  $('#generar').addEventListener('click', () => {
    aviso('');
    try {
      const cantidad = Number($('#cantidad').value);
      if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_PERSONAJES) {
        throw new Error(`La cantidad debe ser un número entero entre 1 y ${MAX_PERSONAJES}.`);
      }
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
  await cargarEdicion(estado.edicion);
  actualizarModoNivel();
}
iniciar();
