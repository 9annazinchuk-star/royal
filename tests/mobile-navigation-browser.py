"""Local browser regression: run with Python Playwright, Chromium and Node dependencies."""
import json,tempfile,subprocess,os,time,urllib.request,socket
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with socket.socket() as sock:
 sock.bind(('127.0.0.1',18771));port=sock.getsockname()[1]
base=f'http://127.0.0.1:{port}'
with tempfile.TemporaryDirectory() as d:
 p=Path(d); items=[dict(id='p1',name='Test product',category='Напої',weight='1',resultUnit='szt',packUnit='szt',qty=20),dict(id='p2',name='Test alcohol',category='Алкоголь',weight='1',resultUnit='szt',packUnit='szt',qty=5)]
 (p/'db.json').write_text(json.dumps(dict(products=items,orders=[dict(id='928',orderNo=928,shop='Test',createdAt='21.12.2026',status='Нове',items=items[:1])],shops=[dict(id='s1',name='Test',login='test')],sessions={'test-admin':{'admin':True},'test-shop':{'shop':'Test'}},carts={'shop:Test':items})))
 env={**os.environ,'DATA_DIR':d,'UPLOADS_DIR':d+'/uploads','PORT':str(port)}
 proc=subprocess.Popen(['node',str(root/'server.cjs')],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 try:
  for i in range(80):
   try: urllib.request.urlopen(base+'/healthz');break
   except Exception:time.sleep(.1)
  else:raise RuntimeError('server did not start')
  with sync_playwright() as pw:
   b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']);
   for sid,path in [('test-shop','/catalog'),('test-admin','/admin-orders')]:
    c=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True);c.add_cookies([{'name':'sid','value':sid,'url':base}]);page=c.new_page();page.route('https://**/*',lambda route:route.abort());page.goto(base+path,wait_until='domcontentloaded');
    toggle=page.locator('.mobileDrawerToggle');drawer=page.locator('#tarankaMobileDrawer'); assert toggle.is_visible() and not drawer.is_visible();assert not page.locator('.top .links').is_visible();
    for width in [320,375,390,430,700]:
     page.set_viewport_size({'width':width,'height':844});toggle.click();assert drawer.is_visible() and toggle.get_attribute('aria-expanded')=='true';assert page.locator('.mobileDrawerScroll').evaluate('(e)=>e.scrollHeight>e.clientHeight');assert page.locator('.top .nav').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1');assert drawer.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1');page.locator('.mobileDrawerClose').click();assert not drawer.is_visible();assert toggle.get_attribute('aria-expanded')=='false';
    page.set_viewport_size({'width':390,'height':844});toggle.click();page.keyboard.press('Escape');assert not drawer.is_visible();toggle.click();page.mouse.click(385,400);assert not drawer.is_visible();
    toggle.click();assert drawer.locator('a[href="/admin-control"]').count()==(1 if sid=='test-admin' else 0)
    if sid=='test-shop':
     assert not page.locator('.mobileCabinetShortcut').is_visible();assert not drawer.locator('a[href="/cabinet"]').count();drawer.locator('a[href="/cart?kind=alcohol"]').click();page.wait_for_url('**/cart?kind=alcohol');assert page.locator('[data-cart-page]').get_by_text('Test alcohol').is_visible();assert not drawer.is_visible();toggle.click();drawer.locator('a[href="/cart?kind=main"]').click();page.wait_for_url('**/cart?kind=main');assert page.locator('[data-cart-page]').get_by_text('Test product').is_visible();
    else:
     assert not page.locator('.adminCabinetCards').is_visible();drawer.locator('a[href="/admin-orders"]').click();page.wait_for_url('**/admin-orders');assert not drawer.is_visible();page.goto(base+'/admin-order-picking?id=928');assert page.locator('.pickOrdered').first.inner_text()=='20 szt';assert page.locator('.pickActual').first.inner_text()=='0 szt';
    page.set_viewport_size({'width':1100,'height':900});assert not toggle.is_visible();assert not page.locator('.top .links').is_visible();assert page.locator('.shopDesktopSidebar').is_visible()==(sid=='test-shop');assert page.locator('.warehouseDesktopSidebar').is_visible()==(sid=='test-admin');c.close()
   b.close();print('PASS: mobile drawer, both roles, 320–700px, open/close/backdrop/Escape, role links, split carts, picking, desktop fallback')
 finally:proc.terminate();proc.wait(timeout=5)
