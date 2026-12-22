"""Browser test: synthetic data only. Requires Playwright/Chromium and npm dependencies."""
import json, tempfile, subprocess, os, time, urllib.request, socket, base64
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with socket.socket() as sock:
 sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
base=f'http://127.0.0.1:{port}'
with tempfile.TemporaryDirectory() as d:
 p=Path(d);item=dict(id='p1',name='Хліб Бородинський',category='Сухий склад',weight='1',resultUnit='szt',packUnit='szt',qty=14)
 alc=dict(item,id='p2',name='Пиво',category='Алкоголь');items=[item,dict(item,id='p3',name='Сир'),dict(item,id='p4',name='Ковбаса')];today=time.strftime('%Y-%m-%d')
 orders=[dict(id='932',orderNo=932,shop='Wolomin',createdAt='22.12.2026, 10:15:00',status='Нове',items=[alc],cartKind='alcohol'),dict(id='931',orderNo=931,shop='M1',createdAt='22.12.2026, 10:12:00',status='Збирається',items=items,pickingItems={'idx:0':{'status':'present','actualTotal':14},'idx:1':{'status':'absent','actualTotal':0}}),dict(id='930',orderNo=930,shop='M2',createdAt='22.12.2026, 09:45:00',status='Сформовано для друку',pickingFinalizedAt=today,pickingFinalizedMs=int(time.time()*1000),items=items)]
 (p/'db.json').write_text(json.dumps(dict(products=[*items,alc],orders=orders,shops=[dict(id='s1',name='Wolomin',login='test')],sessions={'test-admin':{'admin':True},'test-shop':{'shop':'Wolomin'}})))
 proc=subprocess.Popen(['node',str(root/'server.cjs')],env={**os.environ,'DATA_DIR':d,'UPLOADS_DIR':d+'/uploads','PORT':str(port)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 try:
  for i in range(80):
   try:urllib.request.urlopen(base+'/healthz');break
   except Exception:time.sleep(.1)
  else:raise RuntimeError('server did not start')
  with sync_playwright() as pw:
   b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/lib/chromium/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--single-process','--disable-gpu','--disable-features=VizDisplayCompositor,AudioServiceOutOfProcess'],timeout=6000)
   c=b.new_context(viewport={'width':1366,'height':900});page=c.new_page();page.set_default_timeout(5000);sid='test-admin'
   def route(r):
    if not r.request.url.startswith(base+'/'):return r.abort()
    try:
     req=urllib.request.Request(r.request.url,headers={'Cookie':'sid='+sid})
     with urllib.request.urlopen(req,timeout=4) as resp:r.fulfill(status=resp.status,body=resp.read(),content_type=resp.headers.get('Content-Type','text/plain'))
    except Exception:r.abort()
   page.route('**/*',lambda r:r.abort())
   def load(path):
    req=urllib.request.Request(base+path,headers={'Cookie':'sid='+sid});html=urllib.request.urlopen(req).read().decode();html=html.replace('<head>','<head><base href="'+base+path+'">',1)
    for logo in root.glob('*.webp'):html=html.replace('/'+logo.name,'data:image/webp;base64,'+base64.b64encode(logo.read_bytes()).decode())
    page.set_content(html,wait_until='domcontentloaded')
   load('/admin-orders');sidebar=page.locator('.warehouseDesktopSidebar');assert sidebar.is_visible();assert not page.locator('.mobileDrawerToggle').is_visible();assert page.locator('.warehouseDesktopMetrics').is_visible();assert page.locator('.warehouseDesktopSearch').is_visible();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1');
   out=os.getenv('TARANKA_SCREENSHOT');
   if out:page.screenshot(path=out,animations='disabled')
   toggle=page.locator('.warehouseSidebarToggle');assert toggle.evaluate("e=>getComputedStyle(e).display==='grid' && getComputedStyle(e).alignItems==='center' && getComputedStyle(e).justifyItems==='center'");assert page.locator('.warehouseReviewForm').count()==3;assert page.locator('.warehouseReviewForm button').first.is_visible();toggle.click();assert page.locator('body').evaluate("b=>b.classList.contains('warehouseDesktopCollapsed')");toggle.click();assert toggle.get_attribute('aria-expanded')=='true';load('/admin-orders?q=M1');assert page.locator('#adminOrdersList details').count()==1
   load('/admin-order-picking?id=931');assert page.locator('.pickOrdered').first.inner_text()=='14 szt';assert page.locator('.pickActual').first.inner_text()=='14 szt';
   page.set_viewport_size({'width':390,'height':844});assert not sidebar.is_visible();assert page.locator('.mobileDrawerToggle').is_visible();page.locator('.mobileDrawerToggle').click();assert page.locator('#tarankaMobileDrawer').is_visible();page.locator('.mobileDrawerClose').click();assert not page.locator('#tarankaMobileDrawer').is_visible();
   sid='test-shop';page.set_viewport_size({'width':1366,'height':900});load('/catalog');assert not sidebar.count();assert page.locator('.shopDesktopSidebar').is_visible();assert not page.locator('.top .links').is_visible();b.close();print('PASS: desktop HTML rendering, collapse, filtered server HTML, mobile drawer, picking unchanged, shop desktop sidebar')
 finally:proc.terminate();proc.wait(timeout=5)
