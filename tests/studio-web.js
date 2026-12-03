// Tests E2E du studio de création de sites web : catalogue démo, configurateur 7 étapes visiteur->client,
// compatibilité des options, suivi 8 étapes, devis, uploads sécurisés, aperçus, modifications, admin CRUD & suppression fichiers.
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync, readdirSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const assert = require('node:assert/strict');

const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c63f8cfc000000301010018dd8db00000000049454e44ae426082',
  'hex'
);

(async () => {
  const probe = net.createServer();
  await new Promise(r => probe.listen(0, '127.0.0.1', r));
  const port = probe.address().port;
  await new Promise(r => probe.close(r));

  const dir = mkdtempSync(path.join(os.tmpdir(), 'studio-web-e2e-'));
  const dbPath = path.join(dir, 'studio.db');
  const base = `http://127.0.0.1:${port}`;

  const server = spawn(process.execPath, ['server.js'], {
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      BASE_URL: base,
      DB_PATH: dbPath,
      SESSION_SECRET: 'studio-web-e2e-secret',
      ADMIN_EMAIL: 'admin@studio.test',
      ADMIN_PASSWORD: 'AdminStudio123!',
      EMAIL_ENABLED: 'false',
      STRIPE_TEST_ENABLED: 'false'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let stderr = '';
  server.stderr.on('data', d => { stderr += d; });

  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Serveur non démarré : ' + stderr)), 10000);
    server.stdout.on('data', d => { if (String(d).includes('en écoute')) { clearTimeout(t); resolve(); } });
    server.once('exit', () => reject(new Error('Serveur arrêté : ' + stderr)));
  });

  function makeClient() {
    const cookies = new Map();
    return {
      cookies,
      updateCookies(res) {
        const list = typeof res.headers.getSetCookie === 'function'
          ? res.headers.getSetCookie()
          : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);
        for (const c of list) {
          const first = c.split(';')[0];
          const eq = first.indexOf('=');
          if (eq > 0) {
            const k = first.slice(0, eq).trim();
            const v = first.slice(eq + 1).trim();
            if (!v || c.includes('Max-Age=0')) cookies.delete(k);
            else cookies.set(k, v);
          }
        }
      },
      cookieHeader() {
        return [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
      },
      async req(method, url, body, extraHeaders = {}) {
        const headers = { ...extraHeaders };
        const ch = this.cookieHeader();
        if (ch) headers.cookie = ch;
        let payload;
        if (method === 'POST') {
          if (!headers.origin) headers.origin = base;
          if (body instanceof FormData) {
            payload = body;
          } else {
            headers['content-type'] = 'application/x-www-form-urlencoded';
            payload = new URLSearchParams(body || {});
          }
        }
        const r = await fetch(base + url, { method, headers, body: payload, redirect: 'manual' });
        this.updateCookies(r);
        return {
          status: r.status,
          location: r.headers.get('location'),
          text: await r.text(),
          headers: r.headers,
          cookies
        };
      },
      async getBinary(url) {
        const headers = {};
        const ch = this.cookieHeader();
        if (ch) headers.cookie = ch;
        const r = await fetch(base + url, { headers, redirect: 'manual' });
        return { status: r.status, type: r.headers.get('content-type'), buf: Buffer.from(await r.arrayBuffer()) };
      },
      get(url, headers) { return this.req('GET', url, undefined, headers); },
      post(url, body, headers) { return this.req('POST', url, body, headers); }
    };
  }

  try {
    const anon = makeClient();
    const other = makeClient();
    const existing = makeClient();
    const admin = makeClient();

    // 1. Pages publiques et honnêteté des démonstrations
    const home = await anon.get('/');
    assert.equal(home.status, 200);
    assert.ok(home.text.includes('id="stylesShowcase"'));
    assert.ok(home.text.includes('démonstrations fictives') || home.text.includes('DÉMONSTRATION FICTIVE'));
    assert.ok(!home.text.includes('line-through') && !home.text.includes('-50%'), 'Aucun faux prix barré');

    const realisations = await anon.get('/realisations');
    assert.equal(realisations.status, 200);
    assert.ok(realisations.text.includes('/realisations/maison-sorel-restaurant'));

    const demo = await anon.get('/realisations/maison-sorel-restaurant');
    assert.equal(demo.status, 200);
    assert.ok(demo.text.includes('id="demoViewport"'));
    assert.ok(demo.text.includes('data-device-btn="mobile"'));

    // 2. Configurateur sans compte : brouillon cookie HMAC + estimation en direct + compatibilité des options
    const estGuest = await anon.post('/configurateur/estimation', { project: 'draft', step: '1', site_type: 'Site vitrine' });
    assert.equal(estGuest.status, 200);
    const estData = JSON.parse(estGuest.text);
    assert.equal(estData.ready, true);
    assert.equal(estData.total, '499,00 €');
    assert.ok(estData.delayLabel.includes('jours ouvrés'));

    assert.equal((await anon.post('/configurateur?etape=1', { site_type: 'Site vitrine' })).status, 302);
    assert.ok(anon.cookies.has('cfg_draft'), 'Cookie brouillon signé créé pour visiteur anonyme');

    // Option incompatible (« Boutique » réservée e-commerce/sur-mesure) doit être rejetée pour un Site vitrine
    assert.equal((await anon.post('/configurateur?etape=5', { features: 'Boutique' })).status, 400);

    // Continuer les étapes 2 à 6 comme visiteur anonyme
    assert.equal((await anon.post('/configurateur?etape=2', {
      name: 'Boulangerie Lorette',
      sector: 'Artisan',
      objective: 'Obtenir des demandes de devis',
      contact_name: 'Lorette Martin',
      contact_email: 'lorette@example.fr',
      local_zone: 'Lyon'
    })).status, 302);
    assert.equal((await anon.post('/configurateur?etape=3', {
      template: 'artisanal',
      palette: 'terracotta',
      color_main: '#fbf8f4',
      color_accent: '#9a5b3c',
      font: 'Éditoriale raffinée',
      layout: 'Éditoriale aérée',
      btn_shape: 'Arrondis subtils'
    })).status, 302);
    assert.equal((await anon.post('/configurateur?etape=4', [['pages', 'Accueil'], ['pages', 'Services'], ['pages', 'Contact'], ['custom_page', 'Notre fournil']])).status, 302);
    assert.equal((await anon.post('/configurateur?etape=5', { features: 'Formulaire de contact' })).status, 302);
    assert.equal((await anon.post('/configurateur?etape=6', { services: 'Accompagnement nom de domaine' })).status, 302);

    // Vérifier la reprise du récapitulatif visiteur à l'étape 7 avec total (499 + 1 page supp 59 + 29 domaine = 587 €)
    const recap = await anon.get('/configurateur?etape=7');
    assert.equal(recap.status, 200);
    assert.ok(recap.text.includes('587,00 €'));
    assert.ok(recap.text.includes('Notre fournil'));
    assert.ok(recap.text.includes('Finaliser avec votre espace client'));

    // Finalisation étape 7 : création de compte intégrée + envoi atomique du projet
    const finish = await anon.post('/configurateur?etape=7', {
      signup_name: 'Lorette Martin',
      signup_email: 'lorette@example.fr',
      signup_password: 'PasswordSûr123'
    });
    assert.equal(finish.status, 302);
    assert.match(finish.location, /^\/app\/projets\/(\d+)\?ok=sent$/);
    const projectId = finish.location.match(/^\/app\/projets\/(\d+)/)[1];
    assert.ok(!anon.cookies.has('cfg_draft'), 'Cookie brouillon nettoyé après création en base');

    // Vérifier aussi l'import automatique d'un brouillon visiteur après connexion à un compte existant
    await existing.post('/inscription', { name: 'Existant', email: 'exist@example.fr', password: 'Password123' });
    const guestBeforeLogin = makeClient();
    await guestBeforeLogin.post('/configurateur?etape=1', { site_type: 'Landing page' });
    const cfgCookie = guestBeforeLogin.cookies.get('cfg_draft');
    assert.ok(cfgCookie);
    existing.cookies.set('cfg_draft', cfgCookie);
    const loginNext = await existing.post('/connexion?next=' + encodeURIComponent('/configurateur?etape=2'), {
      email: 'exist@example.fr',
      password: 'Password123'
    });
    assert.equal(loginNext.location, '/configurateur?etape=2');
    const importedDraft = await existing.get('/configurateur?etape=2');
    assert.equal(importedDraft.status, 302);
    assert.match(importedDraft.location, /^\/configurateur\?projet=\d+&etape=2$/);

    // 3. Espace client 8 étapes + uploads sécurisés + isolation
    await other.post('/inscription', { name: 'Intrus', email: 'intrus@example.fr', password: 'Password123' });
    await other.post('/connexion', { email: 'intrus@example.fr', password: 'Password123' });

    const clientProj = await anon.get(`/app/projets/${projectId}`);
    assert.equal(clientProj.status, 200);
    assert.ok(clientProj.text.includes('timeline-8'));
    assert.ok(clientProj.text.includes('Demande reçue'));
    assert.equal((await other.get(`/app/projets/${projectId}`)).status, 404);

    // Dépôt texte client
    assert.equal((await anon.post(`/app/projets/${projectId}/contenus/texte`, {
      page_target: 'Notre fournil',
      title: 'Histoire du pain au levain',
      content_text: 'Farines biologiques locales pétries chaque matin.'
    })).status, 302);

    // Upload PNG authentique
    const fdValid = new FormData();
    fdValid.append('page_target', 'Identité / Logo');
    fdValid.append('title', 'Logo PNG propre');
    fdValid.append('file', new Blob([VALID_PNG], { type: 'image/png' }), 'logo.png');
    const upOk = await anon.post(`/app/projets/${projectId}/contenus/fichier`, fdValid);
    assert.equal(upOk.status, 302);

    // Rejet mauvaise Origin sur upload multipart
    const fdCsrf = new FormData();
    fdCsrf.append('title', 'CSRF');
    fdCsrf.append('file', new Blob([VALID_PNG], { type: 'image/png' }), 'logo.png');
    assert.equal((await anon.post(`/app/projets/${projectId}/contenus/fichier`, fdCsrf, { origin: 'https://evil.test' })).status, 403);

    // Rejet faux fichier PNG (magic bytes invalides)
    const fdFake = new FormData();
    fdFake.append('title', 'Faux PNG');
    fdFake.append('file', new Blob([Buffer.from('MZ_NOT_A_PNG_EXECUTABLE')], { type: 'image/png' }), 'virus.png');
    assert.equal((await anon.post(`/app/projets/${projectId}/contenus/fichier`, fdFake)).status, 400);

    // Téléchargement PNG par propriétaire OK, par autre client 403
    const sql = new DatabaseSync(dbPath);
    const assetRow = sql.prepare("SELECT id, file_path FROM project_assets WHERE project_id = ? AND kind = 'fichier'").get(projectId);
    assert.ok(assetRow && assetRow.file_path);
    const binOwner = await anon.getBinary(`/app/projets/${projectId}/contenus/fichier/${assetRow.id}`);
    assert.equal(binOwner.status, 200);
    assert.equal(binOwner.type, 'image/png');
    assert.equal(Buffer.compare(binOwner.buf, VALID_PNG), 0);
    const binOther = await other.getBinary(`/app/projets/${projectId}/contenus/fichier/${assetRow.id}`);
    assert.equal(binOther.status, 403);

    // 4. Flux Admin <-> Client complet sur les 8 étapes, devis, version, révision, facture, messages
    assert.equal((await admin.post('/connexion', { email: 'admin@studio.test', password: 'AdminStudio123!' })).location, '/app');

    // Envoi d'un devis officiel par l'admin
    assert.equal((await admin.post(`/admin/projets/${projectId}/devis`, {
      title: 'Devis officiel Boulangerie',
      reference: 'DEV-2026-01',
      total: '620.00',
      delay_label: '6 à 9 jours ouvrés',
      notes: 'Comprend les 4 pages convenues.'
    })).status, 302);

    const quoteId = sql.prepare('SELECT id FROM project_quotes WHERE project_id = ?').get(projectId).id;
    // Autre client ne peut pas accepter le devis
    assert.equal((await other.post(`/app/projets/${projectId}/devis/${quoteId}/repondre`, { decision: 'accepté' })).status, 404);
    // Client accepte -> étape passe à Devis accepté
    assert.equal((await anon.post(`/app/projets/${projectId}/devis/${quoteId}/repondre`, {
      decision: 'accepté',
      client_comment: 'Parfait, on lance !'
    })).status, 302);
    assert.equal(sql.prepare('SELECT workflow_stage, price FROM projects WHERE id = ?').get(projectId).workflow_stage, 'Devis accepté');
    assert.equal(sql.prepare('SELECT price FROM projects WHERE id = ?').get(projectId).price, 620);

    // Admin publie un aperçu v1 -> étape passe à Aperçu envoyé
    assert.equal((await admin.post(`/admin/projets/${projectId}/versions`, {
      version_label: 'v1.0',
      title: 'Maquette complète accueil & fournil',
      preview_url: `/app/projets/${projectId}/apercu`,
      notes: 'Première version prête à relire.'
    })).status, 302);
    assert.equal(sql.prepare('SELECT workflow_stage FROM projects WHERE id = ?').get(projectId).workflow_stage, 'Aperçu envoyé');

    // Client demande une modification -> étape passe à Modifications
    assert.equal((await anon.post(`/app/projets/${projectId}/modifications`, {
      page_target: 'Notre fournil',
      priority: 'importante',
      request_text: 'Ajouter les horaires du dimanche matin.'
    })).status, 302);
    assert.equal(sql.prepare('SELECT workflow_stage FROM projects WHERE id = ?').get(projectId).workflow_stage, 'Modifications');

    const revId = sql.prepare('SELECT id FROM project_revisions WHERE project_id = ?').get(projectId).id;
    assert.equal((await admin.post(`/admin/projets/${projectId}/modifications/${revId}`, {
      status: 'appliquée',
      admin_reply: 'Horaires du dimanche ajoutés.'
    })).status, 302);

    // Facture liée émise par l'admin + messagerie bidirectionnelle
    assert.equal((await admin.post(`/admin/projets/${projectId}/facture`, {
      title: `Facture Projet #${projectId} — Boulangerie Lorette`,
      total: '620.00',
      status: 'émise'
    })).status, 302);
    assert.equal((await anon.post(`/app/projets/${projectId}/messages`, { message: 'Merci pour votre rapidité !' })).status, 302);
    assert.equal((await admin.post(`/admin/projets/${projectId}/messages`, { message: 'Avec plaisir, livraison prête.' })).status, 302);
    assert.equal((await admin.post(`/admin/projets/${projectId}/statut`, {
      status: 'terminé',
      workflow_stage: 'Livraison',
      estimated_delay: 'Livré',
      creator_notes: 'Site finalisé et validé.'
    })).status, 302);

    const clientUpdated = await anon.get(`/app/projets/${projectId}`);
    assert.ok(clientUpdated.text.includes('Livraison'));
    assert.ok(clientUpdated.text.includes('Site finalisé et validé.'));
    assert.ok(clientUpdated.text.includes('Horaires du dimanche ajoutés.'));
    assert.ok(clientUpdated.text.includes(`Facture Projet #${projectId}`));
    assert.ok(clientUpdated.text.includes('Merci pour votre rapidité !'));
    assert.ok(clientUpdated.text.includes('Avec plaisir, livraison prête.'));

    // Vérifier que le lien /app/factures/:id/apercu de la facture projet fonctionne en 200 (sans 404)
    const invLinkMatch = clientUpdated.text.match(/href="(\/app\/factures\/\d+\/apercu)"/);
    assert.ok(invLinkMatch, 'Lien aperçu facture présent dans le suivi projet');
    const invPreview = await anon.get(invLinkMatch[1]);
    assert.equal(invPreview.status, 200);
    assert.ok(invPreview.text.includes('620,00 €'));
    const invList = await anon.get('/app/factures');
    assert.equal(invList.status, 200);
    assert.ok(invList.text.includes(`Facture Projet #${projectId}`));
    assert.ok(!invList.text.includes('undefined'));

    // 5. Administration sans toucher au code : tarifs/options, styles, réalisations, contenus & FAQ
    assert.equal((await admin.post('/admin/tarifs/option/ajouter', {
      name: 'Module Carte Interactive',
      category: 'feature',
      price: '75',
      delay_days: '2',
      description: 'Carte interactive sur mesure',
      external_note: 'Sans frais cachés'
    })).status, 302);
    assert.ok((await anon.get('/tarifs')).text.includes('Module Carte Interactive'));

    assert.equal((await admin.post('/admin/modeles/ajouter', {
      name: 'Obsidienne Atelier',
      bg_hex: '#0c0c0e',
      accent_hex: '#d8cbb8',
      tagline: 'Épure sculpturale',
      description: 'Style test ajouté depuis l’admin'
    })).status, 302);
    assert.ok((await anon.get('/')).text.includes('Obsidienne Atelier'));

    assert.equal((await admin.post('/admin/realisations/ajouter', {
      title: 'Maison Horizon — Démo Test',
      sector: 'Immobilier',
      style_name: 'Minimaliste',
      site_type: 'Site professionnel',
      summary: 'Réalisation fictive créée depuis le back-office.',
      demo_headline: 'Architecture & Immobilier d’exception',
      features: 'Visite guidée\nPrise de rendez-vous'
    })).status, 302);
    const portfolioAfter = await anon.get('/realisations');
    assert.ok(portfolioAfter.text.includes('Maison Horizon — Démo Test'));

    assert.equal((await admin.post('/admin/contenus', {
      brand_name: 'AtelierWeb',
      brand_suffix: 'SurMesure',
      accent_preset: 'emeraude',
      hero_eyebrow: 'STUDIO WEB SUR MESURE',
      hero_title: 'Un site pensé juste pour vous.',
      hero_subtitle: 'Configurez votre projet en 7 étapes.',
      pricing_intro: 'Transparence complète.',
      contact_email: 'bonjour@atelierweb.test',
      contact_phone: 'Sur rendez-vous',
      contact_hours: '9h - 18h',
      creator_bio: 'Création de sites clairs.',
      faq_lines: 'Question admin test ? | Réponse publiée en direct.'
    })).status, 302);
    const homeUpdated = await anon.get('/');
    assert.ok(homeUpdated.text.includes('Un site pensé juste pour vous.'));
    assert.ok(homeUpdated.text.includes('--studio-accent:#6ee7b7'));
    assert.ok((await anon.get('/faq')).text.includes('Question admin test ?'));

    // 6. Suppression RGPD du compte : suppression de la base ET du fichier uploadé sur disque
    const uploadsDir = path.join(dir, 'uploads');
    assert.ok(readdirSync(uploadsDir).includes(assetRow.file_path), 'Le fichier PNG doit exister avant suppression');
    assert.equal((await anon.post('/app/parametres/supprimer-compte', { password: 'PasswordSûr123' })).status, 302);
    assert.ok(!readdirSync(uploadsDir).includes(assetRow.file_path), 'Le fichier PNG doit être supprimé du disque lors du retrait RGPD');
    assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM project_assets WHERE project_id = ?').get(projectId).n, 0);
    assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM project_quotes WHERE project_id = ?').get(projectId).n, 0);
    sql.close();

    console.log('OK : E2E studio web complet (catalogue démo, configurateur 7 étapes, suivi 8 étapes, uploads magic bytes, devis, modifications, CRUD admin & purge RGPD).');
    if (/TypeError|ReferenceError|SyntaxError/.test(stderr)) throw new Error(stderr);
  } finally {
    if (server.exitCode === null) {
      server.kill('SIGTERM');
      await new Promise(r => server.once('exit', r));
    }
    rmSync(dir, { recursive: true, force: true });
  }
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
