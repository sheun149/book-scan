import http.server, socketserver, threading, os, json, random
os.environ.setdefault('LD_LIBRARY_PATH','/workspace/.chromelibs')
from playwright.sync_api import sync_playwright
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
    pg.goto('http://127.0.0.1:%d/'%PORT); pg.wait_for_timeout(900)
    print('LIB', json.dumps(pg.evaluate("""()=>{
      const q=s=>document.querySelector(s);
      const cs=s=>{const c=getComputedStyle(q(s));return {pos:c.position,top:c.top,bottom:c.bottom,h:c.height,tr:c.transform,disp:c.display,flex:c.flex,ov:c.overflow,op:c.opacity}};
      const r=s=>{const b=q(s).getBoundingClientRect();return [Math.round(b.y),Math.round(b.height)]};
      return {lib:r('#s-library'), libCS:cs('#s-library'), app:cs('#app'), screenRule:cs('#s-library'),
              parent:q('#s-library').parentElement.id, op:q('#s-library').offsetParent?q('#s-library').offsetParent.id:null};}"""),ensure_ascii=False,indent=1))
    ctx.close(); b.close()
httpd.shutdown()
