// Deux processus SQLite locaux : partage, modification et réponse concurrentes.
const {spawn}=require('node:child_process');const {mkdtempSync,rmSync}=require('node:fs');const {DatabaseSync}=require('node:sqlite');const path=require('node:path'),os=require('node:os'),net=require('node:net'),assert=require('node:assert/strict');
(async()=>{const dir=mkdtempSync(path.join(os.tmpdir(),'quote-race-')),servers=[];
 async function port(){const p=net.createServer();await new Promise(r=>p.listen(0,'127.0.0.1',r));const n=p.address().port;await new Promise(r=>p.close(r));return n}
 try{const dbPath=path.join(dir,'race.db'),ports=[await port(),await port()];for(const n of ports){const base=`http://127.0.0.1:${n}`,s=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'development',DEMO_EPHEMERAL:'false',DB_PATH:dbPath,SESSION_SECRET:'quote-race-secret',PORT:String(n),BASE_URL:base,ADMIN_EMAIL:'',ADMIN_PASSWORD:''},stdio:['ignore','pipe','pipe']});servers.push(s);await new Promise((ok,fail)=>{let errors='';s.stderr.on('data',d=>errors+=d);const timer=setTimeout(()=>fail(Error(errors||'démarrage expiré')),10000);s.stdout.on('data',d=>{if(String(d).includes('en écoute')){clearTimeout(timer);ok()}});s.once('exit',()=>{clearTimeout(timer);fail(Error(errors))})})}
 let cookie='';async function post(index,url,data,withCookie=true){const base=`http://127.0.0.1:${ports[index]}`,r=await fetch(base+url,{method:'POST',headers:{origin:base,cookie:withCookie?cookie:'','content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(data),redirect:'manual'});if(withCookie&&r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,location:r.headers.get('location'),text:await r.text()}}
 await post(0,'/inscription',{name:'Test',email:'quote-race@example.fr',password:'password123'});assert.equal((await post(0,'/connexion',{email:'quote-race@example.fr',password:'password123'})).location,'/app');
 const draft={title:'Avant',issuer_name:'Entreprise EI',issuer_address:'Paris',issuer_siren:'123456789',issuer_vat:'',client_name:'Client',client_address:'Lyon',issue_date:'2026-01-01',valid_until:'2099-12-31',payment_terms:'Virement',notes:'',tax_mode:'normal',line_description:'Prestation',line_quantity:'1',line_price:'100',line_vat:'20'};
 async function version(id){const r=await fetch(`http://127.0.0.1:${ports[0]}/app/devis/${id}/modifier`,{headers:{cookie}});assert.equal(r.status,200);return (await r.text()).match(/name="version" value="([a-f0-9]{64})"/)[1]}
 const db=new DatabaseSync(dbPath,{readOnly:true});
 for(let i=0;i<8;i++){
   const created=await post(0,'/app/devis/creer',draft),id=created.location.split('/')[3];
   const current=await version(id);
   const [shared,edited]=await Promise.all([post(0,`/app/devis/${id}/partage`,{}),post(1,`/app/devis/${id}/modifier`,{...draft,version:current,title:'Après',line_price:'125'})]);
   assert.equal(shared.status,200);assert.ok([302,409].includes(edited.status));
   const row=db.prepare('SELECT details_json FROM quotes WHERE id=?').get(id),share=db.prepare('SELECT * FROM quote_shares WHERE quote_id=?').get(id);
   assert.deepEqual(JSON.parse(share.snapshot).details,JSON.parse(row.details_json));assert.equal(JSON.parse(row.details_json).title,edited.status===302?'Après':'Avant');
   const link=shared.text.match(/href="(\/proposition\/[a-f0-9]{64})"/)[1];
   const [r1,r2]=await Promise.all([post(0,link+'/repondre',{name:'Premier',confirmation:'oui'},false),post(1,link+'/repondre',{name:'Second',confirmation:'oui'},false)]);
   assert.deepEqual([r1.status,r2.status].sort(),[302,409]);assert.equal(db.prepare('SELECT status FROM quotes WHERE id=?').get(id).status,'accepté');assert.ok(db.prepare('SELECT responded_at FROM quote_shares WHERE id=?').get(share.id).responded_at);
 }

 for(let i=0;i<8;i++){
   const created=await post(0,'/app/devis/creer',draft),id=created.location.split('/')[3],current=await version(id);
   const [first,second]=await Promise.all([post(0,`/app/devis/${id}/modifier`,{...draft,version:current,title:'Première édition'}),post(1,`/app/devis/${id}/modifier`,{...draft,version:current,title:'Seconde édition'})]);
   assert.deepEqual([first.status,second.status].sort(),[302,409]);const saved=JSON.parse(db.prepare('SELECT details_json FROM quotes WHERE id=?').get(id).details_json);assert.equal(saved.title,first.status===302?'Première édition':'Seconde édition');const blocked=first.status===409?first:second;assert.ok(blocked.text.includes('Aucune modification n’a été enregistrée'));
 }
 for(let i=0;i<8;i++){
   const created=await post(0,'/app/devis/creer',draft),id=created.location.split('/')[3];
   const made=await post(0,`/app/devis/${id}/partage`,{}),link=made.text.match(/href="(\/proposition\/[a-f0-9]{64})"/)[1];
   const share=db.prepare('SELECT id FROM quote_shares WHERE quote_id=?').get(id);
   const [answer,revoked]=await Promise.all([post(0,link+'/repondre',{name:'Client',confirmation:'oui'},false),post(1,`/app/devis/${id}/partage/${share.id}/revoquer`,{})]);
   assert.equal(revoked.status,302);assert.ok([302,404].includes(answer.status));
   const result=db.prepare('SELECT responded_at,revoked_at FROM quote_shares WHERE id=?').get(share.id);
   assert.ok(result.revoked_at);assert.equal(!!result.responded_at,answer.status===302);assert.equal(db.prepare('SELECT status FROM quotes WHERE id=?').get(id).status,answer.status===302?'accepté':'brouillon');
 }
 db.close();console.log('OK : versions, partage, réponse unique et révocation concurrente sur deux processus SQLite.');
 }finally{await Promise.all(servers.map(s=>new Promise(r=>{if(s.exitCode!==null)return r();s.once('exit',r);s.kill('SIGTERM')})));rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
