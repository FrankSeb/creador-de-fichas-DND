# Creador de fichas D&D

Genera personajes de D&D 5e (2014) y 5.5 (2024) en **fichas editables** en PDF. Ambas ediciones funcionan en la web y en el CLI. La ficha 2014 requiere una copia editable personal de la plantilla original; no se distribuye desde este repositorio.

Hay dos formas de usarlo, con los mismos datos:

- **Página web** (`docs/`): se publica con GitHub Pages y funciona entera en el navegador.
- **Línea de comandos** (`generar.py`): para generar lotes desde tu computador.

## Estado

| | |
|---|---|
| Edición | 2014 y 2024 (5.5) |
| Niveles | 1 a 20 |
| Clases | Guerrero, Bárbaro, Pícaro, Monje, Mago, Hechicero, Clérigo, Druida, Bardo, Paladín, Explorador, Brujo, Artífice |
| Especies | Humano, Aasimar, Dragonborn, Enano, Goliath, Orco, Tiefling, Mediano, Elfo, Gnomo |
| Trasfondos | Soldado, Acólito, Criminal, Sabio, Guía, Artista |

## Página web (GitHub Pages)

1. En GitHub: **Settings → Pages → Build and deployment**, rama `main`, carpeta `/docs`.
2. Abre la URL que te da GitHub (`https://<usuario>.github.io/creador-de-fichas-DND/`).
3. En 2024, usa la plantilla incluida o carga otra compatible. Para 2014, selecciona esa edición y carga tu copia editable personal (la hoja rellenable de 8 páginas se usa directamente); se guarda solo en este navegador. En cada ficha puedes elegir clase, raza/especie y especialidad, o dejar cualquiera en aleatorio; el nivel común también es el predeterminado y se puede cambiar por personaje.
4. Descarga cada PDF, un ZIP con todos (editables) o un único PDF aplanado para imprimir.

Para probarla en local: desde la raíz del repositorio ejecuta `python -m http.server --bind 127.0.0.1` y abre <http://localhost:8000/docs/>. Así, la app también puede cargar la plantilla 2014 local desde `plantilla/`. No funciona abriendo `index.html` con doble clic porque el navegador bloquea la carga de los datos.

### Copia editable personal de la ficha 2014

La ficha 2014 y las copias personales no se distribuyen desde este repositorio. Si ya tienes una hoja rellenable de 8 páginas, cárgala directamente en la web o pásala al CLI con `--plantilla`. También se admite la copia de 3 páginas creada con la herramienta de abajo. Si solo tienes una hoja no rellenable y sus condiciones permiten crear una copia personal, puedes añadirle campos localmente:

```bash
python -m pip install pymupdf
python tools/crear_plantilla_editable_2014.py ruta/al/dnd_blankcharactersheet_es.pdf salida/DND2014_FICHA_EDITABLE.pdf
```

Para usarla localmente con el CLI, guarda la copia personal de 8 páginas en `plantilla/DND2014_FICHA_EDITABLE.pdf`; esta ruta es la seleccionada por defecto. `.gitignore` ignora una copia nueva con ese nombre para evitar agregarla accidentalmente. La bandera `USAR_PLANTILLA_2014_DEL_REPO` en `generar.py` puede ponerse en `False` para usar la copia alternativa de `salida/`, o pasa una ruta con `--plantilla` (tiene prioridad). No subas la plantilla original ni una copia de uso personal. Para generar fichas 2014 desde el CLI también necesitas PyMuPDF: `python -m pip install pymupdf`.

## Línea de comandos

```bash
pip install -r requirements.txt
python generar.py --cantidad 8 --nivel 3 --unir
python generar.py --cantidad 3 --niveles 1,5,10
python generar.py --edicion 2014 --cantidad 3 --niveles 1,5,10
python generar.py --clase guerrero --clase mago --especie enano --semilla 42
python generar.py --config config/filtros.ejemplo.yaml
```

Filtros disponibles: `--nivel` (común) o `--niveles` (lista separada por comas con un nivel por personaje), `--cantidad` (máximo 20 por lote), `--clase`, `--especie`, `--trasfondo` (repetibles), `--estilo` (`cuerpo`, `distancia`, `lanzador`), `--metodo` (`arreglo_estandar`, `tirada_4d6`) y `--semilla`. Para 2014, pasa una plantilla con `--plantilla`; por defecto el CLI usa la copia local de 8 páginas en `plantilla/`, o la de `salida/` si se desactiva `USAR_PLANTILLA_2014_DEL_REPO`. En la web, “Todos al mismo nivel” es la opción predeterminada; también se puede elegir un nivel, clase, especie y subclase por personaje, dejando opciones en aleatorio. En un archivo de configuración, `niveles` acepta una lista que debe tener exactamente `cantidad` elementos. Las claves de clase, especie y trasfondo son las del YAML de la edición elegida.

## Estructura

```
datos/2024/        reglas 2024 en YAML
datos/2014/        reglas base 2014 en YAML
docs/              página web (index.html, app.js, motor.js, pdf.js, datos/*.json)
fichas/            motor en Python (motor.py, pdf.py, union.py)
generar.py         interfaz de línea de comandos
tools/exportar_datos.py   convierte los YAML a docs/datos/*.json
tests/             pruebas
```

## Añadir o cambiar reglas

1. Edita `datos/2024/clases.yaml`, `especies.yaml` o `trasfondos.yaml` (hay comentarios al inicio de `clases.yaml` con los campos).
2. Ejecuta `python tools/exportar_datos.py` para actualizar `docs/datos/2024.json`.
3. Haz commit de ambos.

Ejemplo mínimo de una clase nueva: copia una existente y cambia dado de golpe, salvaciones, armaduras, habilidades, `prioridad` de características, `ca`, `ataques`, `rasgos` por nivel y `subclases`. Las clases lanzadoras añaden un bloque `conjuros` con trucos, preparados, espacios y listas.

## Pruebas

```bash
python tests/test_motor.py                                  # motor Python
node tests/probar_js.mjs plantilla/DND2024_FICHA_EDITABLE.pdf /tmp/js_out   # motor y PDF en Node
python tests/probar_web.py plantilla/DND2024_FICHA_EDITABLE.pdf             # página en Chromium (requiere playwright)
```

Para probar también la plantilla 2014, define `DND2014_TEMPLATE` con la ruta a tu copia editable antes de ejecutar `tests/probar_js.mjs`; la prueba valida una hoja de 8 páginas.

## Derechos y límites

- La ficha en blanco incluida es de u/Beaoudix y solo permite fotocopia para uso personal.
- Los datos de `datos/` son **resúmenes mecánicos propios**, no el texto de los libros. Compruébalos contra tus libros: algunos rasgos de subclase están escritos de memoria. Si añades contenido que no esté en el SRD 5.2 (CC-BY 4.0), considera mantener el repositorio privado.
- Los nombres, ideales, vínculos y defectos son aleatorios y genéricos.
- Las semillas son reproducibles dentro de cada motor, pero Python y JavaScript no generan los mismos personajes con la misma semilla.
- El PDF «todos en uno» de la web sale aplanado y puede pesar varios MB.

Pre-compilados en `docs/vendor/`: [pdf-lib](https://github.com/Hopding/pdf-lib) 1.17.1 y [JSZip](https://stuk.github.io/jszip/) 3.10.1 (licencias MIT).
