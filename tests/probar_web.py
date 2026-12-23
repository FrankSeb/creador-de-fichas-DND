"""Prueba la página en Chromium: carga plantillas, genera y descarga. Uso: python tests/probar_web.py PLANTILLA.pdf"""
import subprocess, sys, time, pathlib, zipfile, tempfile, socket
from playwright.sync_api import sync_playwright

raiz = pathlib.Path(__file__).resolve().parent.parent
with socket.socket() as s:
    s.bind(('127.0.0.1', 0))
    puerto = s.getsockname()[1]
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(puerto), '--bind', '127.0.0.1', '-d', str(raiz)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
tmpout = tempfile.TemporaryDirectory(prefix='dnd_web_out_')
out = pathlib.Path(tmpout.name)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_context(accept_downloads=True, viewport={'width': 1100, 'height': 900}).new_page()
        errores = []
        pg.on('pageerror', lambda e: errores.append(str(e)))
        pg.on('console', lambda m: errores.append(m.text) if m.type == 'error' else None)
        pg.goto(f'http://127.0.0.1:{puerto}/docs/index.html')
        pg.wait_for_selector('#lista-personajes select', state='attached')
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
        pg.reload(); pg.wait_for_selector('#lista-personajes select', state='attached')
        print('plantilla persistida:', 'lista' in pg.inner_text('#estado-plantilla'))
        plantilla2014 = raiz / 'plantilla' / 'DND2014_FICHA_EDITABLE.pdf'
        if plantilla2014.exists():
            pg.select_option('#edicion', '2014')
            pg.wait_for_function("document.querySelector('#generar').disabled === false")
            pg.fill('#cantidad', '1')
            pg.click('#generar')
            pg.wait_for_selector('.tarjeta')
            print('plantilla 2014 local y botón habilitado:', pg.is_enabled('#generar'))
        print('errores de consola:', errores)
        b.close()
finally:
    srv.terminate()
    tmpout.cleanup()
