import os
os.environ.setdefault('LD_LIBRARY_PATH','/workspace/.chromelibs')
from playwright.sync_api import sync_playwright
URL='https://sheun149.github.io/book-scan/'
FAKE=open('/workspace/work/book-scan/tools/verify_live.py',encoding='utf-8').read().split('FAKE_CAM = r"""')[1].split('"""')[0]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
    pg=ctx.new_page(); pg.on('pageerror',lambda e:print('ERR',e)); pg.on('console',lambda m:print('LOG',m.type,m.text[:120]))
    pg.add_init_script(FAKE)
    pg.goto(URL); pg.wait_for_timeout(1200)
    print(pg.evaluate("""()=>({
      fakeCam: typeof window.__fakeCam,
      md: !!(navigator.mediaDevices),
      gum: navigator.mediaDevices ? navigator.mediaDevices.getUserMedia.toString().slice(0,60) : null,
      secure: window.isSecureContext,
      origin: location.origin
    })"""))
    ctx.close(); b.close()
