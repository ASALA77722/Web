const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { tmpdir } = require('node:os');
const path = require('node:path');
const net = require('node:net');
const assert = require('node:assert/strict');

(async () => {
  const probe = net.createServer();
  await new Promise(r => probe.listen(0, '127.0.0.1', r));
  const port = probe.address().port;
  await new Promise(r => probe.close(r));

  const dir = mkdtempSync(path.join(tmpdir(), 'platform-workspace-'));
  const dbPath = path.join(dir, 'workspace.db');
  const base = `http://127.0.0.1:${port}`;

  const server = spawn(process.execPath, ['server.js'], {
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      BASE_URL: base,
      DB_PATH: dbPath,
      SESSION_SECRET: 'workspace-modules-secret',
      ADMIN_EMAIL: 'admin@workspace.test',
      ADMIN_PASSWORD: 'AdminPassword123!',
      EMAIL_ENABLED: 'false',
      STRIPE_TEST_ENABLED: 'false'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let stderr = '';
  server.stderr.on('data', d => { stderr += d; });

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Serveur non démarré')), 10000);
    server.stdout.on('data', d => { if (String(d).includes('en écoute')) { clearTimeout(timer); resolve(); } });
    server.once('exit', () => reject(new Error('Serveur arrêté : ' + stderr)));
  });

  try {
    const client = () => ({
      cookie: '',
      async request(method, url, body, origin = base) {
        const headers = {};
        if (this.cookie) headers.cookie = this.cookie;
        if (method === 'POST') {
          headers.origin = origin;
          headers['content-type'] = 'application/x-www-form-urlencoded';
        }
        const r = await fetch(base + url, { method, headers, body: method === 'POST' ? new URLSearchParams(body || {}) : undefined, redirect: 'manual' });
        const c = r.headers.get('set-cookie');
        if (c) this.cookie = c.split(';')[0];
        return { status: r.status, location: r.headers.get('location'), text: await r.text() };
      },
      get(url) { return this.request('GET', url); },
      post(url, body, origin) { return this.request('POST', url, body, origin); }
    });

    const a = client(), b = client(), admin = client(), anon = client();
    for (const [c, email] of [[a, 'a@ws.test'], [b, 'b@ws.test']]) {
      assert.equal((await c.post('/inscription', { name: 'Alice', email, password: 'password123' })).status, 302);
      assert.equal((await c.post('/connexion', { email, password: 'password123' })).location, '/app');
    }
    assert.equal((await admin.post('/connexion', { email: 'admin@workspace.test', password: 'AdminPassword123!' })).location, '/app');

    // 1. DOCUMENTS : ajout, catégories, recherche, détail, modification, téléchargement, suppression, isolation, pagination 20
    assert.equal((await a.post('/app/documents/ajouter', { name: 'Contrat de prestation', type: 'contrat', content: 'Clause de confidentialité' })).status, 302);
    assert.equal((await a.post('/app/documents/ajouter', { name: 'Procédure accueil', type: 'procédure', content: 'Étape 1 : vérifier le dossier' })).status, 302);
    assert.equal((await a.post('/app/documents/ajouter', { name: 'Bad\nName', type: 'note', content: 'x' })).status, 400);
    assert.equal((await a.post('/app/documents/ajouter', { name: 'Test', type: 'inconnu', content: 'x' })).status, 400);

    const docs = await a.get('/app/documents?q=confidentialite&type=contrat');
    assert.equal(docs.status, 200);
    assert.ok(docs.text.includes('Contrat de prestation'));
    assert.ok(!docs.text.includes('Procédure accueil'));
    assert.equal((await a.get('/app/documents?type=invalide')).status, 400);

    assert.equal((await b.get('/app/documents/1')).status, 404);
    assert.equal((await b.post('/app/documents/1/modifier', { name: 'Vol', type: 'note', content: 'x' })).status, 404);
    assert.equal((await b.post('/app/documents/1/supprimer', {})).status, 404);

    const docDetail = await a.get('/app/documents/1');
    assert.equal(docDetail.status, 200);
    assert.ok(docDetail.text.includes('Clause de confidentialité'));
    assert.equal((await a.post('/app/documents/1/modifier', { name: 'Contrat cadre', type: 'contrat', content: 'Version mise à jour' })).location, '/app/documents/1?ok=1');
    assert.ok((await a.get('/app/documents/1/telecharger')).text.includes('Version mise à jour'));
    assert.equal((await a.post('/app/documents/2/supprimer', {})).status, 302);
    assert.equal((await a.get('/app/documents/2')).status, 404);

    for (let i = 0; i < 20; i++) {
      assert.equal((await a.post('/app/documents/ajouter', { name: 'Note ' + String(i).padStart(2, '0'), content: 'Texte' })).status, 302);
    }
    assert.ok((await a.get('/app/documents?page=2')).text.includes('Contrat cadre'));

    // 2. OUTILS DE TEXTE : historique, rollback atomique, suppression, export & suppression de compte
    const sql = new DatabaseSync(dbPath);
    sql.exec("CREATE TRIGGER fail_text_gen BEFORE INSERT ON text_generations WHEN NEW.sujet='RollbackTest' BEGIN SELECT RAISE(ABORT, 'simulated_gen_fail'); END");
    assert.equal((await a.post('/app/outils/generer', { type: 'description', sujet: 'RollbackTest', benefice: 'Rapide' })).status, 500);
    assert.equal(sql.prepare("SELECT credits FROM users WHERE email = 'a@ws.test'").get().credits, 20);
    sql.exec('DROP TRIGGER fail_text_gen');

    assert.equal((await a.post('/app/outils/generer', { type: 'description', sujet: 'Studio photo', benefice: 'Portraits' })).status, 302);
    assert.equal((await a.post('/app/outils/generer', { type: 'reponse', sujet: 'Devis urgent', benefice: 'chaleureux' })).status, 302);
    assert.equal(sql.prepare("SELECT credits FROM users WHERE email = 'a@ws.test'").get().credits, 18);

    const toolsFiltered = await a.get('/app/outils?q=Studio&type=description');
    assert.equal(toolsFiltered.status, 200);
    assert.ok(toolsFiltered.text.includes('Studio photo'));
    assert.ok(!toolsFiltered.text.includes('Devis urgent'));
    assert.ok(!toolsFiltered.text.includes('onclick='));

    assert.equal((await b.post('/app/outils/historique/1/supprimer', {})).status, 404);
    assert.equal((await a.post('/app/outils/historique/1/supprimer', {})).status, 302);
    assert.ok(!(await a.get('/app/outils')).text.includes('Studio photo'));

    const exportedA = JSON.parse((await a.get('/app/parametres/export')).text);
    assert.equal(exportedA.text_generations.length, 1);
    assert.equal(exportedA.text_generations[0].sujet, 'Devis urgent');

    // 3. STUDIO GRAPHIQUE
    const studio = await a.get('/app/studio');
    assert.equal(studio.status, 200);
    assert.ok(studio.text.includes('/studio.js'));
    assert.ok(studio.text.includes('<noscript>'));
    assert.equal((await a.get('/studio.js')).status, 200);

    // 4. PROJETS & TÂCHES INTERNES
    assert.equal((await a.post('/app/gestion-projets/ajouter', { name: 'Refonte vitrine', deadline: '2026-02-30' })).status, 400);
    assert.equal((await a.post('/app/gestion-projets/ajouter', { name: 'Refonte vitrine', deadline: '2025-01-15' })).status, 302);
    assert.equal((await a.post('/app/gestion-projets/1/taches', { title: 'Préparer maquette', due: '2026-02-31' })).status, 400);
    assert.equal((await a.post('/app/gestion-projets/1/taches', { title: 'Préparer maquette', due: '2025-01-10' })).status, 302);
    assert.equal((await b.post('/app/gestion-projets/1/modifier', { name: 'Vol', deadline: '' })).status, 404);
    assert.equal((await a.post('/app/gestion-projets/1/modifier', { name: 'Refonte vitrine v2', deadline: '2028-02-29' })).status, 302);
    assert.equal((await b.post('/app/gestion-projets/1/taches/1/modifier', { title: 'Vol', due: '' })).status, 404);
    assert.equal((await a.post('/app/gestion-projets/1/taches/1/modifier', { title: 'Maquette validée', due: '2025-01-12' })).status, 302);

    const mgmt = await a.get('/app/gestion-projets?q=Maquette&status=en+cours');
    assert.equal(mgmt.status, 200);
    assert.ok(mgmt.text.includes('Refonte vitrine v2'));
    assert.ok(mgmt.text.includes('Maquette validée'));
    assert.ok(mgmt.text.includes('Avancement : 0 / 1 tâche(s)'));
    assert.ok(mgmt.text.includes('en retard'));

    // 5. CLIENTS & PRÉREMPLISSAGE FACTURES
    assert.equal((await a.post('/app/clients/ajouter', { name: 'Boulangerie\nTest' })).status, 400);
    assert.equal((await a.post('/app/clients/ajouter', { name: 'Claire Dupont', email: 'claire@dupont.fr', company: 'Atelier Claire' })).status, 302);
    assert.equal((await a.post('/app/clients/1/suivi', { next_action: 'Relancer', followup_date: '2024-01-01' })).status, 302);
    const crmLate = await a.get('/app/clients?followup=en-retard&status=prospect');
    assert.equal(crmLate.status, 200);
    assert.ok(crmLate.text.includes('Claire Dupont'));
    assert.ok(crmLate.text.includes('/app/factures/nouveau?client=1'));

    assert.equal((await b.get('/app/factures/nouveau?client=1')).status, 404);
    const invForm = await a.get('/app/factures/nouveau?client=1');
    assert.equal(invForm.status, 200);
    assert.ok(invForm.text.includes('value="Claire Dupont"'));

    // 6. SUPPORT CLIENT & VISITEUR + ADMINISTRATION
    assert.equal((await anon.post('/contact', { name: 'Visiteur Curie', email: 'curie@example.fr', message: 'Demande visiteur' })).location, '/contact?ok=1');
    assert.equal((await a.post('/app/support/creer', { category: 'facturation', subject: 'Question TVA', message: 'Détail TVA' })).status, 302);
    assert.equal((await b.post('/app/support/2/cloturer', {})).status, 404);
    assert.equal((await a.post('/app/support/2/cloturer', {})).status, 302);
    const supResolved = await a.get('/app/support?status=r%C3%A9solu&q=TVA');
    assert.equal(supResolved.status, 200);
    assert.ok(supResolved.text.includes('Question TVA'));
    assert.equal((await a.post('/app/support/2/repondre', { message: 'Finalement une précision' })).status, 302);
    assert.ok((await a.get('/app/support?status=ouvert')).text.includes('Question TVA'));

    // Admin support : filtre visiteurs + clôture visiteur
    const admSupVisitors = await admin.get('/admin/support?kind=visiteurs&status=ouvert');
    assert.equal(admSupVisitors.status, 200);
    assert.ok(admSupVisitors.text.includes('Visiteur Curie'));
    assert.equal((await admin.post('/admin/support/1/statut', { status: 'résolu' })).status, 302);
    assert.ok(!(await admin.get('/admin/support?kind=visiteurs&status=ouvert')).text.includes('Visiteur Curie'));

    // Admin utilisateurs : recherche + interdiction de promouvoir un invité is_guest=1
    sql.prepare("INSERT INTO users (email, password_hash, name, role, is_guest) VALUES ('guest@example.invalid', 'h', 'Invité', 'user', 1)").run();
    const guestId = sql.prepare("SELECT id FROM users WHERE email = 'guest@example.invalid'").get().id;
    assert.equal((await admin.post(`/admin/utilisateurs/${guestId}/role`, { role: 'admin' })).status, 409);
    assert.ok((await admin.get('/admin/utilisateurs?q=Alice&role=user')).text.includes('a@ws.test'));

    // Admin finances : ajout et suppression dépense
    assert.equal((await admin.post('/admin/finances/depense', { label: 'Serveur test', amount: '19.99', category: 'hébergement' })).status, 302);
    assert.ok((await admin.get('/admin/finances?category=h%C3%A9bergement')).text.includes('Serveur test'));
    assert.equal((await admin.post('/admin/finances/depense/1/supprimer', {})).status, 302);
    assert.equal((await admin.post('/admin/finances/depense/1/supprimer', {})).status, 404);
    assert.ok(!(await admin.get('/admin/finances')).text.includes('Serveur test'));

    // Admin partenaires : ajout + modification + rejet HTTP non HTTPS
    assert.equal((await admin.post('/admin/partenaires/ajouter', { name: 'Hébergeur X', category: 'Cloud', description: 'Serveur', price: '10 €/mois', url: 'https://example.org', commission_rate: '5', commission_status: 'non confirmé' })).status, 302);
    assert.equal((await admin.post('/admin/partenaires/1/modifier', { name: 'Hébergeur Y', category: 'Cloud', description: 'Mis à jour', price: '12 €/mois', url: 'http://insecure.example.org', commission_rate: '8', commission_status: 'confirmé' })).status, 400);
    assert.equal((await admin.post('/admin/partenaires/1/modifier', { name: 'Hébergeur Y', category: 'Cloud', description: 'Mis à jour', price: '12 €/mois', url: 'https://example.org/offres', commission_rate: '8', commission_status: 'confirmé' })).status, 302);
    assert.ok((await admin.get('/admin/partenaires')).text.includes('Hébergeur Y'));

    // Admin paramètres : état système sans exposer de secrets
    const admParams = await admin.get('/admin/parametres');
    assert.equal(admParams.status, 200);
    assert.ok(admParams.text.includes('Messagerie SMTP'));
    assert.ok(!admParams.text.includes('workspace-modules-secret'));
    assert.ok(!admParams.text.includes('AdminPassword123!'));

    // Suppression de compte inclut text_generations
    const aId = sql.prepare("SELECT id FROM users WHERE email = 'a@ws.test'").get().id;
    assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM text_generations WHERE user_id = ?').get(aId).n, 1);
    assert.equal((await a.post('/app/parametres/supprimer-compte', { password: 'password123' })).status, 302);
    assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM text_generations WHERE user_id = ?').get(aId).n, 0);
    sql.close();

    console.log('OK : documents, outils de texte, studio, projets/tâches, clients, support et administration.');
    if (/TypeError|Error: (?!simulated_gen_fail)/.test(stderr)) throw new Error(stderr);
  } finally {
    if (server.exitCode === null) {
      server.kill();
      await new Promise(r => server.once('exit', r));
    }
    rmSync(dir, { recursive: true, force: true });
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
