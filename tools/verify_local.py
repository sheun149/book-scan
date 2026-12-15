"""책 스캔 웹앱 로컬 검증 — 가짜 카메라(canvas.captureStream)로 자동 넘김 스캔까지 실제 경로 확인."""
import http.server, socketserver, threading, os, json, time, sys, functools
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.chromelibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/work/book-scan'
OUT = '/workspace/downloads/book-scan-local'
PORT = 8159
os.makedirs(OUT, exist_ok=True)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)
    def log_message(self, *a): pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), Quiet)
httpd.daemon_threads = True
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/' % PORT

FAKE_CAM = r"""
(() => {
  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  const state = { img: null, x: 0 };
  function paint() {
    ctx.fillStyle = '#1a1714'; ctx.fillRect(0, 0, 1080, 1350);
    if (state.img) {
      const w = 980, h = w * state.img.height / state.img.width;
      ctx.drawImage(state.img, 50 + state.x, (1350 - h) / 2, w, h);
    }
  }
  paint();
  window.__fakeCam = {
    load(url) { const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => { state.img = im; paint(); }; im.src = url; },
    flip() { state.x = state.x ? 0 : 26; paint(); },
    shift(dx) { state.x = dx; paint(); },
    stream() { return canvas.captureStream(15); }
  };
  if (navigator.mediaDevices) {
    navigator.mediaDevices.getUserMedia = async () => window.__fakeCam.stream();
  }
})();
"""

errors = []
console_all = []

with sync_playwright() as p:
    browser = p.chromium.launch(args=[
        '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
        '--autoplay-policy=no-user-gesture-required'
    ])
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, accept_downloads=True)
    page = ctx.new_page()
    page.add_init_script(FAKE_CAM)
    page.on('console', lambda m: (console_all.append(m.type + ': ' + m.text),
                                  errors.append('console.' + m.type + ': ' + m.text) if m.type == 'error' else None))
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))

    def shot(name):
        page.screenshot(path=os.path.join(OUT, name))
        print('  shot', name)

    def st():
        return page.evaluate('({screens:[...document.querySelectorAll(".screen.on")].map(e=>e.id),'
                             'pages:(window.__bookscan?window.__bookscan.S.pages.length:-1),'
                             'count:document.getElementById("pageCount").textContent,'
                             'cam:window.__bookscan?window.__bookscan.S.cam.on:null})')

    page.goto(URL, wait_until='load')
    page.wait_for_timeout(900)
    print('boot', st())
    shot('01-library-empty.png')

    # 새 책
    page.click('#emptyScan')
    page.wait_for_selector('#sheetNew.on')
    page.fill('#newTitle', '30처방으로 보는 한방병리')
    page.click('#newStart')
    page.wait_for_selector('#s-camera.on')
    page.evaluate("window.__fakeCam.load('tools/page-042.png')")
    page.wait_for_timeout(1400)
    print('camera', st())
    shot('02-camera-live.png')

    # 자동 넘김 스캔: 프레임을 흔들었다가 멈춘다
    page.evaluate("window.__fakeCam.flip()")
    page.wait_for_timeout(320)
    page.evaluate("window.__fakeCam.shift(0)")
    page.wait_for_selector('#s-edit.on', timeout=8000)
    print('auto capture ->', st())
    shot('03-edit-auto.png')

    # 4점 드래그 (오른쪽 아래 코너 살짝 안으로)
    box = page.query_selector('#pgframe').bounding_box()
    page.mouse.move(box['x'] + box['width'] * 0.988, box['y'] + box['height'] * 0.986)
    page.mouse.down()
    page.mouse.move(box['x'] + box['width'] * 0.94, box['y'] + box['height'] * 0.94, steps=8)
    page.mouse.up()
    page.wait_for_timeout(500)
    quad = page.evaluate('window.__bookscan.S.edit.quad')
    print('quad after drag', quad)

    # 필터 바꿔 보기
    page.click('.fitem[data-f="mono"]')
    page.wait_for_timeout(400)
    shot('04-edit-mono.png')
    page.click('.fitem[data-f="doc"]')
    page.wait_for_timeout(500)
    # 보정 결과(원근 변환) 미리보기
    page.click('#detectPill')
    page.wait_for_timeout(600)
    shot('05-edit-warp.png')
    page.click('#detectPill')
    page.wait_for_timeout(300)

    page.click('#savePage')
    page.wait_for_selector('#s-camera.on', timeout=8000)
    page.wait_for_timeout(600)
    print('after save', st())

    # 사진 불러오기 (1면) — 양면 분할 끄기
    page.set_input_files('#fileInput', os.path.join(ROOT, 'tools/page-042.png'))
    page.wait_for_selector('#s-edit.on', timeout=8000)
    page.wait_for_timeout(600)
    if page.evaluate('window.__bookscan.S.edit.split'):
        page.click('#splitPill')
        page.wait_for_timeout(400)
    shot('06-edit-import.png')
    page.click('#editDone')
    page.wait_for_selector('#s-pages.on', timeout=8000)
    print('after import single', st())

    # 펼친 책 사진 (2면 분할 유지)
    page.click('#addPages')
    page.wait_for_selector('#s-camera.on')
    page.wait_for_timeout(900)
    page.set_input_files('#fileInput', os.path.join(ROOT, 'tools/spread-photo.jpg'))
    page.wait_for_selector('#s-edit.on', timeout=10000)
    page.wait_for_timeout(900)
    detected = page.evaluate('window.__bookscan.S.edit.detected')
    print('auto quad detected:', detected)
    shot('07-edit-spread.png')
    page.click('#editDone')
    page.wait_for_selector('#s-pages.on', timeout=10000)
    page.wait_for_timeout(800)
    print('pages after spread', st())
    shot('08-pages.png')

    # 텍스트 추출
    page.click('#ocrBtn')
    page.wait_for_selector('#sheetOcr.on')
    page.wait_for_function('window.__bookscan.S.ocr.running === true', timeout=15000)
    page.wait_for_function('window.__bookscan.S.ocr.running === false', timeout=240000)
    page.wait_for_timeout(600)
    ocr_text = page.evaluate('window.__bookscan.api ? [...document.querySelectorAll("#ocrText p")].map(e=>e.textContent).join("\\n") : ""')
    print('--- OCR ---')
    print(ocr_text[:600])
    shot('09-ocr.png')

    # txt 다운로드
    with page.expect_download() as dl:
        page.click('#ocrTxt')
    d = dl.value
    txt_path = os.path.join(OUT, 'ocr.txt')
    d.save_as(txt_path)
    print('txt saved', os.path.getsize(txt_path))

    # PDF
    page.click('#ocrPdf')
    page.wait_for_selector('#sheetPdf.on')
    page.wait_for_timeout(500)
    shot('10-pdf-sheet.png')
    with page.expect_download(timeout=90000) as dl2:
        page.click('#makePdf')
    d2 = dl2.value
    pdf_path = os.path.join(OUT, 'export.pdf')
    d2.save_as(pdf_path)
    print('pdf saved', os.path.getsize(pdf_path), d2.suggested_filename)
    page.wait_for_timeout(500)

    # 새로고침 후 유지
    page.reload(wait_until='load')
    page.wait_for_timeout(1600)
    shot('11-library-after-reload.png')
    lib = page.evaluate("(async()=>{const s=window.__bookscan; const books=await s.api.dbAll('books'); const pages=await s.api.dbAll('pages'); return {books:books.map(b=>[b.title,b.pageIds.length]), pages:pages.length};})()")
    print('persisted', lib)
    page.click('.bookcard')
    page.wait_for_selector('#s-pages.on')
    page.wait_for_timeout(900)
    print('reopened', st())
    shot('12-pages-after-reload.png')

    # 가로 넘침 / 폰트
    geom = page.evaluate("({sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth, font:document.fonts.check('700 16px Pretendard')})")
    print('geometry', geom)

    ctx.close(); browser.close()

httpd.shutdown()
print('\nERRORS:', len(errors))
for e in errors[:40]:
    print(' -', e)
print('\nCONSOLE (last 20):')
for c in console_all[-20:]:
    print(' -', c)
