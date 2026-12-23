# -*- coding: utf-8 -*-
"""Une varios PDFs de fichas en uno, manteniendo los campos editables e independientes."""
from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject, TextStringObject


def unir(archivos, salida):
    w = PdfWriter()
    for i, f in enumerate(archivos, 1):
        r = PdfReader(str(f))
        for fld in r.trailer['/Root']['/AcroForm']['/Fields']:
            fld = fld.get_object()
            fld[NameObject('/T')] = TextStringObject(f'p{i:02d}_' + str(fld['/T']))
        w.append(r)
    with open(salida, 'wb') as fh:
        w.write(fh)
    return str(salida)
