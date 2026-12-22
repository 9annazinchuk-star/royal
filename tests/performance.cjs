'use strict';
const assert=require('node:assert/strict');
const http=require('node:http');
const zlib=require('node:zlib');
const {logoUrl,isLogoAsset,serveLogo,sendText,acceptsGzip}=require('../performance.cjs');
const html='<html><body>'+('Товар та категорія. '.repeat(4000))+'</body></html>';
const json=JSON.stringify({products:Array.from({length:200},(_,i)=>({id:i,name:'Тестовий товар'}))});
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(serveLogo(req,res,pathname))return;
  if(pathname==='/json')return sendText(res,200,'application/json; charset=utf-8',json);
  if(pathname==='/secret')return sendText(res,200,'text/html; charset=utf-8',html+'<input name="csrf" value="test">');
  if(pathname==='/small')return sendText(res,200,'text/plain','ok');
  res.setHeader('Set-Cookie','sid=test; HttpOnly');
  sendText(res,200,'text/html; charset=utf-8',html);
});
(async()=>{
  assert.equal(acceptsGzip('br, gzip;q=0'),false);assert.equal(acceptsGzip('*;q=1, gzip;q=0'),false);assert.equal(acceptsGzip('br, GZIP;q=0.5'),true);assert.equal(acceptsGzip('*;q=0.3'),true);assert.equal(acceptsGzip(undefined),false);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  function get(path,headers={},method='GET'){return new Promise((resolve,reject)=>{const req=http.request({hostname:'127.0.0.1',port:server.address().port,path,headers,method},res=>{const chunks=[];res.on('data',x=>chunks.push(x));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));});req.on('error',reject);req.end();});}
  for(const role of ['login','main','holiday']){
    const url=logoUrl(role);assert(isLogoAsset(url));const r=await get(url);assert.equal(r.status,200);assert.equal(r.headers['content-type'],'image/webp');assert.match(r.headers['cache-control'],/immutable/);assert.equal(r.body.subarray(8,12).toString(),'WEBP');assert.equal(Number(r.headers['content-length']),r.body.length);
    const cached=await get(url,{'if-none-match':r.headers.etag});assert.equal(cached.status,304);assert.equal(cached.body.length,0);const head=await get(url,{},'HEAD');assert.equal(head.body.length,0);assert.equal(Number(head.headers['content-length']),r.body.length);
  }
  assert.notEqual(logoUrl('main'),logoUrl('holiday'));
  const plain=await get('/');const zipped=await get('/',{'accept-encoding':'gzip'});
  assert.equal(plain.body.toString(),html);assert.equal(zipped.headers['content-encoding'],'gzip');assert.equal(zlib.gunzipSync(zipped.body).toString(),html);assert.equal(zipped.headers['vary'],'Accept-Encoding');assert.equal(zipped.headers['cache-control'],'private, no-store');assert(zipped.headers['set-cookie'][0].startsWith('sid='));assert(zipped.body.length<plain.body.length);
  assert.equal((await get('/',{'accept-encoding':'gzip;q=0, *;q=1'})).headers['content-encoding'],undefined);
  assert.equal((await get('/secret',{'accept-encoding':'gzip'})).headers['content-encoding'],undefined);
  assert.equal((await get('/small',{'accept-encoding':'gzip'})).headers['content-encoding'],undefined);
  assert.equal((await get('/',{'accept-encoding':'gzip'},'POST')).headers['content-encoding'],undefined);
  const j=await get('/json',{'accept-encoding':'gzip'});assert.equal(zlib.gunzipSync(j.body).toString(),json);
  console.log('PASS: HTTP WebP, immutable cache, ETag 304, HEAD, distinct variants, gzip HTML/JSON, unchanged payload, cookie, q=0, no gzip on POST/CSRF/small responses.');
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>server.close());
