const assert=require('node:assert/strict');
const P=require('../quote-profile');
const blank={issuer_name:'',issuer_address:'',issuer_siren:'',issuer_vat:'',payment_terms:'',tax_mode:'normal'};
assert.deepEqual(P.parse(blank),blank);
assert.equal(P.parse({...blank,issuer_siren:'123 456 789',issuer_name:'  Atelier  '}).issuer_name,'Atelier');
for(const changes of [{issuer_siren:'abcdefghi'},{issuer_siren:'123'},{tax_mode:'invalide'},{issuer_name:'x'.repeat(201)},{issuer_vat:['a','b']},{payment_terms:'x'.repeat(1001)}]) assert.throws(()=>P.parse({...blank,...changes}));
const recovered=P.recover({...blank,issuer_name:'x'.repeat(250),issuer_vat:['a','b'],tax_mode:'malveillant'});
assert.equal(recovered.issuer_name.length,200);assert.equal(recovered.issuer_vat,'');assert.equal(recovered.tax_mode,'normal');
console.log('OK : profil de devis facultatif, limites et validation.');
