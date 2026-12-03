const assert=require('node:assert/strict');
const Q=require('../quote-list');
const rows=[
 {number:'DV-A',title:'Rénovation',client_name:'Élodie',status:'brouillon',details_json:JSON.stringify({valid_until:'2026-12-01'})},
 {number:'DV-B',title:'Conseil',client_name:'Paul',status:'envoyé',details_json:JSON.stringify({valid_until:'2026-11-30'})},
 {number:'DV-C',title:'Ancien',client_name:'Élodie',status:'payé',details_json:''},
 {number:'DV-D',title:'Corrompu',client_name:'',status:'brouillon',details_json:'{'}
];
const today='2026-12-01';
assert.equal(Q.validity(rows[0],today).type,'en-cours');
assert.equal(Q.validity(rows[1],today).type,'expire');
assert.equal(Q.validity(rows[2],today).type,'inconnue');
assert.equal(Q.validity(rows[3],today).type,'inconnue');
assert.equal(Q.validity({details_json:'{"valid_until":"2026-02-30"}'},today).type,'inconnue');
assert.deepEqual(Q.filter(rows,Q.parse({q:'ELODIE',valid:'en-cours'}),today).rows,[rows[0]]);
assert.deepEqual(Q.filter(rows,Q.parse({status:'envoyé',valid:'expire'}),today).rows,[rows[1]]);
assert.deepEqual(Q.filter(rows,Q.parse({q:'DV-C'}),today).rows,[rows[2]]);
assert.equal(Q.filter(rows,Q.parse({valid:'inconnue'}),today).count,2);
for(const query of [{page:'0'},{page:'1.5'},{page:'9999999'},{q:['a','b']},{q:'x'.repeat(161)},{status:'non'},{valid:'non'}]) assert.throws(()=>Q.parse(query));
const many=Array.from({length:41},(_,i)=>({...rows[0],number:'DV-'+i}));
assert.equal(Q.filter(many,Q.parse({page:'1'}),today).rows.length,20);
assert.equal(Q.filter(many,Q.parse({page:'2'}),today).rows[0].number,'DV-20');
assert.equal(Q.filter(many,Q.parse({page:'999'}),today).page,3);
assert.equal(Q.filter(many,Q.parse({page:'999'}),today).rows.length,1);
console.log('OK : recherche des devis, dates UTC, filtres et pagination.');
