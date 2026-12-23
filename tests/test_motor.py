# -*- coding: utf-8 -*-
"""Pruebas básicas del motor. Ejecuta: python -m pytest -q  (o python tests/test_motor.py)"""
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import generar
from generar import MAX_PERSONAJES, resolver_niveles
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

def test_niveles_comunes_y_por_personaje():
    assert resolver_niveles({'nivel': 7}, 3) == [7, 7, 7]
    assert resolver_niveles({'niveles': [1, 5, 20]}, 3) == [1, 5, 20]
    assert resolver_niveles({'niveles': '1,5,20'}, 3) == [1, 5, 20]


def test_rechaza_lista_de_niveles_invalida():
    for filtros, cantidad in (({'niveles': [1, 2]}, 3), ({'niveles': [0]}, 1),
                              ({'niveles': [21]}, 1), ({'niveles': [2.5]}, 1)):
        try:
            resolver_niveles(filtros, cantidad)
        except SystemExit:
            continue
        raise AssertionError(f'debería rechazar {filtros}')


def test_rechaza_mas_de_20_personajes_por_lote():
    try:
        resolver_niveles({'nivel': 3}, MAX_PERSONAJES + 1)
    except SystemExit as error:
        assert str(error) == 'La cantidad máxima permitida es 20 personajes por lote.'
        return
    raise AssertionError('debería rechazar más de 20 personajes')


def test_resuelve_plantilla_2014_segun_bandera(monkeypatch, tmp_path):
    monkeypatch.setattr(generar, 'RAIZ', tmp_path)
    nombre = 'DND2014_FICHA_EDITABLE.pdf'
    assert generar.USAR_PLANTILLA_2014_DEL_REPO is True
    assert generar.resolver_plantilla('2014') == tmp_path / 'plantilla' / nombre
    monkeypatch.setattr(generar, 'USAR_PLANTILLA_2014_DEL_REPO', False)
    assert generar.resolver_plantilla('2014') == tmp_path / 'salida' / nombre
    monkeypatch.setattr(generar, 'USAR_PLANTILLA_2014_DEL_REPO', True)
    assert generar.resolver_plantilla('2014') == tmp_path / 'plantilla' / nombre
    personalizada = tmp_path / 'mi_plantilla.pdf'
    assert generar.resolver_plantilla('2014', personalizada) == personalizada


def test_niveles_por_personaje_en_ambas_ediciones():
    for edicion in ('2014', '2024'):
        datos = motor.cargar(edicion)
        for i, clave in enumerate(datos['clases']):
            nivel = (i % 20) + 1
            c = motor.generar(datos, {'nivel': nivel, 'clases': [clave]}, random.Random(i))
            assert c['nivel'] == nivel


def test_seleccion_manual_de_clase_especie_y_especialidad():
    for edicion in ('2014', '2024'):
        datos = motor.cargar(edicion)
        clave_clase = next(k for k, v in datos['clases'].items() if v.get('subclases'))
        clase = datos['clases'][clave_clase]
        especialidad = sorted(clase['subclases'])[0]
        especie = next(iter(datos['especies']))
        nivel = clase.get('nivel_subclase', 3)
        c = motor.generar(datos, {
            'nivel': nivel, 'clase': clave_clase, 'especie': especie, 'subclase': especialidad,
        }, random.Random(7))
        assert c['_clase'] == clave_clase
        assert c['species'] == datos['especies'][especie]['nombre']
        assert c['sub'] == especialidad


def test_rechaza_especialidad_incompatible():
    datos = motor.cargar('2024')
    try:
        motor.generar(datos, {'nivel': 20, 'clase': 'mago', 'subclase': 'no existe'}, random.Random(1))
    except SystemExit:
        return
    raise AssertionError('debería rechazar una especialidad ajena a la clase')


if __name__ == '__main__':
    for n, f in list(globals().items()):
        if n.startswith('test_'):
            f()
            print('ok', n)
