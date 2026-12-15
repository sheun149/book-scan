import http.server, socketserver, threading, os, random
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
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}); pg=ctx.new_page()
    pg.goto('http://127.0.0.1:%d/'%PORT); pg.wait_for_timeout(700)
    res=pg.evaluate("""async () => {
      const meta={workerPath:'vendor/tesseract/worker.min.js',corePath:'vendor/tesseract/tesseract-core-simd-lstm.wasm.js',langPath:'tessdata'};
      const w=await Tesseract.createWorker(['kor','chi_tra','eng'],1,meta);
      const img=new Image(); img.src='tools/page-042.png'; await new Promise(r=>img.onload=r);
      const scale=1.6; const c=document.createElement('canvas'); c.width=img.width*scale; c.height=img.height*scale;
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      await w.setParameters({tessedit_pageseg_mode:'3', preserve_interword_spaces:'1'});
      const r=await w.recognize(c);
      await w.terminate();
      return {text:r.data.text, conf:r.data.confidence};
    }""")
    print('conf', res['conf']); print(res['text'])
    ctx.close(); b.close()
httpd.shutdown()
