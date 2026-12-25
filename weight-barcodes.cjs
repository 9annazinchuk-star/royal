'use strict';
const clean=v=>String(v??'').trim().replace(/\s+/g,'');
function ean13(code){return /^\d{13}$/.test(code)&&[...code].reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0)%10===0}
function weightGrams(v){const s=String(v??'').trim().replace(',','.');if(!/^\d{1,5}(?:\.\d{1,3})?$/.test(s))return null;const n=Math.round(Number(s)*1000);return n>0?n:null}
function maskFor(code,start,len,checksum){return [...code].map((c,i)=>i>=start&&i<start+len||checksum==='ean13'&&i===12?'?':c).join('')}
function matches(rule,code){return typeof rule.mask==='string'&&/^\d+$/.test(code)&&code.length===rule.mask.length&&[...rule.mask].every((c,i)=>c==='?'||c===code[i])}
function gramsFor(rule,code){if(!matches(rule,code)||rule.checksum==='ean13'&&!ean13(code))return null;const digits=code.slice(rule.start,rule.start+rule.length);const grams=Number(digits)*1000/rule.divisor;return Number.isSafeInteger(grams)&&grams>0?grams:null}
function overlaps(a,b){return a.length===b.length&&[...a].every((c,i)=>c==='?'||b[i]==='?'||c===b[i])}
function validate(input,db,product,existingId=''){
 const fail=msg=>{throw Error(msg)};
 if(!product)fail('Оберіть товар.');
 const a=clean(input.sample1),b=clean(input.sample2),start=Number(input.start)-1,length=Number(input.length),divisor=Number(input.divisor),checksum=String(input.checksum||'');
 if(!['ean13','none'].includes(checksum))fail('Оберіть тип контрольної цифри.');
 if(!/^\d{8,32}$/.test(a)||!/^\d{8,32}$/.test(b)||a.length!==b.length||a===b)fail('Потрібні два різні цифрові штрихкоди однакової довжини (8–32 цифри).');
 if(checksum==='ean13'&&(!ean13(a)||!ean13(b)))fail('Контрольна цифра EAN-13 не збігається. Перевірте обидва штрихкоди.');
 const end=a.length-(checksum==='ean13'?1:0);
 if(!Number.isInteger(start)||!Number.isInteger(length)||start<0||length<1||length>8||start+length>end||end-length<4||![1,10,100,1000].includes(divisor))fail('Некоректні позиції ваги. Залиште щонайменше 4 постійні цифри коду товару.');
 const mask=maskFor(a,start,length,checksum);
 if(mask!==maskFor(b,start,length,checksum))fail('Постійна частина двох кодів відрізняється. Перевірте позиції або використайте етикетки одного товару.');
 const w1=weightGrams(input.weight1),w2=weightGrams(input.weight2);
 const rule={productId:product.id,mask,start,length,divisor,checksum,sample1:a,sample2:b,weight1:w1/1000,weight2:w2/1000};
 if(!w1||!w2||w1===w2||gramsFor(rule,a)!==w1||gramsFor(rule,b)!==w2)fail('Розшифрована вага має точно збігатися з двома різними фактичними вагами на етикетках.');
 for(const r of db.weightBarcodeRules||[])if(String(r.id)!==String(existingId)&&overlaps(mask,String(r.mask||'')))fail('Цей шаблон перетинається з іншим ваговим форматом. Виберіть точнішу постійну частину.');
 for(const r of db.productBarcodes||[])if(String(r.productId)!==String(product.id)&&matches(rule,clean(r.barcode)))fail('Шаблон збігається зі штрихкодом іншого товару.');
 return rule;
}
function resolve(db,code){
 code=clean(code);const exact=(db.productBarcodes||[]).find(b=>String(b.barcode)===code);const rules=(db.weightBarcodeRules||[]).filter(r=>matches(r,code));
 if(rules.length>1||rules.length===1&&exact&&String(exact.productId)!==String(rules[0].productId))return {error:'Конфлікт штрихкодів. Перевірте налаштування товару.'};
 if(rules.length===1){const r=rules[0];if(r.checksum==='ean13'&&!ean13(code))return {error:'Некоректна контрольна цифра вагового штрихкоду. Повторіть сканування.'};return {binding:{productId:r.productId,unitType:'кілограми'},grams:gramsFor(r,code),rule:r}}
 return {binding:exact};
}
module.exports={validate,resolve,matches,gramsFor,ean13,weightGrams};
