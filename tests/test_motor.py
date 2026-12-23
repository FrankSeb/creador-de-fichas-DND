# -*- coding: utf-8 -*-
"""Pruebas básicas del motor. Ejecuta: python -m pytest -q  (o python tests/test_motor.py)"""
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from fichas import motor
from fichas.pdf import mod

DATOS = motor.cargar('2024')


def ficha(**f):
    base = {'nivel': 3, 'estilo': 'cualquiera', 'metodo': 'arreglo_estandar'}
    base.update(f)
    return motor.generar(DATOS, base, random.Random(1))


def test_modificadores():
    assert [mod(x) for x in (8, 10, 11, 15, 20)] == [-1, 0, 0, 2, 5]


def test_semilla_reproducible():
    a = motor.generar(DATOS, {'nivel': 3}, random.Random(5))
    b = motor.generar(DATOS, {'nivel': 3}, random.Random(5))
    assert a == b


def test_pg_guerrero_enano_nivel3():
    c = ficha(clases=['guerrero'], especies=['enano'])
    cm = mod(c['stats'][2])
    assert c['pg'] == 10 + cm + 2 * (6 + cm) + 3          # d10 + CON, +6+CON por nivel, +1 enano por nivel


def test_filtro_lanzador():
    for s in range(20):
        c = motor.generar(DATOS, {'nivel': 3, 'estilo': 'lanzador'}, random.Random(s))
        assert c['spells'] is not None


def test_espacios_nivel3():
    c = ficha(clases=['mago'])
    assert c['spells']['slots'] == {1: 4, 2: 2}


def test_todas_las_clases_nivel_20():
    for clave in DATOS['clases']:
        c = ficha(clases=[clave], nivel=20)
        assert c['nivel'] == 20
        assert c['prof'] == 6


def test_rechaza_nivel_21():
    try:
        ficha(nivel=21)
    except SystemExit:
        return
    raise AssertionError('debería rechazar el nivel 21')


if __name__ == '__main__':
    for n, f in list(globals().items()):
        if n.startswith('test_'):
            f()
            print('ok', n)
