'use strict';
const ALCOHOL='alcohol', MAIN='main';
function validKind(kind){return kind===ALCOHOL||kind===MAIN;}
function productKind(item){return String(item?.category||'').trim().toLowerCase()==='алкоголь'?ALCOHOL:MAIN;}
function cartItemKind(item,products=[]){const id=String(item.productId||item.id||'');const p=products.find(p=>String(p.id)===id);return productKind(p||item);}
function splitCart(items=[],products=[]){const out={main:[],alcohol:[]};for(const item of items)out[cartItemKind(item,products)].push(item);return out;}
function orderAllows(order,item){return !validKind(order?.cartKind)||order.cartKind===productKind(item);}
function alcoholBadge(order){const items=order?.items||[];if(order?.cartKind!==ALCOHOL&&!items.some(i=>productKind(i)===ALCOHOL))return '';const mixed=items.some(i=>productKind(i)===MAIN);return '<span class="alcoholOrderBadge" title="'+(mixed?'Містить алкоголь (змішана заявка)':'Алкоголь')+'" aria-label="'+(mixed?'Містить алкоголь':'Алкоголь')+'">А</span> ';}
function kindLabel(kind){return kind===ALCOHOL?'Алкоголь':'Інші товари';}
function nextCartOrderId(orders=[],now=Date.now()){let id=now;const ids=new Set(orders.map(o=>String(o.id)));while(ids.has(String(id)))id++;return String(id);}
module.exports={validKind,productKind,cartItemKind,splitCart,orderAllows,alcoholBadge,kindLabel,nextCartOrderId};
