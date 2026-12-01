// Plateforme SaaS tout-en-un — serveur Express + SQLite
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { db, getPricing, setPricing, getSetting, setSetting } = require('./db');
const L = require('./lib');
const V = require('./views');

const app = express();
const PORT = process.env.PORT || 3000;
if (process.env.NODE_ENV === 'production' && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32 || !process.env.BASE_URL?.startsWith('https://'))) throw new Error('Production : SESSION_SECRET (32 caractères minimum) et BASE_URL HTTPS requis.');
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// --- Sécurité de base ---
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
// Les formulaires POST doivent provenir de la même origine que le serveur.
app.use((req, res, next) => {
  if (req.method !== 'POST') return next();
  try {
    const origin = new URL(req.get('Origin') || '');
    if (origin.host !== req.get('Host') || !['http:', 'https:'].includes(origin.protocol) || req.get('Sec-Fetch-Site') === 'cross-site') throw new Error();
  } catch { return res.status(403).send('Origine du formulaire non autorisée. Rechargez la page et réessayez.'); }
  next();
});
const hits = new Map();
function rateLimit(req, res, next) {
  const ip = req.ip || 'x';
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 60000);
  if (arr.length > 30) return res.status(429).send('Trop de requêtes, réessayez dans une minute.');
  arr.push(now); hits.set(ip, arr); next();
}
function currentUser(req) { return L.getUserFromCookie(L.parseCookies(req).sid); }
function requireAuth(req, res, next) {
  const u = currentUser(req);
  if (!u) return res.redirect('/connexion?next=' + encodeURIComponent(req.originalUrl));
  req.user = u; next();
}
function requireAdmin(req, res, next) {
  const u = currentUser(req);
  if (!u || u.role !== 'admin') return res.status(403).send('Accès réservé à l’administrateur.');
  req.user = u; next();
}
function page(req, res, title, body, opts = {}) {
  const pricing = getPricing();
  res.send(V.layout({ title, body, user: currentUser(req), pricing, ...opts }));
}
function appPage(req, res, title, body, opts = {}) {
  const u = req.user;
  const links = [['/app', 'Vue d’ensemble'], ['/app/projets', 'Mes projets'], ['/app/clients', 'Clients'], ['/app/devis', 'Devis'], ['/app/factures', 'Factures'], ['/app/reservations', 'Réservations'], ['/app/boutique', 'Boutique'], ['/app/outils', 'Outils de texte'], ['/app/studio', 'Studio graphique'], ['/app/documents', 'Documents'], ['/app/abonnement', 'Abonnement'], ['/app/commandes', 'Commandes'], ['/app/support', 'Assistance'], ['/app/parametres', 'Paramètres']];
  const adminLink = u.role === 'admin' ? '<a href="/admin">⚙ Administration</a>' : '';
  const body2 = `<div class="app-shell"><aside class="app-side"><strong>Mon espace</strong><p class="muted">${L.esc(u.name || u.email)} · ${L.esc(u.plan)}</p><p class="muted">Crédits de texte : <strong>${u.credits}</strong></p>${links.map(l => `<a href="${l[0]}">${l[1]}</a>`).join('')}${adminLink}<a href="/deconnexion">Déconnexion</a></aside><div class="app-main">${body}</div></div>`;
  page(req, res, title, body2, opts);
}
const msg = (t, ok = true) => `<div class="${ok ? 'alert ok' : 'alert err'}">${L.esc(t)}</div>`;

// ================= PAGES PUBLIQUES =================
app.get('/', (req, res) => page(req, res, 'Accueil', V.homePage(getPricing()), { active: 'accueil' }));
app.get('/fonctionnalites', (req, res) => page(req, res, 'Fonctionnalités', V.featuresPage()));
app.get('/tarifs', (req, res) => {
  const p = getPricing();
  const plans = [['Gratuit', '0 €', 'Découverte'], ['Starter', L.money(p.plan_starter) + '/mois', 'Indépendants'], ['Pro', L.money(p.plan_pro) + '/mois', 'Professionnels'], ['Business', L.money(p.plan_business) + '/mois', 'Petites entreprises'], ['Entreprise', 'Sur devis', 'Besoins spécifiques']];
  const sites = [['Site essentiel (1 page)', p.site_essentiel], ['Site professionnel (jusqu’à 5 pages)', p.site_pro], ['Site premium (jusqu’à 10 pages)', p.site_premium], ['Site e-commerce', p.site_ecommerce], ['Page supplémentaire', p.page_supplementaire], ['Rédaction d’une page', p.redaction_page], ['Refonte graphique', p.refonte]];
  const maint = [['Maintenance essentielle', p.maint_essentielle], ['Maintenance professionnelle', p.maint_pro], ['Maintenance premium', p.maint_premium]];
  const packs = [['100 crédits', p.credits_100], ['300 crédits', p.credits_300], ['1 000 crédits', p.credits_1000]];
  const sec = (t, rows) => `<h2>${t}</h2><div class="grid-3">${rows.map(r => `<div class="card"><h3>${r[0]}</h3><div class="price">${r[1]}</div><a class="btn btn-primary" href="/inscription">Créer un compte</a></div>`).join('')}</div>`;
  page(req, res, 'Tarifs', `<section class="wrap"><h1>Tarifs</h1><p class="lead">Tarifs de lancement, affichés avant tout achat. Modifiables par l’administrateur.</p>${sec('Abonnements', plans)}${sec('Création de site', sites.map(([n,v]) => [n,L.money(v)]))}${sec('Maintenance mensuelle', maint.map(([n,v]) => [n,L.money(v) + '/mois']))}${sec('Crédits pour modèles de texte', packs.map(([n,v]) => [n,L.money(v)]))}<p class="note">Paiement en ligne : non intégré. Les offres payantes sont des hypothèses, souscription indisponible.</p></section>`);
});
app.get('/solutions', (req, res) => page(req, res, 'Solutions', `<section class="wrap"><h1>Solutions par secteur</h1><div class="grid-3">${L.SECTORS.map(s => `<div class="card"><h3>${s}</h3><p>Création de site internet pour ${s.toLowerCase()} : pages essentielles, formulaire de contact et structure SEO.</p><a class="btn btn-ghost" href="/solutions/${encodeURIComponent(s)}">Découvrir</a></div>`).join('')}</div></section>`));
app.get('/solutions/:secteur', (req, res) => {
  const s = decodeURIComponent(req.params.secteur);
  if (!L.SECTORS.includes(s)) return res.status(404).send('Secteur inconnu.');
  page(req, res, 'Création de site pour ' + s, V.sectorPage(s, getPricing()));
});
app.get('/outils', (req, res) => page(req, res, 'Outils de texte', `<section class="wrap"><h1>Outils de texte</h1><p class="lead">Nos assistants fonctionnent en <strong>mode local</strong> (sans modèle IA externe) : ils génèrent des textes structurés à partir de vos informations. Aucun coût d’API surprise, chaque génération consomme 1 crédit.</p><div class="grid-3">
<div class="card"><h3>Assistant rédactionnel</h3><p>Descriptions commerciales et présentations.</p><a class="btn btn-primary" href="/app/outils">Utiliser</a></div>
<div class="card"><h3>Assistant SEO</h3><p>Vérification de vos titres et descriptions.</p><a class="btn btn-primary" href="/app/outils">Utiliser</a></div>
<div class="card"><h3>Générateur d’idées</h3><p>Idées de contenu pour vos réseaux sociaux.</p><a class="btn btn-primary" href="/app/outils">Utiliser</a></div></div>
<p class="note">Ces outils utilisent des modèles de texte simples, pas une intelligence artificielle. Aucun fournisseur IA n’est intégré.</p></section>`));
app.get('/partenaires', (req, res) => {
  const rows = db.prepare('SELECT * FROM partners ORDER BY id DESC').all();
  page(req, res, 'Partenaires', `<section class="wrap"><h1>Partenaires & marketplace</h1><p class="lead">Services de partenaires sélectionnés. Les liens marqués « lien affilié » peuvent générer une commission pour la plateforme, uniquement lorsque le programme le prévoit.</p>
  ${rows.length ? `<div class="grid-3">${rows.map(r => `<div class="card"><h3>${L.esc(r.name)}</h3><p>${L.esc(r.description)}</p><p><strong>${L.esc(r.price)}</strong> · ${L.esc(r.category)}</p><p class="muted">Commission : ${r.commission_status === 'confirmé' ? L.esc(r.commission_rate) + ' % (confirmée)' : 'non confirmée — aucun montant comptabilisé'}</p><a class="btn btn-ghost" href="${L.esc(r.url)}" target="_blank" rel="sponsored noopener">Visiter le fournisseur ${r.commission_status === 'confirmé' ? '(lien affilié)' : ''}</a></div>`).join('')}</div>` : '<p>Aucun partenaire publié pour le moment. Les offres partenaires apparaîtront ici dès leur validation.</p>'}</section>`);
});
app.get('/faq', (req, res) => page(req, res, 'FAQ', `<section class="wrap narrow"><h1>Questions fréquentes</h1>
<details><summary>Comment créer mon site ?</summary><p>Utilisez le configurateur en 12 étapes, puis envoyez votre demande de devis depuis votre espace.</p></details>
<details><summary>Comment payer ?</summary><p>Le paiement en ligne et les abonnements ne sont pas intégrés.</p></details>
<details><summary>Comment annuler ?</summary><p>La gestion des abonnements n’est pas encore disponible.</p></details>
<details><summary>Mes données sont-elles en sécurité ?</summary><p>Mots de passe hachés, sessions signées, accès administrateur séparé. Voir la politique de confidentialité.</p></details></section>`));
app.get('/contact', (req, res) => page(req, res, 'Contact', `<section class="wrap narrow"><h1>Contact</h1>${req.query.ok ? msg('Message enregistré. Aucune notification email automatique n’est envoyée.') : ''}<p>Pour toute question, créez une demande d’assistance depuis votre espace (gratuit), ou écrivez-nous via le formulaire ci-dessous.</p><form method="POST" action="/contact"><label>Nom<input name="name" required></label><label>Email<input name="email" type="email" required></label><label>Message<textarea name="message" rows="5" required></textarea></label><button class="btn btn-primary" type="submit">Envoyer</button></form></section>`));
app.post('/contact', rateLimit, (req, res) => {
  db.prepare("INSERT INTO support_tickets (user_id, category, subject, message) VALUES (0, 'autre', ?, ?)").run('Contact site : ' + (req.body.name || ''), (req.body.message || '') + ' — contact : ' + (req.body.email || ''));
  res.redirect('/contact?ok=1');
});
app.get('/cgv', (req, res) => page(req, res, 'Conditions générales', V.legalPage('Conditions générales', '<p>Les services sont fournis tels quels. Les tarifs affichés sont ceux en vigueur au moment de la commande. Un abonnement n’est actif qu’après confirmation du paiement. Les offres payantes et la résiliation automatique ne sont pas disponibles. Les commissions partenaires ne sont comptabilisées que lorsqu’elles sont confirmées par le fournisseur.</p><p>Ce document est un modèle à faire valider par un professionnel du droit avant exploitation commerciale.</p>')));
app.get('/politique-confidentialite', (req, res) => page(req, res, 'Confidentialité', V.legalPage('Politique de confidentialité', '<p>Nous collectons uniquement les données nécessaires au fonctionnement du service (compte, projets, commandes). Les mots de passe sont hachés et jamais stockés en clair. La suppression du compte est proposée dans les paramètres ; l’export des données reste à développer. Aucune donnée bancaire n’est stockée par la plateforme.</p><p>Ce document est un modèle à faire valider avant exploitation commerciale.</p>')));
app.get('/mentions-legales', (req, res) => page(req, res, 'Mentions légales', V.legalPage('Mentions légales', '<p>Éditeur : PlateformePro (à compléter : raison sociale, adresse, SIRET, contact). Hébergement : à compléter selon votre hébergeur. Directeur de la publication : à compléter.</p>')));
app.get('/cookies', (req, res) => page(req, res, 'Cookies', V.legalPage('Gestion des cookies', '<p>Ce site utilise un cookie de session strictement nécessaire à la connexion. Aucun cookie publicitaire n’est déposé sans votre consentement.</p>')));
app.get('/sitemap.xml', (req, res) => {
  const base = process.env.BASE_URL || ('http://localhost:' + PORT);
  const urls = ['/', '/fonctionnalites', '/tarifs', '/solutions', '/configurateur', '/outils', '/partenaires', '/faq', '/contact', ...L.SECTORS.map(s => '/solutions/' + encodeURIComponent(s))];
  res.set('Content-Type', 'application/xml');
  res.send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u => `<url><loc>${base}${u}</loc></url>`).join('')}</urlset>`);
});
app.get('/robots.txt', (req, res) => { res.set('Content-Type', 'text/plain'); res.send('User-agent: *\nAllow: /\nDisallow: /app/\nDisallow: /admin/\n'); });
app.get('/sante', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// ================= AUTH =================
app.get('/inscription', (req, res) => page(req, res, 'Inscription', `<section class="wrap narrow"><h1>Créer mon compte gratuitement</h1>${req.query.ok ? msg('Compte créé, vous pouvez vous connecter.') : ''}<form method="POST" action="/inscription"><label>Nom<input name="name" required></label><label>Email<input name="email" type="email" required></label><label>Mot de passe (8 caractères min.)<input name="password" type="password" minlength="8" required></label><button class="btn btn-primary btn-lg" type="submit">S’inscrire</button></form><p class="muted">20 crédits IA offerts à l’inscription. Aucune carte bancaire demandée.</p></section>`));
app.post('/inscription', rateLimit, (req, res) => {
  const { name, email, password } = req.body;
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' || password.length < 8 || password.length > 1024) return res.redirect('/inscription?err=1');
  try {
    const info = db.prepare('INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)').run(email.toLowerCase(), L.hashPassword(password), name || '');
    const uid = info.lastInsertRowid;
    db.prepare('INSERT INTO credit_tx (user_id, amount, reason) VALUES (?, 20, ?)').run(uid, 'Crédits de bienvenue');
    res.redirect('/inscription?ok=1');
  } catch { res.redirect('/inscription?err=1'); }
});
app.get('/connexion', (req, res) => page(req, res, 'Connexion', `<section class="wrap narrow"><h1>Connexion</h1>${req.query.err ? msg('Email ou mot de passe incorrect.', false) : ''}<form method="POST" action="/connexion"><label>Email<input name="email" type="email" required></label><label>Mot de passe<input name="password" type="password" required></label><button class="btn btn-primary btn-lg" type="submit">Se connecter</button></form><p><a href="/mot-de-passe-oublie">Mot de passe oublié ?</a></p><p>Pas encore de compte ? <a href="/inscription">S’inscrire gratuitement</a></p></section>`));
app.post('/connexion', rateLimit, (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get((req.body.email || '').toLowerCase());
  if (!u || !L.verifyPassword(req.body.password || '', u.password_hash)) return res.redirect('/connexion?err=1');
  const cookie = L.createSession(u.id);
  res.setHeader('Set-Cookie', `sid=${encodeURIComponent(cookie)}; HttpOnly; Path=/; SameSite=Lax; ${process.env.BASE_URL?.startsWith('https://') ? 'Secure; ' : ''}Max-Age=${30 * 24 * 3600}`);
  res.redirect('/app');
});
app.get('/deconnexion', (req, res) => {
  L.destroySession(L.parseCookies(req).sid);
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; Path=/; Max-Age=0');
  res.redirect('/');
});
// Un jeton ne doit jamais être révélé au demandeur : pas de réinitialisation sans canal email sécurisé.
app.get('/mot-de-passe-oublie', (req, res) => page(req, res, 'Mot de passe oublié', `<section class="wrap narrow"><h1>Mot de passe oublié</h1><p>La réinitialisation par email n’est pas encore disponible. Contactez l’administrateur par un canal vérifié.</p></section>`));
app.post('/mot-de-passe-oublie', rateLimit, (req, res) => res.status(503).send('Réinitialisation indisponible : aucun service de messagerie configuré.'));

// ================= CONFIGURATEUR (12 étapes) =================
const CFG_STEPS = ['Activité', 'Objectif', 'Type de site', 'Pages', 'Identité visuelle', 'Modèle graphique', 'Fonctionnalités', 'Contenu', 'Référencement', 'Domaine & hébergement', 'Récapitulatif', 'Demande de devis'];
function cfgForm(step, proj, pricing) {
  const P = proj || {};
  const pages = JSON.parse(P.pages || '[]'), feats = JSON.parse(P.features || '[]');
  const checks = (list, sel, name) => list.map(x => `<label class="check"><input type="checkbox" name="${name}" value="${L.esc(x)}" ${sel.includes(x) ? 'checked' : ''}> ${L.esc(x)}</label>`).join('');
  const radios = (list, sel, name) => list.map(x => `<label class="check"><input type="radio" name="${name}" value="${L.esc(x)}" ${sel === x ? 'checked' : ''}> ${L.esc(x)}</label>`).join('');
  const idn = JSON.parse(P.identity || '{}'), cont = JSON.parse(P.content || '{}'), seo = JSON.parse(P.seo || '{}'), dom = JSON.parse(P.domain || '{}');
  switch (step) {
    case 1: return `<h2>Étape 1 — Votre activité</h2>${radios(L.SECTORS, P.sector, 'sector')}`;
    case 2: return `<h2>Étape 2 — Objectif du site</h2>${radios(L.OBJECTIVES, P.objective, 'objective')}`;
    case 3: return `<h2>Étape 3 — Type de site</h2>${radios(L.SITE_TYPES, P.site_type, 'site_type')}`;
    case 4: return `<h2>Étape 4 — Pages souhaitées</h2>${checks(L.PAGE_CHOICES, pages, 'pages')}<label>Page personnalisée (optionnel)<input name="custom_page" placeholder="Ex : Tarifs spécifiques"></label>`;
    case 5: return `<h2>Étape 5 — Identité visuelle</h2><label>Couleur principale<input type="color" name="color_main" value="${L.esc(idn.color_main || '#2563eb')}"></label><label>Couleur secondaire<input type="color" name="color_second" value="${L.esc(idn.color_second || '#f59e0b')}"></label><label>Typographie<select name="font"><option ${idn.font === 'Sans-serif' ? 'selected' : ''}>Sans-serif</option><option ${idn.font === 'Serif' ? 'selected' : ''}>Serif</option><option ${idn.font === 'Moderne' ? 'selected' : ''}>Moderne</option></select></label><label>Style général<select name="style"><option ${idn.style === 'Moderne' ? 'selected' : ''}>Moderne</option><option ${idn.style === 'Classique' ? 'selected' : ''}>Classique</option><option ${idn.style === 'Élégant' ? 'selected' : ''}>Élégant</option><option ${idn.style === 'Minimal' ? 'selected' : ''}>Minimal</option></select></label><label>Forme des boutons<select name="btn_shape"><option ${idn.btn_shape === 'Arrondis' ? 'selected' : ''}>Arrondis</option><option ${idn.btn_shape === 'Rectangulaires' ? 'selected' : ''}>Rectangulaires</option></select></label>`;
    case 6: return `<h2>Étape 6 — Direction graphique</h2><p>Exemples de styles indicatifs : aucun modèle prêt à publier.</p><div class="grid-3">${L.TEMPLATES.map(t => `<label class="card check-card"><input type="radio" name="template" value="${t.id}" ${P.template === t.id ? 'checked' : ''}><strong>${t.name}</strong><p>${t.desc}</p></label>`).join('')}</div>`;
    case 7: return `<h2>Étape 7 — Fonctionnalités</h2>${checks(L.FEATURE_CHOICES, feats, 'features')}`;
    case 8: return `<h2>Étape 8 — Contenu</h2><p>Possédez-vous déjà ces éléments ?</p>${['logo', 'textes', 'photos', 'coordonnées', 'couleurs', 'infos commerciales'].map(x => `<label class="check"><input type="checkbox" name="have_${x}" ${cont[x] ? 'checked' : ''}> ${x}</label>`).join('')}<p class="muted">Si non, la rédaction peut être ajoutée en option (${L.money(pricing.redaction_page)} / page).</p>`;
    case 9: return `<h2>Étape 9 — Référencement</h2><label>Titre SEO<input name="seo_title" value="${L.esc(seo.title || '')}" placeholder="Ex : Restaurant à Paris — Cuisine maison"></label><label>Description SEO<input name="seo_desc" value="${L.esc(seo.desc || '')}"></label><label>Localisation<input name="seo_local" value="${L.esc(seo.local || '')}"></label>`;
    case 10: return `<h2>Étape 10 — Domaine & hébergement</h2><p class="muted">Aucun domaine gratuit ni hébergement permanent gratuit n’est promis. Choisissez une option :</p><label class="check"><input type="radio" name="hosting" value="Je possède déjà un domaine" ${dom.hosting === 'Je possède déjà un domaine' ? 'checked' : ''}> Je possède déjà un domaine</label><label class="check"><input type="radio" name="hosting" value="Achat d’un domaine à prévoir" ${dom.hosting === 'Achat d’un domaine à prévoir' ? 'checked' : ''}> Achat d’un domaine à prévoir (coût annuel selon extension)</label><label class="check"><input type="radio" name="hosting" value="Hébergement à prévoir" ${dom.hosting === 'Hébergement à prévoir' ? 'checked' : ''}> Hébergement à prévoir (forfait mensuel selon prestataire)</label>`;
    case 11: {
      const price = L.calcProjectPrice(P, pricing);
      return `<h2>Étape 11 — Récapitulatif</h2><ul class="mini-list"><li>Activité : ${L.esc(P.sector || '—')}</li><li>Objectif : ${L.esc(P.objective || '—')}</li><li>Type : ${L.esc(P.site_type || '—')}</li><li>Pages : ${pages.map(L.esc).join(', ') || '—'}</li><li>Modèle : ${L.esc(P.template || '—')}</li><li>Fonctionnalités : ${feats.map(L.esc).join(', ') || '—'}</li></ul><p class="price">Prix estimé : ${L.money(price)}</p><p class="muted">Prix calculé à partir des tarifs administrables. Le devis final tient compte du temps de travail et des frais techniques.</p>`;
    }
    case 12: return `<h2>Étape 12 — Demande de devis</h2><label>Nom du projet<input name="name" value="${L.esc(P.name || '')}" required></label><p class="muted">Votre demande est enregistrée dans votre espace et visible par l’administrateur. Aucun email ni paiement automatique.</p>`;
  }
  return '';
}
app.get('/configurateur', (req, res) => {
  const u = currentUser(req);
  let proj = null;
  if (req.query.projet && u) proj = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(Number(req.query.projet), u.id);
  const step = Math.min(12, Math.max(1, Number(req.query.etape || 1)));
  const pricing = getPricing();
  const stepsNav = CFG_STEPS.map((s, i) => `<span class="${i + 1 === step ? 'on' : ''}">${i + 1}. ${s}</span>`).join(' · ');
  const body = `<section class="wrap"><h1>Configurateur de site</h1><p class="steps-nav">${stepsNav}</p>
  ${req.query.ok ? msg('Étape enregistrée.') : ''}${req.query.err ? msg('Veuillez remplir cette étape.', false) : ''}
  <form method="POST" action="/configurateur?etape=${step}${proj ? '&projet=' + proj.id : ''}">${cfgForm(step, proj, pricing)}
  <div class="cta-row">${step > 1 ? `<a class="btn btn-ghost" href="/configurateur?etape=${step - 1}${proj ? '&projet=' + proj.id : ''}">← Retour</a>` : ''}<button class="btn btn-primary" type="submit">${step === 12 ? 'Envoyer ma demande' : 'Continuer →'}</button></div></form>
  <p class="muted">Connectez-vous avant de commencer : vos réponses sont enregistrées à chaque étape.</p></section>`;
  page(req, res, 'Configurateur de site', body);
});
app.post('/configurateur', requireAuth, (req, res) => {
  const u = req.user;
  const step = Number(req.query.etape || 1);
  let proj = req.query.projet ? db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(Number(req.query.projet), u.id) : null;
  if (req.query.projet && !proj) return res.status(404).send('Projet introuvable.');
  if (!Number.isInteger(step) || step < 1 || step > 12) return res.status(400).send('Étape invalide.');
  if ((step === 1 && !L.SECTORS.includes(req.body.sector)) || (step === 2 && !L.OBJECTIVES.includes(req.body.objective)) || (step === 3 && !L.SITE_TYPES.includes(req.body.site_type)) || (step === 6 && !L.TEMPLATES.some(t => t.id === req.body.template))) return res.redirect(`/configurateur?etape=${step}${proj ? '&projet=' + proj.id : ''}&err=1`);
  if (!proj) {
    const info = db.prepare('INSERT INTO projects (user_id, name, sector) VALUES (?, ?, ?)').run(u.id, 'Projet de site', req.query.secteur || '');
    proj = db.prepare('SELECT * FROM projects WHERE id = ?').get(info.lastInsertRowid);
  }
  const b = req.body;
  const upd = {};
  if (step === 1) upd.sector = b.sector;
  if (step === 2) upd.objective = b.objective;
  if (step === 3) upd.site_type = b.site_type;
  if (step === 4) { const p = [].concat(b.pages || []); if (b.custom_page) p.push(b.custom_page); upd.pages = JSON.stringify(p); }
  if (step === 5) upd.identity = JSON.stringify({ color_main: b.color_main, color_second: b.color_second, font: b.font, style: b.style, btn_shape: b.btn_shape });
  if (step === 6) upd.template = b.template;
  if (step === 7) upd.features = JSON.stringify([].concat(b.features || []));
  if (step === 8) upd.content = JSON.stringify({ logo: !!b.have_logo, textes: !!b.have_textes, photos: !!b.have_photos, coordonnées: !!b.have_coordonnées, couleurs: !!b.have_couleurs, 'infos commerciales': !!b['have_infos commerciales'] });
  if (step === 9) upd.seo = JSON.stringify({ title: b.seo_title, desc: b.seo_desc, local: b.seo_local });
  if (step === 10) upd.domain = JSON.stringify({ hosting: b.hosting });
  if (step === 12) upd.name = b.name;
  for (const [k, v] of Object.entries(upd)) if (v !== undefined) db.prepare(`UPDATE projects SET ${k} = ?, updated_at = datetime('now') WHERE id = ?`).run(v, proj.id);
  const fresh = db.prepare('SELECT * FROM projects WHERE id = ?').get(proj.id);
  if (step === 11) db.prepare('UPDATE projects SET price = ? WHERE id = ?').run(L.calcProjectPrice(fresh, getPricing()), proj.id);
  if (step === 12) {
    if (!b.name || !fresh.sector || !fresh.objective || !fresh.site_type) return res.status(400).send('Complétez les étapes essentielles avant de demander un devis.');
    if (fresh.status === 'devis demandé') return res.redirect('/app/projets?ok=1');
    db.prepare("UPDATE projects SET status = 'devis demandé' WHERE id = ?").run(proj.id);
    db.prepare("INSERT INTO purchases (user_id, kind, label, amount, status) VALUES (?, 'site', ?, ?, 'en attente')").run(u.id, 'Création de site : ' + (b.name || 'projet'), L.calcProjectPrice(fresh, getPricing()));
    return res.redirect('/app/projets?ok=1');
  }
  res.redirect(`/configurateur?etape=${step + 1}&projet=${proj.id}&ok=1`);
});

// ================= ESPACE UTILISATEUR =================
app.get('/app', requireAuth, (req, res) => {
  const u = req.user;
  const stats = {
    projets: db.prepare('SELECT COUNT(*) c FROM projects WHERE user_id = ?').get(u.id).c,
    clients: db.prepare('SELECT COUNT(*) c FROM clients WHERE user_id = ?').get(u.id).c,
    devis: db.prepare('SELECT COUNT(*) c FROM quotes WHERE user_id = ?').get(u.id).c,
    factures: db.prepare('SELECT COUNT(*) c FROM invoices WHERE user_id = ?').get(u.id).c,
    resa: db.prepare('SELECT COUNT(*) c FROM reservations WHERE user_id = ?').get(u.id).c,
    produits: db.prepare('SELECT COUNT(*) c FROM products WHERE user_id = ?').get(u.id).c
  };
  appPage(req, res, 'Tableau de bord', `<h1>Vue d’ensemble</h1><p class="muted">Bonjour ${L.esc(u.name || u.email)} — offre ${L.esc(u.plan)} · ${u.credits} crédits IA</p>
  <div class="grid-4">${Object.entries(stats).map(([k, v]) => `<div class="card"><div class="price">${v}</div><p>${k}</p></div>`).join('')}</div>
  <h2>Actions rapides</h2><div class="cta-row"><a class="btn btn-primary" href="/configurateur">Nouveau site</a><a class="btn btn-ghost" href="/app/clients">Ajouter un client</a><a class="btn btn-ghost" href="/app/devis">Créer un devis</a><a class="btn btn-ghost" href="/app/outils">Outils IA</a></div>`);
});
app.get('/app/projets', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC').all(req.user.id);
  appPage(req, res, 'Mes projets', `<h1>Mes projets</h1>${req.query.ok ? msg('Demande de devis envoyée et projet enregistré.') : ''}
  <a class="btn btn-primary" href="/configurateur">+ Nouveau projet de site</a>
  ${rows.map(p => `<div class="card"><h3>${L.esc(p.name)}</h3><p>${L.esc(p.sector)} · ${L.esc(p.site_type)} · Statut : ${L.esc(p.status)} · Estimation : ${L.money(p.price)}</p><div class="cta-row"><a class="btn btn-ghost" href="/configurateur?projet=${p.id}&etape=1">Reprendre</a><a class="btn btn-ghost" href="/app/projets/${p.id}/editeur">Éditeur</a><form method="POST" action="/app/projets/${p.id}/supprimer" onsubmit="return confirm('Supprimer ce projet ?')"><button class="btn btn-danger" type="submit">Supprimer</button></form></div></div>`).join('') || '<p>Aucun projet pour le moment.</p>'}`);
});
app.post('/app/projets/:id/supprimer', requireAuth, (req, res) => {
  const owned = db.prepare('SELECT id FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!owned) return res.status(404).send('Projet introuvable.');
  db.prepare('DELETE FROM site_sections WHERE project_id = ?').run(owned.id);
  db.prepare('DELETE FROM projects WHERE id = ? AND user_id = ?').run(owned.id, req.user.id);
  res.redirect('/app/projets');
});
app.get('/app/projets/:id/editeur', requireAuth, (req, res) => {
  const p = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!p) return res.status(404).send('Projet introuvable.');
  const secs = db.prepare('SELECT * FROM site_sections WHERE project_id = ? ORDER BY ord').all(p.id);
  const idn = JSON.parse(p.identity || '{}');
  appPage(req, res, 'Éditeur de site', `<h1>Éditeur — ${L.esc(p.name)}</h1>
  <p class="muted">Publication : non disponible : aucune intégration de publication n’est développée.</p>
  <div class="cta-row"><button class="btn btn-ghost" id="prevDesktop">Aperçu ordinateur</button><button class="btn btn-ghost" id="prevMobile">Aperçu mobile</button></div>
  <div id="preview" class="preview" style="--c:${L.esc(idn.color_main || '#2563eb')}">
  ${secs.map(s => `<section class="prev-sec"><h3 style="color:${L.esc(s.color)}">${L.esc(s.title)}</h3><p>${L.esc(s.text)}</p></section>`).join('') || '<p class="muted">Ajoutez votre première section ci-dessous.</p>'}</div>
  <h2>Sections</h2>
  ${secs.map(s => `<div class="card"><form method="POST" action="/app/projets/${p.id}/sections/${s.id}/modifier"><label>Titre<input name="title" value="${L.esc(s.title)}"></label><label>Texte<textarea name="text">${L.esc(s.text)}</textarea></label><label>Couleur<input type="color" name="color" value="${L.esc(s.color)}"></label><button class="btn btn-primary" type="submit">Enregistrer</button></form>
  <div class="cta-row"><form method="POST" action="/app/projets/${p.id}/sections/${s.id}/monter"><button class="btn btn-ghost" type="submit">↑ Monter</button></form><form method="POST" action="/app/projets/${p.id}/sections/${s.id}/supprimer" onsubmit="return confirm('Supprimer cette section ?')"><button class="btn btn-danger" type="submit">Supprimer</button></form></div></div>`).join('')}
  <form method="POST" action="/app/projets/${p.id}/sections/ajouter" class="card"><h3>Ajouter une section</h3><label>Titre<input name="title" required></label><label>Texte<textarea name="text"></textarea></label><label>Couleur<input type="color" name="color" value="#2563eb"></label><button class="btn btn-primary" type="submit">Ajouter</button></form>`);
});
// Chaque mutation de section vérifie le propriétaire et l'appartenance au projet.
app.use('/app/projets/:id/sections', requireAuth, (req, res, next) => {
  const project = db.prepare('SELECT id FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!project) return res.status(404).send('Projet introuvable.');
  const match = req.path.match(/^\/(\d+)\//);
  if (match && !db.prepare('SELECT id FROM site_sections WHERE id = ? AND project_id = ?').get(match[1], project.id)) return res.status(404).send('Section introuvable.');
  next();
});
app.post('/app/projets/:id/sections/ajouter', requireAuth, (req, res) => {
  const max = db.prepare('SELECT COALESCE(MAX(ord),0) m FROM site_sections WHERE project_id = ?').get(req.params.id).m;
  db.prepare('INSERT INTO site_sections (project_id, title, text, color, ord) VALUES (?, ?, ?, ?, ?)').run(req.params.id, req.body.title, req.body.text, req.body.color, max + 1);
  res.redirect(`/app/projets/${req.params.id}/editeur`);
});
app.post('/app/projets/:id/sections/:sid/modifier', requireAuth, (req, res) => {
  db.prepare('UPDATE site_sections SET title = ?, text = ?, color = ? WHERE id = ?').run(req.body.title, req.body.text, req.body.color, req.params.sid);
  res.redirect(`/app/projets/${req.params.id}/editeur`);
});
app.post('/app/projets/:id/sections/:sid/supprimer', requireAuth, (req, res) => {
  db.prepare('DELETE FROM site_sections WHERE id = ?').run(req.params.sid);
  res.redirect(`/app/projets/${req.params.id}/editeur`);
});
app.post('/app/projets/:id/sections/:sid/monter', requireAuth, (req, res) => {
  const s = db.prepare('SELECT * FROM site_sections WHERE id = ?').get(req.params.sid);
  if (s) {
    const prev = db.prepare('SELECT * FROM site_sections WHERE project_id = ? AND ord < ? ORDER BY ord DESC LIMIT 1').get(s.project_id, s.ord);
    if (prev) { db.prepare('UPDATE site_sections SET ord = ? WHERE id = ?').run(prev.ord, s.id); db.prepare('UPDATE site_sections SET ord = ? WHERE id = ?').run(s.ord, prev.id); }
  }
  res.redirect(`/app/projets/${req.params.id}/editeur`);
});
// CRM
app.get('/app/clients', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM clients WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  appPage(req, res, 'Clients', `<h1>CRM — Clients</h1><form method="POST" action="/app/clients/ajouter" class="card"><h3>Ajouter un client</h3><label>Nom<input name="name" required></label><label>Email<input name="email" type="email"></label><label>Téléphone<input name="phone"></label><label>Entreprise<input name="company"></label><label>Notes<textarea name="notes"></textarea></label><button class="btn btn-primary" type="submit">Ajouter</button></form>
  ${rows.map(c => `<div class="card"><h3>${L.esc(c.name)}</h3><p>${L.esc(c.email)} · ${L.esc(c.phone)} · ${L.esc(c.company)} · Statut : ${L.esc(c.status)}</p><p>${L.esc(c.notes)}</p><form method="POST" action="/app/clients/${c.id}/supprimer" onsubmit="return confirm('Supprimer ce client ?')"><button class="btn btn-danger" type="submit">Supprimer</button></form></div>`).join('') || '<p>Aucun client.</p>'}`);
});
app.post('/app/clients/ajouter', requireAuth, (req, res) => {
  db.prepare('INSERT INTO clients (user_id, name, email, phone, company, notes) VALUES (?, ?, ?, ?, ?, ?)').run(req.user.id, req.body.name || '', req.body.email || '', req.body.phone || '', req.body.company || '', req.body.notes || '');
  res.redirect('/app/clients');
});
app.post('/app/clients/:id/supprimer', requireAuth, (req, res) => {
  db.prepare('DELETE FROM clients WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.redirect('/app/clients');
});
// Devis & factures
function docPage(req, res, title, kind) {
  const table = kind === 'devis' ? 'quotes' : 'invoices';
  const rows = db.prepare(`SELECT * FROM ${table} WHERE user_id = ? ORDER BY id DESC`).all(req.user.id);
  appPage(req, res, title, `<h1>${title}</h1>
  <form method="POST" action="/app/${kind}/ajouter" class="card"><h3>Nouveau ${kind === 'devis' ? 'devis' : 'facture'}</h3><label>Titre<input name="title" required></label><label>Client (nom)<input name="client_name"></label><label>Lignes (une par ligne : description;quantité;prix)</label><textarea name="items" rows="4" placeholder="Prestation;1;100"></textarea><button class="btn btn-primary" type="submit">Créer</button></form>
  ${rows.map(r => { const items = JSON.parse(r.items || '[]'); return `<div class="card"><h3>${L.esc(r.number)} — ${L.esc(r.title)}</h3><p>Total : ${L.money(r.total)} · Statut : ${L.esc(r.status)}</p><ul>${items.map(i => `<li>${L.esc(i.d)} × ${i.q} = ${L.money(i.q * i.p)}</li>`).join('')}</ul><div class="cta-row"><a class="btn btn-ghost" href="/app/${kind}/${r.id}/telecharger">Télécharger</a><form method="POST" action="/app/${kind}/${r.id}/statut"><select name="status"><option ${r.status === 'brouillon' ? 'selected' : ''}>brouillon</option><option ${r.status === 'envoyé' ? 'selected' : ''}>envoyé</option><option ${r.status === 'accepté' ? 'selected' : ''}>accepté</option><option ${r.status === 'payé' ? 'selected' : ''}>payé</option></select><button class="btn btn-primary" type="submit">Mettre à jour</button></form></div></div>`; }).join('') || '<p>Aucun document.</p>'}`);
}
app.get('/app/devis', requireAuth, (req, res) => docPage(req, res, 'Devis', 'devis'));
app.get('/app/factures', requireAuth, (req, res) => docPage(req, res, 'Factures', 'factures'));
function addDoc(req, res, kind) {
  const items = (req.body.items || '').split('\n').filter(Boolean).map(l => { const [d, q, p] = l.split(';'); return { d: d || '', q: Number(q) || 1, p: Number(p) || 0 }; });
  const total = items.reduce((a, i) => a + i.q * i.p, 0);
  const table = kind === 'devis' ? 'quotes' : 'invoices';
  const num = (kind === 'devis' ? 'DV-' : 'FC-') + Date.now().toString().slice(-6);
  db.prepare(`INSERT INTO ${table} (user_id, number, title, items, total) VALUES (?, ?, ?, ?, ?)`).run(req.user.id, num, req.body.title, JSON.stringify(items), total);
  res.redirect(`/app/${kind}`);
}
app.post('/app/devis/ajouter', requireAuth, (req, res) => addDoc(req, res, 'devis'));
app.post('/app/factures/ajouter', requireAuth, (req, res) => addDoc(req, res, 'factures'));
function docStatus(req, res, kind) {
  const table = kind === 'devis' ? 'quotes' : 'invoices';
  db.prepare(`UPDATE ${table} SET status = ? WHERE id = ? AND user_id = ?`).run(req.body.status, req.params.id, req.user.id);
  res.redirect(`/app/${kind}`);
}
app.post('/app/devis/:id/statut', requireAuth, (req, res) => docStatus(req, res, 'devis'));
app.post('/app/factures/:id/statut', requireAuth, (req, res) => docStatus(req, res, 'factures'));
function docDownload(req, res, kind) {
  const table = kind === 'devis' ? 'quotes' : 'invoices';
  const r = db.prepare(`SELECT * FROM ${table} WHERE id = ? AND user_id = ?`).get(req.params.id, req.user.id);
  if (!r) return res.status(404).send('Introuvable.');
  const items = JSON.parse(r.items || '[]');
  const txt = `${kind === 'devis' ? 'DEVIS' : 'FACTURE'} ${r.number}\n${r.title}\n\n${items.map(i => `- ${i.d} x${i.q} = ${(i.q * i.p).toFixed(2)} EUR`).join('\n')}\n\nTotal : ${r.total.toFixed(2)} EUR\nStatut : ${r.status}\n\nDocument généré par PlateformePro. Vérifiez vos obligations comptables avant émission définitive.`;
  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${r.number}.txt"`);
  res.send(txt);
}
app.get('/app/devis/:id/telecharger', requireAuth, (req, res) => docDownload(req, res, 'devis'));
app.get('/app/factures/:id/telecharger', requireAuth, (req, res) => docDownload(req, res, 'factures'));
// Réservations
app.get('/app/reservations', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM reservations WHERE user_id = ? ORDER BY date DESC').all(req.user.id);
  appPage(req, res, 'Réservations', `<h1>Réservations</h1><form method="POST" action="/app/reservations/ajouter" class="card"><h3>Nouvelle réservation</h3><label>Service<input name="service" required></label><label>Client<input name="client_name"></label><label>Date<input name="date" type="date"></label><label>Heure<input name="time" type="time"></label><button class="btn btn-primary" type="submit">Ajouter</button></form>
  ${rows.map(r => `<div class="card"><h3>${L.esc(r.service)}</h3><p>${L.esc(r.client_name)} · ${L.esc(r.date)} ${L.esc(r.time)} · ${L.esc(r.status)}</p><form method="POST" action="/app/reservations/${r.id}/statut"><select name="status"><option ${r.status === 'en attente' ? 'selected' : ''}>en attente</option><option ${r.status === 'confirmée' ? 'selected' : ''}>confirmée</option><option ${r.status === 'refusée' ? 'selected' : ''}>refusée</option><option ${r.status === 'annulée' ? 'selected' : ''}>annulée</option></select><button class="btn btn-primary" type="submit">Mettre à jour</button></form></div>`).join('') || '<p>Aucune réservation.</p>'}`);
});
app.post('/app/reservations/ajouter', requireAuth, (req, res) => {
  db.prepare('INSERT INTO reservations (user_id, service, client_name, date, time) VALUES (?, ?, ?, ?, ?)').run(req.user.id, req.body.service, req.body.client_name, req.body.date, req.body.time);
  res.redirect('/app/reservations');
});
app.post('/app/reservations/:id/statut', requireAuth, (req, res) => {
  db.prepare('UPDATE reservations SET status = ? WHERE id = ? AND user_id = ?').run(req.body.status, req.params.id, req.user.id);
  res.redirect('/app/reservations');
});
// Boutique
app.get('/app/boutique', requireAuth, (req, res) => {
  const prods = db.prepare('SELECT * FROM products WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  appPage(req, res, 'Boutique', `<h1>Catalogue de produits</h1><p>Gestion interne uniquement : aucune boutique publique ni paiement en ligne.</p>${req.query.err ? msg('Stock insuffisant ou produit introuvable.', false) : ''}<form method="POST" action="/app/boutique/produits/ajouter" class="card"><h3>Ajouter un produit</h3><label>Nom<input name="name" required></label><label>Prix (€)<input name="price" type="number" step="0.01" required></label><label>Stock<input name="stock" type="number" value="0"></label><label>Catégorie<input name="category"></label><label>Description<textarea name="description"></textarea></label><button class="btn btn-primary" type="submit">Ajouter</button></form>
  ${prods.map(p => `<div class="card"><h3>${L.esc(p.name)}</h3><p>${L.money(p.price)} · Stock : ${p.stock} · ${L.esc(p.category)}</p><p>${L.esc(p.description)}</p><div class="cta-row"><form method="POST" action="/app/boutique/produits/${p.id}/commander"><button class="btn btn-primary" type="submit">Enregistrer une commande interne</button></form><form method="POST" action="/app/boutique/produits/${p.id}/supprimer" onsubmit="return confirm('Supprimer ce produit ?')"><button class="btn btn-danger" type="submit">Supprimer</button></form></div></div>`).join('') || '<p>Aucun produit.</p>'}
  <h2>Commandes</h2>${orders.map(o => `<div class="card"><p>Commande #${o.id} · ${L.money(o.total)} · ${L.esc(o.status)} · ${L.esc(o.created_at)}</p></div>`).join('') || '<p>Aucune commande.</p>'}`);
});
app.post('/app/boutique/produits/ajouter', requireAuth, (req, res) => {
  db.prepare('INSERT INTO products (user_id, name, price, stock, category, description) VALUES (?, ?, ?, ?, ?, ?)').run(req.user.id, req.body.name || '', Number(req.body.price) || 0, Number(req.body.stock) || 0, req.body.category || '', req.body.description || '');
  res.redirect('/app/boutique');
});
app.post('/app/boutique/produits/:id/commander', requireAuth, (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!p || p.stock < 1) return res.redirect('/app/boutique?err=stock');
  db.prepare('INSERT INTO orders (user_id, product_id, qty, total, status) VALUES (?, ?, 1, ?, ?)').run(req.user.id, p.id, p.price, 'en attente');
  db.prepare('UPDATE products SET stock = stock - 1 WHERE id = ?').run(p.id);
  res.redirect('/app/boutique');
});
app.post('/app/boutique/produits/:id/supprimer', requireAuth, (req, res) => {
  db.prepare('DELETE FROM products WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.redirect('/app/boutique');
});
// Outils IA (génération locale, 1 crédit par génération)
app.get('/app/outils', requireAuth, (req, res) => {
  appPage(req, res, 'Outils de texte', `<h1>Outils de texte</h1><p class="muted">Mode local (sans fournisseur externe). Solde : <strong>${req.user.credits} crédits</strong> · 1 crédit par génération. Achat de crédits indisponible.</p>
  ${req.query.result ? `<div class="card"><h3>Résultat</h3><pre>${L.esc(req.query.result)}</pre><button class="btn btn-ghost" onclick="navigator.clipboard.writeText(document.querySelector('pre').innerText)">Copier</button></div>` : ''}
  <div class="grid-2">
  <form method="POST" action="/app/outils/generer" class="card"><h3>Description commerciale</h3><label>Produit / service<input name="sujet" required></label><label>Bénéfice principal<input name="benefice"></label><button class="btn btn-primary" type="submit">Générer</button></form>
  <form method="POST" action="/app/outils/generer" class="card"><h3>Idées de contenu</h3><label>Thème<input name="sujet" required></label><label>Nombre d’idées<input name="nombre" type="number" value="5" min="1" max="10"></label><button class="btn btn-primary" type="submit">Générer</button></form>
  <form method="POST" action="/app/outils/generer" class="card"><h3>Assistant SEO</h3><label>Titre à vérifier<input name="sujet" required></label><label>Description à vérifier<textarea name="benefice"></textarea></label><button class="btn btn-primary" type="submit">Analyser</button></form>
  <form method="POST" action="/app/outils/generer" class="card"><h3>Réponse à un client</h3><label>Sujet du message<input name="sujet" required></label><label>Ton<select name="benefice"><option>professionnel</option><option>chaleureux</option><option>concis</option></select></label><button class="btn btn-primary" type="submit">Générer</button></form>
  </div>`);
});
app.post('/app/outils/generer', requireAuth, (req, res) => {
  if (!L.spendCredits(req.user.id, 1, 'Génération outil IA')) return res.redirect('/app/outils?err=credits');
  const s = (req.body.sujet || '').trim(), b = (req.body.benefice || '').trim();
  let out = '';
  if (req.body.nombre) {
    const n = Math.min(10, Number(req.body.nombre) || 5);
    const angles = ['les coulisses', 'les erreurs à éviter', 'le avant/après', 'la question fréquente', 'le témoignage client', 'le conseil d’expert', 'le produit en situation réelle', 'la comparaison', 'le chiffre clé', 'l’appel à l’action'];
    out = Array.from({ length: n }, (_, i) => `${i + 1}. ${s} : ${angles[i % angles.length]}`).join('\n');
  } else if (b && b.length > 20 && s.length < 80) {
    out = `Analyse SEO de « ${s} » :\n- Longueur du titre : ${s.length} caractères (${s.length >= 30 && s.length <= 60 ? 'OK' : 'idéal : 30–60 caractères'})\n- Longueur de la description : ${b.length} caractères (${b.length >= 120 && b.length <= 160 ? 'OK' : 'idéal : 120–160 caractères'})\n- Conseil : incluez votre localisation et un appel à l’action.`;
  } else if (b === 'professionnel' || b === 'chaleureux' || b === 'concis') {
    out = `Bonjour,\nMerci pour votre message concernant « ${s} ». Nous revenons vers vous très rapidement. N’hésitez pas à nous préciser vos besoins afin que nous puissions vous répondre au mieux.\nCordialement, l’équipe ${req.user.company || 'votre entreprise'}.`;
  } else {
    out = `${s} — ${b || 'la solution adaptée à vos besoins'}.\n\nDécouvrez une approche simple et efficace, pensée pour vous faire gagner du temps et obtenir un résultat concret. Contactez-nous pour en savoir plus et recevoir un devis personnalisé.`;
  }
  res.redirect('/app/outils?result=' + encodeURIComponent(out));
});
// Studio graphique (canvas, export PNG réel)
app.get('/app/studio', requireAuth, (req, res) => {
  appPage(req, res, 'Studio graphique', `<h1>Studio graphique</h1><p class="muted">Créez un visuel, exportez-le en PNG. Aucun service externe requis.</p>
  <div class="card"><label>Titre<input id="stTitle" value="Votre titre"></label><label>Sous-titre<input id="stSub" value="Votre accroche"></label><label>Couleur de fond<input id="stBg" type="color" value="#2563eb"></label><label>Couleur du texte<input id="stFg" type="color" value="#ffffff"></label><label>Format<select id="stSize"><option value="1200x628">Bannière 1200×628</option><option value="1080x1080">Carré 1080×1080</option><option value="1080x1350">Portrait 1080×1350</option></select></label>
  <canvas id="stCanvas" width="1200" height="628" style="width:100%;border-radius:8px"></canvas>
  <div class="cta-row"><button class="btn btn-primary" id="stDraw" type="button">Mettre à jour</button><button class="btn btn-ghost" id="stDownload" type="button">Télécharger en PNG</button></div></div>
  <script>
  const c=document.getElementById('stCanvas'),x=c.getContext('2d');
  function draw(){const [w,h]=document.getElementById('stSize').value.split('x').map(Number);c.width=w;c.height=h;x.fillStyle=document.getElementById('stBg').value;x.fillRect(0,0,w,h);x.fillStyle=document.getElementById('stFg').value;x.textAlign='center';x.font='bold '+Math.round(w*0.06)+'px sans-serif';x.fillText(document.getElementById('stTitle').value,w/2,h/2,w*0.9);x.font=Math.round(w*0.03)+'px sans-serif';x.fillText(document.getElementById('stSub').value,w/2,h/2+w*0.06,w*0.9);}
  document.getElementById('stDraw').onclick=draw;draw();
  document.getElementById('stDownload').onclick=()=>{const a=document.createElement('a');a.download='visuel.png';a.href=c.toDataURL('image/png');a.click();};
  </script>`);
});
// Documents
app.get('/app/documents', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM documents WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  appPage(req, res, 'Documents', `<h1>Documents</h1><form method="POST" action="/app/documents/ajouter" class="card"><h3>Nouveau document</h3><label>Nom<input name="name" required></label><label>Contenu<textarea name="content" rows="4"></textarea></label><button class="btn btn-primary" type="submit">Enregistrer</button></form>
  ${rows.map(d => `<div class="card"><h3>${L.esc(d.name)}</h3><p>${L.esc(d.content.slice(0, 120))}</p><a class="btn btn-ghost" href="/app/documents/${d.id}/telecharger">Télécharger</a></div>`).join('') || '<p>Aucun document.</p>'}`);
});
app.post('/app/documents/ajouter', requireAuth, (req, res) => {
  db.prepare('INSERT INTO documents (user_id, name, content) VALUES (?, ?, ?)').run(req.user.id, req.body.name, req.body.content);
  res.redirect('/app/documents');
});
app.get('/app/documents/:id/telecharger', requireAuth, (req, res) => {
  const d = db.prepare('SELECT * FROM documents WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!d) return res.status(404).send('Introuvable.');
  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${encodeURIComponent(d.name)}.txt"`);
  res.send(d.content);
});
// Abonnement / crédits / commandes
app.get('/app/abonnement', requireAuth, (req, res) => {
  const p = getPricing();
  const mine = db.prepare('SELECT * FROM purchases WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  appPage(req, res, 'Abonnement', `<h1>Abonnement & crédits</h1><p>Offre actuelle : <strong>${L.esc(req.user.plan)}</strong> · Crédits : <strong>${req.user.credits}</strong></p>
  <p class="muted">Paiement en ligne : non intégré ; souscriptions et achats indisponibles.</p>
  <div class="grid-3">
  ${[['Starter', p.plan_starter, 'plan'], ['Pro', p.plan_pro, 'plan'], ['Business', p.plan_business, 'plan']].map(x => `<div class="card"><h3>${x[0]}</h3><div class="price">${L.money(x[1])}/mois</div><form method="POST" action="/app/abonnement/souscrire"><input type="hidden" name="plan" value="${x[0].toLowerCase()}"><span class="muted">Souscription indisponible</span></form></div>`).join('')}
  ${[['100 crédits', p.credits_100, 100], ['300 crédits', p.credits_300, 300], ['1 000 crédits', p.credits_1000, 1000]].map(x => `<div class="card"><h3>${x[0]}</h3><div class="price">${L.money(x[1])}</div><form method="POST" action="/app/abonnement/credits"><input type="hidden" name="pack" value="${x[2]}"><input type="hidden" name="price" value="${x[1]}"><span class="muted">Achat indisponible</span></form></div>`).join('')}
  ${[['Maintenance essentielle', p.maint_essentielle], ['Maintenance professionnelle', p.maint_pro], ['Maintenance premium', p.maint_premium]].map(x => `<div class="card"><h3>${x[0]}</h3><div class="price">${L.money(x[1])}/mois</div><form method="POST" action="/app/abonnement/maintenance"><input type="hidden" name="label" value="${x[0]}"><input type="hidden" name="price" value="${x[1]}"><span class="muted">Souscription indisponible</span></form></div>`).join('')}
  </div>
  <h2>Mes achats</h2>${mine.map(m => `<div class="card"><p>${L.esc(m.label)} · ${L.money(m.amount)} · ${L.esc(m.status)} · ${L.esc(m.created_at)}</p></div>`).join('') || '<p>Aucun achat.</p>'}
  <h2>Parrainage</h2><p>Votre lien : <code>${process.env.BASE_URL || ''}/inscription?parrain=${req.user.id}</code> — programme non opérationnel ; aucune récompense automatique.</p>`);
});
app.post(['/app/abonnement/souscrire', '/app/abonnement/credits', '/app/abonnement/maintenance'], requireAuth, (req, res) => res.status(503).send('Offres payantes indisponibles : paiement et prestations non configurés.'));
app.post('/app/abonnement/souscrire', requireAuth, (req, res) => {
  const p = getPricing();
  const price = { starter: p.plan_starter, pro: p.plan_pro, business: p.plan_business }[req.body.plan] || 0;
  db.prepare("INSERT INTO purchases (user_id, kind, label, amount, status) VALUES (?, 'abonnement', ?, ?, 'en attente')").run(req.user.id, 'Abonnement ' + req.body.plan, price);
  res.redirect('/app/abonnement?ok=1');
});
app.post('/app/abonnement/credits', requireAuth, (req, res) => {
  db.prepare("INSERT INTO purchases (user_id, kind, label, amount, status) VALUES (?, 'credits', ?, ?, 'en attente')").run(req.user.id, req.body.pack + ' crédits IA', Number(req.body.price));
  db.prepare("INSERT INTO credit_tx (user_id, amount, reason) VALUES (?, ?, 'crédits en attente de confirmation')").run(req.user.id, 0);
  res.redirect('/app/abonnement?ok=1');
});
app.post('/app/abonnement/maintenance', requireAuth, (req, res) => {
  db.prepare("INSERT INTO purchases (user_id, kind, label, amount, status) VALUES (?, 'maintenance', ?, ?, 'en attente')").run(req.user.id, req.body.label, Number(req.body.price));
  res.redirect('/app/abonnement?ok=1');
});
app.get('/app/commandes', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM purchases WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  appPage(req, res, 'Commandes', `<h1>Commandes</h1>${rows.map(m => `<div class="card"><p>${L.esc(m.label)} · ${L.money(m.amount)} · ${L.esc(m.status)}</p></div>`).join('') || '<p>Aucune commande. <a href="/app/abonnement">Voir les offres</a></p>'}`);
});
// Support
app.get('/app/support', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM support_tickets WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  appPage(req, res, 'Assistance', `<h1>Assistance</h1><form method="POST" action="/app/support/creer" class="card"><h3>Nouvelle demande</h3><label>Catégorie<select name="category"><option>facturation</option><option>abonnement</option><option>création de site</option><option>problème technique</option><option>compte</option><option>partenaires</option><option>autre</option></select></label><label>Sujet<input name="subject" required></label><label>Message<textarea name="message" rows="4" required></textarea></label><button class="btn btn-primary" type="submit">Envoyer</button></form>
  ${rows.map(t => `<div class="card"><h3>${L.esc(t.subject)}</h3><p>${L.esc(t.category)} · ${L.esc(t.status)}</p><p>${L.esc(t.message)}</p>${t.reply ? `<p><strong>Réponse :</strong> ${L.esc(t.reply)}</p>` : ''}</div>`).join('') || '<p>Aucune demande.</p>'}`);
});
app.post('/app/support/creer', requireAuth, (req, res) => {
  db.prepare('INSERT INTO support_tickets (user_id, category, subject, message) VALUES (?, ?, ?, ?)').run(req.user.id, req.body.category, req.body.subject, req.body.message);
  res.redirect('/app/support?ok=1');
});
// Paramètres
app.get('/app/parametres', requireAuth, (req, res) => {
  appPage(req, res, 'Paramètres', `<h1>Paramètres</h1><form method="POST" action="/app/parametres" class="card"><label>Nom<input name="name" value="${L.esc(req.user.name)}"></label><label>Entreprise<input name="company" value="${L.esc(req.user.company)}"></label><button class="btn btn-primary" type="submit">Enregistrer</button></form>
  <form method="POST" action="/app/parametres/supprimer-compte" onsubmit="return confirm('Supprimer définitivement votre compte et vos données ?')" class="card"><h3>Supprimer mon compte</h3><p class="muted">Cette action est irréversible.</p><button class="btn btn-danger" type="submit">Supprimer mon compte</button></form>`);
});
app.post('/app/parametres', requireAuth, (req, res) => {
  db.prepare('UPDATE users SET name = ?, company = ? WHERE id = ?').run(req.body.name, req.body.company, req.user.id);
  res.redirect('/app/parametres?ok=1');
});
app.post('/app/parametres/supprimer-compte', requireAuth, (req, res) => {
  const uid = req.user.id;
  db.prepare('DELETE FROM site_sections WHERE project_id IN (SELECT id FROM projects WHERE user_id = ?)').run(uid);
  for (const t of ['projects', 'clients', 'quotes', 'invoices', 'mgmt_projects', 'reservations', 'products', 'orders', 'purchases', 'documents', 'support_tickets', 'credit_tx', 'referrals']) db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).run(uid);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(uid);
  db.prepare('DELETE FROM users WHERE id = ?').run(uid);
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; Path=/; Max-Age=0');
  res.redirect('/');
});

// ================= ADMINISTRATION =================
app.get('/admin', requireAdmin, (req, res) => {
  const users = db.prepare('SELECT COUNT(*) c FROM users').get().c;
  const paid = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM purchases WHERE status = 'payé'").get().s;
  const pending = db.prepare("SELECT COUNT(*) c FROM purchases WHERE status = 'en attente'").get().c;
  const tickets = db.prepare("SELECT COUNT(*) c FROM support_tickets WHERE status = 'ouvert'").get().c;
  appPage(req, res, 'Administration', `<h1>Administration</h1>
  <div class="grid-4"><div class="card"><div class="price">${users}</div><p>Utilisateurs</p></div><div class="card"><div class="price">${L.money(paid)}</div><p>Revenus encaissés</p></div><div class="card"><div class="price">${pending}</div><p>Commandes en attente</p></div><div class="card"><div class="price">${tickets}</div><p>Tickets ouverts</p></div></div>
  <div class="cta-row"><a class="btn btn-primary" href="/admin/utilisateurs">Utilisateurs</a><a class="btn btn-primary" href="/admin/commandes">Commandes</a><a class="btn btn-primary" href="/admin/tarifs">Tarifs</a><a class="btn btn-primary" href="/admin/finances">Finances</a><a class="btn btn-primary" href="/admin/partenaires">Partenaires</a><a class="btn btn-primary" href="/admin/support">Support</a><a class="btn btn-primary" href="/admin/parametres">Paramètres</a></div>`);
});
app.get('/admin/utilisateurs', requireAdmin, (req, res) => {
  const rows = db.prepare('SELECT * FROM users ORDER BY id DESC').all();
  appPage(req, res, 'Admin — Utilisateurs', `<h1>Utilisateurs</h1>${rows.map(u => `<div class="card"><h3>${L.esc(u.name || u.email)} (${L.esc(u.email)})</h3><p>Rôle : ${L.esc(u.role)} · Offre : ${L.esc(u.plan)} · Crédits : ${u.credits}</p><form method="POST" action="/admin/utilisateurs/${u.id}/role"><select name="role"><option ${u.role === 'user' ? 'selected' : ''}>user</option><option ${u.role === 'admin' ? 'selected' : ''}>admin</option></select><button class="btn btn-primary" type="submit">Mettre à jour le rôle</button></form></div>`).join('')}`);
});
app.post('/admin/utilisateurs/:id/role', requireAdmin, (req, res) => {
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(req.body.role, req.params.id);
  res.redirect('/admin/utilisateurs');
});
app.get('/admin/commandes', requireAdmin, (req, res) => {
  const rows = db.prepare('SELECT p.*, u.email FROM purchases p JOIN users u ON u.id = p.user_id ORDER BY p.id DESC').all();
  appPage(req, res, 'Admin — Commandes', `<h1>Commandes & abonnements</h1>${rows.map(m => `<div class="card"><p>${L.esc(m.email)} · ${L.esc(m.label)} · ${L.money(m.amount)} · ${L.esc(m.status)}</p><form method="POST" action="/admin/commandes/${m.id}/confirmer"><button class="btn btn-primary" type="submit">Confirmer le paiement</button></form></div>`).join('') || '<p>Aucune commande.</p>'}`);
});
app.post('/admin/commandes/:id/confirmer', requireAdmin, (req, res) => {
  const m = db.prepare('SELECT * FROM purchases WHERE id = ?').get(req.params.id);
  if (!m || m.status !== 'en attente') return res.redirect('/admin/commandes');
  db.prepare("UPDATE purchases SET status = 'payé' WHERE id = ?").run(m.id);
  if (m.kind === 'abonnement') {
    const plan = m.label.replace('Abonnement ', '');
    db.prepare('UPDATE users SET plan = ? WHERE id = ?').run(plan, m.user_id);
  }
  if (m.kind === 'credits') {
    const n = Number((m.label.match(/\d+/) || [0])[0]);
    L.addCredits(m.user_id, n, 'Achat de crédits confirmé');
  }
  res.redirect('/admin/commandes');
});
app.get('/admin/tarifs', requireAdmin, (req, res) => {
  const p = getPricing();
  appPage(req, res, 'Admin — Tarifs', `<h1>Tarifs administrables</h1><form method="POST" action="/admin/tarifs" class="card">${Object.entries(p).map(([k, v]) => `<label>${L.esc(k)}<input name="${L.esc(k)}" value="${L.esc(v)}"></label>`).join('')}<button class="btn btn-primary" type="submit">Enregistrer les tarifs</button></form>`);
});
app.post('/admin/tarifs', requireAdmin, (req, res) => {
  const keys = Object.keys(getPricing());
  for (const k of keys) { const v = req.body[k]; if (v === undefined || v === '' || !Number.isFinite(Number(v)) || Number(v) < 0) return res.status(400).send('Tarifs invalides : saisissez des nombres positifs.'); }
  for (const k of keys) setPricing(k, req.body[k]);
  res.redirect('/admin/tarifs?ok=1');
});
app.get('/admin/finances', requireAdmin, (req, res) => {
  const byKind = db.prepare("SELECT kind, COALESCE(SUM(amount),0) s FROM purchases WHERE status = 'payé' GROUP BY kind").all();
  const encaisse = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM purchases WHERE status = 'payé'").get().s;
  const facture = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM purchases WHERE status = 'en attente'").get().s;
  const depenses = db.prepare('SELECT COALESCE(SUM(amount),0) s FROM expenses').get().s;
  const expRows = db.prepare('SELECT * FROM expenses ORDER BY id DESC').all();

  appPage(req, res, 'Admin — Finances', `<h1>Tableau de bord financier</h1>
  <div class="grid-4"><div class="card"><div class="price">${L.money(facture)}</div><p>Demandes en attente (non facturées)</p></div><div class="card"><div class="price">${L.money(encaisse)}</div><p>Revenus encaissés</p></div><div class="card"><div class="price">${L.money(depenses)}</div><p>Dépenses</p></div><div class="card"><div class="price">${L.money(encaisse - depenses)}</div><p>Solde indicatif (encaissé − dépenses, hors impôts)</p></div></div>
  <h2>Revenus encaissés par catégorie</h2>${byKind.map(r => `<p>${L.esc(r.kind)} : ${L.money(r.s)}</p>`).join('') || '<p>Aucun revenu encaissé.</p>'}
  <p class="muted">Les commissions ne sont pas suivies en montant : aucun revenu partenaire n’est comptabilisé.</p>
  <h2>Ajouter une dépense</h2><form method="POST" action="/admin/finances/depense" class="card"><label>Libellé<input name="label" required></label><label>Montant (€)<input name="amount" type="number" step="0.01" required></label><label>Catégorie<select name="category"><option>hébergement</option><option>api</option><option>fournisseur</option><option>paiement</option><option>logiciel</option><option>publicité</option><option>remboursement</option><option>autre</option></select></label><button class="btn btn-primary" type="submit">Ajouter</button></form>
  ${expRows.map(e => `<p>${L.esc(e.label)} · ${L.money(e.amount)} · ${L.esc(e.category)} · ${L.esc(e.created_at)}</p>`).join('')}
  <h2>Simulateur de revenus (illustratif)</h2><div class="card"><label>Sites vendus<input id="sim_sites" type="number" value="5"></label><label>Abonnés Starter<input id="sim_starter" type="number" value="50"></label><label>Abonnés Pro<input id="sim_pro" type="number" value="30"></label><label>Abonnés Business<input id="sim_business" type="number" value="10"></label><label>Packs crédits<input id="sim_packs" type="number" value="50"></label><label>Ventes partenaires<input id="sim_part" type="number" value="20"></label><button class="btn btn-primary" id="simBtn" type="button">Calculer</button><p id="simOut"></p><p class="muted">Chiffre purement illustratif, ni prévision ni bénéfice.</p></div>
  <script>document.getElementById('simBtn').onclick=()=>{const p=${JSON.stringify(getPricing())};const v=id=>Number(document.getElementById(id).value)||0;const total=v('sim_sites')*p.site_pro+v('sim_starter')*p.plan_starter+v('sim_pro')*p.plan_pro+v('sim_business')*p.plan_business+v('sim_packs')*p.credits_300+v('sim_part')*20*(p.commission_marketplace/100);document.getElementById('simOut').textContent='Revenus bruts illustratifs : '+total.toFixed(2)+' €';};</script>`);
});
app.post('/admin/finances/depense', requireAdmin, (req, res) => {
  db.prepare('INSERT INTO expenses (label, amount, category) VALUES (?, ?, ?)').run(req.body.label, Number(req.body.amount), req.body.category);
  res.redirect('/admin/finances');
});
app.get('/admin/partenaires', requireAdmin, (req, res) => {
  const rows = db.prepare('SELECT * FROM partners ORDER BY id DESC').all();
  appPage(req, res, 'Admin — Partenaires', `<h1>Partenaires</h1><form method="POST" action="/admin/partenaires/ajouter" class="card"><h3>Ajouter un partenaire</h3><label>Nom<input name="name" required></label><label>Catégorie<input name="category"></label><label>Description<textarea name="description"></textarea></label><label>Prix affiché<input name="price"></label><label>URL<input name="url" placeholder="https://…"></label><label>Taux de commission (%)<input name="commission_rate" type="number" step="0.1" value="0"></label><label>Statut commission<select name="commission_status"><option>non confirmé</option><option>confirmé</option></select></label><button class="btn btn-primary" type="submit">Ajouter</button></form>
  ${rows.map(r => `<div class="card"><h3>${L.esc(r.name)}</h3><p>${L.esc(r.description)} · ${L.esc(r.price)} · Commission : ${L.esc(r.commission_rate)} % (${L.esc(r.commission_status)})</p><form method="POST" action="/admin/partenaires/${r.id}/supprimer" onsubmit="return confirm('Supprimer ?')"><button class="btn btn-danger" type="submit">Supprimer</button></form></div>`).join('') || '<p>Aucun partenaire.</p>'}`);
});
app.post('/admin/partenaires/ajouter', requireAdmin, (req, res) => {
  db.prepare('INSERT INTO partners (name, category, description, price, url, commission_rate, commission_status) VALUES (?, ?, ?, ?, ?, ?, ?)').run(req.body.name, req.body.category, req.body.description, req.body.price, req.body.url || '#', Number(req.body.commission_rate), req.body.commission_status);
  res.redirect('/admin/partenaires');
});
app.post('/admin/partenaires/:id/supprimer', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM partners WHERE id = ?').run(req.params.id);
  res.redirect('/admin/partenaires');
});
app.get('/admin/support', requireAdmin, (req, res) => {
  const rows = db.prepare('SELECT t.*, u.email FROM support_tickets t LEFT JOIN users u ON u.id = t.user_id ORDER BY t.id DESC').all();
  appPage(req, res, 'Admin — Support', `<h1>Demandes de support</h1>${rows.map(t => `<div class="card"><h3>${L.esc(t.subject)}</h3><p>${L.esc(t.email || 'visiteur')} · ${L.esc(t.category)} · ${L.esc(t.status)}</p><p>${L.esc(t.message)}</p><form method="POST" action="/admin/support/${t.id}/repondre"><label>Réponse<textarea name="reply">${L.esc(t.reply || '')}</textarea></label><button class="btn btn-primary" type="submit">Répondre & clôturer</button></form></div>`).join('') || '<p>Aucune demande.</p>'}`);
});
app.post('/admin/support/:id/repondre', requireAdmin, (req, res) => {
  db.prepare("UPDATE support_tickets SET reply = ?, status = 'résolu' WHERE id = ?").run(req.body.reply, req.params.id);
  res.redirect('/admin/support');
});
app.get('/admin/parametres', requireAdmin, (req, res) => {
  appPage(req, res, 'Admin — Paramètres', `<h1>Intégrations</h1><p>Le paiement, la messagerie, les fournisseurs d’IA et la publication ne sont pas intégrés. Aucun secret ne doit être saisi dans l’interface.</p><a href="/admin/tarifs">Modifier les tarifs indicatifs</a>`);
});

app.use((req, res) => res.status(404).send('Page introuvable. <a href="/">Retour à l’accueil</a>'));
app.listen(PORT, '0.0.0.0', () => console.log(`PlateformePro en écoute sur le port ${PORT}`));
