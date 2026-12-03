const net=require('node:net');const http=require('node:http');const {spawn,spawnSync}=require('node:child_process');const {mkdtempSync,rmSync}=require('node:fs');const {join}=require('node:path');const {tmpdir}=require('node:os');const assert=require('node:assert/strict');
(async()=>{
  const dir=mkdtempSync(join(tmpdir(),'platform-production-'));let server;
  try {
    const baseEnv={...process.env,NODE_ENV:'production',DB_PATH:join(dir,'prod.db'),SESSION_SECRET:'0123456789abcdef0123456789abcdef01234567',ADMIN_EMAIL:'',ADMIN_PASSWORD:'',EMAIL_ENABLED:'false',STRIPE_TEST_ENABLED:'false'};
    for(const base of ['http://example.test','https://example.test/path','https://user:pass@example.test','not-a-url']) {
      const r=spawnSync(process.execPath,['server.js'],{env:{...baseEnv,BASE_URL:base},timeout:5000});assert.equal(r.status,1,base);
    }
    for(const dbPath of ['', 'relative.db', ':memory:']) {
      const r=spawnSync(process.execPath,['server.js'],{env:{...baseEnv,BASE_URL:'https://example.test',DB_PATH:dbPath,DEMO_EPHEMERAL:'false'},timeout:5000});assert.equal(r.status,1,'DB_PATH '+dbPath);
    }
    const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
    server=spawn(process.execPath,['server.js'],{env:{...baseEnv,PORT:String(port),BASE_URL:'https://example.test'},stdio:['ignore','pipe','pipe']});
    let errors='';server.stderr.on('data',x=>errors+=x);
    await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Démarrage production impossible')),10000);server.stdout.on('data',x=>{if(String(x).includes('en écoute')){clearTimeout(t);resolve()}});server.once('exit',()=>reject(Error(errors)));});
    const post=(origin,path,data)=>new Promise((resolve,reject)=>{const body=new URLSearchParams(data).toString();const req=http.request({host:'127.0.0.1',port,path,method:'POST',headers:{Host:'example.test',Origin:origin,'Content-Type':'application/x-www-form-urlencoded','Content-Length':Buffer.byteLength(body)}},res=>{res.resume();res.on('end',()=>resolve({status:res.statusCode,headers:res.headers}));});req.on('error',reject);req.end(body);});
    const account={name:'Test',email:'test@example.test',password:'password123'};
    assert.equal((await post('http://example.test','/inscription',account)).status,403);
    assert.equal((await post('https://example.test','/inscription',account)).status,302);
    const login=await post('https://example.test','/connexion',{email:account.email,password:account.password});assert.equal(login.status,302);
    const cookie=(login.headers['set-cookie'] || []).join(';');assert.match(cookie,/HttpOnly/i);assert.match(cookie,/Secure/i);assert.match(cookie,/SameSite=Lax/i);
    console.log('OK : configuration de production, origine HTTPS et drapeaux du cookie.');
  }finally{if(server){server.kill();await new Promise(r=>server.once('exit',r));}rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
