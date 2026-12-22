'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const {spawn}=require('node:child_process');const net=require('node:net');
const {splitCart,orderAllows,alcoholBadge,nextCartOrderId}=require('../split-carts.cjs');
const main={id:'p-main',name:'TEST_ORDINARY',category:'Напої',weight:'1',resultUnit:'szt',packUnit:'szt',qty:2};
const alc={id:'p-alc',name:'TEST_ALCOHOL',category:'Алкоголь',weight:'1',resultUnit:'szt',packUnit:'szt',qty:3};
assert.deepEqual(splitCart([main,alc]),{main:[main],alcohol:[alc]});assert.equal(splitCart([{...alc,category:'Напої'}],[alc]).alcohol.length,1);assert.equal(orderAllows({cartKind:'main'},alc),false);assert.equal(orderAllows({},alc),true);assert.match(alcoholBadge({items:[main,alc]}),/змішана/);assert.equal(alcoholBadge({items:[main]}),'');assert.equal(nextCartOrderId([{id:'42'}],42),'43');
(async()=>{
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'taranka-cart-test-'));let server;let logs='';
try{
const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
const shop='Test Shop',sid='test-shop-session',admin='test-admin-session';const seed={products:[main,alc],orders:[],shops:[{id:'s1',name:shop,login:'test-shop',password:'test-only-password'}],sessions:{[sid]:{shop},[admin]:{admin:true}},carts:{['shop:'+shop]:[main,alc]}};const dbPath=path.join(dir,'db.json');fs.writeFileSync(dbPath,JSON.stringify(seed));
server=spawn(process.execPath,[path.join(__dirname,'../server.cjs')],{env:{...process.env,PORT:String(port),DATA_DIR:dir,UPLOADS_DIR:path.join(dir,'uploads')},stdio:['ignore','pipe','pipe']});server.stdout.on('data',d=>logs+=d);server.stderr.on('data',d=>logs+=d);
const base='http://127.0.0.1:'+port;let up=false;for(let i=0;i<80;i++){try{if((await fetch(base+'/healthz')).ok){up=true;break}}catch{}await new Promise(r=>setTimeout(r,100))}assert.ok(up,'server startup');
const get=async(url,cookie=sid)=>{const r=await fetch(base+url,{headers:{cookie:'sid='+cookie},redirect:'manual'});return {status:r.status,text:await r.text(),location:r.headers.get('location')}};
const post=async(url,data,cookie=sid)=>{const r=await fetch(base+url,{method:'POST',headers:{cookie:'sid='+cookie,'content-type':'application/x-www-form-urlencoded','x-requested-with':'fetch'},body:new URLSearchParams(data),redirect:'manual'});return {status:r.status,text:await r.text(),location:r.headers.get('location')}};
const db=()=>JSON.parse(fs.readFileSync(dbPath,'utf8'));const cart=()=>db().carts['shop:'+shop];const basketHtml=t=>t.split('<div data-cart-page>')[1].split('<section class="orderHistory">')[0];
let r=await get('/cart?kind=main');assert.equal(r.status,200);assert.match(basketHtml(r.text),/TEST_ORDINARY/);assert.doesNotMatch(basketHtml(r.text),/TEST_ALCOHOL/);assert.match(r.text,/\/checkout\?kind=main/);
r=await get('/cart?kind=alcohol');assert.equal(r.status,200);assert.match(basketHtml(r.text),/TEST_ALCOHOL/);assert.doesNotMatch(basketHtml(r.text),/TEST_ORDINARY/);
r=await get('/checkout?kind=alcohol');assert.equal(r.status,200);assert.match(r.text,/TEST_ALCOHOL/);assert.doesNotMatch(r.text,/TEST_ORDINARY/);assert.match(r.text,/name="kind" value="alcohol"/);
r=await post('/checkout',{});assert.equal(r.status,302);assert.equal(db().orders.length,0);assert.equal(cart().length,2);
r=await post('/checkout',{kind:'alcohol',comment:'test'});assert.equal(r.status,200);assert.equal(db().orders.length,1);const o=db().orders[0];assert.equal(o.cartKind,'alcohol');assert.deepEqual(o.items.map(i=>i.id),[alc.id]);assert.deepEqual(cart().map(i=>i.id),[main.id]);
r=await get('/admin-orders',admin);assert.equal(r.status,200);assert.match(r.text,/<span class="alcoholOrderBadge"[^>]*>А<\/span>/);r=await get('/admin-order-picking?id='+o.id,admin);assert.equal(r.status,200);assert.match(r.text,/<span class="alcoholOrderBadge"[^>]*>А<\/span>/);
r=await post('/order-edit/auto',{id:o.id,field:'qty',productId:main.id,qty:'1',expectedRevision:'0',operationId:'test-operation-01'});assert.equal(r.status,400);assert.equal(db().orders[0].items.length,1);
r=await post('/admin/order-picking-manual-add',{id:o.id,productId:main.id,value:'1'},admin);assert.equal(r.status,400);assert.equal(db().orders[0].items.length,1);
r=await get('/order-edit/catalog-chunk?id='+o.id);assert.equal(r.status,200);assert.doesNotMatch(r.text,/TEST_ORDINARY/);assert.match(r.text,/TEST_ALCOHOL/);
r=await post('/cart/add',{id:alc.id,delta:'1'});assert.equal(r.status,200);assert.equal(cart().length,2);
r=await post('/cart/clear',{kind:'alcohol'});assert.equal(r.status,200);assert.deepEqual(cart().map(i=>i.id),[main.id]);assert.equal(JSON.parse(r.text).clearedKind,'alcohol');
r=await post('/cart/add',{id:alc.id,delta:'1'});assert.equal(r.status,200);r=await post('/checkout',{kind:'main'});assert.equal(r.status,200);assert.equal(db().orders.length,2);assert.equal(db().orders[1].cartKind,'main');assert.deepEqual(db().orders[1].items.map(i=>i.id),[main.id]);assert.deepEqual(cart().map(i=>i.id),[alc.id]);assert.notEqual(db().orders[0].orderNo,db().orders[1].orderNo);
r=await post('/cart/clear',{});assert.equal(r.status,400);assert.equal(cart().length,1);r=await post('/checkout',{kind:'main'});assert.equal(r.status,302);assert.equal(db().orders.length,2);
// New picking quantity view: 3 ordered / 0 picked, then partial, absent and finalize.
const id=o.id; const pair=(html,a,b)=>{assert.match(html,new RegExp('class="pickOrdered"[^>]*>'+a+' szt</span>'));assert.match(html,new RegExp('class="pickActual"[^>]*>'+b+' szt</span>'))};
r=await get('/admin-order-picking?id='+id,admin);pair(r.text,3,0);
const pick=async(status,actualTotal)=>{const response=await post('/admin/order-picking-update',{id,itemKey:'idx:0',status,actualTotal},admin);assert.equal(response.status,200);return JSON.parse(response.text).html};
pair(await pick('present','2'),3,2);pair(await pick('absent','3'),3,0);assert.equal(db().orders[0].pickingItems['idx:0'].actualTotal,0);pair(await pick('present','1'),3,1);
r=await post('/admin/order-picking-finalize',{id},admin);assert.equal(r.status,200);pair(JSON.parse(r.text).html,3,1);assert.equal(db().orders[0].items[0].orderedQty,3);assert.equal(db().orders[0].items[0].qty,1);
r=await post('/admin/order-picking-reopen',{id},admin);assert.equal(r.status,200);pair(JSON.parse(r.text).html,3,1);pair(await pick('present','3'),3,3);
console.log('PASS: split cart regression, ordered/picked view, partial, absent, finalize, reopen');
}catch(e){console.error(logs);throw e}finally{if(server){server.kill();await new Promise(r=>server.once('exit',r))}fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
