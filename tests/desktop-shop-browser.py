"""Local Chromium rendering and responsive regression using synthetic products."""
import json,tempfile,subprocess,os,time,urllib.request,socket,base64
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with socket.socket() as sock:
 sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
base=f'http://127.0.0.1:{port}'
with tempfile.TemporaryDirectory() as d:
 p=Path(d);names=['Хліб Бородинський','Вода мінеральна','Крабові палички','Сир Голландський','Ковбаса домашня','Пельмені','Сік яблучний','Печиво','Молоко','Сосиски','Крупа гречана','Торт Київський']
 categories=['Сухий склад','Напої','Морозильна камера','Холодильник 1','Холодильник 2','Морозильна камера']
 items=[dict(id=f'p{i}',name=n,category=categories[i%len(categories)],weight='1',resultUnit='szt',packUnit='szt',qty=2) for i,n in enumerate(names)]
 items.append(dict(id='alc',name='Пиво тестове',category='Алкоголь',weight='1',resultUnit='szt',packUnit='szt',qty=4))
 (p/'db.json').write_text(json.dumps(dict(products=items,orders=[],shops=[dict(id='s1',name='M1',login='test')],sessions={'test-admin':{'admin':True},'test-shop':{'shop':'M1'}},carts={'shop:M1':[items[0],items[-1]]},announcements=[dict(id='ann1',text='Замовлення на заморожену продукцію — щопонеділка до 12:00.',tickerActive=True,textColor='#dc2626')])))
 proc=subprocess.Popen(['node',str(root/'server.cjs')],env={**os.environ,'DATA_DIR':d,'UPLOADS_DIR':d+'/uploads','PORT':str(port)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 try:
  for i in range(80):
   try:urllib.request.urlopen(base+'/healthz');break
   except Exception:time.sleep(.1)
  else:raise RuntimeError('server did not start')
  with sync_playwright() as pw:
   b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/lib/chromium/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--single-process','--disable-gpu','--disable-features=VizDisplayCompositor,AudioServiceOutOfProcess'],timeout=6000)
   c=b.new_context(viewport={'width':1366,'height':900});page=c.new_page();page.set_default_timeout(5000);sid='test-shop'
   page.route('**/*',lambda r:r.abort())
   def load(path):
    req=urllib.request.Request(base+path,headers={'Cookie':'sid='+sid});html=urllib.request.urlopen(req).read().decode();html=html.replace('<head>','<head><base href="'+base+path+'">',1)
    for logo in root.glob('*.webp'):html=html.replace('/'+logo.name,'data:image/webp;base64,'+base64.b64encode(logo.read_bytes()).decode())
    page.set_content(html,wait_until='domcontentloaded')
   load('/catalog');side=page.locator('.shopDesktopSidebar');assert side.is_visible();assert not page.locator('.top .links').is_visible();assert not page.locator('.mobileDrawerToggle').is_visible();assert side.locator('.catGridNew .catCardNew').count()>0;assert page.locator('.shopDesktopSearchBar #search').is_visible();assert not side.locator('.woCatLink').is_visible();assert page.locator('#prodGrid .prodCard').count()==len(items);assert page.locator('.shopDesktopQuick [data-shop-basket-count="main"]').inner_text()=='1';assert page.locator('.shopDesktopQuick [data-shop-basket-count="alcohol"]').inner_text()=='1';assert page.locator('#prodGrid .prodCardQuickQty').count()==len(items)
   for width in [1366,1024,701]:
    page.set_viewport_size({'width':width,'height':900});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),width
   page.set_viewport_size({'width':1366,'height':900});page.evaluate('window.scrollTo(0,600)');page.wait_for_timeout(100);assert page.locator('.shopDesktopSearchBar').bounding_box()['y']>=page.locator('.top').bounding_box()['height']-1;assert page.locator('.shopDesktopSearchBar').bounding_box()['y']<150;page.evaluate('window.scrollTo(0,0)')
   out=os.getenv('TARANKA_SHOP_SCREENSHOT');
   if out:page.screenshot(path=out,animations='disabled')
   toggle=page.locator('.shopDesktopToggle');toggle.click();assert page.locator('body').evaluate("b=>b.classList.contains('shopDesktopCollapsed')");assert page.locator('.shopDesktopSidebar').bounding_box()['width']<=70;toggle.click();assert toggle.get_attribute('aria-expanded')=='true';
   page.evaluate("updateCartUI({basketCounts:{main:2,alcohol:3}})");assert page.locator('.shopDesktopQuick [data-shop-basket-count="main"]').inner_text()=='2';assert page.locator('.shopDesktopQuick [data-shop-basket-count="alcohol"]').inner_text()=='3'
   page.set_viewport_size({'width':390,'height':844});assert not side.is_visible();assert page.locator('.mobileDrawerToggle').is_visible();assert page.locator('.layout2 > .catSideNew .catSearch #search').is_visible();assert page.locator('.layout2 > .catSideNew .woCatLink').count()==0;assert not page.locator('.shopDesktopQuick').is_visible();page.locator('.mobileDrawerToggle').click();assert page.locator('#tarankaMobileDrawer').is_visible();page.locator('.mobileDrawerClose').click();assert not page.locator('#tarankaMobileDrawer').is_visible()
   page.set_viewport_size({'width':1366,'height':900});assert side.is_visible();assert page.locator('.shopDesktopSearchBar #search').is_visible();load('/cart?kind=alcohol');assert page.locator('.shopDesktopSidebar').is_visible();assert page.locator('[data-cart-page]').get_by_text('Пиво тестове').is_visible();assert not page.locator('.shopDesktopCategories').is_visible();sid='test-admin';load('/admin-orders');assert page.locator('.warehouseDesktopSidebar').is_visible();assert not page.locator('.shopDesktopSidebar').count();b.close();print('PASS: desktop HTML rendering, 701/1024/1366px, sticky search, collapse, cart badges, mobile restoration, warehouse isolation')
 finally:proc.terminate();proc.wait(timeout=5)
