import os
os.environ.setdefault('LD_LIBRARY_PATH','/workspace/.chromelibs')
from playwright.sync_api import sync_playwright
URL='https://sheun149.github.io/book-scan/'
FAKE=open('/workspace/work/book-scan/tools/verify_live.py',encoding='utf-8').read().split('FAKE_CAM = r"""')[1].split('"""')[0]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
    pg=ctx.new_page(); pg.on('pageerror',lambda e:print('ERR',e))
    pg.add_init_script(FAKE)
    pg.goto(URL); pg.wait_for_timeout(1000)
    print(pg.evaluate("""async()=>{
      const t0=performance.now();
      const s=await navigator.mediaDevices.getUserMedia({video:true});
      const got=performance.now()-t0;
      const v=document.createElement('video'); v.muted=true; v.playsInline=true; v.srcObject=s;
      let playErr=null, played=false;
      try{ await Promise.race([v.play().then(()=>{played=true;}), new Promise((_,x)=>setTimeout(()=>x(new Error('play timeout')),4000))]); }catch(e){playErr=String(e);}
      await new Promise(r=>setTimeout(r,600));
      return {got, tracks:s.getTracks().map(t=>[t.kind,t.readyState,t.label]), playErr, played, vw:v.videoWidth, vh:v.videoHeight};
    }"""))
    ctx.close(); b.close()
