"""라이브(GitHub Pages) 검증 — 실제 HTTPS URL에서 세 가지 수정 사항을 확인하고 스크린샷을 남긴다.

① 실시간 책 영역 자동 인식(고정 네모 제거) — 책 위치를 옮기면 4점 폴리곤 좌표가 따라오는지
② 자동 스캔 연속 촬영 — 1장 → 넘김 → 2장 → 넘김 → 3장, 카메라 화면 이탈 없이 배지 0→1→2→3
③ 화질 — 저장된 페이지 픽셀 크기(축소·업스케일 없음) + 선명도(라플라시안 분산)

가짜 카메라는 canvas.captureStream()으로 '종이'를 원하는 위치에 그려 준다.
"""
import os, json, base64, time
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.chromelibs')
from playwright.sync_api import sync_playwright

URL = 'https://sheun149.github.io/book-scan/'
OUT = '/workspace/downloads/book-scan-live-v2'
ROOT = '/workspace/work/book-scan'
os.makedirs(OUT, exist_ok=True)

IMG_B64 = base64.b64encode(open(os.path.join(ROOT, 'tools/page-042.png'), 'rb').read()).decode()

FAKE = r"""
(() => {
  const IMG = 'data:image/png;base64,__IMG__';
  const W = 1080, H = 1920;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const st = { rect: [95, 380, 890, 1140], rot: -0.03, img: null };
  const im = new Image();
  im.onload = () => { st.img = im; paint(); };
  im.src = IMG;
  function paint() {
    ctx.fillStyle = '#241f1a'; ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W * 0.3, H * 0.1, 40, W * 0.3, H * 0.1, W);
    g.addColorStop(0, 'rgba(255,240,210,.18)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const r = st.rect;
    ctx.save();
    ctx.translate(r[0] + r[2] / 2, r[1] + r[3] / 2);
    ctx.rotate(st.rot);
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 26;
    ctx.fillStyle = '#F7F1E2'; ctx.fillRect(-r[2] / 2, -r[3] / 2, r[2], r[3]);
    ctx.shadowBlur = 0;
    if (st.img) {
      const iw = st.img.width, ih = st.img.height;
      const sc = Math.min(r[2] / iw, r[3] / ih);
      ctx.drawImage(st.img, -iw * sc / 2, -ih * sc / 2, iw * sc, ih * sc);
    }
    ctx.restore();
  }
  window.__fakeCam = {
    state: st,
    setRect(x, y, w, h) { st.rect = [x, y, w, h]; },
    turn() {
      const r = st.rect.slice();
      st.rect = [r[0] + 80, r[1], r[2], r[3]];
      setTimeout(() => { st.rect = [r[0] + 3, r[1], r[2], r[3]]; }, 260);
    },
    stream() { return cv.captureStream(20); }
  };
  paint();
  setInterval(paint, 60);          // 카메라처럼 계속 프레임을 내보낸다
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => window.__fakeCam.stream();
})();
""".replace('__IMG__', IMG_B64)

errors, logs, report = [], [], {}

def max_delta(a, b):
    if not a or not b:
        return None
    return round(max(max(abs(a[i][0] - b[i][0]), abs(a[i][1] - b[i][1])) for i in range(4)), 2)

with sync_playwright() as p:
    browser = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, accept_downloads=True)
    page = ctx.new_page()
    page.add_init_script(FAKE)
    page.on('console', lambda m: (logs.append(m.type + ': ' + m.text),
                                  errors.append('console.' + m.type + ': ' + m.text) if m.type == 'error' else None))
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))

    def shot(n):
        page.screenshot(path=os.path.join(OUT, n))
        print('  shot', n)

    page.goto(URL, wait_until='load')
    page.wait_for_timeout(1600)
    report['version'] = page.evaluate('window.__bookscan.VERSION')
    sw = page.evaluate("(async () => { const r = await navigator.serviceWorker.getRegistration();"
                       " return r && r.active ? r.active.scriptURL : null; })()")
    report['sw'] = sw
    shot('01-library.png')

    page.click('#emptyScan')
    page.wait_for_selector('#sheetNew.on')
    page.fill('#newTitle', '30처방으로 보는 한방병리')
    page.click('#newStart')
    page.wait_for_selector('#s-camera.on')
    page.wait_for_function('window.__bookscan.S.cam.res.w > 0', timeout=15000)
    page.click('#modeBtn')             # 1면 — 장당 1페이지
    page.wait_for_timeout(1600)
    report['cam'] = page.evaluate("({on:__bookscan.S.cam.on,res:__bookscan.S.cam.res,"
                                 "video:[document.getElementById('cam').videoWidth,"
                                 "document.getElementById('cam').videoHeight],"
                                 "quad:__bookscan.S.cam.det&&__bookscan.S.cam.det.quad})")

    # ① 책 영역 자동 인식 — 가운데, 그리고 왼쪽 위로 옮기기
    page.evaluate("__fakeCam.setRect(95,380,890,1140)")
    page.wait_for_timeout(1100)
    q1 = page.evaluate('__bookscan.S.cam.det && __bookscan.S.cam.det.quad')
    report['det_center'] = q1
    shot('02-camera-detected.png')

    page.evaluate("__fakeCam.setRect(60,220,600,860)")
    page.wait_for_timeout(1100)
    q2 = page.evaluate('__bookscan.S.cam.det && __bookscan.S.cam.det.quad')
    report['det_moved'] = q2
    report['quad_delta_pct'] = max_delta(q1, q2)
    shot('03-camera-detected-moved.png')

    page.evaluate("__fakeCam.setRect(400,800,120,150)")   # 아주 작은 조각 = 인식 실패 상태
    page.wait_for_timeout(1500)
    report['det_none'] = page.evaluate('__bookscan.S.cam.det && __bookscan.S.cam.det.quad')
    report['hint_none'] = page.evaluate("document.getElementById('camHintTxt').textContent")
    shot('04-camera-nohit.png')

    # ② 연속 촬영
    page.evaluate("__fakeCam.setRect(95,380,890,1140)")
    page.wait_for_timeout(2000)
    report['hint_found'] = page.evaluate("document.getElementById('camHintTxt').textContent")
    base = page.evaluate('__bookscan.S.pages.length')
    report['base_pages'] = base
    seq = []
    for i in range(3):
        page.evaluate('__fakeCam.turn()')
        page.wait_for_function('window.__bookscan.S.pages.length >= %d' % (base + i + 1), timeout=20000)
        page.wait_for_timeout(160)
        st = page.evaluate("({screen:[...document.querySelectorAll('.screen.on')].map(e=>e.id)[0],"
                           "count:document.getElementById('pageCount').textContent,"
                           "pages:__bookscan.S.pages.length,"
                           "edit:!!window.__bookscan.S.edit,"
                           "phase:__bookscan.S.auto.phase,"
                           "title:document.getElementById('abTitle').textContent,"
                           "sub:document.getElementById('abSub').textContent,"
                           "camOn:__bookscan.S.cam.on,"
                           "sinceShot:Math.round(performance.now()-__bookscan.S.auto.shootAt)})")
        seq.append(st)
        report['save_ms_%d' % (i + 1)] = st['sinceShot']
        print('  shot', i + 1, st)
        shot('05-continuous-%d.png' % (i + 1))
        page.wait_for_timeout(700)
    report['continuous'] = seq

    # 수동 셔터 → 보정 화면(한 장씩 다듬는 길) → 저장하면 카메라로 복귀
    page.click('#shutter')
    page.wait_for_selector('#s-edit.on', timeout=10000)
    page.wait_for_timeout(800)
    report['manual_edit'] = page.evaluate("({open:!!window.__bookscan.S.edit,"
                                          "detected:window.__bookscan.S.edit.detected,"
                                          "quad:window.__bookscan.S.edit.quad})")
    shot('06-edit-manual.png')
    page.click('#savePage')
    page.wait_for_selector('#s-camera.on', timeout=12000)
    page.wait_for_timeout(1200)
    report['after_manual'] = page.evaluate("({screen:[...document.querySelectorAll('.screen.on')].map(e=>e.id)[0],"
                                           "pages:__bookscan.S.pages.length,camOn:__bookscan.S.cam.on})")

    # ③ 화질 — 저장된 페이지 픽셀·용량
    report['pages'] = page.evaluate("""(() => __bookscan.S.pages.map(x => ({w:x.w,h:x.h,kb:Math.round((x.size||0)/1024),f:x.filter})))()""")

    b64 = page.evaluate("""(async () => {
      const all = await __bookscan.api.dbAll('pages');
      const rows = all.slice().sort((a,b)=>a.seq-b.seq);
      const p = rows[rows.length-1];
      const buf = await p.blob.arrayBuffer();
      let s = ''; const u = new Uint8Array(buf);
      for (let i=0;i<u.length;i+=8192) s += String.fromCharCode.apply(null, u.subarray(i,i+8192));
      return btoa(s);
    })()""")
    with open(os.path.join(OUT, 'scan-last-page.jpg'), 'wb') as f:
        f.write(base64.b64decode(b64))

    # 페이지 목록 / OCR 한 장 (읽히는지)
    page.click('#thumbsBtn')
    page.wait_for_selector('#s-pages.on')
    page.wait_for_timeout(900)
    report['pageList'] = page.evaluate("document.getElementById('pagesSub').textContent")
    shot('07-pages.png')

    page.evaluate("__bookscan.api.dbAll('pages')")
    page.click('#ocrBtn')
    page.wait_for_selector('#sheetOcr.on')
    page.wait_for_function('window.__bookscan.S.ocr.running === true', timeout=25000)
    page.wait_for_function('window.__bookscan.S.ocr.running === false', timeout=420000)
    page.wait_for_timeout(600)
    report['ocr'] = page.evaluate("""(() => {
      const t = [...document.querySelectorAll('#ocrText p')].map(e => e.textContent).join('\\n');
      return {pages: __bookscan.S.ocr.results.length, chars: t.length, sample: t.slice(0, 220)};
    })()""")
    shot('08-ocr.png')

    report['geometry'] = page.evaluate("({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})")
    ctx.close()
    browser.close()

print(json.dumps(report, ensure_ascii=False, indent=1))
print('\nERRORS', len(errors))
for e in errors[:25]:
    print(' -', e)
print('\nLOGS tail')
for l in logs[-10:]:
    print(' -', l)
