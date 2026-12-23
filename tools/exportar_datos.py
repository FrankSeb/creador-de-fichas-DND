#!/usr/bin/env python3
"""Convierte datos/<edicion>/*.yaml a docs/datos/<edicion>.json para la página web.

Los YAML son la única fuente de verdad: edítalos y vuelve a ejecutar este script.
"""
import json
from pathlib import Path

import yaml

raiz = Path(__file__).resolve().parent.parent
destino = raiz / 'docs' / 'datos'
destino.mkdir(parents=True, exist_ok=True)
for base in sorted((raiz / 'datos').iterdir()):
    if not (base / 'clases.yaml').exists():
        continue
    d = {k: yaml.safe_load((base / f'{k}.yaml').read_text(encoding='utf-8'))
         for k in ('clases', 'especies', 'trasfondos')}
    (destino / f'{base.name}.json').write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
    print('exportado', base.name)
