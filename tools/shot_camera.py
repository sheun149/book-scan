import http.server, socketserver, threading, os, random
os.environ.setdefault('LD_LIBRARY_PATH','/workspace/.chromelibs')
from playwright.sync_api import sync_playwright
ROOT='/workspace/work/book-scan'; OUT='/workspace/downloads/book-scan-local'; PORT=random.randint(8200,8999)
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*a,**k): super().__init__(*a,directory=ROOT,**k)
    def log_message(self,*a): pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),Q); httpd.daemon_threads=True
threading.Thread(target=httpd.serve_forever,daemon=True).start()
FAKE=open('tools/verify_live.py',encoding='utf-8').read().split('FAKE_CAM = r"""')[1].split('"""')[0]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
    pg=ctx.new_page(); pg.add_init_script(FAKE); pg.on('pageerror',lambda e:print('ERR',e))
    pg.goto('http://127.0.0.1:%d/'%PORT); pg.wait_for_timeout(900)
    pg.click('#emptyScan'); pg.wait_for_selector('#sheetNew.on'); pg.fill('#newTitle','30처방으로 보는 한방병리'); pg.click('#newStart')
    pg.wait_for_selector('#s-camera.on'); pg.wait_for_timeout(1800)
    pg.screenshot(path=os.path.join(OUT,'y-camera-spread.png'))
    pg.evaluate("window.__fakeCam.flip()"); pg.wait_for_timeout(300); pg.evaluate("window.__fakeCam.shift(0)")
    pg.wait_for_selector('#s-edit.on', timeout=9000); pg.wait_for_timeout(800)
    pg.click('#detectPill'); pg.wait_for_timeout(900)
    pg.screenshot(path=os.path.join(OUT,'y-edit-warp.png'))
    pg.click('#detectPill'); pg.wait_for_timeout(300)
    pg.click('#savePage'); pg.wait_for_selector('#s-camera.on'); pg.wait_for_timeout(900)
    pg.click('#thumbsBtn'); pg.wait_for_selector('#s-pages.on'); pg.wait_for_timeout(800)
    pg.screenshot(path=os.path.join(OUT,'y-pages.png'))
    ctx.close(); b.close()
httpd.shutdown()
