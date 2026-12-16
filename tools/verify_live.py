"""라이브(GitHub Pages) 검증 — 고정 가이드 판.

실제 HTTPS URL에서 v1.2.0(고정 네모 가이드 복구)을 확인하고 스크린샷을 남긴다.
- 가이드 네모가 화면 폭의 88~92%로 크게 뜨는지(1면 3:4·2면 가로형), 2면 중앙 점선·안내 문구
- 자동 스캔 연속 촬영 — 1장 → 넘김 → 2장 → 넘김 → 3장, 카메라 화면 유지 + 배지 증가
- 저장된 스캔 화질 — 가이드 영역이 센서 픽셀 그대로(늘리지 않음) 저장되는지 + 선명도(라플라시안 분산)

가짜 카메라는 canvas.captureStream()으로 '종이'를 그린다. 가이드 위치를 읽어 그 자리에 딱 맞춰 놓고
넘김(좌우 이동 → 정지)을 흉내 낸다.

    python3 tools/verify_live.py
    BOOKSCAN_URL=http://127.0.0.1:8163/ python3 tools/verify_live.py   # 로컬 확인
"""
import os, sys, json, base64, statistics
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.chromelibs')
from playwright.sync_api import sync_playwright

URL = os.environ.get('BOOKSCAN_URL', 'https://sheun149.github.io/book-scan/')
OUT = os.environ.get('BOOKSCAN_OUT', '/workspace/downloads/book-scan-live-v3')
ROOT = '/workspace/work/book-scan'
os.makedirs(OUT, exist_ok=True)

# 로컬 URL로 돌려볼 때는 이 프로세스가 직접 정적 서버를 띄운다(라이브 검증은 그냥 넘어감)
if '127.0.0.1' in URL or 'localhost' in URL:
    import http.server, socketserver, threading
    from urllib.parse import urlparse
    _port = urlparse(URL).port or 8163

    class _Quiet(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=ROOT, **kw)

        def log_message(self, *a):
            pass

    socketserver.ThreadingTCPServer.allow_reuse_address = True
    _httpd = socketserver.ThreadingTCPServer(('127.0.0.1', _port), _Quiet)
    _httpd.daemon_threads = True
    threading.Thread(target=_httpd.serve_forever, daemon=True).start()

IMG_B64 = base64.b64encode(open(os.path.join(ROOT, 'tools/page-042.png'), 'rb').read()).decode()

FAKE = r"""
(() => {
  const IMG = 'data:image/png;base64,__IMG__';
  const W = 1080, H = 1920;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const st = { rect: [95, 380, 890, 1140], rot: -0.02, img: null };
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
    setRect(x, y, w, h) { st.rect = [x, y, w, h]; paint(); },
    /* 책을 가이드 네모에 딱 맞춰 놓는다 */
    fitGuide() {
      const r = window.__bookscan.api.guideRectVideo();
      if (r) { st.rect = [Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h)]; paint(); }
      return st.rect;
    },
    /* 책장 넘김 흉내 — 책이 옆으로 크게 움직였다가 제자리로 돌아와 멈춘다 */
    turn() {
      const r = st.rect.slice();
      st.rect = [r[0] + 150, r[1] + 30, r[2], r[3]]; paint();
      setTimeout(() => { st.rect = [r[0] + 4, r[1], r[2], r[3]]; paint(); }, 320);
    },
    stream() { return cv.captureStream(20); }
  };
  paint();
  setInterval(paint, 60);          /* 카메라처럼 계속 프레임을 내보낸다 */
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => window.__fakeCam.stream();
})();
""".replace('__IMG__', IMG_B64)

errors, logs, report = [], [], {}


def laplacian_var(path):
    try:
        import numpy as np
        from PIL import Image
        from numpy.lib.stride_tricks import sliding_window_view
        g = np.asarray(Image.open(path).convert('L'), dtype=np.float64)
        k = np.array([[0, 1, 0], [1, -4, 1], [0, 1, 0]], dtype=np.float64)
        lap = (sliding_window_view(g, (3, 3)) * k).sum(axis=(-1, -2))
        return round(float(lap.var()), 1)
    except Exception as e:                      # noqa: BLE001
        return 'n/a (%s)' % e


GEOM = """(() => {
  const g = document.getElementById('camGuide');
  const r = g.getBoundingClientRect();
  const st = document.getElementById('camStage').getBoundingClientRect();
  const top = document.querySelector('.cam-top').getBoundingClientRect();
  const foot = document.querySelector('.cam-foot').getBoundingClientRect();
  const cs = getComputedStyle(g);
  const div = g.querySelector('.gdiv');
  const label = document.getElementById('guideLabel');
  return {
    visible: cs.display !== 'none',
    stage: {w: Math.round(st.width), h: Math.round(st.height)},
    guide: {x: Math.round(r.left - st.left), y: Math.round(r.top - st.top),
            w: Math.round(r.width), h: Math.round(r.height)},
    widthPct: +(r.width / st.width * 100).toFixed(1),
    ratio: +(r.width / r.height).toFixed(3),
    freeTop: Math.round(top.bottom - st.top), freeBottom: Math.round(foot.top - st.top),
    dividerShown: div ? getComputedStyle(div).display !== 'none' : false,
    labelShown: label ? getComputedStyle(label).display !== 'none' : false,
    labelText: label ? label.textContent : '',
    hint: document.getElementById('camHintTxt').textContent,
    videoRect: window.__bookscan.api.guideRectVideo(),
    video: [document.getElementById('cam').videoWidth, document.getElementById('cam').videoHeight]
  };
})()"""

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

    def set_mode(mode):
        if page.evaluate('__bookscan.S.settings.mode') != mode:
            page.click('#modeBtn')
            page.wait_for_function("window.__bookscan.S.settings.mode === '%s'" % mode)
            page.wait_for_timeout(400)

    def settle(ms=2600):
        """카메라를 가만히 둬서 (혹시 남은) 자동 촬영이 끝나기를 기다린다"""
        page.evaluate('__fakeCam.fitGuide()')
        page.wait_for_timeout(ms)
        return page.evaluate('__bookscan.S.pages.length')

    page.goto(URL, wait_until='load')
    page.wait_for_timeout(1600)
    report['url'] = URL
    report['version'] = page.evaluate('window.__bookscan.VERSION')
    report['sw'] = page.evaluate("(async () => { const r = await navigator.serviceWorker.getRegistration();"
                                 " return r && r.active ? r.active.scriptURL : null; })()")
    report['sw_cache'] = page.evaluate("(async () => { const ks = await caches.keys(); return ks; })()")
    shot('01-library.png')

    page.click('#emptyScan')
    page.wait_for_selector('#sheetNew.on')
    page.fill('#newTitle', '30처방으로 보는 한방병리')
    page.click('#newStart')
    page.wait_for_selector('#s-camera.on')
    page.wait_for_function('window.__bookscan.S.cam.res.w > 0', timeout=20000)
    page.wait_for_timeout(900)

    # ① 고정 가이드 — 기본 2면(가로형)
    set_mode('spread')
    report['cam'] = page.evaluate("({on:__bookscan.S.cam.on, res:__bookscan.S.cam.res,"
                                 "video:[document.getElementById('cam').videoWidth,"
                                 "document.getElementById('cam').videoHeight]})")
    page.evaluate('__fakeCam.setRect(95,380,890,1140)')
    page.wait_for_timeout(700)
    report['guide_spread'] = page.evaluate(GEOM)
    shot('02-guide-spread.png')

    # 책을 가이드에 맞춰 놓았을 때
    page.evaluate('__fakeCam.fitGuide()')
    page.wait_for_timeout(900)
    shot('03-guide-spread-filled.png')

    # ② 1면(세로형 3:4)
    set_mode('single')
    report['guide_single'] = page.evaluate(GEOM)
    page.evaluate('__fakeCam.fitGuide()')
    page.wait_for_timeout(900)
    shot('04-guide-single.png')

    # ③ 연속 자동 촬영 — 1장 → 넘김 → 2장 → 넘김 → 3장
    base = settle()
    report['continuous_base'] = base
    seq = []
    for i in range(3):
        page.evaluate('__fakeCam.turn()')
        page.wait_for_function('window.__bookscan.S.pages.length >= %d' % (base + i + 1), timeout=25000)
        page.wait_for_timeout(180)
        st = page.evaluate("""({screen:[...document.querySelectorAll('.screen.on')].map(e=>e.id)[0],
            count:document.getElementById('pageCount').textContent,
            pages:__bookscan.S.pages.length,
            edit:!!window.__bookscan.S.edit,
            phase:__bookscan.S.auto.phase,
            title:document.getElementById('abTitle').textContent,
            sub:document.getElementById('abSub').textContent,
            camOn:__bookscan.S.cam.on,
            sinceShot:Math.round(performance.now()-__bookscan.S.auto.shootAt)})""")
        seq.append(st)
        report['save_ms_%d' % (i + 1)] = st['sinceShot']
        print('  shot', i + 1, st)
        shot('05-continuous-%d.png' % (i + 1))
        page.wait_for_timeout(800)
    report['continuous'] = seq

    # ④ 저장 화질 — 가이드 영역 픽셀 그대로인지(늘리지 않음) + 선명도
    b64 = page.evaluate("""(async () => {
      const all = await __bookscan.api.dbAll('pages');
      const rows = all.slice().sort((a,b)=>a.seq-b.seq);
      const p = rows[rows.length-1];
      const buf = await p.blob.arrayBuffer();
      let s = ''; const u = new Uint8Array(buf);
      for (let i=0;i<u.length;i+=8192) s += String.fromCharCode.apply(null, u.subarray(i,i+8192));
      return btoa(s);
    })()""")
    last_path = os.path.join(OUT, 'scan-last-page.jpg')
    with open(last_path, 'wb') as f:
        f.write(base64.b64decode(b64))

    pages = page.evaluate("""(() => __bookscan.S.pages.map(x => ({w:x.w, h:x.h, kb:Math.round((x.size||0)/1024), f:x.filter})))()""")
    gr = report['guide_single']['videoRect']
    report['pages'] = pages
    report['page_vs_guide'] = {
        'guide_video_px': {'w': round(gr['w']), 'h': round(gr['h'])},
        'saved_px': {'w': pages[-1]['w'], 'h': pages[-1]['h']},
        'no_upscale': abs(pages[-1]['w'] - gr['w']) <= 4 and abs(pages[-1]['h'] - gr['h']) <= 4,
    }
    report['sharpness_laplacian'] = {'last_page': laplacian_var(last_path)}

    # ⑤ 2면은 한 번에 두 장(좌·우)으로 나뉘어 저장
    set_mode('spread')
    base2 = settle()
    page.evaluate('__fakeCam.turn()')
    try:
        page.wait_for_function('window.__bookscan.S.pages.length >= %d' % (base2 + 2), timeout=25000)
        report['spread_split'] = {'before': base2, 'after': page.evaluate('__bookscan.S.pages.length'), 'two_pages': True}
    except Exception:
        report['spread_split'] = {'before': base2, 'after': page.evaluate('__bookscan.S.pages.length'), 'two_pages': False}
    page.wait_for_timeout(600)
    shot('06-spread-after-capture.png')

    # ⑥ 수동 셔터 → 보정 화면 → 저장하면 카메라로 복귀
    set_mode('single')
    settle()
    page.click('#shutter')
    page.wait_for_selector('#s-edit.on', timeout=12000)
    page.wait_for_timeout(700)
    report['manual_edit'] = page.evaluate("({open:!!window.__bookscan.S.edit,"
                                          "quad:window.__bookscan.S.edit.quad,"
                                          "w:window.__bookscan.S.edit.src.width,h:window.__bookscan.S.edit.src.height})")
    shot('07-edit-manual.png')
    page.click('#savePage')
    page.wait_for_selector('#s-camera.on', timeout=15000)
    page.wait_for_timeout(1000)
    report['after_manual'] = page.evaluate("({screen:[...document.querySelectorAll('.screen.on')].map(e=>e.id)[0],"
                                           "pages:__bookscan.S.pages.length,camOn:__bookscan.S.cam.on})")

    report['pageList'] = page.evaluate("document.getElementById('pageCount').textContent")
    page.click('#thumbsBtn')
    page.wait_for_selector('#s-pages.on')
    page.wait_for_timeout(900)
    shot('08-pages.png')

    report['geometry'] = page.evaluate("({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})")
    report['motion'] = page.evaluate("({motion:__bookscan.S.auto.motion, floor:__bookscan.S.auto.floor,"
                                     " moveT:__bookscan.S.auto.moveT, stillT:__bookscan.S.auto.stillT})")
    ctx.close()
    browser.close()

print(json.dumps(report, ensure_ascii=False, indent=1))
print('\nERRORS', len(errors))
for e in errors[:25]:
    print(' -', e)
print('\nLOGS tail')
for l in logs[-10:]:
    print(' -', l)
