// Recherche, périodes UTC et pagination des réservations.
const assert=require('node:assert/strict');
const R=require('../reservation-list');
const rows=[
 {service:'Coupe',client_name:'Élodie',email:'elodie@example.fr',phone:'0600000001',status:'en attente',date:'2026-12-02',time:'09:00'},
 {service:'Consultation',client_name:'Paul',email:'paul@example.fr',phone:'',status:'confirmée',date:'2026-11-30',time:'10:00'},
 {service:'Coupe',client_name:'Élodie',email:'',phone:'',status:'annulée',date:'',time:''},
 {service:'Massage',client_name:'Inès',email:'ines@example.fr',phone:'',status:'refusée',date:'2026-02-30',time:'11:00'}
];
const today='2026-12-01';
assert.equal(R.periodOf(rows[0],today),'a-venir');
assert.equal(R.periodOf(rows[1],today),'passees');
assert.equal(R.periodOf(rows[2],today),'inconnue');
assert.equal(R.periodOf(rows[3],today),'inconnue');
assert.deepEqual(R.filter(rows,R.parse({q:'ELODIE',period:'a-venir'}),today).rows,[rows[0]]);
assert.deepEqual(R.filter(rows,R.parse({status:'confirmée',period:'passees'}),today).rows,[rows[1]]);
assert.deepEqual(R.filter(rows,R.parse({q:'0600000001'}),today).rows,[rows[0]]);
assert.equal(R.filter(rows,R.parse({period:'inconnue'}),today).count,2);
for(const query of [{page:'0'},{page:'1.5'},{page:'9999999'},{q:['a','b']},{q:'x'.repeat(161)},{status:'non'},{period:'non'}]) assert.throws(()=>R.parse(query));
const many=Array.from({length:41},(_,i)=>({...rows[0],client_name:'Client '+i}));
assert.equal(R.filter(many,R.parse({page:'1'}),today).rows.length,20);
assert.equal(R.filter(many,R.parse({page:'2'}),today).rows[0].client_name,'Client 20');
assert.equal(R.filter(many,R.parse({page:'999'}),today).page,3);
assert.equal(R.filter(many,R.parse({page:'999'}),today).rows.length,1);
console.log('OK : recherche des réservations, périodes UTC et pagination.');
