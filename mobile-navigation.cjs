'use strict';
const shopDesktop=require('./desktop-shop.cjs');
const paths={menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',cart:'<path d="M3 3h2l2.2 12h11.6l2-8H6"/><circle cx="9" cy="20" r="1.3"/><circle cx="18" cy="20" r="1.3"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',orders:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6M9 14h6M9 18h4"/>'};
function icon(key){return '<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[key]+'</svg>'}
function buildMobileNavigation({session,unread,count,notifications,pending,adminMessages,callButton,esc,badgeCount,badge,logo,chatAllowed,approvalPending=0,shopBasketCounts={main:0,alcohol:0},shopCategoryHtml=""}){
 if(!session.admin&&!session.shop)return {toggle:'',quick:'',drawer:''};
 const admin=!!session.admin;
 const role=admin?'Склад':String(session.shop);
 const groups=admin?[
 ['ЗАМОВЛЕННЯ',[['🧾','Замовлення','/admin-orders'],['📲','Нова заявка','/admin-applications'],['📄','Списання магазинів','/admin-writeoffs',badgeCount(pending)],['🛢️','Приймання порожніх кег','/admin-empty-kegs']]],
 ['ТОВАРИ',[['📦','Товари','/admin-products'],['📊','Статистика','/admin-statistics'],['📋','Ринок','/admin-market'],['▥','Штрихкоди товарів','/admin-barcodes'],['🆕','Новинки','/admin-new-products'],['⚠️','Відсутні товари','/admin-missing-products'],['🙈','Приховані позиції','/admin-hidden-products']]],
 ['ОБЛІК І ЗВ’ЯЗОК',[['🔒','Журнал обліку','/admin-accounting'],['⏱️','Робочі години','/admin-work-hours'],['✓','Погодження годин','/admin-work-hours/requests',badgeCount(approvalPending)],['🔔','Сповіщення','/admin-notifications',badgeCount(notifications)],['✉️','Повідомлення','/admin-messages',badgeCount(adminMessages),'data-unread-key="directMessages"'],['📢','Оголошення','/admin-announcements'],['📝','Нотатки','/admin-notes']]],
 ['НАЛАШТУВАННЯ',[['⚙️','Налаштування','/admin-control']]]
 ]:[
 ['ЗАМОВЛЕННЯ',[['📦','Каталог товарів','/catalog'],['🛒','Кошик — інші товари','/cart?kind=main','','data-cart-checkout'],['🍷','Кошик — алкоголь','/cart?kind=alcohol','','data-cart-checkout'],['🧾','Мої замовлення','/cart#orderHistoryList','','data-cart-checkout'],['🆕','Новинки','/catalog?new=1',badge(unread.newProducts)],['⭐','Обрані товари','/catalog?favorites=1','','data-cart-checkout']]],
 ['МАГАЗИН',[['📄','Списання товарів','/writeoffs'],['📒','Журнал обліку','/cabinet/accounting'],['⏱️','Робочі години','/work-hours']]],
 ['ЗВ’ЯЗОК',[['🔔','Сповіщення','/notifications',badgeCount(notifications),'data-unread-key="notifications"'],['✉️','Повідомлення','/messages',badgeCount(unread.directMessages),'data-unread-key="directMessages"'],['📢','Оголошення','/about',badge(unread.announcements),'data-unread-key="announcements"'],...(chatAllowed?[['💬','Чат','/chat',badge(unread.chat)]]:[])] ]
 ];
 if(callButton.enabled)groups.push(['КОНТАКТ',[['☎️','Зателефонувати','tel:'+callButton.phone]]]);
 const link=([symbol,label,href,extra='',attrs=''])=>`<a class="mobileDrawerLink${href.includes('kind=alcohol')?' mobileDrawerAlcohol':''}" href="${esc(href)}" ${attrs}><span class="mobileDrawerIcon" aria-hidden="true">${symbol}</span><span class="mobileDrawerLabel">${label}</span>${extra}<span class="mobileDrawerArrow" aria-hidden="true">›</span></a>`;
 const desktopGroups=admin?groups:[];
 const desktopLink=([symbol,label,href,extra='',attrs=''])=>`<a class="warehouseSidebarLink${href==='/admin-logout'?' warehouseSidebarExit':''}" href="${esc(href)}" title="${esc(label)}" aria-label="${esc(label)}" ${attrs}><span class="warehouseSidebarIcon" aria-hidden="true">${symbol}</span><span class="warehouseSidebarLabel">${label}</span>${extra}</a>`;
 const shopPC=admin?{}:shopDesktop.build({groups,esc,counts:shopBasketCounts,unread,notifications,badgeCount,icon,categoryHtml:shopCategoryHtml});
 return {
 shopDesktop:shopPC.sidebar||'',shopDesktopQuick:shopPC.quick||'',
 desktop:admin?`<aside class="warehouseDesktopSidebar" aria-label="Розділи складу"><div class="warehouseSidebarHead"><strong>Кабінет складу</strong><button class="warehouseSidebarToggle" type="button" aria-label="Згорнути меню" aria-expanded="true">«</button></div><nav class="warehouseSidebarScroll">${desktopGroups.map(([label,items])=>`<section class="warehouseSidebarGroup"><h2>${label}</h2>${items.map(desktopLink).join('')}</section>`).join('')}${desktopLink(['↪','Вийти','/admin-logout'])}</nav></aside>`:'',
 desktopQuick:'',
 toggle:`<button type="button" class="mobileDrawerToggle" aria-label="Відкрити меню" aria-controls="tarankaMobileDrawer" aria-expanded="false">${icon('menu')}</button>`,
 quick:admin?'':`<div class="mobileQuickLinks">${`<a class="mobileQuick" href="/cart" data-cart-checkout aria-label="Кошик" title="Кошик">${icon('cart')}<span class="mobileCartCounter" data-cart-count>${count}</span></a><a class="mobileQuick" href="/notifications" data-unread-key="notifications" aria-label="Сповіщення" title="Сповіщення">${icon('bell')}${badgeCount(notifications)}</a>`}</div>`,
 drawer:`<dialog id="tarankaMobileDrawer" class="mobileDrawer" aria-label="Навігація ${admin?'складу':'магазину'}"><div class="mobileDrawerHead"><a href="${admin?'/admin':'/catalog'}" class="mobileDrawerBrand" aria-label="TARANKA"><img src="${esc(logo)}" alt="TARANKA" decoding="async"></a><span class="mobileDrawerRole">${esc(role)}</span><button type="button" class="mobileDrawerClose" aria-label="Закрити меню" autofocus>${icon('close')}</button></div><div class="mobileDrawerScroll"><nav aria-label="Розділи">${groups.map(([label,items])=>`<section class="mobileDrawerGroup"><h2>${label}</h2>${items.map(link).join('')}</section>`).join('')}<section class="mobileDrawerGroup mobileDrawerExit">${link(['↪','Вийти',admin?'/admin-logout':'/shop-logout'])}</section></nav></div></dialog><script>${client}</script>`
 };
}
const css=`
.mobileDrawerToggle,.mobileQuickLinks,.mobileDrawer,.mobileDrawerHomeQuick{display:none!important}
@media(max-width:700px){
 html.mobileNavReady .top .nav{display:flex;flex-wrap:nowrap;gap:7px;padding:7px 10px;min-height:57px}
 html.mobileNavReady .top .links,html.mobileNavReady .top .siteCallBtn{display:none!important}
 html.mobileNavReady .top .logo{order:1;min-width:0;flex-shrink:1}
 html.mobileNavReady .top .siteLogoImg{height:26px;max-width:112px;max-height:30px}
 html.mobileNavReady .top .shopPill{order:2;max-width:30%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex-shrink:1;padding:4px 8px}
 html.mobileNavReady .mobileDrawerToggle,html.mobileNavReady .mobileDrawerClose{display:grid!important;place-items:center;flex:none;width:42px;height:42px;min-height:42px;padding:0!important;border:0!important;background:transparent!important;color:#0f172a!important;box-shadow:none!important;border-radius:11px;order:0;cursor:pointer}
 html.mobileNavReady .mobileQuickLinks{display:flex!important;align-items:center;gap:3px;order:3;margin-left:auto;flex-shrink:0}
 .mobileQuick{position:relative;width:42px;height:42px;display:grid;place-items:center;color:#334155;text-decoration:none;border-radius:11px}
 .mobileQuick:active,.mobileDrawerToggle:active,.mobileDrawerClose:active{background:#eff6ff!important}
 .mobileQuick .notifBadge,.mobileCartCounter{position:absolute;top:0;right:0;min-width:17px;height:17px;padding:0 4px;margin:0;font:800 10px/17px Inter,system-ui,sans-serif;text-align:center;border-radius:12px;background:#dc264d;color:white;max-width:42px;overflow:hidden}
 .mobileCartCounter{background:#2563eb}
 html.mobileNavReady .mobileCabinetShortcut,html.mobileNavReady .mobileBackToCabinet,html.mobileNavReady .floatingCartButton,html.mobileNavReady .catalogControls .cartGoto{display:none!important}
 html.mobileNavReady .catalogControls{display:none!important}
 html.mobileNavReady .adminHomeShell .adminCabinetCards,html.mobileNavReady .shopCabinetCards{display:none!important}
 html.mobileNavReady .mobileDrawerHomeQuick{display:flex!important;align-items:center;gap:8px;margin:12px 0 18px;max-width:100%;width:fit-content}
 html.mobileNavReady .mobileDrawer[open]{display:flex!important;flex-direction:column;position:fixed;inset:0 auto 0 0;margin:0;width:min(86vw,340px);max-width:100%;height:100%;height:100dvh;max-height:100%;padding:0;border:0;border-radius:0 18px 18px 0;background:#fff;color:#0f172a;box-shadow:12px 0 40px #0f172a24;overflow:hidden}
 html.mobileNavReady .mobileDrawer[open].mobileDrawerOpening{animation:tarankaDrawerIn .19s ease-out both}
 .mobileDrawer:not([open]){display:none!important}
 .mobileDrawer::backdrop{background:rgba(15,23,42,.48)}
 html.mobileNavOpen,html.mobileNavOpen body{overflow:hidden;overscroll-behavior:none}
 .mobileDrawerHead{display:flex;align-items:center;gap:8px;flex-shrink:0;padding:14px 12px;border-bottom:1px solid #e2e8f0}
 .mobileDrawerBrand{min-width:0;display:flex;align-items:center}.mobileDrawerBrand img{display:block;width:auto;height:30px;max-width:125px;object-fit:contain}
 .mobileDrawerRole{background:#eff6ff;color:#1d4ed8;padding:5px 9px;border:1px solid #bfdbfe;border-radius:999px;font-size:12px;font-weight:800;max-width:42%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 html.mobileNavReady .mobileDrawerClose{margin-left:auto;order:unset;color:#64748b!important}
 .mobileDrawerScroll{overflow:auto;flex:1;min-height:0;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:7px 12px max(16px,env(safe-area-inset-bottom))}
 .mobileDrawerGroup{padding:10px 0;border-bottom:1px solid #e2e8f0}.mobileDrawerGroup h2{color:#64748b;font-size:10px;letter-spacing:.07em;margin:0 8px 6px;font-weight:800;line-height:1.4}
 .mobileDrawerLink{display:flex;align-items:center;gap:9px;min-height:44px;padding:8px 9px;color:#0f172a;text-decoration:none;font-size:13px;font-weight:650;border-radius:10px;line-height:1.3}
 .mobileDrawerLabel{flex:1;min-width:0;overflow-wrap:anywhere}.mobileDrawerIcon{width:24px;text-align:center;flex-shrink:0;font-size:17px}.mobileDrawerArrow{font-size:21px;color:#94a3b8;line-height:1;flex-shrink:0}.mobileDrawerLink .notifBadge{order:0;margin:0;flex-shrink:0}.mobileDrawerLink .notifBadge:last-child{order:0}
 .mobileDrawerLink[aria-current=page]{background:#eff6ff;color:#1d4ed8}.mobileDrawerLink:active{background:#e2e8f0}.mobileDrawerAlcohol .mobileDrawerLabel,.mobileDrawerExit .mobileDrawerLink{color:#b91c1c}.mobileDrawerExit{border:0}
 #orderHistoryList{scroll-margin-top:100px}
 @keyframes tarankaDrawerIn{from{transform:translateX(-100%)}to{transform:translateX(0)}}
 @media(prefers-reduced-motion:reduce){html.mobileNavReady .mobileDrawer[open].mobileDrawerOpening{animation:none}}
}
@media print{.mobileDrawer,.mobileDrawerToggle,.mobileQuickLinks,.mobileDrawerHomeQuick{display:none!important}}
`;
// Apply the mobile header layout before the first paint, only on browsers supporting dialog.
const bootstrap=`(function(){if(typeof HTMLDialogElement!=='undefined'&&typeof HTMLDialogElement.prototype.showModal==='function')document.documentElement.classList.toggle('mobileNavReady',matchMedia('(max-width:700px)').matches);})();`;
const client=`(function(){
 const root=document.documentElement, drawer=document.getElementById('tarankaMobileDrawer'), toggle=document.querySelector('.mobileDrawerToggle');
 if(!drawer||!toggle||typeof drawer.showModal!=='function'){root.classList.remove('mobileNavReady','mobileNavOpen');return;}
 const media=window.matchMedia('(max-width:700px)');
 function closedState(){drawer.classList.remove('mobileDrawerOpening');root.classList.remove('mobileNavOpen');toggle.setAttribute('aria-expanded','false');}
 function close(restoreFocus=false){const wasOpen=drawer.open;closedState();if(wasOpen)drawer.close();if(wasOpen&&restoreFocus&&media.matches)toggle.focus({preventScroll:true});}
 function sync(){root.classList.toggle('mobileNavReady',media.matches);if(!media.matches)close();}
 // Only an explicit press can open or animate the drawer.
 toggle.addEventListener('click',function(){if(!media.matches||drawer.open)return;drawer.classList.add('mobileDrawerOpening');drawer.showModal();root.classList.add('mobileNavOpen');toggle.setAttribute('aria-expanded','true');});
 drawer.addEventListener('animationend',function(e){if(e.target===drawer)drawer.classList.remove('mobileDrawerOpening');});
 drawer.querySelector('.mobileDrawerClose').addEventListener('click',function(){close(true);});
 // Close before normal link handlers and before the browser snapshots this page.
 drawer.addEventListener('click',function(e){if(e.target===drawer)close(true);else if(e.target.closest('a'))close();},true);
 drawer.addEventListener('cancel',function(e){e.preventDefault();close(true);});
 drawer.addEventListener('close',function(){if(!drawer.open)closedState();});
 window.addEventListener('pagehide',function(){close();});
 window.addEventListener('pageshow',function(e){if(e.persisted)close();sync();});
 if(media.addEventListener)media.addEventListener('change',sync);else media.addListener(sync);
 const current=new URL(location.href);drawer.querySelectorAll('a.mobileDrawerLink').forEach(function(a){const dest=new URL(a.href);if(dest.origin!==current.origin||dest.pathname!==current.pathname)return;if(dest.hash){if(dest.hash===current.hash)a.setAttribute('aria-current','page');return;}if(dest.search===current.search||(dest.pathname==='/catalog'&&!dest.search&&!current.searchParams.has('new')&&!current.searchParams.has('favorites')))a.setAttribute('aria-current','page');});
 close();sync();
})();`;
module.exports={buildMobileNavigation,css,bootstrap};
