#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generador de fichas de D&D (línea de comandos).

Ejemplos:
  python generar.py --cantidad 8 --nivel 3 --unir
  python generar.py --clase guerrero --especie enano --semilla 42
  python generar.py --config config/filtros.ejemplo.yaml
"""
import argparse
import random
import re
import unicodedata
from pathlib import Path

import yaml

from fichas import motor, pdf, union

RAIZ = Path(__file__).resolve().parent
MAX_PERSONAJES = 20
USAR_PLANTILLA_2014_DEL_REPO = True  # False para usar la copia local alternativa en salida/


def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()
    return re.sub(r'[^A-Za-z0-9]+', '_', s).strip('_')


def resolver_niveles(filtros, cantidad):
    if cantidad > MAX_PERSONAJES:
        raise SystemExit(f'La cantidad máxima permitida es {MAX_PERSONAJES} personajes por lote.')
    niveles = filtros.get('niveles')
    if niveles is None:
        valores = [filtros.get('nivel', 3)] * cantidad
    else:
        if isinstance(niveles, str):
            niveles = niveles.split(',')
        if not isinstance(niveles, (list, tuple)) or len(niveles) != cantidad:
            raise SystemExit('Indica exactamente un nivel por personaje en "niveles".')
        valores = niveles
    try:
        resueltos = [int(n) for n in valores]
    except (TypeError, ValueError):
        raise SystemExit('Cada nivel debe ser un número entero entre 1 y 20.')
    if any(isinstance(n, bool) or str(n).strip() != str(nivel) for n, nivel in zip(valores, resueltos)):
        raise SystemExit('Cada nivel debe ser un número entero entre 1 y 20.')
    if any(n < 1 or n > motor.MAX_NIVEL for n in resueltos):
        raise SystemExit(f'Los niveles deben estar entre 1 y {motor.MAX_NIVEL}.')
    return resueltos


def resolver_plantilla(edicion, plantilla_personal=None):
    if plantilla_personal:
        return Path(plantilla_personal)
    if edicion == '2014':
        directorio = 'plantilla' if USAR_PLANTILLA_2014_DEL_REPO else 'salida'
        return RAIZ / directorio / 'DND2014_FICHA_EDITABLE.pdf'
    return RAIZ / 'plantilla' / 'DND2024_FICHA_EDITABLE.pdf'


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--config', help='archivo YAML de filtros')
    ap.add_argument('--edicion', choices=['2014', '2024'], default=None)
    nivel = ap.add_mutually_exclusive_group()
    nivel.add_argument('--nivel', type=int, help='nivel común para todos los personajes')
    nivel.add_argument('--niveles', help='niveles por personaje separados por comas (ej. 1,3,5)')
    ap.add_argument('--cantidad', type=int)
    ap.add_argument('--clase', action='append', help='puede repetirse (clave, ej. guerrero)')
    ap.add_argument('--especie', action='append')
    ap.add_argument('--trasfondo', action='append')
    ap.add_argument('--estilo', choices=['cualquiera', 'cuerpo', 'distancia', 'lanzador'])
    ap.add_argument('--metodo', choices=['arreglo_estandar', 'tirada_4d6'])
    ap.add_argument('--semilla', type=int)
    ap.add_argument('--plantilla', help='PDF editable; por defecto se elige según la edición')
    ap.add_argument('--salida', default=str(RAIZ / 'salida'))
    ap.add_argument('--unir', action='store_true', help='además, un único PDF con todos')
    a = ap.parse_args()

    f = {'edicion': '2024', 'nivel': 3, 'cantidad': 1, 'estilo': 'cualquiera', 'metodo': 'arreglo_estandar'}
    if a.config:
        f.update(yaml.safe_load(Path(a.config).read_text(encoding='utf-8')) or {})
    for k, v in (('edicion', a.edicion), ('nivel', a.nivel), ('cantidad', a.cantidad), ('estilo', a.estilo),
                 ('metodo', a.metodo), ('semilla', a.semilla), ('clases', a.clase), ('especies', a.especie),
                 ('trasfondos', a.trasfondo)):
        if v is not None:
            f[k] = v
    if a.niveles is not None:
        f.pop('nivel', None)
        f['niveles'] = a.niveles
    elif a.nivel is not None:
        f.pop('niveles', None)

    try:
        cantidad = int(f['cantidad'])
    except (KeyError, TypeError, ValueError):
        raise SystemExit('La cantidad debe ser un número entero mayor que cero.')
    if cantidad < 1:
        raise SystemExit('La cantidad debe ser un número entero mayor que cero.')
    f['cantidad'] = cantidad
    niveles = resolver_niveles(f, cantidad)

    plantilla = resolver_plantilla(f['edicion'], a.plantilla)
    if not plantilla.exists():
        if f['edicion'] == '2014':
            raise SystemExit(f'Falta la plantilla editable 2014 en {plantilla}. Pasa una hoja personal compatible con --plantilla; si tu original no es rellenable, puedes crear una copia con tools/crear_plantilla_editable_2014.py.')
        raise SystemExit(f'Falta la plantilla: copia la ficha editable en {plantilla}')
    salida = Path(a.salida)
    salida.mkdir(parents=True, exist_ok=True)

    datos = motor.cargar(f['edicion'])
    rng = random.Random(f.get('semilla'))
    hechos = []
    for i, nivel in enumerate(niveles, start=1):
        c = motor.generar(datos, {**f, 'nivel': nivel}, rng)
        destino = salida / f"{i:02d}_{slug(c['name'])}.pdf"
        if f['edicion'] == '2014':
            pdf.build_2014(c, plantilla, destino)
        else:
            pdf.build(c, plantilla, destino)
        hechos.append(destino)
        print(f"{destino.name}: {c['cls']} nivel {c['nivel']} {c['species']} ({c['sub']}) — CA {c['ca']}, PG {c['pg']}")
    if a.unir and len(hechos) > 1:
        print('Unido:', union.unir(hechos, salida / 'Fichas_todas.pdf'))


if __name__ == '__main__':
    main()
