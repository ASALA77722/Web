// Deux processus SQLite locaux : éditions concurrentes d'un projet de facture.
const {spawn}=require('node:child_process');const {mkdtempSync,rmSync}=require('node:fs');const {DatabaseSync}=require('node:sqlite');const path=require('node:path'),os=require('node:os'),net=require('node:net'),assert=require('node:assert/strict');
(async()=>{const dir=mkdtempSync(path.join(os.tmpdir(),'invoice-race-')),servers=[];
 async function port(){const p=net.createServer();await new Promise(r=>p.listen(0,'127.0.0.1',r));const n=p.address().port;await new Promise(r=>p.close(r));return n}
 try{const dbPath=path.join(dir,'race.db'),ports=[await port(),await port()];for(const n of ports){const base=`http://127.0.0.1:${n}`,s=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'development',DEMO_EPHEMERAL:'false',DB_PATH:dbPath,SESSION_SECRET:'invoice-race-secret',PORT:String(n),BASE_URL:base,ADMIN_EMAIL:'',ADMIN_PASSWORD:''},stdio:['ignore','pipe','pipe']});servers.push(s);await new Promise((ok,fail)=>{let errors='';s.stderr.on('data',d=>errors+=d);const timer=setTimeout(()=>fail(Error(errors||'démarrage expiré')),10000);s.stdout.on('data',d=>{if(String(d).includes('en écoute')){clearTimeout(timer);ok()}});s.once('exit',()=>{clearTimeout(timer);fail(Error(errors))})})}
 let cookie='';async function post(index,url,data){const base=`http://127.0.0.1:${ports[index]}`,params=new URLSearchParams();for(const [k,v] of Object.entries(data)){if(Array.isArray(v))v.forEach(x=>params.append(k,x));else params.set(k,v)}const r=await fetch(base+url,{method:'POST',headers:{origin:base,cookie,'content-type':'application/x-www-form-urlencoded'},body:params,redirect:'manual'});if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,location:r.headers.get('location'),text:await r.text()}}
 await post(0,'/inscription',{name:'Test',email:'invoice-race@example.fr',password:'password123'});assert.equal((await post(0,'/connexion',{email:'invoice-race@example.fr',password:'password123'})).location,'/app');
 const draft={title:'Avant',issuer_name:'Entreprise EI',issuer_address:'Paris',issuer_siren:'123456789',issuer_vat:'',client_name:'Client',client_address:'Lyon',issue_date:'2026-01-01',due_date:'2026-01-31',service_date:'',quote_reference:'',payment_terms:'Virement',notes:'',tax_mode:'normal',line_description:'Prestation',line_quantity:'1',line_price:'100',line_vat:'20'};
 async function version(id){const r=await fetch(`http://127.0.0.1:${ports[0]}/app/factures/${id}/modifier`,{headers:{cookie}});assert.equal(r.status,200);return (await r.text()).match(/name="version" value="([a-f0-9]{64})"/)[1]}
 const db=new DatabaseSync(dbPath,{readOnly:true});
 for(let i=0;i<8;i++){
   const created=await post(0,'/app/factures/creer',draft),id=created.location.split('/')[3],current=await version(id);
   const [first,second]=await Promise.all([post(0,`/app/factures/${id}/modifier`,{...draft,version:current,title:'Première édition'}),post(1,`/app/factures/${id}/modifier`,{...draft,version:current,title:'Seconde édition'})]);
   assert.deepEqual([first.status,second.status].sort(),[302,409]);
   const saved=JSON.parse(db.prepare('SELECT details_json FROM invoices WHERE id=?').get(id).details_json);
   assert.equal(saved.title,first.status===302?'Première édition':'Seconde édition');
   const blocked=first.status===409?first:second;assert.ok(blocked.text.includes('Aucune modification enregistrée'));
 }
 db.close();console.log('OK : édition concurrente d’un projet de facture sur deux processus SQLite.');
 }finally{await Promise.all(servers.map(s=>new Promise(r=>{if(s.exitCode!==null)return r();s.once('exit',r);s.kill('SIGTERM')})));rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
