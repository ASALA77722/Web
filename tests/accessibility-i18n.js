const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync, readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const net = require('node:net');
const assert = require('node:assert/strict');
const I18n = require('../i18n');

// 1. Tests unitaires i18n
{
  // Pas de doublons de clés FR dans RAW_PHRASES
  const src = readFileSync(path.join(__dirname, '..', 'i18n.js'), 'utf8');
  const keys = [...src.matchAll(/\['([^']+)'\s*,\s*'([^']+)'\]/g)].map(m => m[1]);
  assert.equal(new Set(keys).size, keys.length, 'RAW_PHRASES ne doit contenir aucun doublon');

  // Préférences par défaut (thème futuriste sombre en premier) et validation stricte
  assert.deepEqual(I18n.getPrefs({ query: {}, headers: {} }), { lang: 'fr', theme: 'dark', reading: 'normal', motion: 'on' });
  assert.deepEqual(
    I18n.getPrefs({ query: { lang: 'en' }, headers: { cookie: 'theme=light; read=large; motion=off' } }),
    { lang: 'en', theme: 'light', reading: 'large', motion: 'off' }
  );
  assert.deepEqual(
    I18n.getPrefs({ query: { lang: 'xx' }, headers: { cookie: 'lang=en; theme=neon; read=huge; motion=maybe' } }),
    { lang: 'en', theme: 'dark', reading: 'normal', motion: 'on' }
  );

  // Traduction sans altération des scripts ni des styles
  const sampleHtml = '<html lang="fr"><head><title>Accueil — Plateforme Pro</title><style>.x{content:"Accueil"}</style></head><body><h1>Les grandes idées méritent un espace.</h1><p>Étape 2 sur 12</p><script>console.log("Accueil")</script></body></html>';
  const translated = I18n.localizeHtml(sampleHtml, 'en');
  assert.ok(translated.includes('<title>Home — Plateforme Pro</title>'));
  assert.ok(translated.includes('<h1>Great ideas deserve a calm home.</h1>'));
  assert.ok(translated.includes('<p>Step 2 of 12</p>'));
  assert.ok(translated.includes('.x{content:"Accueil"}'), 'Le CSS ne doit pas être modifié');
  assert.ok(translated.includes('console.log("Accueil")'), 'Le script ne doit pas être modifié');
  assert.equal(I18n.localizeHtml(sampleHtml, 'fr'), sampleHtml);

  // Générateur local FR et EN
  const frDesc = I18n.generateLocalText('description', 'Atelier Lin', 'durabilité', 'fr');
  assert.ok(frDesc.includes('Atelier Lin — Pensé pour vous offrir durabilité'));
  const enDesc = I18n.generateLocalText('description', 'Linen Studio', 'longevity', 'en');
  assert.ok(enDesc.includes('Linen Studio — Crafted for people looking for longevity'));
}

// 2. Tests HTTP complets (préférences sans JS, EN/FR, thème/taille, démarrage rapide & aperçu autonome)
(async () => {
  const probe = net.createServer();
  await new Promise(r => probe.listen(0, '127.0.0.1', r));
  const port = probe.address().port;
  await new Promise(r => probe.close(r));

  const dir = mkdtempSync(path.join(tmpdir(), 'platform-i18n-'));
  const dbPath = path.join(dir, 'app.db');
  const base = `http://127.0.0.1:${port}`;
  const srv = spawn(process.execPath, ['server.js'], {
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      BASE_URL: base,
      DB_PATH: dbPath,
      SESSION_SECRET: 'i18n-test-secret',
      ADMIN_EMAIL: '',
      ADMIN_PASSWORD: '',
      EMAIL_ENABLED: 'false',
      STRIPE_TEST_ENABLED: 'false'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let stderr = '';
  srv.stderr.on('data', d => { stderr += d; });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Serveur non démarré : ' + stderr)), 10000);
    srv.stdout.on('data', d => { if (String(d).includes('en écoute')) { clearTimeout(timer); resolve(); } });
    srv.once('exit', () => reject(new Error('Serveur arrêté : ' + stderr)));
  });

  function makeClient() {
    const cookies = new Map();
    return {
      updateCookies(res) {
        const setCookies = typeof res.headers.getSetCookie === 'function'
          ? res.headers.getSetCookie()
          : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);
        for (const c of setCookies) {
          const first = c.split(';')[0];
          const eq = first.indexOf('=');
          if (eq > 0) cookies.set(first.slice(0, eq).trim(), first.slice(eq + 1).trim());
        }
      },
      cookieHeader() {
        return [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
      },
      setCookie(k, v) { cookies.set(k, v); },
      async req(method, url, body, extraHeaders = {}) {
        const headers = { ...extraHeaders };
        const ch = this.cookieHeader();
        if (ch) headers.cookie = ch;
        if (method === 'POST') {
          headers.origin = base;
          headers['content-type'] = 'application/x-www-form-urlencoded';
        }
        const res = await fetch(base + url, {
          method,
          headers,
          body: method === 'POST' ? new URLSearchParams(body || {}) : undefined,
          redirect: 'manual'
        });
        this.updateCookies(res);
        return {
          status: res.status,
          location: res.headers.get('location'),
          setCookies: typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [],
          text: await res.text()
        };
      },
      get(url, extraHeaders) { return this.req('GET', url, undefined, extraHeaders); },
      post(url, body, extraHeaders) { return this.req('POST', url, body, extraHeaders); }
    };
  }

  try {
    const c1 = makeClient();

    // Accueil FR par défaut : thème futuriste sombre par défaut, aucun cookie posé, accueil compact avec choix directs
    const homeFr = await c1.get('/');
    assert.equal(homeFr.status, 200);
    assert.equal(homeFr.setCookies.length, 0);
    assert.ok(homeFr.text.includes('<html lang="fr" class="dark">'));
    assert.ok(homeFr.text.includes('/luxury.css'));
    assert.ok(homeFr.text.includes('Que voulez-vous faire ?'));
    assert.ok(homeFr.text.includes('services-list-compact'));
    assert.ok(homeFr.text.includes('id="themeBtn"') && homeFr.text.includes('id="textSizeBtn"') && homeFr.text.includes('id="motionBtn"'));

    // Route /preferences : sécurité anti-redirection externe sur Referer
    const openRedir1 = await c1.get('/preferences?lang=en', { Referer: 'https://evil.example/phish' });
    assert.equal(openRedir1.status, 302);
    assert.equal(openRedir1.location, '/');
    const openRedir2 = await c1.get('/preferences?lang=en', { Referer: `http://127.0.0.1:${port}//evil.example` });
    assert.equal(openRedir2.status, 302);
    assert.equal(openRedir2.location, '/');

    // Route /preferences : persistance sans JavaScript vers page interne valide (mode jour glacier + EN + A+)
    const prefRes = await c1.get('/preferences?lang=en&theme=light&read=large&motion=off', { Referer: `${base}/fonctionnalites?tab=1` });
    assert.equal(prefRes.status, 302);
    assert.equal(prefRes.location, '/fonctionnalites?tab=1');
    assert.ok(prefRes.setCookies.some(x => x.startsWith('lang=en')));
    assert.ok(prefRes.setCookies.some(x => x.startsWith('theme=light')));
    assert.ok(prefRes.setCookies.some(x => x.startsWith('read=large')));
    assert.ok(prefRes.setCookies.some(x => x.startsWith('motion=off')));

    // Pages publiques en anglais + light + large + motion off
    const featEn = await c1.get('/fonctionnalites');
    assert.equal(featEn.status, 200);
    assert.ok(featEn.text.includes('<html lang="en" class="light large-text" data-motion="off">'));
    assert.ok(featEn.text.includes('<title>Features — Plateforme Pro</title>'));

    const solEn = await c1.get('/solutions');
    assert.equal(solEn.status, 200);
    assert.ok(!solEn.text.includes('Création de site internet pour'), 'Toutes les descriptions secteur doivent être en anglais');
    assert.ok(solEn.text.includes('Website creation for health & wellness'));
    assert.ok(solEn.text.includes('Website creation for any other industry'));
    assert.ok(solEn.text.includes('Choose this industry'));
    assert.ok(solEn.text.includes('/configurateur?secteur=Restaurant'));

    // Inscription / connexion + espace en anglais
    assert.equal((await c1.post('/inscription', { name: 'Claire Test', email: 'claire@i18n.test', password: 'password123' })).status, 302);
    assert.equal((await c1.post('/connexion', { email: 'claire@i18n.test', password: 'password123' })).location, '/app');

    const appEn = await c1.get('/app');
    assert.equal(appEn.status, 200);
    assert.ok(appEn.text.includes('QUICK START'));
    assert.ok(appEn.text.includes('What would you like to do today'));

    // Génération de texte : EN lorsque cookie lang=en, FR lorsque cookie lang=fr
    const genEn = await c1.post('/app/outils/generer', { type: 'seo', sujet: 'Hello Studio', benefice: 'World' });
    assert.equal(genEn.status, 302);
    assert.ok(decodeURIComponent(genEn.location).includes('Description length: 5 characters'));

    c1.setCookie('lang', 'fr');
    const genFr = await c1.post('/app/outils/generer', { type: 'seo', sujet: 'Salut Atelier', benefice: 'Monde' });
    assert.equal(genFr.status, 302);
    assert.ok(decodeURIComponent(genFr.location).includes('Longueur de la description : 5 caractères'));

    // Démarrage rapide de site + modèles en 1 clic + aperçu plein écran + isolation utilisateur
    const quick = await c1.post('/app/projets/rapide', {});
    assert.equal(quick.status, 302);
    assert.match(quick.location, /^\/app\/projets\/\d+\/editeur$/);
    const projectId = quick.location.match(/^\/app\/projets\/(\d+)\/editeur$/)[1];

    const addHero = await c1.post(`/app/projets/${projectId}/sections/modele`, { preset: 'accueil' });
    assert.equal(addHero.status, 302);
    const addAbout = await c1.post(`/app/projets/${projectId}/sections/modele`, { preset: 'apropos' });
    assert.equal(addAbout.status, 302);
    const addContact = await c1.post(`/app/projets/${projectId}/sections/modele`, { preset: 'contact' });
    assert.equal(addContact.status, 302);
    const badPreset = await c1.post(`/app/projets/${projectId}/sections/modele`, { preset: 'inexistant' });
    assert.equal(badPreset.status, 400);

    const preview = await c1.get(`/app/projets/${projectId}/apercu`);
    assert.equal(preview.status, 200);
    assert.ok(preview.text.includes('Mon site vitrine'));
    assert.ok(preview.text.includes('Bienvenue chez nous'));
    assert.ok(preview.text.includes('À propos &amp; confiance') || preview.text.includes('À propos & confiance'));
    assert.ok(preview.text.includes('Contact &amp; horaires') || preview.text.includes('Contact & horaires'));

    // Un autre utilisateur ne peut ni voir l'aperçu ni ajouter de modèle
    const c2 = makeClient();
    assert.equal((await c2.post('/inscription', { name: 'Autre', email: 'autre@i18n.test', password: 'password123' })).status, 302);
    assert.equal((await c2.post('/connexion', { email: 'autre@i18n.test', password: 'password123' })).location, '/app');
    assert.equal((await c2.get(`/app/projets/${projectId}/apercu`)).status, 404);
    assert.equal((await c2.post(`/app/projets/${projectId}/sections/modele`, { preset: 'accueil' })).status, 404);

    console.log('TEST ACCESSIBILITÉ, I18N ET DÉMARRAGE RAPIDE OK');
  } finally {
    srv.kill('SIGTERM');
    await new Promise(r => srv.once('exit', r));
    rmSync(dir, { recursive: true, force: true });
  }
})().catch(e => { console.error(e); process.exit(1); });
