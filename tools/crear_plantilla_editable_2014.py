#!/usr/bin/env python3
"""Añade campos AcroForm a una copia personal de la ficha 2014 proporcionada."""
import argparse
from pathlib import Path

import pymupdf


def texto(pagina, nombre, rect, tamano=8, multilinea=False):
    campo = pymupdf.Widget()
    campo.field_name = nombre
    campo.field_type = pymupdf.PDF_WIDGET_TYPE_TEXT
    campo.rect = pymupdf.Rect(*rect)
    campo.text_font = 'Helv'
    campo.text_fontsize = tamano
    campo.text_color = (0, 0, 0)
    campo.border_width = 0
    campo.border_color = None
    campo.fill_color = None
    campo.field_value = ''
    if multilinea:
        campo.field_flags = pymupdf.PDF_TX_FIELD_IS_MULTILINE
    pagina.add_widget(campo)


def casilla(pagina, nombre, rect):
    campo = pymupdf.Widget()
    campo.field_name = nombre
    campo.field_type = pymupdf.PDF_WIDGET_TYPE_CHECKBOX
    campo.rect = pymupdf.Rect(*rect)
    campo.border_width = 0
    campo.border_color = None
    campo.fill_color = None
    campo.field_value = False
    pagina.add_widget(campo)


def crear(origen, destino):
    doc = pymupdf.open(origen)
    if len(doc) != 3:
        raise ValueError('La plantilla 2014 debe tener exactamente 3 páginas.')

    p = doc[0]
    campos = {
        'personaje': (38, 80, 262, 98), 'clase_nivel': (269, 57, 380, 72),
        'trasfondo': (383, 57, 480, 72), 'jugador': (483, 57, 579, 72),
        'raza': (269, 84, 380, 99), 'alineamiento': (383, 84, 480, 99),
        'experiencia': (483, 84, 579, 99), 'inspiracion': (148, 132, 207, 151),
        'bonificador_competencia': (150, 181, 207, 198), 'ca': (234, 151, 274, 179),
        'iniciativa': (284, 151, 329, 179), 'velocidad': (345, 151, 391, 179),
        'pg_maximos': (237, 203, 405, 218), 'pg_actuales': (237, 229, 405, 255),
        'pg_temporales': (237, 270, 405, 296), 'dados_golpe_total': (235, 313, 264, 330),
        'dados_golpe_restantes': (235, 347, 264, 364), 'percepcion_pasiva': (75, 599, 203, 619),
    }
    for nombre, rect in campos.items():
        texto(p, nombre, rect)

    for habilidad, centro_y in zip(('fue', 'des', 'con', 'int', 'sab', 'car'),
                                   (179, 250, 321, 392, 464, 536)):
        texto(p, f'{habilidad}_mod', (47, centro_y - 12, 75, centro_y + 12), 9)
        texto(p, f'{habilidad}_score', (76, centro_y - 8, 96, centro_y + 8))
    for indice, habilidad in enumerate(('fue', 'des', 'con', 'int', 'sab', 'car')):
        y = 220 + indice * 14
        casilla(p, f'salvacion_{habilidad}', (104, y - 5, 116, y + 7))
        texto(p, f'salvacion_{habilidad}_bono', (119, y - 5, 137, y + 7), 7)

    habilidades = ('acrobacias', 'atletismo', 'arcana', 'engano', 'historia',
                   'interpretacion', 'intimidacion', 'investigacion', 'juego_manos',
                   'medicina', 'naturaleza', 'percepcion', 'perspicacia', 'persuasion',
                   'religion', 'sigilo', 'supervivencia', 'animales')
    for indice, habilidad in enumerate(habilidades):
        y = 343 + indice * 13.2
        casilla(p, f'habilidad_{habilidad}', (104, y - 5, 116, y + 7))
        texto(p, f'habilidad_{habilidad}_bono', (119, y - 5, 137, y + 7), 7)
    for indice, moneda in enumerate(('pc', 'pp', 'pe', 'po', 'ppt')):
        texto(p, f'monedas_{moneda}', (216, 610 + indice * 30, 232, 624 + indice * 30), 7)
    for nombre, superior, inferior in (
        ('personalidad', 139, 204), ('ideales', 211, 269),
        ('vinculos', 277, 322), ('defectos', 330, 383),
    ):
        texto(p, nombre, (420, superior, 586, inferior), 8, True)
    texto(p, 'ataques', (224, 400, 410, 580), 8, True)
    texto(p, 'equipo', (224, 600, 410, 771), 8, True)
    texto(p, 'competencias_idiomas', (37, 631, 210, 771), 8, True)
    texto(p, 'rasgos_clase', (420, 393, 586, 771), 8, True)
    for indice in range(6):
        y = 409 + indice * 28
        texto(p, f'ataque_{indice + 1}_nombre', (225, y, 302, y + 16), 7)
        texto(p, f'ataque_{indice + 1}_bono', (305, y, 347, y + 16), 7)
        texto(p, f'ataque_{indice + 1}_dano', (350, y, 409, y + 16), 7)
    for estado in ('exito', 'fallo'):
        fila = 0 if estado == 'exito' else 1
        for indice in range(3):
            casilla(p, f'muerte_{estado}_{indice + 1}',
                    (326 + indice * 18, 324 + fila * 24, 337 + indice * 18, 335 + fila * 24))

    p = doc[1]
    for nombre, rect in {
        'personaje_p2': (36, 78, 260, 98), 'edad': (270, 49, 365, 66),
        'altura': (382, 49, 478, 66), 'peso': (481, 49, 581, 66),
        'ojos': (270, 76, 365, 92), 'piel': (382, 76, 478, 92),
        'pelo': (481, 76, 581, 92), 'simbolo_nombre': (422, 143, 569, 165),
    }.items():
        texto(p, nombre, rect)
    for nombre, rect in {
        'apariencia': (36, 129, 210, 365), 'historia': (36, 389, 210, 770),
        'aliados_organizaciones': (222, 129, 588, 365),
        'rasgos_adicionales': (222, 389, 588, 596), 'tesoro': (222, 604, 588, 770),
    }.items():
        texto(p, nombre, rect, 9, True)

    p = doc[2]
    for nombre, rect in {
        'clase_lanzadora': (37, 79, 271, 99), 'aptitud_magica': (291, 54, 359, 88),
        'cd_conjuros': (385, 54, 476, 88), 'ataque_conjuros': (490, 54, 580, 88),
    }.items():
        texto(p, nombre, rect)
    for indice in range(12):
        y = 145 + indice * 13
        texto(p, f'truco_{indice + 1}', (47, y, 205, y + 12), 7)

    grupos = {
        1: (27, 320, 209, 534, 11), 2: (27, 546, 209, 762, 11),
        3: (220, 143, 402, 308, 9), 4: (220, 317, 402, 538, 11),
        5: (220, 548, 402, 762, 11), 6: (410, 143, 590, 309, 9),
        7: (410, 318, 590, 539, 11), 8: (410, 547, 590, 621, 4),
        9: (410, 632, 590, 762, 7),
    }
    for nivel, (x0, y0, x1, y1, filas) in grupos.items():
        texto(p, f'conjuros_nivel_{nivel}_espacios_totales',
              (x0 + 85, y0 - 19, x0 + 119, y0 - 5), 7)
        texto(p, f'conjuros_nivel_{nivel}_espacios_gastados',
              (x0 + 135, y0 - 19, x0 + 173, y0 - 5), 7)
        alto_fila = (y1 - y0) / filas
        for indice in range(filas):
            y = y0 + indice * alto_fila
            casilla(p, f'conjuros_nivel_{nivel}_{indice + 1}_preparado',
                    (x0 + 5, y + 1, x0 + 14, y + 10))
            texto(p, f'conjuros_nivel_{nivel}_{indice + 1}_nombre',
                  (x0 + 20, y, x1 - 3, y + 12), 7)

    destino = Path(destino)
    destino.parent.mkdir(parents=True, exist_ok=True)
    doc.save(destino, garbage=4, deflate=True)
    return destino


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('origen', type=Path)
    parser.add_argument('destino', type=Path)
    args = parser.parse_args()
    salida = crear(args.origen, args.destino)
    print(salida)


if __name__ == '__main__':
    main()
