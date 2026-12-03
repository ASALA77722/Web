const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const assert = require('node:assert/strict');

(async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'commercial-test-'));
  const dbPath = path.join(dir, 'commercial.db');

  try {
    // 1. Vérification unitaire du moteur commercial et financier
    process.env.DB_PATH = dbPath;
    const CS = require('../commercial-strategy');
    const cats = CS.getAllCategories();
    assert.ok(cats.length >= 7);
    for (const c of cats) {
      const bms = CS.getBenchmarks(c.slug);
      assert.ok(bms.length >= 5, `Moins de 5 concurrents pour ${c.slug} (${bms.length})`);
      for (const bm of bms) {
        assert.ok(bm.checked_date.startsWith('2026-'), `Date concurrent manquante pour ${bm.competitor_name}`);
        assert.ok(bm.source_url.startsWith('https://'), `Source manquante pour ${bm.competitor_name}`);
      }
    }

    // TVA non comptée comme bénéfice
    const vitrineOffer = CS.getOffers('sites-vitrines', false).find(o => o.code === 'vitrine-essentielle');
    const finFranchise = CS.computeFinancialSheet(vitrineOffer, { regime: 'franchise', vatRate: 0, hourlyCost: 30, monthlyOverhead: 120 });
    const finNormal = CS.computeFinancialSheet(vitrineOffer, { regime: 'normal', vatRate: 20, hourlyCost: 30, monthlyOverhead: 120 });
    assert.equal(finFranchise.priceHT, 499);
    assert.equal(finFranchise.priceTTC, 499);
    assert.equal(finNormal.priceHT, 499);
    assert.equal(finNormal.vatAmount, 99.8);
    assert.equal(finNormal.priceTTC, 598.8);
    assert.ok(finNormal.estimatedProfitBeforeTax < finFranchise.priceHT);
    assert.ok(finNormal.estimatedProfitBeforeTax > 0);

    // Simulation multi-volumes
    const sim = CS.simulateScenarios(vitrineOffer, { regime: 'franchise', vatRate: 0, hourlyCost: 30, monthlyOverhead: 120 });
    assert.deepEqual(sim.scenarios.map(s => s.qty), [1, 10, 50, 100, 500]);
    assert.ok(sim.breakEvenUnits >= 1);

    // Abonnement annuel rentable
    const maintPro = CS.getOffers('maintenance-hebergement', false).find(o => o.code === 'maint-pro');
    const maintFin = CS.computeFinancialSheet(maintPro, { regime: 'franchise', vatRate: 0, hourlyCost: 30, monthlyOverhead: 120 });
    assert.ok(maintFin.annualCalc && maintFin.annualCalc.savingEur > 0 && maintFin.annualCalc.isProfitable);

    // 2. E2E serveur complet
    const probe = net.createServer();
    await new Promise(r => probe.listen(0, '127.0.0.1', r));
    const port = probe.address().port;
    await new Promise(r => probe.close(r));
    const base = `http://127.0.0.1:${port}`;
    const server = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, PORT: String(port), DB_PATH: dbPath, BASE_URL: base, SESSION_SECRET: 'commercial-secret-key', ADMIN_EMAIL: 'admin@comm.test', ADMIN_PASSWORD: 'AdminPassword123!' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stderr = '';
    server.stderr.on('data', d => { stderr += d; });

    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Timeout serveur: ' + stderr)), 10000);
      server.stdout.on('data', d => { if (String(d).includes('en écoute')) { clearTimeout(t); resolve(); } });
      server.once('exit', code => reject(new Error(`Sortie serveur ${code}: ${stderr}`)));
    });

    try {
      const client = () => ({
        cookie: '',
        async req(method, url, body) {
          const headers = {};
          if (this.cookie) headers.cookie = this.cookie;
          if (method === 'POST') {
            headers.origin = base;
            headers['content-type'] = 'application/x-www-form-urlencoded';
          }
          const r = await fetch(base + url, {
            method,
            headers,
            body: method === 'POST' ? new URLSearchParams(body || {}) : undefined,
            redirect: 'manual'
          });
          for (const sc of r.headers.getSetCookie?.() || []) {
            const pair = sc.split(';')[0];
            if (pair.startsWith('sid=')) this.cookie = pair;
            else if (!this.cookie) this.cookie = pair;
          }
          return { status: r.status, location: r.headers.get('location') || '', text: await r.text() };
        },
        get: function (u) { return this.req('GET', u); },
        post: function (u, b) { return this.req('POST', u, b); }
      });

      const anon = client(), admin = client(), u1 = client();

      // Pages publiques commerciales & conformité
      const comp = await anon.get('/comparer?categorie=sites-vitrines&devise=USD');
      assert.equal(comp.status, 200);
      assert.ok(comp.text.includes('Wix France') && comp.text.includes('USD'));

      const tarifs = await anon.get('/tarifs');
      assert.equal(tarifs.status, 200);
      assert.ok(tarifs.text.includes('Pack Lancement Vitrine'));
      assert.ok(tarifs.text.includes('/comparer'));

      const mentions = await anon.get('/mentions-legales');
      assert.equal(mentions.status, 200);
      assert.ok(mentions.text.includes('[À COMPLÉTER'));

      // Connexions admin & client
      assert.equal((await admin.post('/connexion', { email: 'admin@comm.test', password: 'AdminPassword123!' })).status, 302);
      assert.equal((await u1.post('/inscription', { name: 'Client Pro', email: 'client@comm.test', password: 'Password123!' })).status, 302);
      assert.equal((await u1.post('/connexion', { email: 'client@comm.test', password: 'Password123!' })).status, 302);

      // Pages admin stratégiques
      for (const route of ['/admin/catalogue', '/admin/strategie', '/admin/indicateurs', '/admin/conformite']) {
        const res = await admin.get(route);
        assert.equal(res.status, 200, route);
      }

      // Blocage publication offre déficitaire
      const lossRes = await admin.post('/admin/catalogue/offre/1', {
        price_ht: '50',
        estimated_hours: '10',
        direct_cost: '20',
        other_fixed_cost: '10',
        recurring_monthly_ht: '0',
        recurring_annual_ht: '0',
        usage_quota_label: 'Test',
        validation_status: 'PRÊTE À PUBLIER',
        reason: 'Test perte'
      });
      assert.equal(lossRes.status, 302);
      assert.ok(decodeURIComponent(lossRes.location).includes('Publication bloquée'));

      // Création nouvelle catégorie future -> non publiable sans 5 concurrents
      await admin.post('/admin/catalogue/categorie', {
        name: 'Audit Accessibilité RGAA',
        pricing_model: 'forfait',
        estimated_base_price: '790',
        target_audience: 'PME',
        description: 'Nouvelle catégorie test'
      });
      const pubFail = await admin.post('/admin/catalogue/categorie/audit-accessibilite-rgaa', {
        validation_status: 'PRÊTE À PUBLIER',
        is_public: '1'
      });
      assert.ok(decodeURIComponent(pubFail.location).includes('1/5 concurrents'));

      // Création + activation promo Omnibus conforme
      await admin.post('/admin/catalogue/promo', {
        code: 'LANCEMENT10',
        label: 'Offre lancement 10 %',
        discount_type: 'percent',
        discount_value: '10',
        previous_lowest_price_30d: '649',
        min_order_amount: '400',
        valid_from: '2026-12-01',
        valid_until: '2027-06-30',
        max_uses: '20',
        eligibility_note: 'Test Omnibus'
      });
      const catHtml = await admin.get('/admin/catalogue');
      const promoMatch = catHtml.text.match(/action="\/admin\/catalogue\/promo\/(\d+)"/);
      assert.ok(promoMatch);
      await admin.post(`/admin/catalogue/promo/${promoMatch[1]}`, { active: '1' });

      // Configurateur client avec pack + promo + non-rétroactivité
      const startPack = await u1.get('/configurateur?pack=pack-lancement-vitrine');
      assert.equal(startPack.status, 200);
      assert.ok(startPack.text.includes('pack-lancement-vitrine'));

      const step1 = await u1.post('/configurateur?etape=1', { site_type: 'Site vitrine', pack_slug: 'pack-lancement-vitrine' });
      const pid = new URL(step1.location, base).searchParams.get('projet');
      assert.ok(pid);
      await u1.post(`/configurateur?etape=2&projet=${pid}`, { name: 'Boulangerie Test', sector: 'Artisan', objective: 'Présenter mon entreprise', contact_name: 'Jean', contact_email: 'client@comm.test' });
      await u1.post(`/configurateur?etape=3&projet=${pid}`, { template: 'minimal' });
      assert.equal((await u1.post(`/configurateur?etape=4&projet=${pid}`, [['pages', 'Accueil'], ['pages', 'Services'], ['pages', 'Contact']])).status, 302);
      assert.equal((await u1.post(`/configurateur?etape=5&projet=${pid}`, { features: 'Formulaire de contact' })).status, 302);
      assert.equal((await u1.post(`/configurateur?etape=6&projet=${pid}`, { pack_slug: 'pack-lancement-vitrine', services: 'Accompagnement nom de domaine' })).status, 302);
      const sent = await u1.post(`/configurateur?etape=7&projet=${pid}`, { name: 'Boulangerie Test', promo_code: 'LANCEMENT10' });
      assert.equal(sent.status, 302);
      const projPage = await u1.get(`/app/projets/${pid}`);
      assert.ok(projPage.text.includes('LANCEMENT10'));
      assert.ok(projPage.text.includes('584,10')); // 649 - 10% = 584,10 €

      // Devis officiel admin + acceptation client + suivi dépense + non-rétroactivité prix
      await admin.post(`/admin/projets/${pid}/devis`, { title: 'Devis officiel Pack', total: '584.10' });
      const quoteIdMatch = (await u1.get(`/app/projets/${pid}`)).text.match(/\/devis\/(\d+)\/repondre/);
      assert.ok(quoteIdMatch);
      await u1.post(`/app/projets/${pid}/devis/${quoteIdMatch[1]}/repondre`, { decision: 'accepté' });
      await admin.post(`/admin/projets/${pid}/depense`, { label: 'Domaine + 5h créa', category: 'temps', amount: '165' });
      const admProj = await admin.get(`/admin/projets/${pid}`);
      assert.ok(admProj.text.includes('165,00'));

      // Modifier tarif technique -> journalise l'historique sans modifier le devis accepté (584,10 €)
      await admin.post('/admin/tarifs/formule/1', {
        name: 'Site vitrine',
        price_label: 'Dès 549 €',
        base_price: '549',
        included_pages: '3',
        delay_label: '5 à 8 jours ouvrés',
        tagline: 'Presence claire',
        highlights: 'Ligne 1',
        active: '1'
      });
      const projAfter = await u1.get(`/app/projets/${pid}`);
      assert.ok(projAfter.text.includes('584,10'));
      const indPage = await admin.get('/admin/indicateurs');
      assert.ok(indPage.text.includes('549,00'));

      // Demande abonnement + résiliation en 3 clics + rétractation 14 j. + 503 paiement en ligne
      assert.equal((await u1.post('/app/abonnement/credits', { pack: '100' })).status, 503);
      await u1.post('/app/abonnement/demande', { offer_code: 'maint-pro', billing_cycle: 'annuel' });
      const aboHtml = await u1.get('/app/abonnement');
      const subMatch = aboHtml.text.match(/\/app\/abonnement\/(\d+)\/resilier/);
      assert.ok(subMatch);
      assert.equal((await u1.get(`/app/abonnement/${subMatch[1]}/resilier`)).status, 200);
      await u1.post(`/app/abonnement/${subMatch[1]}/resilier`, { cancel_reason: 'Test résiliation 3 clics' });
      assert.ok((await u1.get('/app/abonnement')).text.includes('résilié'));

      await u1.post('/app/abonnement/demande', { offer_code: 'maint-essentielle', billing_cycle: 'mensuel' });
      const sub2Match = (await u1.get('/app/abonnement')).text.match(/\/app\/abonnement\/(\d+)\/retractation/);
      assert.ok(sub2Match);
      await u1.post(`/app/abonnement/${sub2Match[1]}/retractation`, {});
      assert.ok((await u1.get('/app/abonnement')).text.includes('rétracté'));

      // Réclamation client -> génère ticket support admin
      await u1.post(`/app/projets/${pid}/avis`, { kind: 'reclamation', rating: '2', comment: 'Ajustement couleur attendu' });
      assert.ok((await admin.get('/admin/support')).text.includes('Réclamation — Projet'));

      // Conformité légale dynamique
      await admin.post('/admin/conformite/parametres', {
        studio_tax_regime: 'normal',
        studio_hourly_cost: '35',
        studio_monthly_overhead: '150',
        legal_company_name: 'Studio Test EI',
        legal_form: 'Entrepreneur individuel',
        legal_siren: '999888777',
        legal_rcs_rne: 'RNE Paris',
        legal_address: '10 rue Exemple, Paris',
        legal_host_name: 'OVHcloud',
        legal_host_address: '2 rue Kellermann, Roubaix',
        legal_host_phone: '1007',
        legal_mediator_name: 'CM2C',
        legal_mediator_url: 'https://www.cm2c.net',
        referral_enabled: '0',
        referral_budget_cap: '500',
        referral_min_order: '499'
      });
      const mentionsAfter = await anon.get('/mentions-legales');
      assert.ok(mentionsAfter.text.includes('999888777') && mentionsAfter.text.includes('OVHcloud'));
      const compNormal = await anon.get('/comparer');
      assert.ok(compNormal.text.includes('TTC'));
      assert.ok((await anon.get('/tarifs')).text.includes('TTC'));

      // Vérifier synchronisation bidirectionnelle opt-logo <-> service_logo_simple
      const sql = new DatabaseSync(dbPath);
      const logoRow = sql.prepare("SELECT id FROM catalog_offers WHERE code = 'opt-logo'").get();
      assert.equal((await admin.post(`/admin/catalogue/offre/${logoRow.id}`, {
        price_ht: '169',
        estimated_hours: '4.5',
        direct_cost: '0',
        other_fixed_cost: '0',
        validation_status: 'PRÊTE À PUBLIER'
      })).status, 302);
      assert.ok((await anon.get('/tarifs')).text.includes('169,00'));

      // Vérifier Pack + options/pages hors pack (jamais sous-facturé à 649 €) et passeport cohérent
      const pkStep1 = await u1.post('/configurateur?etape=1', { site_type: 'Site vitrine', pack_slug: 'pack-lancement-vitrine' });
      assert.equal(pkStep1.status, 302);
      const pkPid = new URL(pkStep1.location, base).searchParams.get('projet');
      assert.equal((await u1.post(`/configurateur?etape=2&projet=${pkPid}`, { name: 'Pack + Extras', sector: 'Artisan', objective: 'Présenter mon entreprise', contact_name: 'Jean', contact_email: 'client@comm.test' })).status, 302);
      assert.equal((await u1.post(`/configurateur?etape=3&projet=${pkPid}`, { template: 'minimal' })).status, 302);
      assert.equal((await u1.post(`/configurateur?etape=4&projet=${pkPid}`, [['pages', 'Accueil'], ['pages', 'Services'], ['pages', 'Contact'], ['pages', 'Blog'], ['pages', 'FAQ']])).status, 302); // +2 pages = +118 €
      assert.equal((await u1.post(`/configurateur?etape=5&projet=${pkPid}`, [['features', 'Formulaire de contact'], ['features', 'Réservation']])).status, 302); // Réservation +120 €
      assert.equal((await u1.post(`/configurateur?etape=6&projet=${pkPid}`, [['pack_slug', 'pack-lancement-vitrine'], ['services', 'Accompagnement nom de domaine'], ['services', 'Mise en place hébergement'], ['services', 'Création d’un logo simple']])).status, 302);
      assert.equal((await u1.post(`/configurateur?etape=7&projet=${pkPid}`, { name: 'Pack + Extras' })).status, 302);
      const savedExtrasProj = sql.prepare('SELECT price FROM projects WHERE id = ?').get(pkPid);
      assert.equal(savedExtrasProj.price, 887); // 649 + 118 + 120 = 887 €
      const pkPassport = await u1.get(`/app/projets/${pkPid}/passeport`);
      assert.ok(pkPassport.text.includes('887,00 €'));

      // Export RGPD inclut abonnements/dépenses/avis + suppression compte purge ces tables sans orphelin
      const exportRes = await u1.get('/app/parametres/export');
      const exportData = JSON.parse(exportRes.text);
      assert.ok(Array.isArray(exportData.client_subscriptions) && exportData.client_subscriptions.length >= 2);
      assert.ok(Array.isArray(exportData.project_satisfaction) && exportData.project_satisfaction.length >= 1);
      assert.ok(Array.isArray(exportData.project_expenses) && exportData.project_expenses.length >= 1);
      assert.equal((await u1.post('/app/parametres/supprimer-compte', { password: 'Password123!' })).status, 302);
      assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM client_subscriptions').get().n, 0);
      assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM project_satisfaction').get().n, 0);
      assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM project_expenses').get().n, 0);
      sql.close();

      console.log('OK : stratégie commerciale, étude marché 2026, rentabilité TVA, Omnibus promos, blocage perte, résiliation 3 clics, rétractation et conformité vérifiés.');
    } finally {
      server.kill('SIGTERM');
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
})();
