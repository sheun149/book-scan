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
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844})
    pg=ctx.new_page(); pg.goto('http://127.0.0.1:%d/'%PORT); pg.wait_for_timeout(800)
    res=pg.evaluate("""async () => {
      const meta={workerPath:'vendor/tesseract/worker.min.js',corePath:'vendor/tesseract/tesseract-core-simd-lstm.wasm.js',langPath:'tessdata'};
      const w=await Tesseract.createWorker(['kor','eng'],1,meta);
      const out={};
      const img=new Image(); img.src='tools/page-042.png'; await new Promise(r=>img.onload=r);
      const mk=(scale,filter)=>{const c=document.createElement('canvas');c.width=img.width*scale;c.height=img.height*scale;const x=c.getContext('2d');x.drawImage(img,0,0,c.width,c.height);
        if(filter){const d=x.getImageData(0,0,c.width,c.height);return c;}
        return c;};
      // 원본 배율별
      for(const scale of [0.7,1.0,1.6]){
        await w.setParameters({tessedit_pageseg_mode:'3', preserve_interword_spaces:'1'});
        const r=await w.recognize(mk(scale));
        out['scale'+scale]={text:r.data.text.slice(0,400), conf:r.data.confidence};
      }
      // psm 6 + 1.6배
      await w.setParameters({tessedit_pageseg_mode:'6'});
      const r6=await w.recognize(mk(1.6));
      out['psm6_1.6']={text:r6.data.text.slice(0,400), conf:r6.data.confidence};
      // 문서 필터 적용본
      await w.setParameters({tessedit_pageseg_mode:'3'});
      const small=(()=>{const c=document.createElement('canvas');const s=1.6;c.width=img.width*s;c.height=img.height*s;c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c;})();
      const filt=window.__bookscan.api.applyOps(small,{filter:'doc',curve:0,shade:0});
      const rf=await w.recognize(filt);
      out['docfilter_1.6']={text:rf.data.text.slice(0,400), conf:rf.data.confidence};
      await w.terminate();
      return out;
    }""")
    for k,v in res.items():
        print('=====',k,'conf',round(v['conf'],1))
        print(v['text'])
    ctx.close(); b.close()
httpd.shutdown()
