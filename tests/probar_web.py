"""Prueba la página en Chromium: carga plantilla, genera y descarga. Uso: python tests/probar_web.py PLANTILLA.pdf"""
import subprocess, sys, time, pathlib, zipfile
from playwright.sync_api import sync_playwright

raiz = pathlib.Path(__file__).resolve().parent.parent
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', str(raiz / 'docs')],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
out = pathlib.Path('/tmp/web_out'); out.mkdir(exist_ok=True)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_context(accept_downloads=True, viewport={'width': 1100, 'height': 900}).new_page()
        errores = []
        pg.on('pageerror', lambda e: errores.append(str(e)))
        pg.on('console', lambda m: errores.append(m.text) if m.type == 'error' else None)
        pg.goto('http://localhost:8765/index.html')
        pg.wait_for_selector('#lista-clases input', state='attached')
        print('generar deshabilitado sin plantilla:', pg.is_disabled('#generar'))
        pg.set_input_files('#archivo', sys.argv[1])
        pg.wait_for_function("document.querySelector('#estado-plantilla').classList.contains('ok')")
        pg.fill('#cantidad', '4'); pg.fill('#semilla', 'prueba')
        pg.click('#generar')
        pg.wait_for_selector('.tarjeta')
        print('tarjetas:', pg.locator('.tarjeta').count())
        pg.screenshot(path=str(out / 'pagina.png'), full_page=True)
        with pg.expect_download() as d: pg.click('.tarjeta >> nth=0 >> text=Descargar PDF')
        d.value.save_as(out / 'uno.pdf'); print('uno.pdf', (out / 'uno.pdf').stat().st_size)
        with pg.expect_download(timeout=120000) as d: pg.click('#descargar-zip')
        d.value.save_as(out / 'todos.zip'); print('zip:', zipfile.ZipFile(out / 'todos.zip').namelist())
        with pg.expect_download(timeout=120000) as d: pg.click('#descargar-unico')
        d.value.save_as(out / 'unico.pdf'); print('unico.pdf', (out / 'unico.pdf').stat().st_size)
        # recarga: la plantilla debe seguir guardada
        pg.reload(); pg.wait_for_selector('#lista-clases input', state='attached')
        print('plantilla persistida:', 'lista' in pg.inner_text('#estado-plantilla'))
        print('errores de consola:', errores)
        b.close()
finally:
    srv.terminate()
