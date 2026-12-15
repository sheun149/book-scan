"""라이브(GitHub Pages) 검증 — 실제 HTTPS URL에서 전 기능 확인 + 스크린샷"""
import os, sys, json, random
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.chromelibs')
from playwright.sync_api import sync_playwright

URL = 'https://sheun149.github.io/book-scan/'
OUT = '/workspace/downloads/book-scan-live'
ROOT = '/workspace/work/book-scan'
os.makedirs(OUT, exist_ok=True)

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
    shift(dx) { state.x = dx; paint(); }
  };
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => canvas.captureStream(15);
})();
"""

errors, logs = [], []
report = {}
with sync_playwright() as p:
    browser = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, accept_downloads=True)
    page = ctx.new_page()
    page.add_init_script(FAKE_CAM)
    page.on('console', lambda m: (logs.append(m.type + ': ' + m.text),
                                  errors.append('console.' + m.type + ': ' + m.text) if m.type == 'error' else None))
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))

    def shot(n):
        page.screenshot(path=os.path.join(OUT, n)); print('shot', n)

    page.goto(URL, wait_until='load')
    page.wait_for_timeout(1800)
    report['boot'] = page.evaluate("({screens:[...document.querySelectorAll('.screen.on')].map(e=>e.id),font:document.fonts.check('700 16px Pretendard')})")
    shot('01-library-empty.png')

    # 새 책
    page.click('#emptyScan'); page.wait_for_selector('#sheetNew.on')
    page.fill('#newTitle', '30처방으로 보는 한방병리')
    page.click('#newStart'); page.wait_for_selector('#s-camera.on')
    page.wait_for_timeout(2000)

    # 카메라에 책 사진을 올리고 자동 넘김 흉내
    page.evaluate("window.__fakeCam.load('tools/page-042.png')")
    page.wait_for_timeout(1500)
    report['camera'] = page.evaluate("({cam:window.__bookscan.S.cam.on, motion:+window.__bookscan.S.auto.motion.toFixed(2), phase:window.__bookscan.S.auto.phase})")
    shot('02-camera-auto.png')
    page.evaluate("window.__fakeCam.flip()"); page.wait_for_timeout(300)
    page.evaluate("window.__fakeCam.shift(0)")
    page.wait_for_selector('#s-edit.on', timeout=10000)
    page.wait_for_timeout(700)
    report['autoCapture'] = page.evaluate("({detected:window.__bookscan.S.edit.detected, split:window.__bookscan.S.edit.split, quad:window.__bookscan.S.edit.quad})")
    shot('03-edit-auto.png')

    # 코너 드래그 + 필터
    box = page.query_selector('#pgframe').bounding_box()
    page.mouse.move(box['x'] + box['width'] * 0.985, box['y'] + box['height'] * 0.985)
    page.mouse.down(); page.mouse.move(box['x'] + box['width'] * 0.95, box['y'] + box['height'] * 0.95, steps=8); page.mouse.up()
    page.wait_for_timeout(400)
    report['quadDragged'] = page.evaluate('window.__bookscan.S.edit.quad[2]')
    page.click('.fitem[data-f="mono"]'); page.wait_for_timeout(500); shot('04-edit-mono.png')
    page.click('.fitem[data-f="doc"]'); page.wait_for_timeout(400)
    page.click('#detectPill'); page.wait_for_timeout(700); shot('05-edit-warp.png')
    page.click('#detectPill'); page.wait_for_timeout(400)

    page.click('#savePage'); page.wait_for_selector('#s-camera.on', timeout=8000)
    page.wait_for_timeout(800)
    report['afterAutoSave'] = page.evaluate("({pages:window.__bookscan.S.pages.length, count:document.getElementById('pageCount').textContent})")

    # 사진 불러오기 (1면)
    page.set_input_files('#fileInput', os.path.join(ROOT, 'tools/page-042.png'))
    page.wait_for_selector('#s-edit.on', timeout=10000); page.wait_for_timeout(700)
    if page.evaluate('window.__bookscan.S.edit.split'):
        page.click('#splitPill'); page.wait_for_timeout(500)
    page.click('#editDone'); page.wait_for_selector('#s-pages.on', timeout=8000)
    page.wait_for_timeout(600)
    report['afterSingle'] = page.evaluate('window.__bookscan.S.pages.length')

    # 펼친 책 사진 (양면)
    page.click('#addPages'); page.wait_for_selector('#s-camera.on'); page.wait_for_timeout(1200)
    page.set_input_files('#fileInput', os.path.join(ROOT, 'tools/spread-photo.jpg'))
    page.wait_for_selector('#s-edit.on', timeout=10000); page.wait_for_timeout(1000)
    shot('06-edit-spread.png')
    page.click('#editDone'); page.wait_for_selector('#s-pages.on', timeout=10000)
    page.wait_for_timeout(800)
    report['pages'] = page.evaluate('window.__bookscan.S.pages.length')
    shot('07-pages.png')

    # OCR
    page.click('#ocrBtn'); page.wait_for_selector('#sheetOcr.on')
    page.wait_for_function('window.__bookscan.S.ocr.running === true', timeout=20000)
    page.wait_for_function('window.__bookscan.S.ocr.running === false', timeout=300000)
    page.wait_for_timeout(700)
    report['ocr'] = page.evaluate("(()=>{const t=[...document.querySelectorAll('#ocrText p')].map(e=>e.textContent).join('\\n');return {chars:t.length, sample:t.slice(0,180), pages:window.__bookscan.S.ocr.results.length};})()")
    shot('08-ocr.png')

    # txt
    with page.expect_download() as d1:
        page.click('#ocrTxt')
    txt = os.path.join(OUT, 'ocr.txt'); d1.value.save_as(txt)
    report['txtBytes'] = os.path.getsize(txt)

    # PDF
    page.click('#ocrPdf'); page.wait_for_selector('#sheetPdf.on'); page.wait_for_timeout(500)
    shot('09-pdf-sheet.png')
    with page.expect_download(timeout=120000) as d2:
        page.click('#makePdf')
    pdf = os.path.join(OUT, 'export.pdf'); d2.value.save_as(pdf)
    report['pdf'] = {'bytes': os.path.getsize(pdf), 'name': d2.value.suggested_filename}

    # 새로고침 후 유지
    page.wait_for_timeout(600)
    page.reload(wait_until='load'); page.wait_for_timeout(2000)
    report['persisted'] = page.evaluate("(async()=>{const b=await window.__bookscan.api.dbAll('books');const p=await window.__bookscan.api.dbAll('pages');return {books:b.map(x=>[x.title,x.pageIds.length]),pages:p.length};})()")
    shot('10-library-after-reload.png')
    page.click('.bookcard'); page.wait_for_selector('#s-pages.on'); page.wait_for_timeout(1000)
    report['reopenedPages'] = page.evaluate('window.__bookscan.S.pages.length')
    shot('11-pages-after-reload.png')

    # 설정 시트
    page.click('#bookMenu'); page.wait_for_timeout(600); shot('12-book-menu.png')
    page.click('#sheetBook [data-close]'); page.wait_for_timeout(400)
    page.click('#pagesBack'); page.wait_for_selector('#s-library.on'); page.wait_for_timeout(500)
    page.click('#libMoreBtn'); page.wait_for_timeout(700); shot('13-settings.png')

    report['geometry'] = page.evaluate("({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})")
    report['sw'] = page.evaluate("(async()=>{const r=await navigator.serviceWorker.getRegistration();return r? (r.active? 'active':'installing') : 'none';})()")
    ctx.close(); browser.close()

print(json.dumps(report, ensure_ascii=False, indent=1))
print('\nERRORS', len(errors))
for e in errors[:30]: print(' -', e)
print('\nLOGS tail')
for l in logs[-12:]: print(' -', l)
