# -*- coding: utf-8 -*-
"""Rellena la ficha oficial editable de D&D 2024 (PDF con campos de formulario).

Genera por su cuenta la apariencia de cada campo de texto, de modo que el PDF se
ve igual en cualquier visor y sigue siendo editable. Los nombres de campo
corresponden a la plantilla DND2024_FICHA_EDITABLE.pdf (u/Beaoudix).
"""
import re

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
