import http.server, socketserver, threading, os, functools, json
os.environ.setdefault('LD_LIBRARY_PATH','/workspace/.chromelibs')
from playwright.sync_api import sync_playwright
ROOT='/workspace/work/book-scan'; PORT=8131
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*a,**k): super().__init__(*a,directory=ROOT,**k)
    def log_message(self,*a): pass
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),Q); httpd.daemon_threads=True
threading.Thread(target=httpd.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
    pg=ctx.new_page()
    pg.on('pageerror',lambda e:print('ERR',e))
    pg.goto('http://127.0.0.1:%d/'%PORT); pg.wait_for_timeout(900)
    pg.evaluate("""()=>{const s=window.__bookscan; s.S.book={id:'x',title:'t',pageIds:[]}; s.api.window; }""")
    pg.evaluate("window.__bookscan.api.openCamera()")
    pg.wait_for_timeout(1500)
    print(json.dumps(pg.evaluate("""()=>{
      const r=e=>{const b=e.getBoundingClientRect();return [Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)]};
      const out={};
      ['#app','#s-camera','#camStage','#viewwrap','#guide','.gc.tl','.gc.br','#cam','#autocard','#camFallback'].forEach(k=>{const e=document.querySelector(k); out[k]=e?r(e):null;});
      out.sheets=[...document.querySelectorAll('.sheet')].map(s=>[s.id,getComputedStyle(s).transform,r(s),s.className]);
      out.viewport=[innerWidth,innerHeight];
      out.screenOn=[...document.querySelectorAll('.screen.on')].map(e=>e.id);
      return out;}"""),ensure_ascii=False,indent=1))
    pg.screenshot(path='/workspace/downloads/book-scan-local/diag-camera.png')
    ctx.close(); b.close()
httpd.shutdown()
