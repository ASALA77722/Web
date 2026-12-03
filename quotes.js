// Calculs et validation des brouillons de devis : entiers uniquement, aucun service externe.
const VAT_RATES = ['0', '2.1', '5.5', '10', '20'];
function text(body, name, max, required = false) {
  const v = body[name];
  if (typeof v !== 'string' || v.length > max || (required && !v.trim())) throw new Error(`Champ invalide : ${name}`);
  return v.trim();
}
function date(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00.000Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0,10) === value;
}
function decimal(value, scale, max) {
  if (typeof value !== 'string') throw new Error('Nombre invalide');
  const match = value.trim().replace(',', '.').match(new RegExp(`^(\\d{1,9})(?:\\.(\\d{1,${scale}}))?$`));
  if (!match) throw new Error('Nombre invalide');
  const result = BigInt(match[1]) * (10n ** BigInt(scale)) + BigInt((match[2] || '').padEnd(scale, '0'));
  if (result > BigInt(max)) throw new Error('Nombre trop élevé');
  return result;
}
function values(v) { return Array.isArray(v) ? v : typeof v === 'string' ? [v] : []; }
function calculate(body) {
  const taxMode=text(body,'tax_mode',20,true), result={};
  if (!['normal','franchise'].includes(taxMode)) throw new Error('Régime de TVA invalide.');
  const descriptions=values(body.line_description), quantities=values(body.line_quantity), prices=values(body.line_price), rates=values(body.line_vat);
  if (!descriptions.length || descriptions.length > 20 || descriptions.length !== quantities.length || descriptions.length !== prices.length || descriptions.length !== rates.length) throw new Error('Lignes invalides.');
  const groups = new Map(); let totalHT=0n;
  result.lines = [];
  for (let i=0; i<descriptions.length; i++) {
    const d=descriptions[i], q=quantities[i], p=prices[i], vat=rates[i];
    if ([d,q,p,vat].some(v=>typeof v !== 'string')) throw new Error('Ligne invalide.');
    if (!d.trim() && !q.trim() && !p.trim()) continue;
    if (!d.trim() || d.length>200 || !VAT_RATES.includes(vat)) throw new Error('Description ou taux de TVA invalide.');
    const quantity=decimal(q,3,10000000), price=decimal(p,2,100000000);
    if (quantity===0n) throw new Error('La quantité doit être positive.');
    if (taxMode==='franchise' && vat!=='0') throw new Error('En franchise de TVA, choisissez 0 % pour chaque ligne.');
    const ht=(quantity*price+500n)/1000n;
    totalHT+=ht; groups.set(vat,(groups.get(vat)||0n)+ht);
    result.lines.push({description:d.trim(),quantity:q.trim().replace(',','.'),unit_price_cents:Number(price),vat_rate:vat,ht_cents:Number(ht)});
  }
  if (!result.lines.length) throw new Error('Ajoutez au moins une ligne complète.');
  result.tax_groups=[...groups].map(([rate,base])=>{
    const basis=decimal(rate,1,200); const tax=(base*basis+500n)/1000n;
    return {rate,base_cents:Number(base),tax_cents:Number(tax)};
  }).sort((a,b)=>Number(a.rate)-Number(b.rate));
  const totalTax=result.tax_groups.reduce((a,g)=>a+BigInt(g.tax_cents),0n);
  result.total_ht_cents=Number(totalHT);result.total_tax_cents=Number(totalTax);result.total_ttc_cents=Number(totalHT+totalTax);
  return result;
}
function parse(body) {
  const result = {
    title: text(body,'title',160,true), issuer_name: text(body,'issuer_name',200,true),
    issuer_address: text(body,'issuer_address',500,true), issuer_siren: text(body,'issuer_siren',30,true),
    issuer_vat: text(body,'issuer_vat',50), client_name: text(body,'client_name',200,true),
    client_address: text(body,'client_address',500,true), issue_date: text(body,'issue_date',10,true),
    valid_until: text(body,'valid_until',10,true), payment_terms: text(body,'payment_terms',1000,true),
    notes: text(body,'notes',2000), tax_mode: text(body,'tax_mode',20,true)
  };
  if (!/^\d{9}$/.test(result.issuer_siren.replace(/\s/g,''))) throw new Error('SIREN : 9 chiffres requis.');
  if (!date(result.issue_date) || !date(result.valid_until) || result.valid_until < result.issue_date) throw new Error('Dates invalides : la fin de validité doit suivre la date du devis.');
  Object.assign(result, calculate(body));
  result.version=1;
  return result;
}
module.exports={parse,calculate,VAT_RATES};
