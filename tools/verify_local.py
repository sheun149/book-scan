"""책 스캔 로컬 검증 — 가짜 카메라로 ①실시간 책 영역 인식 ②연속 촬영 ③화질 확인

가짜 카메라(canvas.captureStream)에 '종이'를 원하는 위치·크기로 그려 두고
- 책 영역 4점이 책 위치에 따라 따라오는지
- 자동 스캔에서 카메라 화면을 벗어나지 않고 찰칵찰칵 이어 찍히는지
- 저장된 스캔이 원본 해상도(축소·업스케일 없음)인지
를 확인한다.
"""
import http.server, socketserver, threading, os, json, base64, sys
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.chromelibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/work/book-scan'
OUT = '/workspace/downloads/book-scan-local-v2'
PORT = 8163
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
    setRect(x, y, w, h) { st.rect = [x, y, w, h]; paint(); },
    setRot(r) { st.rot = r; paint(); },
    turn() {                          // 책장 넘김 흉내: 살짝 움직였다 멈춘다
      const r = st.rect.slice();
      st.rect = [r[0] + 80, r[1], r[2], r[3]]; paint();
      setTimeout(() => { st.rect = [r[0] + 3, r[1], r[2], r[3]]; paint(); }, 260);
    },
    stream() { return cv.captureStream(20); }
  };
  paint();
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => window.__fakeCam.stream();
})();
""".replace('__IMG__', IMG_B64)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, *a):
        pass


socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), Quiet)
httpd.daemon_threads = True
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/' % PORT

errors, logs, report = [], [], {}
with sync_playwright() as p:
    browser = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required',
                                      '--use-fake-ui-for-media-stream'])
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
    page.wait_for_timeout(1200)
    report['version'] = page.evaluate('window.__bookscan.VERSION')
    shot('01-library.png')

    # 새 책 → 카메라
    page.click('#emptyScan')
    page.wait_for_selector('#sheetNew.on')
    page.fill('#newTitle', '30처방으로 보는 한방병리')
    page.click('#newStart')
    page.wait_for_selector('#s-camera.on')
    page.wait_for_timeout(900)
    page.click('#modeBtn')            # 1면으로 (장당 1페이지 → 배지 0→1→2→3)
    page.wait_for_timeout(1400)

    report['cam'] = page.evaluate("({on:__bookscan.S.cam.on,res:__bookscan.S.cam.res,"
                                 "video:[document.getElementById('cam').videoWidth,"
                                 "document.getElementById('cam').videoHeight]})")

    # ① 책 영역 자동 인식 — 책을 화면 가운데 크게
    page.evaluate("__fakeCam.setRect(95,380,890,1140)")
    page.wait_for_timeout(1200)
    q1 = page.evaluate('__bookscan.S.cam.det && __bookscan.S.cam.det.quad')
    report['det_center'] = q1
    shot('02-camera-detected.png')

    # 책을 왼쪽 위로 작게 옮기면 폴리곤도 따라와야 한다
    page.evaluate("__fakeCam.setRect(60,220,600,860)")
    page.wait_for_timeout(1200)
    q2 = page.evaluate('__bookscan.S.cam.det && __bookscan.S.cam.det.quad')
    report['det_moved'] = q2
    shot('03-camera-detected-moved.png')

    def max_delta(a, b):
        if not a or not b:
            return None
        return round(max(max(abs(a[i][0] - b[i][0]), abs(a[i][1] - b[i][1])) for i in range(4)), 2)
    report['quad_delta'] = max_delta(q1, q2)

    # 인식이 안 될 때(카메라가 어두운 벽만) — 폴리곤이 사라지고 안내만
    page.evaluate("__fakeCam.setRect(400,800,120,150)")
    page.wait_for_timeout(1600)
    report['det_none'] = page.evaluate('__bookscan.S.cam.det && __bookscan.S.cam.det.quad')
    report['hint_none'] = page.evaluate("document.getElementById('camHintTxt').textContent")
    shot('04-camera-nohit.png')

    # ② 연속 촬영 — 넘길 때마다 찰칵, 카메라 화면 유지
    page.evaluate("__fakeCam.setRect(95,380,890,1140)")
    page.wait_for_timeout(2200)
    report['hint_found'] = page.evaluate("document.getElementById('camHintTxt').textContent")
    base = page.evaluate('__bookscan.S.pages.length')
    report['continuous_base'] = base

    seq = []
    for i in range(3):
        page.evaluate('__fakeCam.turn()')
        page.wait_for_function('window.__bookscan.S.pages.length >= %d' % (base + i + 1), timeout=15000)
        page.wait_for_timeout(140)
        st = page.evaluate("({screen:[...document.querySelectorAll('.screen.on')].map(e=>e.id)[0],"
                           "count:document.getElementById('pageCount').textContent,"
                           "pages:__bookscan.S.pages.length, edit:!!window.__bookscan.S.edit,"
                           "phase:__bookscan.S.auto.phase,"
                           "title:document.getElementById('abTitle').textContent,"
                           "sub:document.getElementById('abSub').textContent})")
        seq.append(st)
        print('  shot', i + 1, st)
        shot('05-continuous-%d.png' % (i + 1))
        page.wait_for_timeout(500)
    report['continuous'] = seq

    # 수동 셔터는 보정 화면으로 (한 장씩 다듬는 길)
    page.click('#shutter')
    page.wait_for_selector('#s-edit.on', timeout=8000)
    page.wait_for_timeout(700)
    report['manual_to_edit'] = page.evaluate('!!window.__bookscan.S.edit')
    shot('06-edit-manual.png')
    page.click('#savePage')
    page.wait_for_selector('#s-camera.on', timeout=8000)
    page.wait_for_timeout(900)

    # ③ 화질 — 저장된 페이지의 실제 픽셀 크기와 선명도
    report['pages'] = page.evaluate("""(async () => {
      const p = __bookscan.S.pages.slice();
      const out = [];
      for (const x of p) out.push({w:x.w, h:x.h, bytes:x.size, filter:x.filter});
      return out;
    })()""")
    # 첫 장 blob 을 파일로 떠서 눈으로 확인
    b64 = page.evaluate("""(async () => {
      const all = await __bookscan.api.dbAll('pages');
      const rows = all.slice().sort((a,b)=>a.seq-b.seq);
      const p = rows[0];
      const buf = await p.blob.arrayBuffer();
      let s = ''; const u = new Uint8Array(buf);
      for (let i=0;i<u.length;i+=8192) s += String.fromCharCode.apply(null, u.subarray(i,i+8192));
      return btoa(s);
    })()""")
    with open(os.path.join(OUT, 'scan-page-1.jpg'), 'wb') as f:
        f.write(base64.b64decode(b64))

    # 서재 → 페이지 목록
    page.click('#thumbsBtn')
    page.wait_for_selector('#s-pages.on')
    page.wait_for_timeout(900)
    report['pageList'] = page.evaluate("document.getElementById('pagesSub').textContent")
    shot('07-pages.png')

    report['geometry'] = page.evaluate("({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})")
    ctx.close()
    browser.close()

httpd.shutdown()
print(json.dumps(report, ensure_ascii=False, indent=1))
print('\nERRORS', len(errors))
for e in errors[:25]:
    print(' -', e)
print('\nLOGS tail')
for l in logs[-10:]:
    print(' -', l)
