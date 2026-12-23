# -*- coding: utf-8 -*-
"""Rellena la ficha oficial editable de D&D 2024 (PDF con campos de formulario).

Genera por su cuenta la apariencia de cada campo de texto, de modo que el PDF se
ve igual en cualquier visor y sigue siendo editable. Los nombres de campo
corresponden a la plantilla DND2024_FICHA_EDITABLE.pdf (u/Beaoudix).
"""
import re
from pathlib import Path

from pypdf import PdfReader, PdfWriter
from pypdf.generic import (ArrayObject, DictionaryObject, FloatObject,
                           NameObject, StreamObject, TextStringObject)
from reportlab.pdfbase.pdfmetrics import stringWidth

ABS = ['FUE', 'DES', 'CON', 'INT', 'SAB', 'CAR']

# casilla de competencia en salvaciones
SAVE_CB = {'FUE': 'Check Box19', 'DES': 'Check Box18', 'CON': 'Check Box8',
           'INT': 'Check Box21', 'SAB': 'Check Box9', 'CAR': 'Check Box7'}

# habilidad -> (campo de texto, casilla de competencia, característica)
SK = {
    'Atletismo': ('FUE ATL', 'Check Box20', 'FUE'),
    'Arcana': ('INT ARCANO', 'Check Box22', 'INT'),
    'Historia': ('INT HISTORIA', 'Check Box23', 'INT'),
    'Investigación': ('INT INVESTIGACION', 'Check Box24', 'INT'),
    'Naturaleza': ('INT NATURALEZA', 'Check Box25', 'INT'),
    'Religión': ('INT RELIGION', 'Check Box26', 'INT'),
    'Acrobacias': ('DES ACROBAT', 'Check Box17', 'DES'),
    'Juego de Manos': ('DES SLEIGH', 'Check Box16', 'DES'),
    'Sigilo': ('DES SIGILO', 'Check Box15', 'DES'),
    'Trato con Animales': ('SAB ANIMAL', 'Check Box10', 'SAB'),
    'Medicina': ('SAB MEDICINA', 'Check Box11', 'SAB'),
    'Percepción': ('SAB PERCEP', 'Check Box12', 'SAB'),
    'Perspicacia': ('SAB PERSP', 'Check Box13', 'SAB'),
    'Supervivencia': ('SAB SURV', 'Check Box14', 'SAB'),
    'Engaño': ('CAR BLUFF', 'Check Box3', 'CAR'),
    'Interpretación': ('CAR PERFORM', 'Check Box4', 'CAR'),
    'Intimidación': ('CAR INTIM', 'Check Box5', 'CAR'),
    'Persuasión': ('CAR PERS', 'Check Box6', 'CAR'),
}

SUFIJOS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '11', '22', '33', '44',
           '55', '66', '77', '88', '99', '00', '111', '222', '333', '444', '555',
           '666', '777', '888', '999', '000']

SK_2014 = {
    'Acrobacias': ('acrobacias', 'DES'), 'Atletismo': ('atletismo', 'FUE'),
    'Arcana': ('arcana', 'INT'), 'Engaño': ('engano', 'CAR'), 'Historia': ('historia', 'INT'),
    'Interpretación': ('interpretacion', 'CAR'), 'Intimidación': ('intimidacion', 'CAR'),
    'Investigación': ('investigacion', 'INT'), 'Juego de Manos': ('juego_manos', 'DES'),
    'Medicina': ('medicina', 'SAB'), 'Naturaleza': ('naturaleza', 'INT'),
    'Percepción': ('percepcion', 'SAB'), 'Perspicacia': ('perspicacia', 'SAB'),
    'Persuasión': ('persuasion', 'CAR'), 'Religión': ('religion', 'INT'),
    'Sigilo': ('sigilo', 'DES'), 'Supervivencia': ('supervivencia', 'SAB'),
    'Trato con Animales': ('animales', 'SAB'),
}

SK_FORM_2014 = {
    'Acrobacias': ('CheckAcrobacias', 'AcroMod'), 'Arcana': ('Check Arcano', 'ArcaMod'),
    'Atletismo': ('CheckAtletismo', 'AtleMod'), 'Engaño': ('Check Engaño', 'EngMod'),
    'Historia': ('Check Historia', 'HisMod'), 'Interpretación': ('Check Interpretacion', 'InterMod'),
    'Intimidación': ('Check Intimidacion', 'IntiMod'), 'Investigación': ('Check Investigacion', 'InveMod'),
    'Juego de Manos': ('Check Juego de Manos', 'JdMMod'), 'Medicina': ('Check Medicina', 'MediMod'),
    'Naturaleza': ('Check Naturaleza', 'NatuMod'), 'Percepción': ('Check Percepcion', 'PercMod'),
    'Perspicacia': ('Check Perspicacia', 'PersMod'), 'Persuasión': ('Check Persuacion', 'PersuMod'),
    'Religión': ('Check Religion', 'ReliMod'), 'Sigilo': ('Check Sigilo', 'SigMod'),
    'Supervivencia': ('Check Supervivencia', 'SuperMod'),
    'Trato con Animales': ('Check Trato con Animales', 'TcAMod'),
}


def sg(n):
    """Número con signo: +3, -1."""
    return f'+{n}' if n >= 0 else f'-{abs(n)}'


def mod(s):
    return (s - 10) // 2


def wrap(text, width, size):
    out = []
    for para in text.split('\n'):
        if not para.strip():
            out.append('')
            continue
        sangria = '  ' if para.startswith('• ') else ''
        line = ''
        for w in para.split(' '):
            t = (line + ' ' + w) if line else w
            if stringWidth(t, 'Helvetica', size) <= width:
                line = t
            else:
                out.append(line)
                line = sangria + w
        out.append(line)
    return out


def fit(text, width, height, sizes=(10, 9.5, 9, 8.5, 8, 7.5, 7)):
    """Elige el mayor tamaño (en la escala de la plantilla, x2) que cabe en el cuadro."""
    for s in sizes:
        ls = wrap(text, width - 8, s * 2)
        if len(ls) * s * 2 * 1.2 <= height - 6:
            return '\n'.join(ls), s
    return '\n'.join(ls), s


def _esc(b):
    return b.replace(b'\\', b'\\\\').replace(b'(', b'\\(').replace(b')', b'\\)')


def _apply_texts(w, page, texts):
    """Escribe valor y apariencia de los campos de texto indicados."""
    helv = w._root_object['/AcroForm']['/DR']['/Font']['/Helv']
    for a in page.get('/Annots', []):
        a = a.get_object()
        fld = a if '/T' in a else a['/Parent'].get_object()
        name = fld['/T']
        if name not in texts or fld.get('/FT') != '/Tx':
            continue
        val, _, size = texts[name]
        x0, y0, x1, y1 = [float(v) for v in a['/Rect']]
        W, H = x1 - x0, y1 - y0
        multiline = (bool(int(fld.get('/Ff', 0)) & 4096) or '\n' in val
                     or name in ('HISTORIA', 'INVENTARIO'))
        q = int(a.get('/Q', fld.get('/Q', 0)) or 0)
        if re.fullmatch(r'T\d', name):
            q = 1
        lines = val.split('\n')
        if not multiline:
            size = min(size, H - 4)
            while size > 5 and stringWidth(lines[0], 'Helvetica', size) > W - 4:
                size -= 0.5
        lead = size * 1.2
        y = H - 3 - size * 0.92 if multiline else (H - size) / 2 + size * 0.22
        ops = ['/Tx BMC', 'q', 'BT', f'/Helv {size} Tf', '0 g']
        for i, l in enumerate(lines):
            tw = stringWidth(l, 'Helvetica', size)
            if multiline or q == 0:
                x = 4 if multiline else 2
            elif q == 1:
                x = (W - tw) / 2
            else:
                x = W - 2 - tw
            ops.append(f'{x:.2f} {y:.2f} Td' if i == 0 else f'0 {-lead:.2f} Td')
            if i == 0 and multiline:
                pass
            txt = _esc(l.replace('•', '\x80').encode('latin-1', errors='replace')).decode('latin-1')
            ops.append(f'({txt}) Tj')
        ops += ['ET', 'Q', 'EMC']
        st = StreamObject()
        st._data = '\n'.join(ops).encode('latin-1')
        st.update({
            NameObject('/Type'): NameObject('/XObject'),
            NameObject('/Subtype'): NameObject('/Form'),
            NameObject('/BBox'): ArrayObject([FloatObject(0), FloatObject(0), FloatObject(W), FloatObject(H)]),
            NameObject('/Resources'): DictionaryObject(
                {NameObject('/Font'): DictionaryObject({NameObject('/Helv'): helv})}),
        })
        a[NameObject('/AP')] = DictionaryObject({NameObject('/N'): w._add_object(st)})
        fld[NameObject('/V')] = TextStringObject(val)
        fld[NameObject('/DA')] = TextStringObject(f'/Helv {size} Tf 0 g')


def build(c, plantilla, salida):
    """Crea el PDF de un personaje.

    `c` es el diccionario que produce fichas.motor.generar (ver README).
    """
    r = PdfReader(str(plantilla))
    w = PdfWriter(clone_from=r)
    p1, p2 = w.pages[0], w.pages[1]
    f1, f2 = {}, {}

    def T(d, k, v, size=12):
        d[k] = (str(v), '/Helv', size * 2)

    def CB(d, k):
        d[k] = '/Sí'

    sc = dict(zip(ABS, c['stats']))
    for a in ABS:
        T(f1, a, sc[a], 14)
        T(f1, a + ' MOD', sg(mod(sc[a])), 20)
        T(f1, a + ' TS', sg(mod(sc[a]) + (c['prof'] if a in c['saves'] else 0)), 11)
        if a in c['saves']:
            CB(f1, SAVE_CB[a])
    skv = {}
    for name, (fld, cb, ab) in SK.items():
        v = mod(sc[ab])
        if name in c['skills']:
            v += c['prof']
        if name in c.get('expertise', []):
            v += c['prof']
        skv[name] = v
        T(f1, fld, sg(v), 11)
        if name in c['skills']:
            CB(f1, cb)

    T(f1, 'NOMBRE', c['name'], 14)
    T(f1, 'TRASFONDO', c['bg'])
    T(f1, 'CLASE', c['cls'])
    T(f1, 'ESPECIE', c['species'])
    T(f1, 'SUBCLASE', c['sub'])
    T(f1, 'NIVEL', c['nivel'], 20)
    T(f1, 'CA', c['ca'], 24)
    T(f1, 'PG', c['pg'], 24)
    T(f1, 'PG MAX', c['pg'])
    T(f1, 'DG MAX', f"{c['nivel']}d{c['dg']}")
    T(f1, 'INIT', c['init'], 18)
    T(f1, 'VELOCIDAD', c['speed'], 13)
    T(f1, 'SIZE', c['size'], 13)
    T(f1, 'PASIVE PER', 10 + skv['Percepción'], 18)
    T(f1, 'COMPETENCIA', sg(c['prof']), 22)
    if c.get('shield_ca'):
        CB(f1, 'CA ESCUDO')
    for k, on in zip(('LIGERA', 'MEDIA', 'PESADA', 'ESCUDO'), c['armor']):
        if on:
            CB(f1, k)
    for i, (n, b, d, o) in enumerate(c['attacks'][:6], 1):
        T(f1, f'{i}_1', n, 11)
        T(f1, f'{i}_2', b)
        T(f1, f'{i}_3', d, 10)
        T(f1, f'{i}_4', o, 9)

    # rasgos de clase: columna 1 y desborde a columna 2
    cw, ch = 365, 437
    for size in (10, 9.5, 9, 8.5, 8, 7.5, 7):
        ls = wrap(c['class_txt'], cw - 8, size * 2)
        cap = int((ch - 6) / (size * 2 * 1.2))
        if len(ls) <= cap * 2:
            break
    T(f1, 'RASGOS CLASE 1', '\n'.join(ls[:cap]), size)
    if ls[cap:]:
        T(f1, 'RASGOS CLASE 2', '\n'.join(ls[cap:]), size)
    for k, t, (W, H) in (('RASGOS DE ESPECIE', c['sp_txt'], (347, 358)),
                         ('DOTES', c['feat_txt'], (369, 360)),
                         ('COMP ARMAS', c['weapons'], (380, 106)),
                         ('COMP HERRAMIENTAS', c['tools'], (380, 73))):
        if t:
            tx, s = fit(t, W, H)
            T(f1, k, tx, s)

    # página 2
    sp = c.get('spells')
    if sp:
        T(f2, 'MOD CAR', sg(sp['mod']), 22)
        T(f2, 'CD SALVACIÓN', sp['dc'], 22)
        T(f2, 'ATAQUE', sg(sp['atk']), 22)
        for lv, n in sp['slots'].items():
            T(f2, f'T{lv}', n)
        for i, (lv, nm, note) in enumerate(sp['list'][:30]):
            s_ = SUFIJOS[i]
            T(f2, '1' if i == 0 else 'L' + s_, lv, 11)
            T(f2, 'N' + s_, nm, 10)
            if note:
                T(f2, 'O' + s_, note, 9)
    T(f2, 'undefined_4', c['align'])
    for k, t, (W, H) in (('HISTORIA', c['pers'], (364, 298)),
                         ('INVENTARIO', c['inv'], (365, 364))):
        tx, s = fit(t, W, H, (11, 10.5, 10, 9.5, 9, 8.5, 8))
        T(f2, k, tx, s)

    for pg, fl in ((p1, f1), (p2, f2)):
        cbs = {k: v for k, v in fl.items() if isinstance(v, str)}
        txs = {k: v for k, v in fl.items() if not isinstance(v, str)}
        w.update_page_form_field_values(pg, cbs, auto_regenerate=False)
        _apply_texts(w, pg, txs)
    with open(salida, 'wb') as fh:
        w.write(fh)
    return str(salida)


def build_2014(c, plantilla, salida):
    """Rellena una copia personal rellenable de la ficha 2014."""
    try:
        import pymupdf
    except ImportError as exc:
        raise SystemExit('Para rellenar fichas 2014 instala PyMuPDF: python -m pip install pymupdf') from exc

    doc = pymupdf.open(str(plantilla))
    if len(doc) == 8:
        return _build_2014_ocho_paginas(c, doc, salida, pymupdf)
    if len(doc) != 3:
        raise ValueError('La plantilla editable 2014 debe tener 3 páginas (anterior) u 8 páginas.')

    textos = {
        'personaje': c['name'], 'personaje_p2': c['name'],
        'clase_nivel': f"{c['cls']} {c['nivel']}", 'trasfondo': c['bg'], 'raza': c['species'],
        'alineamiento': c['align'], 'experiencia': '', 'bonificador_competencia': sg(c['prof']),
        'ca': c['ca'], 'iniciativa': c['init'], 'velocidad': c['speed'],
        'pg_maximos': c['pg'], 'pg_actuales': c['pg'], 'pg_temporales': '',
        'dados_golpe_total': f"{c['nivel']}d{c['dg']}", 'dados_golpe_restantes': '',
        'equipo': c['inv'], 'competencias_idiomas': '\n'.join(x for x in (c['weapons'], c['tools']) if x),
        'rasgos_clase': c['class_txt'],
        'rasgos_adicionales': '\n'.join(x for x in (c['sp_txt'], c['feat_txt']) if x),
        'ideales': c.get('ideal', ''), 'vinculos': c.get('bond', ''), 'defectos': c.get('flaw', ''),
    }
    checks = set()
    scores = dict(zip(ABS, c['stats']))
    for habilidad in ABS:
        clave = habilidad.lower()
        textos[f'{clave}_score'] = scores[habilidad]
        textos[f'{clave}_mod'] = sg(mod(scores[habilidad]))
        bono = mod(scores[habilidad]) + (c['prof'] if habilidad in c['saves'] else 0)
        textos[f'salvacion_{clave}_bono'] = sg(bono)
        if habilidad in c['saves']:
            checks.add(f'salvacion_{clave}')

    bonos_habilidad = {}
    for nombre, (clave, atributo) in SK_2014.items():
        bono = mod(scores[atributo])
        if nombre in c['skills']:
            bono += c['prof']
            checks.add(f'habilidad_{clave}')
        if nombre in c.get('expertise', []):
            bono += c['prof']
        bonos_habilidad[nombre] = bono
        textos[f'habilidad_{clave}_bono'] = sg(bono)
    textos['percepcion_pasiva'] = 10 + bonos_habilidad['Percepción']

    for i, (nombre, bono, dano, _) in enumerate(c['attacks'][:6], 1):
        textos[f'ataque_{i}_nombre'] = nombre
        textos[f'ataque_{i}_bono'] = bono
        textos[f'ataque_{i}_dano'] = dano

    sp = c.get('spells')
    if sp:
        textos.update({
            'clase_lanzadora': c['cls'], 'aptitud_magica': sp['ability'],
            'cd_conjuros': sp['dc'], 'ataque_conjuros': sg(sp['atk']),
        })
        trucos = [nombre for nivel, nombre, _ in sp['list'] if nivel == 0]
        for i, nombre in enumerate(trucos[:12], 1):
            textos[f'truco_{i}'] = nombre
        filas_nivel = {1: 11, 2: 11, 3: 9, 4: 11, 5: 11, 6: 9, 7: 11, 8: 4, 9: 7}
        for nivel, filas in filas_nivel.items():
            espacios = sp['slots'].get(nivel, 0)
            textos[f'conjuros_nivel_{nivel}_espacios_totales'] = espacios or ''
            textos[f'conjuros_nivel_{nivel}_espacios_gastados'] = ''
            conjuros = [nombre for lv, nombre, _ in sp['list'] if lv == nivel][:filas]
            for i, nombre in enumerate(conjuros, 1):
                textos[f'conjuros_nivel_{nivel}_{i}_nombre'] = nombre
                checks.add(f'conjuros_nivel_{nivel}_{i}_preparado')

    campos = set()
    for page in doc:
        widgets = page.widgets()
        if not widgets:
            continue
        for widget in widgets:
            campos.add(widget.field_name)
            if widget.field_type == pymupdf.PDF_WIDGET_TYPE_TEXT and widget.field_name in textos:
                widget.field_value = str(textos[widget.field_name])
                widget.update()
            elif widget.field_type == pymupdf.PDF_WIDGET_TYPE_CHECKBOX and widget.field_name in checks:
                widget.field_value = True
                widget.update()
    requeridos = {'personaje', 'fue_score', 'salvacion_fue', 'habilidad_percepcion_bono'}
    if not requeridos.issubset(campos):
        raise ValueError('La plantilla no contiene los campos esperados de la ficha 2014.')

    salida = Path(salida)
    salida.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(salida), garbage=4, deflate=True)
    return str(salida)


def _build_2014_ocho_paginas(c, doc, salida, pymupdf):
    widget_pages = {}
    widget_rects = {}
    checkboxes = []
    for page in doc:
        for widget in page.widgets() or []:
            widget_pages[widget.field_name] = page.number
            widget_rects[widget.field_name] = widget.rect
            if widget.field_type == pymupdf.PDF_WIDGET_TYPE_CHECKBOX:
                checkboxes.append((page.number, widget.field_name, widget.rect))

    required = {'Text7', 'Fuerza', 'FueMod', 'CheckFue', 'Caradeconj', 'Conj9-7', 'DescConj9-7'}
    if not required.issubset(widget_pages):
        raise ValueError('La plantilla editable 2014 de 8 páginas no contiene todos los campos requeridos.')

    def text(name, value=''):
        if name not in widget_pages:
            raise ValueError(f'Falta el campo de texto 2014 "{name}".')
        for widget in doc[widget_pages[name]].widgets() or []:
            if widget.field_name == name:
                if widget.field_type not in (
                        pymupdf.PDF_WIDGET_TYPE_TEXT, pymupdf.PDF_WIDGET_TYPE_COMBOBOX):
                    raise ValueError(f'El campo 2014 "{name}" no es de texto.')
                widget.field_value = str(value if value is not None else '')
                widget.update()
                return
        raise ValueError(f'No se pudo abrir el campo de texto 2014 "{name}".')

    def set_checkbox(name, checked):
        for widget in doc[widget_pages[name]].widgets() or []:
            if widget.field_name == name:
                if widget.field_type != pymupdf.PDF_WIDGET_TYPE_CHECKBOX:
                    raise ValueError(f'El campo 2014 "{name}" no es una casilla.')
                widget.field_value = checked
                widget.update()
                return
        raise ValueError(f'No se pudo abrir la casilla 2014 "{name}".')

    def set_lines(prefix, value, condition=lambda rect: True):
        fields = sorted(
            (name for name, rect in widget_rects.items()
             if name.startswith(prefix) and condition(rect)),
            key=lambda name: (widget_rects[name].y0, widget_rects[name].x0),
        )
        lines = [line for line in str(value or '').splitlines() if line]
        for index, name in enumerate(fields):
            text(name, lines[index] if index < len(lines) else '')

    for _, name, _ in checkboxes:
        set_checkbox(name, False)

    text('Text7', c['name'])
    text('Clase y Nivel', f"{c['cls']} {c['nivel']}")
    text('Trasfondo', c['bg'])
    text('Raza', c['species'])
    text('Alineamiento', c['align'])
    text('Puntos de Experiencia', '')
    text('Text52', c['name'])
    text('Competencia', sg(c['prof']))
    text('Text18', c['ca'])
    text('Iniciativa', c['init'])
    text('Text27', c['speed'])
    text('Text21', c['pg'])
    text('Text22', c['pg'])
    text('Text23', f"{c['nivel']}d{c['dg']}")

    scores = dict(zip(ABS, c['stats']))
    saves = {'FUE': ('CheckFue', 'SalFue'), 'DES': ('CheckDes', 'SalDes'),
             'CON': ('CheckCon', 'SalCon'), 'INT': ('CheckInt', 'SalInt'),
             'SAB': ('CheckSab', 'SalSab'), 'CAR': ('CheckCar', 'SalCar')}
    for ability in ABS:
        score_field, mod_field = {
            'FUE': ('Fuerza', 'FueMod'), 'DES': ('Destreza', 'DesMod'),
            'CON': ('Constitucion', 'ConMod'), 'INT': ('Inteligencia', 'IntMod'),
            'SAB': ('Sabiduria', 'SabMod'), 'CAR': ('Carisma', 'CarMod'),
        }[ability]
        text(score_field, scores[ability])
        text(mod_field, sg(mod(scores[ability])))
        check_field, save_field = saves[ability]
        proficient = ability in c['saves']
        set_checkbox(check_field, proficient)
        text(save_field, sg(mod(scores[ability]) + (c['prof'] if proficient else 0)))

    for skill, (check_field, bonus_field) in SK_FORM_2014.items():
        ability = SK_2014[skill][1]
        proficient = skill in c['skills']
        bonus = mod(scores[ability]) + c['prof'] * (
            int(proficient) + int(skill in c.get('expertise', [])))
        set_checkbox(check_field, proficient)
        text(bonus_field, sg(bonus))
    perception = mod(scores['SAB']) + c['prof'] * (
        int('Percepción' in c['skills']) + int('Percepción' in c.get('expertise', [])))
    text('SabPass', 10 + perception)

    for index, (name, bonus, damage, _) in enumerate(c['attacks'][:3], 1):
        text(f'Ataque {index}', name)
        text(f'Bonif ataq {index}', bonus)
        text(f'Tipo daño {index}', damage)

    set_lines('Text48.', c['class_txt'])
    set_lines('Text49.', c['inv'])
    set_lines('Text51.', '\n'.join(x for x in (c['weapons'], c['tools']) if x))
    for prefix, value in (('Text31.', ''), ('Text35.', c.get('ideal', '')),
                          ('Text38.', c.get('bond', '')), ('Text41.', c.get('flaw', ''))):
        set_lines(prefix, value)
    set_lines('Text55.', '\n'.join(x for x in (c['sp_txt'], c['feat_txt']) if x),
              lambda rect: 355 <= rect.y0 <= 580)

    sp = c.get('spells') or {}
    text('Text63', c['cls'] if sp else '')
    text('Salva de Conj', sg(sp['dc']) if sp else '')
    text('Text62', sg(sp['atk']) if sp else '')
    ability_names = {'FUE': 'FUERZA', 'DES': 'DESTREZA', 'CON': 'CONSTITUCION',
                     'INT': 'INTELIGENCIA', 'SAB': 'SABIDURIA', 'CAR': 'CARISMA'}
    text('Caradeconj', ability_names[sp['ability']] if sp else '')

    spells_by_level = {}
    for level, name, _ in sp.get('list', []):
        spells_by_level.setdefault(level, []).append(name)
    for index in range(1, 9):
        text(f'Truco{index}', (spells_by_level.get(0) or [])[index - 1]
             if index <= len(spells_by_level.get(0, [])) else '')

    slots_fields = [
        ('Text65.0.0', 'Text76.0.0'), ('Text65.0.1', 'Text76.0.1'),
        ('Text65.1.1.0', 'Text76.1.1.0'), ('Text65.1.0.0', 'Text76.1.0.0'),
        ('Text65.1.0.1', 'Text76.1.0.1'), ('Text65.1.1.1.0', 'Text76.1.1.1.0'),
        ('Text65.1.1.1.1.0', 'Text76.1.1.1.1.0'),
        ('Text65.1.1.1.1.1.0', 'Text76.1.1.1.1.1.0'),
        ('Text65.1.1.1.1.1.1', 'Text76.1.1.1.1.1.1'),
    ]
    capacities = (13, 13, 13, 13, 9, 9, 9, 7, 7)
    spell_checkboxes = [(name, rect) for page_number, name, rect in checkboxes if page_number == 2]
    for level, ((total_field, spent_field), capacity) in enumerate(zip(slots_fields, capacities), 1):
        level_spells = spells_by_level.get(level, [])
        text(total_field, (sp.get('slots', {}).get(level)
                           or sp.get('slots', {}).get(str(level)) or '') if sp else '')
        text(spent_field, '')
        for index in range(1, capacity + 1):
            field_name = f'Conj{level}-{index}'
            text(field_name, level_spells[index - 1] if index <= len(level_spells) else '')
            spell_rect = widget_rects[field_name]
            center_y = (spell_rect.y0 + spell_rect.y1) / 2
            checkboxes_misma_columna = [
                (name, rect) for name, rect in spell_checkboxes
                if abs(rect.x1 - spell_rect.x0) < 3
            ]
            if not checkboxes_misma_columna:
                raise ValueError(f'No se encontró la casilla del conjuro {level}-{index}.')
            checkbox_name, _ = min(checkboxes_misma_columna, key=lambda item: abs(
                (item[1].y0 + item[1].y1) / 2 - center_y
            ))
            if index <= len(level_spells):
                set_checkbox(checkbox_name, True)

    salida = Path(salida)
    salida.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(salida), garbage=4, deflate=True)
    return str(salida)
