// Les requêtes de deux processus partagent la même base SQLite sur le disque local.
const {spawn} = require('node:child_process');
const {mkdtempSync, rmSync} = require('node:fs');
const {DatabaseSync} = require('node:sqlite');
const path = require('node:path'); const os = require('node:os'); const net = require('node:net');
const assert = require('node:assert/strict');
(async () => {
  const dir=mkdtempSync(path.join(os.tmpdir(),'wizard-race-')), servers=[];
  async function port() { const p=net.createServer(); await new Promise(r=>p.listen(0,'127.0.0.1',r)); const n=p.address().port; await new Promise(r=>p.close(r)); return n; }
  try {
    const dbPath=path.join(dir,'race.db'), ports=[await port(),await port()];
    for(const n of ports) {
      const base=`http://127.0.0.1:${n}`;
      const s=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'development',DEMO_EPHEMERAL:'false',DB_PATH:dbPath,SESSION_SECRET:'wizard-race-secret',PORT:String(n),BASE_URL:base,ADMIN_EMAIL:'',ADMIN_PASSWORD:''},stdio:['ignore','pipe','pipe']}); servers.push(s);
      await new Promise((resolve,reject)=>{let errors='';s.stderr.on('data',d=>errors+=d);const timer=setTimeout(()=>reject(Error(errors||'démarrage expiré')),10000);s.stdout.on('data',d=>{if(String(d).includes('en écoute')){clearTimeout(timer);resolve()}});s.once('exit',()=>{clearTimeout(timer);reject(Error(errors))});});
    }
    let cookie='';
    async function post(index,url,data) {
      const base=`http://127.0.0.1:${ports[index]}`;
      const r=await fetch(base+url,{method:'POST',headers:{origin:base,cookie,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(data),redirect:'manual'});
      if(r.headers.get('set-cookie')) cookie=r.headers.get('set-cookie').split(';')[0];
      return {status:r.status,location:r.headers.get('location')};
    }
    await post(0,'/inscription',{name:'Test',email:'race@example.fr',password:'password123'});
    assert.equal((await post(0,'/connexion',{email:'race@example.fr',password:'password123'})).location,'/app');
    const db=new DatabaseSync(dbPath,{readOnly:true});
    async function draft() {
      const r=await post(0,'/configurateur?etape=1',{site_type:'Site professionnel'});
      const id=new URL(r.location,'http://x').searchParams.get('projet');
      for(const [step,data] of [[2,{name:'Site concurrence',sector:'Restaurant',objective:'Présenter mon entreprise',contact_name:'Race Test',contact_email:'race@example.fr'}],[3,{template:'moderne'}]]) assert.equal((await post(0,`/configurateur?projet=${id}&etape=${step}`,data)).status,302);
      return id;
    }
    for(let i=0;i<8;i++) {
      const id=await draft();
      const [sent,edited]=await Promise.all([post(0,`/configurateur?projet=${id}&etape=7`,{name:'Demande'}),post(1,`/configurateur?projet=${id}&etape=2`,{name:'Site concurrence',sector:'Artisan',objective:'Présenter mon entreprise',contact_name:'Race Test',contact_email:'race@example.fr'})]);
      assert.equal(sent.status,302); assert.ok([302,409].includes(edited.status));
      const row=db.prepare('SELECT sector,status,price_snapshot FROM projects WHERE id=?').get(id);
      assert.equal(row.status,'devis demandé'); assert.equal(row.sector,edited.status===302?'Artisan':'Restaurant'); assert.ok(JSON.parse(row.price_snapshot).total>0);
      assert.equal((await post(1,`/configurateur?projet=${id}&etape=1`,{site_type:'Site vitrine'})).status,409);
    }
    for(let i=0;i<8;i++) {
      const id=await draft();
      const [sent,deleted]=await Promise.all([post(0,`/configurateur?projet=${id}&etape=7`,{name:'Demande'}),post(1,`/app/projets/${id}/supprimer`,{})]);
      const row=db.prepare('SELECT status FROM projects WHERE id=?').get(id);
      if(sent.status===302) { assert.equal(deleted.status,409); assert.equal(row.status,'devis demandé'); }
      else { assert.equal(sent.status,404); assert.equal(deleted.status,302); assert.equal(row,undefined); }
    }
    db.close(); console.log('OK : envoi concurrent avec modification et suppression sur deux processus SQLite.');
  } finally { await Promise.all(servers.map(s=>new Promise(r=>{if(s.exitCode!==null)return r();s.once('exit',r);s.kill('SIGTERM');}))); rmSync(dir,{recursive:true,force:true}); }
})().catch(e=>{console.error(e);process.exitCode=1});
