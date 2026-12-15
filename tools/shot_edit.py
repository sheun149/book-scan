import http.server, socketserver, threading, os, json, random
os.environ.setdefault('LD_LIBRARY_PATH','/workspace/.chromelibs')
from playwright.sync_api import sync_playwright
ROOT='/workspace/work/book-scan'; OUT='/workspace/downloads/book-scan-local'; PORT=random.randint(8200,8999)
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*a,**k): super().__init__(*a,directory=ROOT,**k)
    def log_message(self,*a): pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),Q); httpd.daemon_threads=True
threading.Thread(target=httpd.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
    pg=ctx.new_page(); pg.on('pageerror',lambda e:print('ERR',e))
    pg.goto('http://127.0.0.1:%d/'%PORT); pg.wait_for_timeout(800)
    pg.click('#emptyScan'); pg.wait_for_selector('#sheetNew.on'); pg.fill('#newTitle','30처방으로 보는 한방병리'); pg.click('#newStart')
    pg.wait_for_timeout(500)
    pg.set_input_files('#fileInput', os.path.join(ROOT,'tools/spread-photo.jpg'))
    pg.wait_for_selector('#s-edit.on', timeout=10000); pg.wait_for_timeout(900)
    pg.click('#detectPill'); pg.wait_for_timeout(900)
    print(json.dumps(pg.evaluate("""()=>{const e=window.__bookscan.S.edit;const f=document.querySelector('#pgframe');const c=document.querySelector('#editCanvas');
      return {frame:[f.clientWidth,f.clientHeight],canvas:[c.width,c.height],warp:e.warpPrev?[e.warpPrev.width,e.warpPrev.height]:null,small:[e.small.width,e.small.height],view:e.view,quad:e.quad};}"""),ensure_ascii=False))
    pg.screenshot(path=os.path.join(OUT,'x-warp.png'))
    pg.click('#detectPill'); pg.wait_for_timeout(700)
    pg.screenshot(path=os.path.join(OUT,'x-src.png'))
    ctx.close(); b.close()
httpd.shutdown()
