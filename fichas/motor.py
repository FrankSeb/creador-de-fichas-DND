# -*- coding: utf-8 -*-
"""Motor de reglas: calcula una ficha completa a partir de datos YAML y filtros.

No usa IA: todo es determinista dado el mismo `semilla` y los mismos filtros.
"""
import random
from collections import defaultdict
from pathlib import Path

import yaml

from .pdf import ABS, mod, sg

DATOS = Path(__file__).resolve().parent.parent / 'datos'
MAX_NIVEL = 20

NOMBRES = ['Aldo', 'Brenna', 'Caelan', 'Dara', 'Eryk', 'Fenna', 'Garrick', 'Helka', 'Iván', 'Jora',
           'Kael', 'Lira', 'Maro', 'Nerea', 'Orin', 'Pilar', 'Quillan', 'Rosalind', 'Sorin', 'Talia',
           'Ulric', 'Vera', 'Wren', 'Xandro', 'Yara', 'Zoran']
APELLIDOS = ['Piedraviva', 'Cenizal', 'Rayoalto', 'Vientonegro', 'Lunaplata', 'Brasaroja', 'Montesombrío',
             'Aguaclara', 'Hierrofuerte', 'Sendaverde', 'Cuervoalba', 'Pasolargo', 'Tormenta', 'Robleseco']
ALINEAMIENTOS = ['Legal bueno', 'Neutral bueno', 'Caótico bueno', 'Legal neutral', 'Neutral',
                 'Caótico neutral']
IDEALES = ['la libertad', 'la lealtad a su grupo', 'el conocimiento', 'la justicia', 'la superación',
           'la compasión', 'la tradición']
VINCULOS = ['una deuda que debe saldar', 'su familia, a la que dejó atrás', 'un mentor desaparecido',
            'un objeto heredado', 'el pueblo donde creció', 'una promesa a un amigo caído']
DEFECTOS = ['no soporta perder', 'confía demasiado', 'es testarudo', 'habla antes de pensar',
            'guarda rencor', 'huye de los compromisos']


def cargar(edicion='2024'):
    base = DATOS / str(edicion)
    if not (base / 'clases.yaml').exists():
        raise SystemExit(f'No hay datos para la edición {edicion} en {base}')
    d = {}
    for k in ('clases', 'especies', 'trasfondos'):
        d[k] = yaml.safe_load((base / f'{k}.yaml').read_text(encoding='utf-8'))
    return d


def _tirada_4d6(rng):
    vals = []
    for _ in range(6):
        t = sorted(rng.randint(1, 6) for _ in range(4))
        vals.append(sum(t[1:]))
    return sorted(vals, reverse=True)


def asignar_caracteristicas(rng, prioridad, trasfondo, metodo, especie=None):
    """Asigna características y aplica las bonificaciones de la edición seleccionada."""
    vals = _tirada_4d6(rng) if metodo == 'tirada_4d6' else [15, 14, 13, 12, 10, 8]
    orden = list(prioridad[:4]) + rng.sample(list(prioridad[4:]), 2)
    stats = dict(zip(orden, vals))
    if trasfondo.get('caracteristicas'):
        pref = [a for a in prioridad if a in trasfondo['caracteristicas']]
        for a, b in zip(pref[:2], (2, 1)):
            stats[a] = min(20, stats[a] + b)
    for a, b in (especie or {}).get('bonos', {}).items():
        stats[a] = min(20, stats[a] + b)
    return [stats[a] for a in ABS]


def _elegir_opciones(rng, elecciones, nivel, ctx):
    """Devuelve líneas de texto para las elecciones aleatorias (metamagia, maniobras...)."""
    out = []
    for e in elecciones or []:
        if nivel >= e.get('nivel', 1):
            out.append(f"{e['titulo']}: " + ', '.join(rng.sample(e['opciones'], e['n'])))
    return out


def _fmt(txt, ctx):
    if not isinstance(txt, str):
        if isinstance(txt, dict):
            txt = ', '.join(f'{k}: {v}' for k, v in txt.items())
        else:
            txt = str(txt)
    return txt.format_map(defaultdict(str, ctx))


def _rasgos(obj, nivel):
    rasgos = obj.get('rasgos', [])
    if isinstance(rasgos, dict):
        return [texto for lv, items in rasgos.items() if int(lv) <= nivel for texto in items]
    return rasgos


def _dano(dado, m, tipo):
    extra = '' if m == 0 else sg(m)
    return f'{dado}{extra} {tipo}'


def _ca(spec, stats, bonus=0):
    s = dict(zip(ABS, stats))
    if spec['tipo'] == 'armadura':
        d = mod(s['DES'])
        if spec.get('max_des') is not None:
            d = min(d, spec['max_des'])
        return spec['base'] + d + (2 if spec.get('escudo') else 0) + spec.get('extra', 0) + bonus
    extra = mod(s[spec['extra']]) if spec.get('extra') else 0
    return 10 + mod(s['DES']) + extra + bonus


def generar(datos, f, rng):
    """Crea una ficha. `f` son los filtros ya resueltos (ver config/filtros.ejemplo.yaml)."""
    try:
        nivel = int(f.get('nivel', 3))
    except (TypeError, ValueError):
        raise SystemExit('El nivel debe ser un número entero entre 1 y 20.')
    if not 1 <= nivel <= MAX_NIVEL:
        raise SystemExit(f'Solo hay datos para niveles 1 a {MAX_NIVEL} (pediste {nivel}).')
    prof = 2 + (nivel - 1) // 4
    estilo = f.get('estilo', 'cualquiera')

    def permitido(clave, lista):
        return not lista or clave in lista

    clases = {k: v for k, v in datos['clases'].items()
              if permitido(k, [f['clase']] if f.get('clase') else f.get('clases'))
              and (estilo == 'cualquiera' or estilo in v.get('estilo', []))}
    especies = {k: v for k, v in datos['especies'].items()
                if permitido(k, [f['especie']] if f.get('especie') else f.get('especies'))}
    trasfondos = {k: v for k, v in datos['trasfondos'].items() if permitido(k, f.get('trasfondos'))}
    if not (clases and especies and trasfondos):
        raise SystemExit('Los filtros no dejan ninguna opción disponible.')

    ck = rng.choice(sorted(clases))
    cl = clases[ck]
    esp = especies[rng.choice(sorted(especies))]
    bg = trasfondos[rng.choice(sorted(trasfondos))]

    stats = asignar_caracteristicas(rng, cl['prioridad'], bg, f.get('metodo', 'arreglo_estandar'), esp)
    sd = dict(zip(ABS, stats))

    # subclase (desde nivel 3)
    sub_nombre, sub = '—', {}
    nivel_subclase = cl.get('nivel_subclase', 3)
    if f.get('subclase'):
        if not f.get('clase') or f['subclase'] not in cl.get('subclases', {}):
            raise SystemExit('La especialidad debe pertenecer a la clase seleccionada.')
        if nivel < nivel_subclase:
            raise SystemExit(f'Esta clase elige especialidad a partir del nivel {nivel_subclase}.')
        sub_nombre = f['subclase']
        sub = cl['subclases'][sub_nombre]
    elif nivel >= nivel_subclase and cl.get('subclases'):
        sub_nombre = rng.choice(sorted(cl['subclases']))
        sub = cl['subclases'][sub_nombre]

    # habilidades
    habs = list(dict.fromkeys(list(bg['habilidades']) + list(esp.get('habilidades', []))))
    pool = [h for h in cl['habilidades']['opciones'] if h not in habs]
    habs += rng.sample(pool, cl['habilidades']['n'])
    pericia = []
    if cl.get('pericia_n') and nivel >= 1:
        pericia = rng.sample(habs, cl['pericia_n'])

    # PG
    dg = cl['dg']
    cm = mod(sd['CON'])
    pg = dg + cm + (nivel - 1) * (dg // 2 + 1 + cm)
    pg += nivel * (esp.get('pg_por_nivel', 0) + sub.get('pg_por_nivel', 0))

    # CA
    spec = sub.get('ca', cl['ca'])
    ca = _ca(spec, stats)
    escudo = bool(spec.get('escudo'))

    # velocidad
    vel = esp['velocidad']
    for lv, extra in (cl.get('velocidad_extra') or {}).items():
        if nivel >= lv:
            vel += extra

    ctx = {'cd_fue': 8 + prof + max(mod(sd['FUE']), mod(sd['DES'])), 'cd_sab': 8 + prof + mod(sd['SAB']),
           'prof': prof}

    # rasgos de clase
    lineas = []
    for lv in range(1, nivel + 1):
        lineas += [_fmt(t, ctx) for t in cl['rasgos'].get(lv, [])]
    lineas += _elegir_opciones(rng, cl.get('elecciones'), nivel, ctx)
    lineas += [_fmt(t, ctx) for t in _rasgos(sub, nivel)]
    lineas += _elegir_opciones(rng, sub.get('elecciones'), nivel, ctx)
    B = lambda items: '\n'.join('• ' + i for i in items)

    # rasgos de especie
    sp = list(esp['rasgos']) + _elegir_opciones(rng, esp.get('elecciones'), nivel, ctx)

    # conjuros
    spells = None
    cj = cl.get('conjuros') or sub.get('conjuros')
    atq_conj = []
    if cj:
        mc = mod(sd[cj['car']])
        espacios = cj['espacios'][nivel]
        max_lv = max(espacios)
        lista = []

        def nombre(x):
            return x['n'] if isinstance(x, dict) else x

        trucos = rng.sample(cj['lista'][0], min(cj['trucos'][nivel], len(cj['lista'][0])))
        for t in trucos:
            lista.append((0, nombre(t), ''))
            if isinstance(t, dict) and t.get('atk'):
                atq_conj.append((nombre(t), t['atk']))
        cand = [(lv, nombre(x)) for lv in range(1, max_lv + 1) for x in cj['lista'].get(lv, [])]
        for lv, n in rng.sample(cand, min(cj['preparados'][nivel], len(cand))):
            lista.append((lv, n, ''))
        lista.sort(key=lambda e: e[0])
        spells = dict(mod=mc, dc=8 + prof + mc, atk=prof + mc, ability=cj['car'],
                      slots=dict(espacios), list=lista)

    # ataques
    ataques = []
    for a in cl['ataques']:
        pr = a.get('prop', '')
        m = max(mod(sd['FUE']), mod(sd['DES'])) if pr == 'sutil' else (
            mod(sd['DES']) if pr == 'distancia' else mod(sd['FUE']))
        ataques.append((a['n'], sg(prof + m), _dano(a['dado'], m, a['tipo']), a.get('nota', '')))
    if spells:
        for n, atk in atq_conj:
            dado, _, tipo = atk.partition(' ')
            ataques.append((n, sg(spells['atk']), f'{dado} {tipo}', 'Truco'))

    nombre_pj = f'{rng.choice(NOMBRES)} {rng.choice(APELLIDOS)}'
    equipo = list(cl['equipo']) + list(bg.get('equipo', []))
    herr = ', '.join(x for x in (cl.get('herramientas'), bg.get('herramienta'),
                                 ', '.join(esp.get('herramientas', []))) if x)
    ideal, vinculo, defecto = rng.choice(IDEALES), rng.choice(VINCULOS), rng.choice(DEFECTOS)
    pers = f'Ideal: {ideal}.\nVínculo: {vinculo}.\nDefecto: {defecto}.'

    return dict(
        name=nombre_pj, bg=bg['nombre'], cls=cl['nombre'], species=esp['nombre'], sub=sub_nombre,
        nivel=nivel, prof=prof, stats=stats, saves=cl['salvaciones'],
        skills=habs, expertise=pericia, dg=dg,
        ca=ca, pg=pg, init=sg(mod(sd['DES'])), speed=f'{vel} pies', size=esp['tamano'],
        shield_ca=escudo,
        armor=tuple(int(x in cl['armaduras']) for x in ('ligera', 'media', 'pesada', 'escudo')),
        attacks=ataques, class_txt=B(lineas), sp_txt=B(sp), feat_txt=B([bg.get('dote', bg.get('rasgo', ''))]),
        weapons=cl['armas'], tools=herr, spells=spells,
        align=rng.choice(ALINEAMIENTOS), pers=pers, ideal=ideal, bond=vinculo, flaw=defecto,
        inv=B(equipo + ['Mochila']),
        _clase=ck)
