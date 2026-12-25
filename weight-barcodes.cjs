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

// A saved template supplies only the format geometry, never the product identity.
function configure(input,db,product,existingId=''){
 const a=clean(input.sample1),b=clean(input.sample2),w1=weightGrams(input.weight1);
 let rule;
 if(b||String(input.weight2||'').trim()){
  rule=validate(input,db,product,existingId);
 }else{
  const t=(db.weightBarcodeRules||[]).find(r=>String(r.id)===String(input.templateId||''));
  if(!product||!t||!w1||!/^\d{8,32}$/.test(a)||a.length!==String(t.mask||'').length)throw Error('Для одного зразка потрібен перевірений шаблон. Або додайте другу упаковку.');
  if(!Number.isInteger(t.start)||!Number.isInteger(t.length)||t.start<0||t.length<1||t.length>8||t.start+t.length>a.length-(t.checksum==='ean13'?1:0)||![1,10,100,1000].includes(t.divisor)||!['ean13','none'].includes(t.checksum))throw Error('Некоректний готовий шаблон.');
  rule={productId:product.id,mask:maskFor(a,t.start,t.length,t.checksum),start:t.start,length:t.length,divisor:t.divisor,checksum:t.checksum,sample1:a,sample2:'',weight1:w1/1000,weight2:null,templateId:String(t.id)};
  if(gramsFor(rule,a)!==w1)throw Error('Вага не відповідає готовому шаблону. Додайте другу упаковку.');
  for(const r of db.weightBarcodeRules||[])if(String(r.id)!==String(existingId)&&overlaps(rule.mask,String(r.mask||'')))throw Error('Цей шаблон перетинається з наявним ваговим форматом.');
  for(const r of db.productBarcodes||[])if(String(r.productId)!==String(product.id)&&matches(rule,clean(r.barcode)))throw Error('Шаблон збігається зі штрихкодом іншого товару.');
 }
 const c=clean(input.sample3),w3=weightGrams(input.weight3);
 if(c||String(input.weight3||'').trim()){
  if(!c||!w3||c===a||c===b||w3===w1||w3===weightGrams(input.weight2)||gramsFor(rule,c)!==w3)throw Error('Третій зразок має бути іншою упаковкою з іншою вагою та відповідати формату.');
  rule.sample3=c;rule.weight3=w3/1000;
 }else{rule.sample3='';rule.weight3=null;}
 return rule;
}
function suggest(input,db,product,existingId=''){
 const a=clean(input.sample1),b=clean(input.sample2),result=[],seen=new Set();
 if(!product||!weightGrams(input.weight1)||!/^\d{8,32}$/.test(a))throw Error('Оберіть товар, відскануйте код та введіть вагу з етикетки.');
 const add=(r,templateId='')=>{const key=[r.mask,r.start,r.length,r.divisor,r.checksum].join('|');if(seen.has(key))return;seen.add(key);result.push({start:r.start+1,length:r.length,divisor:r.divisor,checksum:r.checksum,mask:r.mask,templateId});};
 if(!b&&!String(input.weight2||'').trim()){
  // Reuse only already saved geometry, and do not guess between different candidates.
  for(const t of db.weightBarcodeRules||[]){try{add(configure({...input,templateId:t.id},db,product,existingId),String(t.id))}catch(e){}}
 }else{
  const check=input.checksum==='none'?'none':a.length===13?'ean13':'none';
  if(check==='ean13'&&(!ean13(a)||!ean13(b)))throw Error('Контрольна цифра EAN-13 не збігається. Перевірте коди або уточніть тип у додаткових налаштуваннях.');
  for(let start=1;start<=a.length;start++)for(let length=1;length<=8;length++)for(const divisor of [1000,100,10,1]){
   try{add(configure({...input,start,length,divisor,checksum:check},db,product,existingId))}catch(e){}
  }
 }
 return result;
}
module.exports.configure=configure;module.exports.suggest=suggest;
