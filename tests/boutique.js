const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { tmpdir } = require('node:os');
const path = require('node:path');
const net = require('node:net');
const assert = require('node:assert/strict');
const W = require('../workspace-list');

// Tests unitaires sur workspace-list
assert.equal(W.isRealDate('2028-02-29'), true);
assert.equal(W.isRealDate('2026-02-29'), false);
assert.equal(W.isRealDate('2026-02-31'), false);
assert.equal(W.normalize('Étagère Chêne'), 'etagere chene');
assert.throws(() => W.parseFilters({ page: '0' }, {}));
assert.throws(() => W.parseFilters({ stock: 'inconnu' }, { stock: W.STOCK_FILTERS }));
assert.deepEqual(W.parseFilters({ q: '  Chêne ', stock: 'faible', page: '2' }, { stock: W.STOCK_FILTERS }), { q: 'Chêne', stock: 'faible', page: 2 });

(async () => {
  const probe = net.createServer();
  await new Promise(r => probe.listen(0, '127.0.0.1', r));
  const port = probe.address().port;
  await new Promise(r => probe.close(r));

  const probe2 = net.createServer();
  await new Promise(r => probe2.listen(0, '127.0.0.1', r));
  const port2 = probe2.address().port;
  await new Promise(r => probe2.close(r));

  const dir = mkdtempSync(path.join(tmpdir(), 'platform-boutique-'));
  const dbPath = path.join(dir, 'boutique.db');
  const base = `http://127.0.0.1:${port}`;
  const base2 = `http://127.0.0.1:${port2}`;

  const start = (p, b) => spawn(process.execPath, ['server.js'], {
    env: { ...process.env, NODE_ENV: 'test', PORT: String(p), BASE_URL: b, DB_PATH: dbPath, SESSION_SECRET: 'boutique-test-secret', ADMIN_EMAIL: '', ADMIN_PASSWORD: '', EMAIL_ENABLED: 'false', STRIPE_TEST_ENABLED: 'false' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const s1 = start(port, base);
  const s2 = start(port2, base2);
  let stderr = '';
  s1.stderr.on('data', d => { stderr += d; });
  s2.stderr.on('data', d => { stderr += d; });

  const waitReady = (srv, label) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label + ' non démarré')), 10000);
    srv.stdout.on('data', d => { if (String(d).includes('en écoute')) { clearTimeout(timer); resolve(); } });
    srv.once('exit', () => reject(new Error(label + ' arrêté : ' + stderr)));
  });

  try {
    await Promise.all([waitReady(s1, 'S1'), waitReady(s2, 'S2')]);

    const client = (bUrl = base) => ({
      cookie: '',
      async request(method, url, body, origin = bUrl) {
        const headers = {};
        if (this.cookie) headers.cookie = this.cookie;
        if (method === 'POST') {
          headers.origin = origin;
          headers['content-type'] = 'application/x-www-form-urlencoded';
        }
        const r = await fetch(bUrl + url, { method, headers, body: method === 'POST' ? new URLSearchParams(body || {}) : undefined, redirect: 'manual' });
        const c = r.headers.get('set-cookie');
        if (c) this.cookie = c.split(';')[0];
        return { status: r.status, location: r.headers.get('location'), text: await r.text() };
      },
      get(url) { return this.request('GET', url); },
      post(url, body, origin) { return this.request('POST', url, body, origin); }
    });

    const a = client(), b = client();
    for (const [c, email] of [[a, 'a@boutique.test'], [b, 'b@boutique.test']]) {
      assert.equal((await c.post('/inscription', { name: 'Vendeur', email, password: 'password123' })).status, 302);
      assert.equal((await c.post('/connexion', { email, password: 'password123' })).location, '/app');
    }

    // Validation des produits
    assert.equal((await a.post('/app/boutique/produits/ajouter', { name: '', price: '10', stock: '1' })).status, 400);
    assert.equal((await a.post('/app/boutique/produits/ajouter', { name: 'A', price: '-1', stock: '1' })).status, 400);
    assert.equal((await a.post('/app/boutique/produits/ajouter', { name: 'A', price: '10', stock: '1.5' })).status, 400);

    // Ajout produits avec catégories et niveaux de stock variés
    assert.equal((await a.post('/app/boutique/produits/ajouter', { name: 'Café Éthiopie', price: '12.555', stock: '8', category: 'Boissons', description: 'Torréfaction artisanale' })).status, 302);
    assert.equal((await a.post('/app/boutique/produits/ajouter', { name: 'Thé Matcha', price: '24.90', stock: '3', category: 'Boissons', description: 'Qualité cérémonie' })).status, 302);
    assert.equal((await a.post('/app/boutique/produits/ajouter', { name: 'Tasse Grès', price: '18', stock: '0', category: 'Vaisselle', description: 'Faite main' })).status, 302);

    // Recherche sans accents, filtre catégorie, filtre stock, alerte stock faible
    const home = await a.get('/app/boutique');
    assert.equal(home.status, 200);
    assert.ok(home.text.includes('2 produit(s) en stock faible ou rupture.'));
    assert.ok(home.text.includes('12,56 €')); // Arrondi 12.555 -> 12.56
    assert.ok((await a.get('/app/boutique?q=ethiopie')).text.includes('Café Éthiopie'));
    assert.ok(!(await a.get('/app/boutique?q=ethiopie')).text.includes('Thé Matcha'));
    assert.ok((await a.get('/app/boutique?category=Vaisselle')).text.includes('Tasse Grès'));
    assert.ok(!(await a.get('/app/boutique?category=Vaisselle')).text.includes('Thé Matcha'));
    assert.ok((await a.get('/app/boutique?stock=en-stock')).text.includes('Café Éthiopie'));
    assert.ok((await a.get('/app/boutique?stock=faible')).text.includes('Thé Matcha'));
    assert.ok((await a.get('/app/boutique?stock=rupture')).text.includes('Tasse Grès'));
    assert.equal((await a.get('/app/boutique?stock=faux')).status, 400);

    // Isolation entre comptes
    assert.equal((await b.post('/app/boutique/produits/1/modifier', { name: 'Vol', price: '1', stock: '1' })).status, 404);
    assert.equal((await b.post('/app/boutique/produits/1/dupliquer', {})).status, 404);
    assert.equal((await b.post('/app/boutique/produits/1/supprimer', {})).status, 404);
    assert.equal((await b.post('/app/boutique/produits/1/commander', { qty: '1' })).location, '/app/boutique?err=stock');

    // Duplication et suppression libre
    assert.equal((await a.post('/app/boutique/produits/3/dupliquer', {})).status, 302);
    assert.ok((await a.get('/app/boutique')).text.includes('Tasse Grès (copie)'));
    assert.equal((await a.post('/app/boutique/produits/4/supprimer', {})).status, 302);
    assert.ok(!(await a.get('/app/boutique')).text.includes('Tasse Grès (copie)'));

    // Commande multi-unités et contrôle de stock transactionnel concurrent
    assert.equal((await a.post('/app/boutique/produits/1/commander', { qty: '0' })).status, 400);
    assert.equal((await a.post('/app/boutique/produits/1/commander', { qty: '2.5' })).status, 400);
    assert.equal((await a.post('/app/boutique/produits/1/commander', { qty: '9' })).location, '/app/boutique?err=stock');

    // Stock = 8, 2 requêtes concurrentes de qty=5 sur deux serveurs : une seule passe !
    const postS2 = (url, body) => fetch(base2 + url, {
      method: 'POST',
      headers: { cookie: a.cookie, origin: base2, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(body),
      redirect: 'manual'
    }).then(r => ({ status: r.status, location: r.headers.get('location') }));

    const race = await Promise.all([
      a.post('/app/boutique/produits/1/commander', { qty: '5' }),
      postS2('/app/boutique/produits/1/commander', { qty: '5' })
    ]);
    assert.equal(race.filter(x => x.location === '/app/boutique').length, 1);
    assert.equal(race.filter(x => x.location === '/app/boutique?err=stock').length, 1);

    const sql = new DatabaseSync(dbPath);
    assert.equal(sql.prepare('SELECT stock FROM products WHERE id = 1').get().stock, 3);
    const order1 = sql.prepare('SELECT * FROM orders WHERE product_id = 1').get();
    assert.equal(order1.qty, 5);
    assert.equal(order1.total, 62.8); // 12.56 * 5
    assert.equal(order1.status, 'en attente');

    // Suppression refusée tant qu'une commande utilise le produit
    assert.equal((await a.post('/app/boutique/produits/1/supprimer', {})).status, 409);

    // Transitions de statut et restitution de stock à l'annulation
    assert.equal((await b.post(`/app/boutique/commandes/${order1.id}/statut`, { status: 'confirmée' })).status, 404);
    assert.equal((await a.post(`/app/boutique/commandes/${order1.id}/statut`, { status: 'livrée' })).status, 409); // pas encore confirmée
    assert.equal((await a.post(`/app/boutique/commandes/${order1.id}/statut`, { status: 'confirmée' })).status, 302);
    assert.equal((await a.post(`/app/boutique/commandes/${order1.id}/statut`, { status: 'annulée' })).status, 302);
    assert.equal(sql.prepare('SELECT stock FROM products WHERE id = 1').get().stock, 8); // stock restitué !
    assert.equal((await a.post(`/app/boutique/commandes/${order1.id}/statut`, { status: 'confirmée' })).status, 409); // final
    assert.equal((await a.post(`/app/boutique/commandes/${order1.id}/statut`, { status: 'annulée' })).status, 409); // pas de double restitution

    // Seconde commande jusqu'à livraison finale
    assert.equal((await a.post('/app/boutique/produits/2/commander', { qty: '2' })).location, '/app/boutique');
    const order2 = sql.prepare('SELECT * FROM orders WHERE product_id = 2').get();
    assert.equal((await a.post(`/app/boutique/commandes/${order2.id}/statut`, { status: 'confirmée' })).status, 302);
    assert.equal((await a.post(`/app/boutique/commandes/${order2.id}/statut`, { status: 'livrée' })).status, 302);
    assert.equal((await a.post(`/app/boutique/commandes/${order2.id}/statut`, { status: 'annulée' })).status, 409);

    // Filtre de commandes + vue dans /app/commandes
    const filteredOrders = await a.get('/app/boutique?order_status=livr%C3%A9e');
    assert.ok(filteredOrders.text.includes('Thé Matcha'));
    assert.ok(!filteredOrders.text.includes('62,80 €'));
    const myOrders = await a.get('/app/commandes');
    assert.equal(myOrders.status, 200);
    assert.ok(myOrders.text.includes('Thé Matcha'));

    // Pagination 20 produits
    for (let i = 0; i < 20; i++) {
      assert.equal((await a.post('/app/boutique/produits/ajouter', { name: 'Lot ' + String(i).padStart(2, '0'), price: '5', stock: '10' })).status, 302);
    }
    const p1 = await a.get('/app/boutique?page=1');
    const p2 = await a.get('/app/boutique?page=2');
    assert.ok(p1.text.includes('page 1 / 2'));
    assert.ok(p2.text.includes('page 2 / 2'));
    assert.ok(p2.text.includes('Café Éthiopie'));
    sql.close();

    console.log('OK : boutique (recherche, filtres, stock, commandes multi-unités concurrentes, transitions, annulation/restitution, pagination, isolation).');
    if (stderr.includes('TypeError') || stderr.includes('Error:')) throw new Error(stderr);
  } finally {
    for (const srv of [s1, s2]) {
      if (srv && srv.exitCode === null) {
        srv.kill();
        await new Promise(r => srv.once('exit', r));
      }
    }
    rmSync(dir, { recursive: true, force: true });
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
