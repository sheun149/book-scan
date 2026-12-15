import http.server, socketserver, threading, os, json
os.environ.setdefault('LD_LIBRARY_PATH','/workspace/.chromelibs')
from playwright.sync_api import sync_playwright
import random
ROOT='/workspace/work/book-scan'; PORT=random.randint(8200,8999)
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*a,**k): super().__init__(*a,directory=ROOT,**k)
    def log_message(self,*a): pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),Q); httpd.daemon_threads=True
threading.Thread(target=httpd.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
    pg=ctx.new_page()
    pg.goto('http://127.0.0.1:%d/'%PORT); pg.wait_for_timeout(800)
    pg.click('#emptyScan'); pg.wait_for_selector('#sheetNew.on'); pg.fill('#newTitle','테스트'); pg.click('#newStart')
    pg.wait_for_timeout(600)
    pg.set_input_files('#fileInput', os.path.join(ROOT,'tools/spread-photo.jpg'))
    pg.wait_for_selector('#s-edit.on', timeout=10000); pg.wait_for_timeout(800)
    pg.click('#editDone'); pg.wait_for_selector('#s-pages.on'); pg.wait_for_timeout(700)
    print(json.dumps(pg.evaluate("""()=>{
      const r=e=>{const b=e.getBoundingClientRect();return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)}};
      const q=s=>document.querySelector(s);
      return {
        app:r(q('#app')), screen:r(q('#s-pages')),
        sbar:r(q('#s-pages .sbar')), hdr:r(q('#s-pages .hdr')),
        body:r(q('#s-pages .pages-body')), acts:r(q('#s-pages .bottom-actions')),
        sbarH:getComputedStyle(q('#s-pages .sbar')).height,
        sbarFlex:getComputedStyle(q('#s-pages .sbar')).flex,
        scrollY:scrollY, docEl:document.documentElement.getBoundingClientRect().height,
        sheets:[...document.querySelectorAll('.sheet')].map(s=>[s.id,Math.round(s.getBoundingClientRect().y),Math.round(s.getBoundingClientRect().height)]),
        confirmCS:getComputedStyle(q('#sheetConfirm')).visibility
      };}"""),ensure_ascii=False,indent=1))
    pg.screenshot(path='/workspace/downloads/book-scan-local/diag-pages.png')
    ctx.close(); b.close()
httpd.shutdown()
