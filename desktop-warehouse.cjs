'use strict';
function state(o){
 if(o.pickingFinalizedAt||o.invoicePrintedAt||['Сформовано для друку','Сформовано','Надруковано','Виконано','Готове','Завершено'].includes(o.status))return 'ready';
 if(o.pickingStartedAt||['Збирається','Редагується складом'].includes(o.status)||Object.values(o.pickingItems||{}).some(x=>x&&(x.status==='present'||x.status==='absent')))return 'picking';
 return 'new';
}
function finalizedToday(o,today){
 const ms=Number(o.pickingFinalizedMs||0);if(ms>0&&Number.isFinite(ms))return new Date(ms).toLocaleDateString('sv-SE',{timeZone:'Europe/Warsaw'})===today;
 const raw=String(o.pickingFinalizedAt||o.invoicePrintedAt||'');const [y,m,d]=today.split('-');
 if(/^\d{4}-\d{2}-\d{2}T/.test(raw)){const dt=new Date(raw);if(!isNaN(dt))return dt.toLocaleDateString('sv-SE',{timeZone:'Europe/Warsaw'})===today;}
 return raw.startsWith(today)||raw.startsWith(`${d}.${m}.${y}`);
}
// Reading a request is independent of its fulfilment status.
function isNew(o){return state(o)==='new'&&!o.warehouseReviewedAt;}
function selectedStage(params){return params.get('stage')||(params.get('q')?'all':'new');}
function metrics(db,today){const r={new:0,picking:0,readyToday:0,approvals:0};for(const o of db.orders||[]){const s=state(o);if(s==='new'){if(isNew(o))r.new++;}else if(s==='picking')r.picking++;else if(finalizedToday(o,today))r.readyToday++;}r.approvals=(db.workHoursRequests||[]).filter(q=>q.status==='pending').length;return r;}
function cards(db,today){const r=metrics(db,today);return `<div class="warehouseDesktopMetrics" aria-label="Огляд замовлень">${[['new','Нові заявки',r.new,'/admin-orders?stage=new'],['picking','Збираються',r.picking,'/admin-orders?stage=picking'],['ready','Готові сьогодні',r.readyToday,'/admin-orders?stage=today']].map(([key,label,n,href])=>`<a class="warehouseMetric warehouseMetric-${key}" href="${href}"><span>${label}</span><strong>${n}</strong></a>`).join('')}</div>`;}
function orderFilter(orders,params,today){const q=String(params.get('q')||'').trim().slice(0,120).toLocaleLowerCase('uk').replace(/^№\s*/,'');const stage=selectedStage(params);return orders.filter(o=>{if(q&&![o.orderNo,o.id,o.shop].some(v=>String(v??'').toLocaleLowerCase('uk').includes(q)))return false;if(stage==='reviewed')return !!o.warehouseReviewedAt;if(stage==='unreviewed'||stage==='new')return isNew(o);if(stage==='today')return state(o)==='ready'&&finalizedToday(o,today);if(['picking','ready'].includes(stage))return state(o)===stage;return true;});}
// Mobile order status shortcuts reuse exactly the existing server-side filters.
function mobileStatusNav(db,params,today){
 const counts={new:0,picking:0,today:0,all:0,ready:0,reviewed:0};
 for(const o of db.orders||[]){const st=state(o);counts.all++;if(st==='new'&&!o.warehouseReviewedAt)counts.new++;if(st==='picking')counts.picking++;if(st==='ready'){counts.ready++;if(finalizedToday(o,today))counts.today++;}if(o.warehouseReviewedAt)counts.reviewed++;}
 const selected=selectedStage(params),active=selected==='unreviewed'?'new':selected;
 const icons={new:'<path d="M5 4h14v16H5z M9 8h6 M9 12h6 M9 16h3"/>',picking:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',today:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5"/>',all:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',ready:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 12 3 3 7-7"/>',reviewed:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'};
 const tiles=[['new','Нові'],['picking','Збираються'],['today','Готові сьогодні'],['all','Усі'],['ready','Готові'],['reviewed','Переглянуті']];
 return `<nav class="warehouseMobileStatuses" aria-label="Статуси замовлень">${tiles.map(([key,label])=>`<a class="warehouseMobileStatus warehouseMobileStatus-${key}" href="/admin-orders?stage=${key}"${active===key?' aria-current="page"':''}><div class="warehouseMobileStatusValue"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key]}</svg><strong>${counts[key]}</strong></div><span>${label}</span></a>`).join('')}</nav>`;
}
function searchForm(params,esc){const q=String(params.get('q')||'').slice(0,120),stage=selectedStage(params);return `<form method="get" action="/admin-orders" class="warehouseDesktopSearch"><label>Пошук замовлення<input name="q" type="search" value="${esc(q)}" placeholder="Номер або магазин…" maxlength="120"></label><label>Статус<select name="stage">${[['new','Нові (непереглянуті)'],['all','Усі'],['picking','Збираються'],['ready','Готові'],['today','Готові сьогодні'],['reviewed','Переглянуті']].map(([v,n])=>`<option value="${v}"${stage===v?' selected':''}>${n}</option>`).join('')}</select></label><button type="submit">Знайти</button><a class="btn secondary" href="/admin-orders">Скинути</a></form>`;}
function bulkReviewForm(db,token,esc){const count=(db.orders||[]).filter(isNew).length;const cutoff=(db.orders||[]).reduce((max,o)=>Math.max(max,Number(o.orderNo)||0),0);return `<form class="warehouseBulkRead" method="post" action="/admin/order-review-all" onsubmit="return confirm('Позначити всі наявні нові заявки як переглянуті? Статус збирання не зміниться.')"><input type="hidden" name="csrf" value="${esc(token)}"><input type="hidden" name="cutoff" value="${cutoff}"><button type="submit" class="secondary"${count?'':' disabled'}>✓ Позначити всі як переглянуті (${count})</button></form>`;}
const css=`
.warehouseBulkRead{display:flex;justify-content:flex-end;margin:0 0 12px}.warehouseBulkRead button{font-size:13px;min-height:38px}.warehouseBulkRead button:disabled{opacity:.55;cursor:default}

.warehouseReviewForm{margin:0;display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;padding:0 12px 10px}.warehouseReviewForm button{font-size:12px!important;min-height:34px!important;padding:6px 12px!important;border-radius:8px!important}.warehouseReviewMark{font-size:12px;font-weight:700;color:#15803d}.warehouseControlGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));gap:14px}.warehouseControlCard{display:flex;flex-direction:column;gap:8px;text-decoration:none;color:#0f172a;padding:20px!important}.warehouseControlCard:hover{border-color:#93c5fd}.warehouseControlCard strong{font-size:16px}.warehouseControlCard span{font-size:13px;color:#64748b}
@media print{.warehouseReviewForm,.warehouseBulkRead{display:none!important}}

.warehouseDesktopSidebar,.warehouseDesktopMetrics,.warehouseDesktopSearch,.warehouseDesktopQuick{display:none!important}.warehouseDesktopFrame{display:contents}
@media screen and (min-width:701px){
body.warehouseDesktop{--warehouseSide:238px;--warehouseTop:62px;background:#f4f6fa}body.warehouseDesktop.warehouseDesktopCollapsed{--warehouseSide:68px}
body.warehouseDesktop .top .nav{max-width:none!important;height:var(--warehouseTop);min-height:var(--warehouseTop);padding:8px 22px;gap:14px}body.warehouseDesktop .top .links{display:none!important}
body.warehouseDesktop .warehouseDesktopQuick{display:flex!important;align-items:center;gap:10px;margin-left:auto} .warehouseDesktopQuick a{display:flex;align-items:center;gap:5px;text-decoration:none;color:#334155;font-weight:650;font-size:13px;border-radius:9px;padding:8px 10px}.warehouseDesktopQuick a:hover{background:#eff6ff;color:#1d4ed8}
body.warehouseDesktop .warehouseDesktopFrame{display:grid;grid-template-columns:var(--warehouseSide) minmax(0,1fr);align-items:start;min-height:calc(100vh - var(--warehouseTop))}
body.warehouseDesktop .warehouseDesktopSidebar{display:flex!important;position:sticky;top:var(--warehouseTop);height:calc(100vh - var(--warehouseTop));height:calc(100dvh - var(--warehouseTop));min-width:0;background:white;border-right:1px solid #e2e8f0;flex-direction:column;overflow:hidden;padding:10px 9px;gap:8px;z-index:20}
.warehouseSidebarHead{display:flex;align-items:center;gap:8px;padding:3px 4px 8px;border-bottom:1px solid #e2e8f0}.warehouseSidebarHead strong{font-size:14px;color:#0f172a;flex:1;white-space:nowrap}.warehouseSidebarToggle{padding:0!important;min-height:36px!important;width:36px;height:36px;border:1px solid #e2e8f0!important;color:#334155!important;background:#fff!important;box-shadow:none!important;border-radius:9px!important;flex:none;font-size:20px!important}.warehouseSidebarToggle{display:grid!important;place-items:center!important;line-height:1!important;box-sizing:border-box!important;min-width:36px!important;max-width:36px!important;margin:0!important;text-align:center!important}.warehouseSidebarToggle:hover{background:#eff6ff!important}
.warehouseSidebarScroll{overflow:auto;min-height:0;flex:1;scrollbar-width:thin;overscroll-behavior:contain}.warehouseSidebarGroup{padding:8px 0;border-bottom:1px solid #e2e8f0}.warehouseSidebarGroup h2{color:#64748b;font-size:10px;letter-spacing:.07em;margin:0 7px 5px;font-weight:800;line-height:1.3}.warehouseSidebarLink{display:flex;align-items:center;gap:8px;min-height:35px;padding:7px 8px;border-radius:8px;color:#334155;text-decoration:none;font-size:12px;font-weight:650;line-height:1.3}.warehouseSidebarLink:hover,.warehouseSidebarLink[aria-current=page]{background:#e8f0ff;color:#1d4ed8}.warehouseSidebarIcon{width:22px;text-align:center;flex:none;font-size:16px}.warehouseSidebarLabel{flex:1;min-width:0;overflow-wrap:anywhere}.warehouseSidebarLink .notifBadge{margin:0;flex:none}.warehouseSidebarExit{color:#b91c1c}
body.warehouseDesktopCollapsed .warehouseSidebarHead strong,body.warehouseDesktopCollapsed .warehouseSidebarGroup h2,body.warehouseDesktopCollapsed .warehouseSidebarLabel{display:none}body.warehouseDesktopCollapsed .warehouseSidebarHead{justify-content:center}body.warehouseDesktopCollapsed .warehouseSidebarLink{justify-content:center;padding:8px 3px;position:relative}body.warehouseDesktopCollapsed .warehouseSidebarLink .notifBadge{position:absolute;right:0;top:0;font-size:9px}
body.warehouseDesktop .warehouseDesktopFrame>main.wrap{width:100%;max-width:none!important;margin:0!important;padding:22px clamp(12px,2vw,30px)!important;min-width:0;overflow-x:clip}body.warehouseDesktop .adminShell{grid-template-columns:minmax(0,1fr);gap:12px}body.warehouseDesktop .adminShell>section{min-width:0}body.warehouseDesktop .mobileBackToCabinet,body.warehouseDesktop .adminCabinetCards{display:none!important}
body.warehouseDesktop .warehouseDesktopMetrics{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:0 0 16px}.warehouseMetric{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px;text-decoration:none;color:#475569;display:grid;gap:6px;min-width:0;box-shadow:0 1px 3px #0f172a08}.warehouseMetric:hover{border-color:#93c5fd}.warehouseMetric span{font-size:12px;font-weight:650}.warehouseMetric strong{font-size:27px;color:#2563eb;line-height:1.1}.warehouseMetric-picking strong{color:#b45309}.warehouseMetric-ready strong{color:#15803d}.warehouseMetric-approvals strong{color:#b91c1c}
body.warehouseDesktop .warehouseDesktopSearch{display:flex!important;align-items:end;gap:10px;flex-wrap:wrap;margin-bottom:12px;background:white;border:1px solid #e2e8f0;border-radius:12px;padding:12px}.warehouseDesktopSearch label{display:grid;gap:4px;min-width:140px;font-size:12px;font-weight:650}.warehouseDesktopSearch label:first-child{flex:1}.warehouseDesktopSearch input,.warehouseDesktopSearch select{height:40px;width:100%;min-width:0;border:1px solid #cbd5e1;border-radius:9px;padding:8px 10px;background:#fff;color:#0f172a;font:inherit}.warehouseDesktopSearch input:focus,.warehouseDesktopSearch select:focus{outline:2px solid #93c5fd;outline-offset:1px}.warehouseDesktopSearch button,.warehouseDesktopSearch .btn{min-height:40px}
body.warehouseDesktop #adminOrdersList .adminOrderCollapse{margin-bottom:8px;padding:0!important;border-radius:11px;box-shadow:none}body.warehouseDesktop #adminOrdersList .adminOrderCollapseSummary.hasPickingProgress{display:grid;grid-template-columns:minmax(0,1fr) minmax(90px,auto) minmax(150px,27%);gap:12px;padding:12px 14px;align-items:center}body.warehouseDesktop #adminOrdersList .adminOrderCollapseSummary .adminOrderTitle h3{font-size:15px;margin-bottom:3px}body.warehouseDesktop #adminOrdersList .adminOrderCollapseSummary .adminOrderMeta{font-size:11px;overflow-wrap:anywhere}body.warehouseDesktop #adminOrdersList .adminOrderCollapseSummary .status{justify-self:end;white-space:normal;text-align:center}body.warehouseDesktop #adminOrdersList .orderListPickingProgress{width:100%;font-size:11px}
body.warehouseDesktop .adminProductsTable thead th{position:sticky;top:0;z-index:2;background:#f1f5f9}
}
@media screen and (min-width:701px) and (max-width:1050px){body.warehouseDesktop .warehouseDesktopMetrics{grid-template-columns:repeat(2,minmax(0,1fr))}body.warehouseDesktop #adminOrdersList .adminOrderCollapseSummary.hasPickingProgress{grid-template-columns:minmax(0,1fr) auto}body.warehouseDesktop #adminOrdersList .orderListPickingProgress{grid-column:1/-1}}
/* Mobile shortcuts are independent of the existing desktop controls. */
.warehouseMobileStatuses{display:none!important}
@media screen and (max-width:700px){
body.warehouseDesktop .warehouseDesktopSearch{display:none!important}
body.warehouseDesktop .warehouseMobileStatuses{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 12px;padding:0;width:100%;min-width:0;box-sizing:border-box}
body.warehouseDesktop .warehouseMobileStatus{--status-ink:#475569;--status-tint:#f1f5f9;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:26px minmax(30px,auto);gap:4px;align-items:center;justify-items:center;min-width:0;min-height:84px;box-sizing:border-box;padding:9px 5px;border:1px solid #dce4ef;border-radius:12px;background:#fff;color:var(--status-ink);text-decoration:none;box-shadow:0 1px 3px #162c4909;-webkit-tap-highlight-color:transparent}
body.warehouseDesktop .warehouseMobileStatusValue{display:flex;align-items:center;justify-content:center;gap:6px;max-width:100%;min-width:0}
body.warehouseDesktop .warehouseMobileStatus svg{display:block;width:20px;height:20px;flex:none}
body.warehouseDesktop .warehouseMobileStatus strong{font-size:21px;font-weight:800;line-height:1.15;justify-self:start;max-width:100%;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}
body.warehouseDesktop .warehouseMobileStatus span{grid-column:1/-1;text-align:center;font-size:12px;line-height:1.2;font-weight:650;overflow-wrap:anywhere;color:inherit}
body.warehouseDesktop .warehouseMobileStatus-new{--status-ink:#1d4ed8;--status-tint:#eff6ff}
body.warehouseDesktop .warehouseMobileStatus-picking{--status-ink:#a16207;--status-tint:#fffbeb}
body.warehouseDesktop :is(.warehouseMobileStatus-today,.warehouseMobileStatus-ready){--status-ink:#15803d;--status-tint:#f0fdf4}
body.warehouseDesktop .warehouseMobileStatus[aria-current=page]{border-color:var(--status-ink);background:var(--status-tint);box-shadow:inset 0 0 0 1px var(--status-ink)}
body.warehouseDesktop .warehouseMobileStatus:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
body.warehouseDesktop .warehouseBulkRead{margin:0 0 12px}
body.warehouseDesktop .warehouseBulkRead button{display:flex;align-items:center;justify-content:center;width:100%;min-height:44px;white-space:normal;line-height:1.3;text-align:center;margin:0;box-sizing:border-box}
body.warehouseDesktop .warehouseOrderEmptyAll{display:none!important}
}
@media print{.warehouseMobileStatuses{display:none!important}}

/* Same navigation grid as the shop desktop, independent of counter presence. */
@media screen and (min-width:701px){
body.warehouseDesktop .warehouseDesktopSidebar{padding:10px 8px;gap:8px;box-sizing:border-box}
body.warehouseDesktop .warehouseSidebarHead{min-height:48px;box-sizing:border-box;padding:4px 8px 8px}
body.warehouseDesktop .warehouseSidebarScroll{scrollbar-gutter:stable;min-width:0}
body.warehouseDesktop .warehouseSidebarGroup{padding:8px 0;margin:0;display:grid;gap:2px;box-sizing:border-box}
body.warehouseDesktop .warehouseSidebarGroup h2{height:16px;line-height:16px;margin:0 8px 3px;padding:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
body.warehouseDesktop .warehouseSidebarLink{display:grid!important;grid-template-columns:24px minmax(0,1fr) 40px;grid-template-rows:minmax(0,1fr);align-items:center;gap:8px;min-height:44px;height:44px;width:100%;margin:0;padding:4px 7px!important;border:1px solid transparent;box-sizing:border-box;line-height:1.2}
body.warehouseDesktop .warehouseSidebarIcon{grid-column:1;grid-row:1;width:24px;height:24px;min-width:24px;display:grid;place-items:center;line-height:1;justify-self:center;margin:0}
body.warehouseDesktop .warehouseSidebarLabel{grid-column:2;grid-row:1;min-width:0;min-height:0;max-height:2.4em;font-size:12px;line-height:1.2;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:normal;word-break:normal;text-align:left;margin:0}
body.warehouseDesktop .warehouseSidebarLink>.notifBadge{grid-column:3;grid-row:1;justify-self:end;max-width:40px;min-width:22px;height:21px;padding:0 5px;margin:0;font-size:10px;line-height:21px;white-space:nowrap;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;overflow:hidden;font-variant-numeric:tabular-nums}
body.warehouseDesktop.warehouseDesktopCollapsed .warehouseSidebarHead{padding:4px 0 8px}
body.warehouseDesktop.warehouseDesktopCollapsed .warehouseSidebarLink{grid-template-columns:minmax(0,1fr);padding:4px 0!important;position:relative;justify-items:center}
body.warehouseDesktop.warehouseDesktopCollapsed .warehouseSidebarLabel{display:none!important}
body.warehouseDesktop.warehouseDesktopCollapsed .warehouseSidebarLink>.notifBadge{position:absolute;top:1px;right:1px;height:15px;min-width:15px;font-size:9px;line-height:15px;padding:0 3px;max-width:34px}
}

@media print{.warehouseDesktopSidebar,.warehouseDesktopMetrics,.warehouseDesktopSearch,.warehouseDesktopQuick{display:none!important}.warehouseDesktopFrame{display:contents!important}}
/* Warehouse desktop content system. Scope to the authenticated warehouse's
   working area; leave mobile, shop, print documents and the picking table intact. */
@media screen and (min-width:701px){
body.warehouseDesktop .warehouseDesktopFrame>main.wrap{--wh-gap:16px;--wh-field:42px;--wh-radius:12px;--wh-border:#dce4ef;--wh-text:#17263b;--wh-muted:#52647a;padding-top:22px!important;padding-bottom:32px!important;min-width:0;}
body.warehouseDesktop main.wrap>.adminShell{width:100%;max-width:none;min-width:0;gap:0;}
body.warehouseDesktop main.wrap>.adminShell>section{width:100%;max-width:none;min-width:0;margin:0;padding:0 0 24px;}
body.warehouseDesktop main.wrap>:is(.woPage,.marketPage,.statisticsPage,.adminWorkHoursPage,.adminEmployeeReport,.messagesPage){width:100%;max-width:none;min-width:0;margin-inline:0;}
body.warehouseDesktop main.wrap :is(.adminWorkHoursPage,.adminEmployeeReport,.warehouseWorkPage,.marketPage,.statisticsPage,.woPage){max-width:none;min-width:0;}
body.warehouseDesktop main.wrap h1{font-size:clamp(24px,2.1vw,30px);line-height:1.2;letter-spacing:-.45px;color:var(--wh-text);margin:0 0 18px;font-weight:800;overflow-wrap:anywhere;}
body.warehouseDesktop main.wrap h2{font-size:19px;line-height:1.3;letter-spacing:-.15px;margin-bottom:12px;}
body.warehouseDesktop main.wrap h3{line-height:1.35;}
body.warehouseDesktop main.wrap :is(.statsHeader,.marketTop,.adminWorkTop,.adminEmployeeReportTop,.appTop,.notificationHead){gap:var(--wh-gap);align-items:center;margin-bottom:var(--wh-gap);min-width:0;}
body.warehouseDesktop main.wrap :is(.statsHeader,.marketTop,.adminWorkTop,.adminEmployeeReportTop,.appTop,.notificationHead)>*{min-width:0;}
body.warehouseDesktop main.wrap :is(.statsHeader,.marketTop,.adminWorkTop,.adminEmployeeReportTop,.appTop) h1{margin-bottom:5px;}
body.warehouseDesktop main.wrap .card{border-color:var(--wh-border);border-radius:var(--wh-radius);box-shadow:0 1px 3px #162c4909;min-width:0;max-width:100%;}
body.warehouseDesktop main.wrap :is(.adminProductAddCard,.adminSearchCard,.appCreate,.appScanner,.appFinishBox,.statsFilters,.statsPanel,.adminWorkStore,.kegTransferCard,.woPage .card){padding:18px;}
body.warehouseDesktop main.wrap :is(.actions,.appActions,.warehouseHistoryActions,.marketTopActions,.marketHistoryActions,.marketPrintActions,.kegTransferActions,.statsFilterActions){gap:10px;align-items:center;flex-wrap:wrap;min-width:0;}
body.warehouseDesktop main.wrap :is(.actions,.appActions,.warehouseHistoryActions,.marketTopActions,.marketHistoryActions,.marketPrintActions,.kegTransferActions)>form{min-width:0;margin:0;}
/* Match field heights in the editing/filter forms, but do not resize quantity,
   barcode scanner controls, checkbox/radio buttons or the plus/minus picking controls. */
body.warehouseDesktop main.wrap :is(.form,.warehouseDesktopSearch,.statsFilters,.woFilters,.kegFilters,.workHoursHistoryFilters,.appCreateForm,.appBindSearchGrid,.adminWorkTop) :is(input:not([type]),input[type=text],input[type=search],input[type=date],input[type=month],input[type=time],input[type=password],input[type=number],input[type=tel],select){box-sizing:border-box;min-width:0;max-width:100%;min-height:var(--wh-field);border:1px solid #cbd5e1;border-radius:9px;padding:8px 11px;background:#fff;color:var(--wh-text);font-size:14px;line-height:1.3;}
body.warehouseDesktop main.wrap :is(.form,.warehouseDesktopSearch,.statsFilters,.woFilters,.kegFilters,.workHoursHistoryFilters,.appCreateForm) label{min-width:0;color:var(--wh-muted);font-size:13px;font-weight:650;gap:6px;}
body.warehouseDesktop main.wrap :is(.form,.warehouseDesktopSearch,.statsFilters,.woFilters,.kegFilters,.workHoursHistoryFilters,.appCreateForm,.appBindSearchGrid,.adminWorkTop) :is(input,select,textarea):focus-visible{outline:2px solid #93c5fd;outline-offset:1px;}
body.warehouseDesktop main.wrap :is(.form,.warehouseDesktopSearch,.statsFilters,.woFilters,.kegFilters,.workHoursHistoryFilters,.appCreateForm,.actions,.appActions,.warehouseHistoryActions,.marketTopActions,.marketHistoryActions,.marketPrintActions,.kegTransferActions,.adminWorkSwitcher,.woTabs) :is(.btn,button):not(.iconBtn):not(.compactBtn):not(.deleteIcon):not(.editIconBtn):not(.minusBtn):not(.appManualAddBtn):not(.appSheetClose){min-height:var(--wh-field);justify-content:center;text-align:center;line-height:1.25;border-radius:9px;font-size:13px;white-space:normal;box-sizing:border-box;}
body.warehouseDesktop main.wrap :is(.warehouseDesktopSearch,.statsFilters,.woFilters,.kegFilters,.appCreateForm){gap:12px;align-items:end;}
body.warehouseDesktop main.wrap .warehouseDesktopSearch{display:grid!important;grid-template-columns:minmax(180px,1fr) minmax(185px,.65fr) minmax(92px,auto) minmax(92px,auto);align-items:end;}
body.warehouseDesktop main.wrap .warehouseDesktopSearch>label{min-width:0;}
body.warehouseDesktop main.wrap .warehouseDesktopSearch>:is(button,.btn){width:100%;margin:0;}
body.warehouseDesktop main.wrap .warehouseBulkRead{margin-bottom:16px;}
body.warehouseDesktop main.wrap .warehouseBulkRead button{min-height:var(--wh-field);justify-content:center;}
body.warehouseDesktop main.wrap .adminProductAddForm{grid-template-columns:minmax(190px,1.6fr) minmax(100px,.65fr) minmax(130px,.8fr) auto;gap:12px;}
body.warehouseDesktop main.wrap :is(.adminProductCats,.barcodeCategoryPicker){gap:8px;align-items:stretch;}
body.warehouseDesktop main.wrap .barcodeCategoryPicker{grid-template-columns:repeat(auto-fit,minmax(min(100%,130px),1fr));}
body.warehouseDesktop main.wrap .barcodeCategoryBtn{min-width:0;min-height:52px;}
body.warehouseDesktop main.wrap .statsFilters{grid-template-columns:repeat(4,minmax(0,1fr));}
body.warehouseDesktop main.wrap .statsCards{grid-template-columns:repeat(12,minmax(0,1fr));gap:12px;}
body.warehouseDesktop main.wrap .statsCards>.statsMetric{grid-column:span 3;}
body.warehouseDesktop main.wrap .statsCards>.statsMetric:nth-child(n+5){grid-column:span 4;}
body.warehouseDesktop main.wrap .statsMetric{padding:12px;min-height:86px;}
body.warehouseDesktop main.wrap .statsMetric small{overflow-wrap:anywhere;}
body.warehouseDesktop main.wrap .dateInputWrap{min-height:42px;padding:8px 11px;align-items:center;}
body.warehouseDesktop main.wrap .dateInputWrap>input{min-height:0!important;height:auto!important;}
body.warehouseDesktop main.wrap .statsOverviewGrid{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;}
body.warehouseDesktop main.wrap .woPage .woTabs{grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;}
body.warehouseDesktop main.wrap .woPage .woFilters{grid-template-columns:repeat(6,minmax(0,1fr));}
body.warehouseDesktop main.wrap .kegFilters{grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));}
body.warehouseDesktop main.wrap .kegFilters>:is(button,.btn){width:100%;}
body.warehouseDesktop main.wrap .adminWorkSwitcher{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));max-width:620px;gap:10px;}
body.warehouseDesktop main.wrap .adminWorkTop{flex-wrap:wrap;}
body.warehouseDesktop main.wrap .warehouseWorkGrid:not(.warehouseWorkGridSingle){grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:16px;}
body.warehouseDesktop main.wrap .workHoursHistoryFilters{flex-wrap:wrap;}
body.warehouseDesktop main.wrap .messagesLayout{grid-template-columns:minmax(175px,250px) minmax(0,1fr)!important;gap:16px!important;}
body.warehouseDesktop main.wrap .messagesLayout>.card{min-width:0;}
body.warehouseDesktop main.wrap .warehouseControlGrid{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-top:16px;}
body.warehouseDesktop main.wrap .warehouseControlCard{min-height:112px;justify-content:center;gap:8px;}
/* Preserve wide editable tables, scrolling them in their own region. Do not
   change the compact ordered/actual picking display or print table styles. */
body.warehouseDesktop main.wrap :is(.listWrap,.tableWrap,.adminProductsTableWrap,.woTableWrap,.statsTableWrap,.marketTableWrap,.appHistoryTableWrap,.appItemsTableWrap){max-width:100%;min-width:0;overflow-x:auto;overscroll-behavior-x:contain;}
body.warehouseDesktop main.wrap :is(.listTable,.woTable,.statsTable,.marketTable,.appHistoryTable){font-size:13px;}
body.warehouseDesktop main.wrap :is(.listTable,.woTable,.statsTable,.marketTable,.appHistoryTable) thead th{background:#edf2f8;color:#354963;font-weight:700;vertical-align:middle;}
body.warehouseDesktop main.wrap :is(.listTable,.woTable,.statsTable,.marketTable,.appHistoryTable) tbody td{vertical-align:middle;}
body.warehouseDesktop main.wrap :is(.listTable,.woTable,.statsTable,.marketTable,.appHistoryTable) tbody tr:hover{background:#f8fbff;}
body.warehouseDesktop main.wrap :is(.form,.woFilters,.statsFilters,.kegFilters)>*{min-width:0;}
body.warehouseDesktop main.wrap .form[action='/admin-accounting']{grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr))!important;gap:12px;}
body.warehouseDesktop main.wrap .form[action='/admin-accounting']>button{width:100%;}
}
@media screen and (min-width:701px) and (max-width:1200px){
body.warehouseDesktop main.wrap .adminProductAddForm{grid-template-columns:repeat(2,minmax(0,1fr));}
body.warehouseDesktop main.wrap .adminProductAddActions{flex-wrap:wrap;}
body.warehouseDesktop main.wrap .statsFilters{grid-template-columns:repeat(2,minmax(0,1fr));}
body.warehouseDesktop main.wrap .statsOverviewGrid{grid-template-columns:minmax(0,1fr);}
body.warehouseDesktop main.wrap .warehouseWorkGrid:not(.warehouseWorkGridSingle){grid-template-columns:minmax(0,1fr);}
body.warehouseDesktop main.wrap .marketTop,body.warehouseDesktop main.wrap .marketHistoryHead{grid-template-columns:minmax(0,1fr);}
body.warehouseDesktop main.wrap .warehouseDesktopSearch{grid-template-columns:repeat(2,minmax(0,1fr));}
}
@media screen and (min-width:1600px){body.warehouseDesktop main.wrap .statsCards{grid-template-columns:repeat(7,minmax(0,1fr));}body.warehouseDesktop main.wrap .statsCards>.statsMetric:nth-child(n){grid-column:span 1;}}
@media screen and (min-width:701px) and (max-width:900px){
body.warehouseDesktop main.wrap .statsCards{grid-template-columns:repeat(2,minmax(0,1fr));}
body.warehouseDesktop main.wrap .statsCards>.statsMetric:nth-child(n){grid-column:span 1;}
body.warehouseDesktop main.wrap .statsCards>.statsMetric:last-child{grid-column:1/-1;}
body.warehouseDesktop main.wrap .woPage .woTabs{grid-template-columns:repeat(2,minmax(0,1fr));}
body.warehouseDesktop main.wrap .woPage .woFilters{grid-template-columns:repeat(2,minmax(0,1fr));}
body.warehouseDesktop main.wrap .woPage .woFilters>label,body.warehouseDesktop main.wrap .woPage .woFilters>.btn{grid-column:span 1;}
body.warehouseDesktop main.wrap .warehouseControlGrid{grid-template-columns:minmax(0,1fr);}
body.warehouseDesktop main.wrap .messagesLayout{grid-template-columns:minmax(110px,145px) minmax(0,1fr)!important;gap:10px!important;}
body.warehouseDesktop main.wrap .adminWorkMetrics{grid-template-columns:repeat(auto-fit,minmax(min(100%,125px),1fr));}
}

`;
// Restore the saved desktop state before the header and sidebar are painted.
const bootstrap=`(function(){try{document.body.classList.toggle('warehouseDesktopCollapsed',localStorage.getItem('tarankaWarehouseSidebar')==='collapsed')}catch(e){}})();`;
const client=`(function(){const b=document.body,nav=document.querySelector('.warehouseDesktopSidebar'),toggle=document.querySelector('.warehouseSidebarToggle');if(!nav||!toggle)return;function set(v){b.classList.toggle('warehouseDesktopCollapsed',v);toggle.setAttribute('aria-expanded',String(!v));toggle.setAttribute('aria-label',v?'Розгорнути меню':'Згорнути меню');toggle.textContent=v?'»':'«';}try{set(localStorage.getItem('tarankaWarehouseSidebar')==='collapsed')}catch(e){set(false)}toggle.addEventListener('click',()=>{const v=!b.classList.contains('warehouseDesktopCollapsed');set(v);try{localStorage.setItem('tarankaWarehouseSidebar',v?'collapsed':'expanded')}catch(e){}});const path=new URL(document.baseURI).pathname;let best=null;for(const a of nav.querySelectorAll('a[href]')){const p=new URL(a.href).pathname;const match=p===path||(p==='/admin-control'&&['/admin-settings','/admin-system-settings','/admin-backup','/admin-keg-types','/admin-protected'].includes(path))||(p!='/admin'&&p!='/admin-logout'&&path.startsWith(p+'/'))||(p==='/admin-orders'&&path.startsWith('/admin-order-'));if(match&&(!best||p.length>new URL(best.href).pathname.length))best=a;}if(best)best.setAttribute('aria-current','page');})();`;
module.exports={state,isNew,selectedStage,metrics,cards,mobileStatusNav,orderFilter,searchForm,bulkReviewForm,css,bootstrap,client};
