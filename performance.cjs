'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const logoManifest = require('./logo-assets.json');
const logos = new Map(Object.values(logoManifest).map(name => {
  const body = fs.readFileSync(path.join(__dirname, name));
  const digest = crypto.createHash('sha256').update(body).digest('hex');
  if (!name.endsWith(`-${digest.slice(0,16)}.webp`)) throw new Error('Logo asset does not match version: '+name);
  return ['/'+name, {body, etag:'"'+digest+'"'}];
}));
function logoUrl(role) { return '/'+logoManifest[role]; }
function isLogoAsset(pathname) { return logos.has(pathname); }
function serveLogo(req,res,pathname) {
  const asset = logos.get(pathname);
  if (!asset || !['GET','HEAD'].includes(req.method)) return false;
  const headers = {'Content-Type':'image/webp','Cache-Control':'public, max-age=31536000, immutable','ETag':asset.etag,'X-Content-Type-Options':'nosniff'};
  const candidates = String(req.headers['if-none-match']||'').split(',').map(s=>s.trim().replace(/^W\//,''));
  if (candidates.includes('*') || candidates.includes(asset.etag)) { res.writeHead(304,headers); res.end(); return true; }
  res.writeHead(200,{...headers,'Content-Length':asset.body.length});
  res.end(req.method==='HEAD'?undefined:asset.body);
  return true;
}
function acceptsGzip(header) {
  let explicit=null, wildcard=null;
  for(const entry of String(header||'').split(',')) {
    const [encoding,...params]=entry.trim().toLowerCase().split(';');
    let q=1;
    for (const p of params) { const m=p.trim().match(/^q\s*=\s*(.*)$/); if(m) { const n=Number(m[1]); q=Number.isFinite(n)&&n>=0&&n<=1?n:0; } }
    if(encoding.trim()==='gzip') explicit=q;
    if(encoding.trim()==='*') wildcard=q;
  }
  return (explicit??wildcard??0)>0;
}
function sendText(res,status,contentType,body) {
  const buffer=Buffer.isBuffer(body)?body:Buffer.from(String(body),'utf8');
  const existingVary=typeof res.getHeader==='function'?res.getHeader('Vary'):null;
  const vary=String(existingVary||'').split(',').map(x=>x.trim()).filter(Boolean);
  if(!vary.some(x=>x.toLowerCase()==='accept-encoding'||x==='*')) vary.push('Accept-Encoding');
  const headers={'Content-Type':contentType,'Cache-Control':'private, no-store','Vary':vary.join(', ')};
  const req=res.req;
  const finish=(data,gzip=false)=>{
    if(res.destroyed||res.writableEnded)return;
    res.writeHead(status,{...headers,...(gzip?{'Content-Encoding':'gzip'}:{}),'Content-Length':data.length});
    res.end(req?.method==='HEAD'?undefined:data);
  };
  // Do not compress non-GET responses or documents with embedded CSRF values.
  // All text remains private; only versioned public logo assets are cacheable.
  if(req?.method!=='GET'||buffer.length<1024||!acceptsGzip(req.headers['accept-encoding'])||/csrf/i.test(buffer.toString('utf8'))||status<200||status===204||status===304) return finish(buffer);
  zlib.gzip(buffer,{level:4},(error,data)=>{
    if(error||data.length>=buffer.length) return finish(buffer);
    finish(data,true);
  });
}
module.exports={logoUrl,isLogoAsset,serveLogo,sendText,acceptsGzip};
