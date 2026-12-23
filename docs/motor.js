// Motor de reglas en el navegador. Espejo de fichas/motor.py (mismos datos, misma lógica).
// Sin dependencias ni acceso a la red: todo ocurre en tu navegador.

export const ABS = ['FUE', 'DES', 'CON', 'INT', 'SAB', 'CAR'];
export const MAX_NIVEL = 20;

const NOMBRES = ['Aldo', 'Brenna', 'Caelan', 'Dara', 'Eryk', 'Fenna', 'Garrick', 'Helka', 'Iván', 'Jora',
  'Kael', 'Lira', 'Maro', 'Nerea', 'Orin', 'Pilar', 'Quillan', 'Rosalind', 'Sorin', 'Talia',
  'Ulric', 'Vera', 'Wren', 'Xandro', 'Yara', 'Zoran'];
const APELLIDOS = ['Piedraviva', 'Cenizal', 'Rayoalto', 'Vientonegro', 'Lunaplata', 'Brasaroja', 'Montesombrío',
  'Aguaclara', 'Hierrofuerte', 'Sendaverde', 'Cuervoalba', 'Pasolargo', 'Tormenta', 'Robleseco'];
const ALINEAMIENTOS = ['Legal bueno', 'Neutral bueno', 'Caótico bueno', 'Legal neutral', 'Neutral', 'Caótico neutral'];
const IDEALES = ['la libertad', 'la lealtad a su grupo', 'el conocimiento', 'la justicia', 'la superación',
  'la compasión', 'la tradición'];
const VINCULOS = ['una deuda que debe saldar', 'su familia, a la que dejó atrás', 'un mentor desaparecido',
  'un objeto heredado', 'el pueblo donde creció', 'una promesa a un amigo caído'];
const DEFECTOS = ['no soporta perder', 'confía demasiado', 'es testarudo', 'habla antes de pensar',
  'guarda rencor', 'huye de los compromisos'];

export const mod = (s) => Math.floor((s - 10) / 2);
export const sg = (n) => (n >= 0 ? `+${n}` : `-${Math.abs(n)}`);

// ---- números aleatorios con semilla (mulberry32) ----
function hash(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}
export function crearRng(semilla) {
  let a = semilla === '' || semilla == null ? (Math.random() * 2 ** 32) >>> 0 : hash(String(semilla))();
  const next = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng = {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    choice: (arr) => arr[Math.floor(next() * arr.length)],
    sample: (arr, n) => {
      const c = [...arr];
      for (let i = c.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [c[i], c[j]] = [c[j], c[i]];
      }
      return c.slice(0, Math.min(n, c.length));
    },
  };
  return rng;
}

function tirada4d6(rng) {
  const v = [];
  for (let i = 0; i < 6; i++) {
    const t = [0, 0, 0, 0].map(() => rng.int(1, 6)).sort((a, b) => a - b);
    v.push(t[1] + t[2] + t[3]);
  }
  return v.sort((a, b) => b - a);
}

function asignar(rng, prioridad, bg, metodo, especie = {}) {
  const vals = metodo === 'tirada_4d6' ? tirada4d6(rng) : [15, 14, 13, 12, 10, 8];
  const orden = [...prioridad.slice(0, 4), ...rng.sample(prioridad.slice(4), 2)];
  const st = {};
  orden.forEach((a, i) => { st[a] = vals[i]; });
  if (bg.caracteristicas) {
    const pref = prioridad.filter((a) => bg.caracteristicas.includes(a));
    [2, 1].forEach((b, i) => { if (pref[i]) st[pref[i]] = Math.min(20, st[pref[i]] + b); });
  }
  for (const [a, b] of Object.entries(especie.bonos || {})) st[a] = Math.min(20, st[a] + b);
  return ABS.map((a) => st[a]);
}

const fmt = (txt, ctx) => {
  if (typeof txt !== 'string') {
    if (txt && typeof txt === 'object') txt = Object.entries(txt).map(([k, v]) => `${k}: ${v}`).join(', ');
    else txt = String(txt);
  }
  return txt.replace(/\{(\w+)\}/g, (_, k) => (k in ctx ? ctx[k] : ''));
};
const bullets = (items) => items.map((i) => `• ${i}`).join('\n');
function rasgos(obj, nivel) {
  const items = obj.rasgos || [];
  if (Array.isArray(items)) return items;
  return Object.entries(items).filter(([lv]) => Number(lv) <= nivel).flatMap(([, rs]) => rs);
}

function elecciones(rng, lista, nivel) {
  return (lista || []).filter((e) => nivel >= (e.nivel || 1))
    .map((e) => `${e.titulo}: ${rng.sample(e.opciones, e.n).join(', ')}`);
}

function calcCA(spec, stats) {
  const s = Object.fromEntries(ABS.map((a, i) => [a, stats[i]]));
  if (spec.tipo === 'armadura') {
    let d = mod(s.DES);
    if (spec.max_des !== null && spec.max_des !== undefined) d = Math.min(d, spec.max_des);
    return spec.base + d + (spec.escudo ? 2 : 0) + (spec.extra || 0);
  }
  return 10 + mod(s.DES) + (spec.extra ? mod(s[spec.extra]) : 0);
}

const dano = (dado, m, tipo) => `${dado}${m === 0 ? '' : sg(m)} ${tipo}`;

// f: {nivel, estilo, metodo, clases[], especies[], trasfondos[]}
export function generar(datos, f, rng) {
  const nivel = Number(f.nivel || 3);
  if (!Number.isInteger(nivel) || nivel < 1 || nivel > MAX_NIVEL) throw new Error(`El nivel debe estar entre 1 y ${MAX_NIVEL}.`);
  const prof = 2 + Math.floor((nivel - 1) / 4);
  const estilo = f.estilo || 'cualquiera';
  const ok = (k, l) => !l || l.length === 0 || l.includes(k);
  const filtrar = (obj, l, extra = () => true) => Object.entries(obj).filter(([k, v]) => ok(k, l) && extra(v));
  const clases = filtrar(datos.clases, f.clase ? [f.clase] : f.clases, (v) => estilo === 'cualquiera' || (v.estilo || []).includes(estilo));
  const especies = filtrar(datos.especies, f.especie ? [f.especie] : f.especies);
  const trasfondos = filtrar(datos.trasfondos, f.trasfondos);
  if (!clases.length || !especies.length || !trasfondos.length) throw new Error('Los filtros no dejan ninguna opción disponible.');

  const [ck, cl] = rng.choice(clases);
  const esp = rng.choice(especies)[1];
  const bg = rng.choice(trasfondos)[1];
  const stats = asignar(rng, cl.prioridad, bg, f.metodo || 'arreglo_estandar', esp);
  const sd = Object.fromEntries(ABS.map((a, i) => [a, stats[i]]));

  let subNombre = '—';
  let sub = {};
  const nivelSubclase = cl.nivel_subclase || 3;
  if (f.subclase) {
    if (!f.clase || !cl.subclases || !Object.prototype.hasOwnProperty.call(cl.subclases, f.subclase)) {
      throw new Error('La especialidad debe pertenecer a la clase seleccionada.');
    }
    if (nivel < nivelSubclase) throw new Error(`Esta clase elige especialidad a partir del nivel ${nivelSubclase}.`);
    subNombre = f.subclase;
    sub = cl.subclases[subNombre];
  } else if (nivel >= nivelSubclase && cl.subclases) {
    subNombre = rng.choice(Object.keys(cl.subclases));
    sub = cl.subclases[subNombre];
  }

  const habs = [...new Set([...bg.habilidades, ...(esp.habilidades || [])])];
  const pool = cl.habilidades.opciones.filter((h) => !habs.includes(h));
  habs.push(...rng.sample(pool, cl.habilidades.n));
  const pericia = cl.pericia_n ? rng.sample(habs, cl.pericia_n) : [];

  const dg = cl.dg;
  const cm = mod(sd.CON);
  let pg = dg + cm + (nivel - 1) * (Math.floor(dg / 2) + 1 + cm);
  pg += nivel * ((esp.pg_por_nivel || 0) + (sub.pg_por_nivel || 0));

  const spec = sub.ca || cl.ca;
  const ca = calcCA(spec, stats);

  let vel = esp.velocidad;
  for (const [lv, extra] of Object.entries(cl.velocidad_extra || {})) if (nivel >= Number(lv)) vel += extra;

  const ctx = { cd_fue: 8 + prof + Math.max(mod(sd.FUE), mod(sd.DES)), cd_sab: 8 + prof + mod(sd.SAB), prof };

  const lineas = [];
  for (let lv = 1; lv <= nivel; lv++) lineas.push(...((cl.rasgos[lv] || []).map((t) => fmt(t, ctx))));
  lineas.push(...elecciones(rng, cl.elecciones, nivel));
  lineas.push(...rasgos(sub, nivel).map((t) => fmt(t, ctx)));
  lineas.push(...elecciones(rng, sub.elecciones, nivel));
  const sp = [...esp.rasgos, ...elecciones(rng, esp.elecciones, nivel)];

  let spells = null;
  const atqConj = [];
  const cj = cl.conjuros || sub.conjuros;
  if (cj) {
    const mc = mod(sd[cj.car]);
    const espacios = cj.espacios[nivel];
    const maxLv = Math.max(...Object.keys(espacios).map(Number));
    const nom = (x) => (typeof x === 'string' ? x : x.n);
    const lista = [];
    for (const t of rng.sample(cj.lista['0'], cj.trucos[nivel])) {
      lista.push([0, nom(t), '']);
      if (typeof t !== 'string' && t.atk) atqConj.push([nom(t), t.atk]);
    }
    const cand = [];
    for (let lv = 1; lv <= maxLv; lv++) for (const x of (cj.lista[lv] || [])) cand.push([lv, nom(x)]);
    for (const [lv, n] of rng.sample(cand, cj.preparados[nivel])) lista.push([lv, n, '']);
    lista.sort((a, b) => a[0] - b[0]);
    spells = { mod: mc, dc: 8 + prof + mc, atk: prof + mc, ability: cj.car, slots: espacios, list: lista };
  }

  const ataques = cl.ataques.map((a) => {
    const pr = a.prop || '';
    const m = pr === 'sutil' ? Math.max(mod(sd.FUE), mod(sd.DES)) : pr === 'distancia' ? mod(sd.DES) : mod(sd.FUE);
    return [a.n, sg(prof + m), dano(a.dado, m, a.tipo), a.nota || ''];
  });
  if (spells) {
    for (const [n, atk] of atqConj) {
      const i = atk.indexOf(' ');
      ataques.push([n, sg(spells.atk), `${atk.slice(0, i)} ${atk.slice(i + 1)}`, 'Truco']);
    }
  }

  const name = `${rng.choice(NOMBRES)} ${rng.choice(APELLIDOS)}`;
  const equipo = [...cl.equipo, ...(bg.equipo || []), 'Mochila'];
  const herr = [cl.herramientas, bg.herramienta, (esp.herramientas || []).join(', ')].filter(Boolean).join(', ');
  const ideal = rng.choice(IDEALES);
  const bond = rng.choice(VINCULOS);
  const flaw = rng.choice(DEFECTOS);
  const pers = `Ideal: ${ideal}.\nVínculo: ${bond}.\nDefecto: ${flaw}.`;

  return {
    name, bg: bg.nombre, cls: cl.nombre, species: esp.nombre, sub: subNombre,
    nivel, prof, stats, saves: cl.salvaciones, skills: habs, expertise: pericia, dg,
    ca, pg, init: sg(mod(sd.DES)), speed: `${vel} pies`, size: esp.tamano,
    shield_ca: !!spec.escudo,
    armor: ['ligera', 'media', 'pesada', 'escudo'].map((x) => (cl.armaduras.includes(x) ? 1 : 0)),
    attacks: ataques, class_txt: bullets(lineas), sp_txt: bullets(sp), feat_txt: bullets([bg.dote || bg.rasgo || '']),
    weapons: cl.armas, tools: herr, spells,
    align: rng.choice(ALINEAMIENTOS), pers, ideal, bond, flaw, inv: bullets(equipo), _clase: ck,
  };
}
