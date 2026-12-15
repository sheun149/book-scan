import http.server, socketserver, threading, os, json
os.environ.setdefault('LD_LIBRARY_PATH','/workspace/.chromelibs')
from playwright.sync_api import sync_playwright
ROOT='/workspace/work/book-scan'; PORT=8137
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*a,**k): super().__init__(*a,directory=ROOT,**k)
    def log_message(self,*a): pass
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),Q); httpd.daemon_threads=True
threading.Thread(target=httpd.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
    pg=ctx.new_page(); pg.on('pageerror',lambda e:print('ERR',e))
    pg.goto('http://127.0.0.1:%d/'%PORT); pg.wait_for_timeout(800)
    pg.click('#emptyScan'); pg.wait_for_selector('#sheetNew.on'); pg.fill('#newTitle','테스트'); pg.click('#newStart')
    pg.wait_for_timeout(600)
    pg.set_input_files('#fileInput', os.path.join(ROOT,'tools/spread-photo.jpg'))
    pg.wait_for_selector('#s-edit.on', timeout=10000); pg.wait_for_timeout(900)
    print(json.dumps(pg.evaluate("""()=>{
      const r=e=>{const b=e.getBoundingClientRect();return [Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)]};
      const cs=e=>getComputedStyle(e);
      const o={};
      o.app=r(document.querySelector('#app'));
      o.screen=r(document.querySelector('#s-edit'));
      o.sbar=r(document.querySelector('#s-edit .sbar'));
      o.hdr=r(document.querySelector('#s-edit .hdr'));
      o.stage=r(document.querySelector('#editStage'));
      o.frame=r(document.querySelector('#pgframe'));
      o.panel=r(document.querySelector('#s-edit .panel'));
      o.scroll=[scrollX,scrollY,document.documentElement.scrollHeight,document.body.scrollHeight];
      o.vv=window.visualViewport?[visualViewport.width,visualViewport.height,visualViewport.offsetTop,visualViewport.scale]:null;
      o.appH=cs(document.querySelector('#app')).height;
      o.confirm=[r(document.querySelector('#sheetConfirm')), cs(document.querySelector('#sheetConfirm')).transform];
      o.sheetNew=[r(document.querySelector('#sheetNew')), cs(document.querySelector('#sheetNew')).transform];
      o.elAt800=(document.elementFromPoint(195,800)||{}).id || (document.elementFromPoint(195,800)||{}).className;
      o.bodyOverflow=cs(document.body).overflow;
      return o;}"""),ensure_ascii=False,indent=1))
    pg.screenshot(path='/workspace/downloads/book-scan-local/diag-edit.png')
    ctx.close(); b.close()
httpd.shutdown()
