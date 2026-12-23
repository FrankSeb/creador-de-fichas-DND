# Creador de fichas D&D

Genera personajes de D&D 5.5 (reglas 2024) en una **ficha editable** en PDF. Incluye también datos y motor para las clases base de 2014; esa edición aún no está habilitada en la web porque su plantilla PDF no está integrada. Sin IA ni servidores: las reglas viven en archivos YAML y todo el cálculo es determinista.

Hay dos formas de usarlo, con los mismos datos:

- **Página web** (`docs/`): se publica con GitHub Pages y funciona entera en el navegador.
- **Línea de comandos** (`generar.py`): para generar lotes desde tu computador.

## Estado

| | |
|---|---|
| Edición | 2024 (5.5) disponible; datos y motor base 2014 en preparación |
| Niveles | 1 a 20 |
| Clases | Guerrero, Bárbaro, Pícaro, Monje, Mago, Hechicero, Clérigo, Druida, Bardo, Paladín, Explorador, Brujo, Artífice |
| Especies | Humano, Aasimar, Dragonborn, Enano, Goliath, Orco, Tiefling, Mediano, Elfo, Gnomo |
| Trasfondos | Soldado, Acólito, Criminal, Sabio, Guía, Artista |

## Página web (GitHub Pages)

1. En GitHub: **Settings → Pages → Build and deployment**, rama `main`, carpeta `/docs`.
2. Abre la URL que te da GitHub (`https://<usuario>.github.io/creador-de-fichas-DND/`).
3. Usa la plantilla incluida en `docs/` o carga otra plantilla compatible. En cada ficha puedes elegir clase, raza/especie y especialidad, o dejar cualquiera en aleatorio; el nivel común también es el predeterminado y se puede cambiar por personaje.
4. Descarga cada PDF, un ZIP con todos (editables) o un único PDF aplanado para imprimir.

Para probarla en local: `python -m http.server -d docs` y abre <http://localhost:8000>. No funciona abriendo `index.html` con doble clic porque el navegador bloquea la carga de los datos.

### Copia editable personal de la ficha 2014

La ficha 2014 original y su copia rellenable no se distribuyen desde este repositorio. Si tienes el PDF original y sus condiciones permiten su uso personal, puedes crear una copia rellenable localmente:

```bash
python -m pip install pymupdf
python tools/crear_plantilla_editable_2014.py ruta/al/dnd_blankcharactersheet_es.pdf salida/DND2014_FICHA_EDITABLE.pdf
```

La carpeta `salida/` está excluida de Git; no subas la plantilla original ni la copia generada.

## Línea de comandos

```bash
pip install -r requirements.txt
python generar.py --cantidad 8 --nivel 3 --unir
python generar.py --cantidad 3 --niveles 1,5,10
python generar.py --clase guerrero --clase mago --especie enano --semilla 42
python generar.py --config config/filtros.ejemplo.yaml
```

Filtros disponibles: `--nivel` (común) o `--niveles` (lista separada por comas con un nivel por personaje), `--cantidad`, `--clase`, `--especie`, `--trasfondo` (repetibles), `--estilo` (`cuerpo`, `distancia`, `lanzador`), `--metodo` (`arreglo_estandar`, `tirada_4d6`) y `--semilla`. En la web, “Todos al mismo nivel” es la opción predeterminada; también se puede elegir un nivel para cada personaje. En un archivo de configuración, `niveles` acepta una lista que debe tener exactamente `cantidad` elementos. Las claves de clase, especie y trasfondo son las del YAML (`guerrero`, `enano`, `soldado`...).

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

## Derechos y límites

- La ficha en blanco incluida es de u/Beaoudix y solo permite fotocopia para uso personal.
- Los datos de `datos/` son **resúmenes mecánicos propios**, no el texto de los libros. Compruébalos contra tus libros: algunos rasgos de subclase están escritos de memoria. Si añades contenido que no esté en el SRD 5.2 (CC-BY 4.0), considera mantener el repositorio privado.
- Los nombres, ideales, vínculos y defectos son aleatorios y genéricos.
- Las semillas son reproducibles dentro de cada motor, pero Python y JavaScript no generan los mismos personajes con la misma semilla.
- El PDF «todos en uno» de la web sale aplanado y puede pesar varios MB.

Pre-compilados en `docs/vendor/`: [pdf-lib](https://github.com/Hopding/pdf-lib) 1.17.1 y [JSZip](https://stuk.github.io/jszip/) 3.10.1 (licencias MIT).
