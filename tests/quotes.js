const assert=require('node:assert/strict');
const {parse,calculate}=require('../quotes');
const body={title:'Refonte',issuer_name:'Entreprise EI',issuer_address:'1 rue de Paris',issuer_siren:'123456789',issuer_vat:'FR123',client_name:'Client',client_address:'2 rue de Lyon',issue_date:'2026-12-01',valid_until:'2026-12-31',payment_terms:'Virement à réception',notes:'',tax_mode:'normal',line_description:['Conception','Conseil','Livre'],line_quantity:['2','1,5','3'],line_price:['100,00','49.99','0.99'],line_vat:['20','10','5.5']};
let q=parse(body);assert.equal(calculate(body).total_ttc_cents,q.total_ttc_cents);assert.equal(q.total_ht_cents,27796);assert.deepEqual(q.tax_groups.map(t=>[t.rate,t.base_cents,t.tax_cents]),[['5.5',297,16],['10',7499,750],['20',20000,4000]]);assert.equal(q.total_ttc_cents,32562);
assert.equal(parse({...body,tax_mode:'franchise',line_vat:['0','0','0']}).total_tax_cents,0);
assert.throws(()=>parse({...body,tax_mode:'franchise'}));
for(const changed of [{issue_date:'2026-02-30'},{valid_until:'2026-01-01'},{issuer_siren:'123'},{line_quantity:['-1','1','3']},{line_price:['0.001','2','3']},{line_vat:['99','10','20']},{line_description:['']},{line_price:['1','1']},{client_name:{bad:'input'}}]) assert.throws(()=>parse({...body,...changed}));
let rounded=parse({...body,line_description:['Un','Deux'],line_quantity:['0.005','0.005'],line_price:['1','1'],line_vat:['20','20']});assert.equal(rounded.total_ht_cents,2);assert.equal(rounded.total_tax_cents,0);
console.log('OK : calculs de devis détaillés, TVA par taux, franchise et validation.');
