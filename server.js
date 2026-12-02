// Plateforme SaaS tout-en-un — serveur Express + SQLite
// Démo Render uniquement : l’hébergeur fournit l’origine publique après création du service.
if (!process.env.BASE_URL && process.env.RENDER === 'true' && process.env.DEMO_EPHEMERAL === 'true') process.env.BASE_URL = process.env.RENDER_EXTERNAL_URL;
// Une production hors démo doit choisir explicitement un emplacement de base ; sa persistance doit être vérifiée auprès de l'hébergeur.
if (process.env.NODE_ENV === 'production' && process.env.DEMO_EPHEMERAL !== 'true' && (!process.env.DB_PATH || !require('node:path').isAbsolute(process.env.DB_PATH))) throw new Error('Production : DB_PATH absolu sur un stockage persistant requis.');
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { db, getPricing, setPricing, getSetting, setSetting } = require('./db');
const L = require('./lib');
const V = require('./views');
const E = require('./editor');
const B = require('./booking');
const Mail = require('./mail');
const Payments = require('./payments');
const Passport = require('./project-passport');
const Quote = require('./quotes');
const QuotePages = require('./quote-pages');
const QuoteSharing = require('./quote-sharing');
const QuoteList = require('./quote-list');
const QuoteProfile = require('./quote-profile');
const Invoice = require('./invoices');
const InvoicePages = require('./invoice-pages');
const ReservationList = require('./reservation-list');
const W = require('./workspace-list');
const I18n = require('./i18n');

const app = express();
const PORT = process.env.PORT || 3000;
if (process.env.NODE_ENV === 'production') {
  let base;
  try { base = new URL(process.env.BASE_URL); } catch { throw new Error('Production : BASE_URL HTTPS valide requise.'); }
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32 || base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' || base.search || base.hash) throw new Error('Production : SESSION_SECRET (32 caractères minimum) et BASE_URL HTTPS sans chemin requis.');
}
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// --- Sécurité de base ---
app.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
// Webhook Stripe de TEST : signature vérifiée sur le corps brut, jamais un formulaire navigateur.
app.post('/webhooks/stripe-test', express.raw({type:'application/json',limit:'256kb'}), (req,res) => {
  if (!Buffer.isBuffer(req.body)) return res.status(415).send('JSON requis.');
  try { const result = Payments.webhook(req.body,req.get('stripe-signature')); res.status(result.status).send(result.message); }
  catch { console.error('Erreur lors du traitement du webhook Stripe test.'); res.status(500).send('Erreur de traitement.'); }
});
// Les formulaires POST doivent provenir de la même origine que le serveur.
app.use((req, res, next) => {
  if (req.method !== 'POST') return next();
  if (!req.is('application/x-www-form-urlencoded')) return res.status(415).send('Format de formulaire non pris en charge.');
  try {
    const origin = new URL(req.get('Origin') || '');
    if (origin.host !== req.get('Host') || !['http:', 'https:'].includes(origin.protocol) || req.get('Sec-Fetch-Site') === 'cross-site' || (process.env.NODE_ENV === 'production' && origin.origin !== new URL(process.env.BASE_URL).origin)) throw new Error();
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
function currentUser(req) {
  const user = req.demoGuest || L.getUserFromCookie(L.parseCookies(req).sid);
  // Une session invitée ne doit jamais fonctionner hors de la démo.
  return user?.is_guest && process.env.DEMO_EPHEMERAL !== 'true' ? null : user;
}
// La connexion invitée automatique est strictement limitée au mode démo éphémère.
app.use((req, res, next) => {
  const isDemo = process.env.DEMO_EPHEMERAL === 'true';
  const eligible = req.method === 'GET' && (req.path === '/' || req.path === '/configurateur' || req.path === '/connexion' || req.path === '/inscription' || req.path === '/app' || req.path.startsWith('/app/'));
  if (!isDemo || !eligible) return next();
  const existing = currentUser(req);
  if (existing) {
    if (req.path === '/connexion' || req.path === '/inscription') return res.redirect('/app');
    return next();
  }
  return rateLimit(req, res, () => {
    const email = `invite-${crypto.randomBytes(16).toString('hex')}@example.invalid`;
    // Secret inconnu, haché : un invité ne peut pas se reconnecter avec un mot de passe inventé.
    const hash = L.hashPassword(crypto.randomBytes(32).toString('hex'));
    let cookie, user;
    db.exec('BEGIN IMMEDIATE');
    try {
      const info = db.prepare("INSERT INTO users (email,password_hash,name,role,plan,is_guest) VALUES (?,?, 'Invité de démonstration','user','gratuit',1)").run(email,hash);
      db.prepare("INSERT INTO credit_tx (user_id,amount,reason) VALUES (?,20,'Crédits de bienvenue')").run(info.lastInsertRowid);
      cookie = L.createSession(info.lastInsertRowid);
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
      db.exec('COMMIT');
    } catch (err) { db.exec('ROLLBACK'); throw err; }
    req.demoGuest = user;
    res.setHeader('Set-Cookie', `sid=${encodeURIComponent(cookie)}; HttpOnly; Path=/; SameSite=Lax; ${process.env.BASE_URL?.startsWith('https://') ? 'Secure; ' : ''}`);
    if (req.path === '/connexion' || req.path === '/inscription') return res.redirect('/app');
    next();
  });
});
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
  const prefs = I18n.getPrefs(req);
  if (req.query && (req.query.lang === 'fr' || req.query.lang === 'en')) {
    res.append('Set-Cookie', `lang=${req.query.lang}; Path=/; SameSite=Lax; ${process.env.BASE_URL?.startsWith('https://') ? 'Secure; ' : ''}Max-Age=31536000`);
  }
  const pricing = getPricing();
  const html = V.layout({ title, body, user: currentUser(req), pricing, prefs, ...opts });
  res.send(I18n.localizeHtml(html, prefs.lang));
}
function appPage(req, res, title, body, opts = {}) {
  const u = req.user;
  const links = [['/app', 'Vue d’ensemble'], ['/app/projets', 'Mes projets de site'], ['/app/gestion-projets', 'Projets & tâches'], ['/app/clients', 'Clients'], ['/app/devis', 'Devis'], ['/app/factures', 'Factures'], ['/app/reservations', 'Réservations'], ['/app/boutique', 'Boutique'], ['/app/outils', 'Outils de texte'], ['/app/studio', 'Studio graphique'], ['/app/documents', 'Documents'], ['/app/abonnement', 'Abonnement'], ['/app/commandes', 'Commandes'], ['/app/support', 'Assistance'], ['/app/parametres', 'Paramètres']];
  const adminLink = u.role === 'admin' ? '<a href="/admin">⚙ Administration</a>' : '';
  const breadcrumb = req.path !== '/app' ? `<nav class="app-breadcrumb" aria-label="Fil d’Ariane"><span>Vous êtes ici : <strong>${L.esc(title)}</strong></span><a class="btn btn-ghost" href="/app">← Retour au tableau de bord</a></nav>` : '';
  const body2 = `<div class="app-shell"><aside class="app-side"><strong>Mon espace</strong><p class="muted">${L.esc(u.name || u.email)} · ${L.esc(u.plan)}</p><p class="muted">Crédits de texte : <strong>${u.credits}</strong></p><details class="app-menu" id="appMenu" open><summary>Navigation de l’espace</summary><div class="app-menu-links">${links.map(l => `<a ${req.path === l[0] ? 'aria-current="page"' : ''} href="${l[0]}">${l[1]}</a>`).join('')}${adminLink}${u.is_guest ? '<p class="muted">Espace invité temporaire</p>' : '<form method="POST" action="/deconnexion"><button class="nav-link" type="submit">Déconnexion</button></form>'}</div></details></aside><div class="app-main"><div class="app-motion-header"><div><span class="section-index">VOTRE ESPACE DE TRAVAIL</span><span class="app-motion-line" aria-hidden="true"></span></div>${V.appMotion(req.path)}</div>${breadcrumb}${body}</div></div>`;
  page(req, res, title, body2, opts);
}
function audit(userId, action) { db.prepare('INSERT INTO audit_events (user_id,action) VALUES (?,?)').run(userId,action); }
const msg = (t, ok = true) => `<div class="${ok ? 'alert ok' : 'alert err'}">${L.esc(t)}</div>`;

// Préférences d'affichage et de langue sans JS obligatoire (redirection interne uniquement).
app.get('/preferences', (req, res) => {
  const secure = process.env.BASE_URL?.startsWith('https://') ? 'Secure; ' : '';
  if (req.query.lang === 'fr' || req.query.lang === 'en') res.append('Set-Cookie', `lang=${req.query.lang}; Path=/; SameSite=Lax; ${secure}Max-Age=31536000`);
  if (req.query.theme === 'light' || req.query.theme === 'dark') res.append('Set-Cookie', `theme=${req.query.theme}; Path=/; SameSite=Lax; ${secure}Max-Age=31536000`);
  if (req.query.read === 'normal' || req.query.read === 'large') res.append('Set-Cookie', `read=${req.query.read}; Path=/; SameSite=Lax; ${secure}Max-Age=31536000`);
  if (req.query.motion === 'on' || req.query.motion === 'off') res.append('Set-Cookie', `motion=${req.query.motion}; Path=/; SameSite=Lax; ${secure}Max-Age=31536000`);
  let back = '/';
  try {
    const ref = req.get('Referer');
    if (ref) {
      const u = new URL(ref);
      if (u.host === req.get('Host') && u.pathname.startsWith('/') && !u.pathname.startsWith('//')) back = u.pathname + u.search;
    }
  } catch {}
  res.redirect(back);
});

// ================= PAGES PUBLIQUES =================
app.get('/', (req, res) => page(req, res, 'Accueil', V.homePage(getPricing()), { active: 'accueil' }));
app.get('/fonctionnalites', (req, res) => page(req, res, 'Fonctionnalités', V.featuresPage()));
app.get('/choisir', (req, res) => {
  const raw = req.query.budget;
  if (raw !== undefined && (typeof raw !== 'string' || !/^(?:0|[1-9]\d{0,6})(?:[.,]\d{1,2})?$/.test(raw))) return res.status(400).send('Budget invalide : saisissez un montant positif en euros.');
  const budget = raw === undefined ? null : Number(raw.replace(',', '.'));
  const pricing = getPricing();
  const choices = [
    {name:'Site vitrine ou landing page', type:'Site vitrine', detail:'Calcul de base sur une page'},
    {name:'Site professionnel, portfolio ou réservation', type:'Site professionnel', detail:'Calcul de base sur cinq pages'},
    {name:'Site sur mesure', type:'Site sur mesure', detail:'Calcul de base sur dix pages'},
    {name:'Site e-commerce', type:'Site e-commerce', detail:'Calcul de base sur cinq pages'}
  ].map(c => ({...c, price:Passport.estimate({site_type:c.type}, pricing).total})).sort((a,b)=>a.price-b.price);
  const visible = budget === null ? choices : choices.filter(c=>c.price<=budget);
  page(req, res, 'Choisir selon mon budget', `<section class="wrap narrow"><a href="/tarifs">← Tous les tarifs</a><h1>Choisir selon mon budget</h1><p class="lead">Comparez les estimations de base et commencez avec les outils gratuits.</p>
  <form method="GET" action="/choisir" class="card"><label>Budget indicatif pour le site, en euros<input name="budget" type="number" min="0" max="9999999" step="0.01" value="${L.esc(raw || '')}" required></label><button class="btn btn-primary">Comparer les bases</button> <a class="btn" href="/choisir">Tout voir</a></form>
  <p>Comparaison des <strong>prix de base uniquement</strong>. Les pages supplémentaires et les options tarifées s’ajoutent. TVA, rédaction, domaine, hébergement et frais de tiers sont à confirmer : le montant final peut dépasser votre budget. Ce n’est ni un devis ni une offre achetable.</p>
  ${budget !== null ? `<p>Budget saisi : <strong>${L.money(budget)}</strong></p>` : ''}<div class="grid-2">${visible.map(c=>`<article class="card"><h2>${L.esc(c.name)}</h2><p>${L.esc(c.detail)}</p><p class="price">${L.money(c.price)}</p><p class="muted">Estimation de base, hors options et frais à confirmer.</p></article>`).join('') || '<p>Aucune base ne correspond à ce budget. Les outils gratuits ci-dessous restent accessibles ; vous pouvez aussi demander une étude de votre besoin.</p>'}</div>
  <div class="cta-row"><a class="btn btn-primary" href="/configurateur">Configurer mon projet</a><a class="btn" href="/tarifs">Voir tous les tarifs indicatifs</a></div><h2>Débuter gratuitement</h2><p>Avec un compte gratuit : suivi de clients et projets, brouillons de devis, demandes de réservation, catalogue interne et configurateur. Les outils de texte comprennent 20 crédits initiaux. Fonctions et limites à vérifier sur les pages correspondantes ; aucun paiement ni publication de site n’est disponible.</p><a class="btn" href="/inscription">Créer un compte gratuit</a></section>`);
});
app.get('/tarifs', (req, res) => {
  const p = getPricing();
  const card = (name, price, desc, highlights, detail, href) => `<article class="offer-card"><div class="offer-top"><span class="offer-dot">${V.brandStar()}</span><span>ESTIMATION INDICATIVE</span></div><h3>${L.esc(name)}</h3><p class="offer-desc">${L.esc(desc)}</p><div class="offer-price">${L.esc(price)}</div><ul>${highlights.map(x=>`<li>${L.esc(x)}</li>`).join('')}</ul><details class="offer-detail"><summary>Découvrir les détails <span>↗</span></summary><p>${L.esc(detail)}</p><a class="text-link" href="${href}">En savoir plus ↗</a></details></article>`;
  const section = (id, number, title, intro, cards) => `<section class="pricing-section" id="${id}"><div class="pricing-section-heading"><div><span class="section-index">${number} / TARIFS</span><h2>${title}</h2></div><p>${intro}</p></div><div class="offer-grid">${cards.join('')}</div></section>`;
  const sites = [
    card('Essentiel',L.money(p.site_essentiel),'Pour une présence simple.',['Base de 1 page','Estimation personnalisable'],'Pages et options tarifées ajoutées à la base. TVA, domaine, hébergement et périmètre à confirmer.','/configurateur'),
    card('Professionnel',L.money(p.site_pro),'Pour présenter votre activité.',['Base de 5 pages','Estimation personnalisable'],'Portfolio et site de réservation utilisent aussi cette base. Les options sont ajoutées ; leur inclusion est à confirmer.','/configurateur'),
    card('Premium',L.money(p.site_premium),'Pour un projet sur mesure.',['Base indicative de 10 pages','Périmètre à définir'],'Le montant affiché est une base indicative, pas un devis final pour un projet sur mesure.','/configurateur'),
    card('E-commerce',L.money(p.site_ecommerce),'Pour préparer une boutique.',['Base de 5 pages','Fonctionnalités à définir'],'Boutique et paiement en ligne sont des options tarifées ajoutées à la base. Publication et paiement réels non intégrés.','/configurateur')];
  const plans = [
    card('Gratuit','0 €','Pour découvrir l’espace.',['Configurateur de site','20 crédits de texte initiaux'],'Fonctions en cours de développement. Aucune carte bancaire demandée.','/inscription'),
    ...[['Starter',p.plan_starter],['Pro',p.plan_pro],['Business',p.plan_business]].map(([name,price])=>card(name,L.money(price)+' / mois','Une offre envisagée.',['Prix indicatif','Souscription indisponible'],'Les quotas et conditions restent à définir. Aucun abonnement payant ne peut être souscrit actuellement.','/app/abonnement')),
    card('Entreprise','Sur devis','Pour les besoins spécifiques.',['Périmètre à définir','Souscription indisponible'],'Offre non disponible actuellement ; les conditions restent à définir.','/contact')];
  const maint = [['Essentielle',p.maint_essentielle],['Professionnelle',p.maint_pro],['Premium',p.maint_premium]].map(([name,v])=>card(name,L.money(v)+' / mois','Une maintenance envisagée.',['Prix indicatif','Service indisponible'],'Le périmètre, les délais et les conditions restent à définir. Aucun achat possible actuellement.','/contact'));
  const credits = [['100 crédits',p.credits_100],['300 crédits',p.credits_300],['1 000 crédits',p.credits_1000]].map(([name,v])=>card(name,L.money(v),'Pour les modèles de texte.',['Prix indicatif','Achat indisponible'],'Crédits pour des modèles déterministes locaux, sans IA externe. Les packs ne sont pas achetables.','/outils'));
  const other = [['Page supplémentaire',p.page_supplementaire,'Au-delà des pages incluses dans la base.'],['Rédaction d’une page',p.redaction_page,'Prestation à confirmer.'],['Refonte graphique',p.refonte,'Prestation à confirmer.'],['Boutique',p.option_boutique,'Supplément au prix de base.'],['Paiement en ligne',p.option_paiement,'Supplément au prix de base.'],['Réservation',p.option_reservation,'Supplément au prix de base.'],['Espace client',p.option_espace_client,'Supplément au prix de base.'],['Multilingue',p.option_multilingue,'Supplément au prix de base.'],['Chat',p.option_chat,'Supplément au prix de base.']].map(([name,v,desc])=>card(name,L.money(v),desc,['Montant indicatif','Périmètre à confirmer'],'Les options tarifées du configurateur s’ajoutent à la base ; rédaction et refonte ne sont pas calculées automatiquement.','/configurateur'));
  page(req,res,'Tarifs',`<div class="pricing-page wrap"><div class="pricing-hero"><div class="pricing-hero-content"><span class="section-index">UNE VISION CLAIRE / TARIFS</span><h1>À chaque idée,<br><em>son point de départ.</em></h1><p>Des repères pour imaginer votre projet. Chaque estimation reste à confirmer.</p><div class="cta-row"><a class="btn btn-primary" href="/configurateur">Créer mon projet ↗</a><a class="btn btn-outline" href="/choisir">Comparer selon mon budget →</a></div></div>${V.moneyMotion()}</div>
  <div class="pricing-notice"><span>${V.brandStar()}</span><p>Les prix sont indicatifs et administrables, pas des offres achetables. Abonnements, maintenance et achat de crédits sont indisponibles ; une demande de site n’engage aucun paiement.</p></div>
  <nav class="pricing-nav" aria-label="Catégories de tarifs"><a href="#sites">Création de sites</a><a href="#abonnements">Abonnements</a><a href="#maintenance">Maintenance</a><a href="#credits">Crédits de texte</a><a href="#services">Services complémentaires</a></nav>
  ${section('sites','01','Création de sites','Une base qui évolue avec vos choix.',sites)}<p class="pricing-footnote">Pages et options tarifées s’ajoutent au prix de base. TVA, frais de domaine et d’hébergement externes à confirmer.</p>
  ${section('abonnements','02','Abonnements','Des offres envisagées, sans souscription actuellement.',plans)}
  ${section('maintenance','03','Maintenance','Prestations mensuelles envisagées, non disponibles.',maint)}
  ${section('credits','04','Crédits de texte','Modèles de texte locaux, sans intelligence artificielle externe ; achat indisponible.',credits)}
  ${section('services','05','Options de site & services complémentaires','Des repères pour composer votre projet.',other)}
  <div class="pricing-ending"><h2>Une idée en tête ?</h2><p>Commençons par la définir ensemble.</p><a class="btn btn-primary" href="/configurateur">Créer mon projet ↗</a></div></div>`);
});
const CHOICE_ICON_MAP = {
  'Restaurant': 'food', 'Artisan': 'tool', 'Coiffeur': 'scissors', 'Garage': 'gear',
  'Entreprise de services': 'briefcase', 'Boutique': 'bag', 'Immobilier': 'home',
  'Santé et bien-être': 'heart', 'Association': 'users', 'Consultant': 'target',
  'Photographe': 'camera', 'Autre': 'globe',
  'Présenter mon entreprise': 'building', 'Obtenir des demandes de devis': 'document',
  'Vendre des produits': 'bag', 'Prendre des réservations': 'calendar',
  'Présenter mes réalisations': 'camera', 'Développer ma visibilité': 'search',
  'Créer une plateforme particulière': 'nodes',
  'Site vitrine': 'browser', 'Site professionnel': 'building', 'Site e-commerce': 'bag',
  'Portfolio': 'camera', 'Site de réservation': 'calendar', 'Landing page': 'target', 'Site sur mesure': 'nodes',
  'Accueil': 'home', 'À propos': 'users', 'Services': 'briefcase', 'Produits': 'bag',
  'Tarifs': 'credit', 'Galerie': 'camera', 'Réalisations': 'target', 'Avis': 'heart',
  'Contact': 'message', 'FAQ': 'search', 'Blog': 'pencil', 'Réservation': 'calendar', 'Mentions légales': 'document',
  'Formulaire de contact': 'message', 'Paiement en ligne': 'credit',
  'Espace client': 'users', 'Newsletter': 'send', 'Carte géographique': 'globe',
  'Avis clients': 'heart', 'Multilingue': 'globe', 'Chat': 'message', 'Demande de devis': 'document'
};
const choiceIcon = x => `<span class="choice-icon" aria-hidden="true">${V.motionIcon(CHOICE_ICON_MAP[x] || 'layers')}</span>`;
app.get('/solutions', (req, res) => page(req, res, 'Solutions', `<section class="wrap"><h1>Solutions par secteur</h1><p class="lead">Choisissez votre domaine d’activité en un clic pour configurer un site adapté.</p><div class="grid-3">${L.SECTORS.map(s => `<div class="card sector-card"><div class="sector-card-head">${choiceIcon(s)}<h3>${s}</h3></div><p>Création de site internet pour ${s.toLowerCase()} : pages essentielles, formulaire de contact et structure SEO.</p><div class="cta-row"><a class="btn btn-primary" href="/configurateur?secteur=${encodeURIComponent(s)}">Choisir ce secteur →</a><a class="btn btn-ghost" href="/solutions/${encodeURIComponent(s)}">Voir le guide</a></div></div>`).join('')}</div></section>`));
app.get('/solutions/:secteur', (req, res) => {
  const s = req.params.secteur;
  if (!L.SECTORS.includes(s)) return res.status(404).send('Secteur inconnu.');
  page(req, res, 'Création de site pour ' + s, V.sectorPage(s, getPricing()));
});
app.get('/outils', (req, res) => page(req, res, 'Outils de texte', `<section class="wrap"><h1>Outils de texte</h1><p class="lead">Nos assistants fonctionnent en <strong>mode local</strong> (sans modèle IA externe) : ils génèrent des textes structurés à partir de vos informations. Aucun coût d’API surprise, chaque génération consomme 1 crédit.</p><div class="grid-3">
<div class="card"><h3>Assistant rédactionnel</h3><p>Descriptions commerciales et présentations.</p><a class="btn btn-primary" href="/app/outils">Utiliser</a></div>
<div class="card"><h3>Assistant SEO</h3><p>Vérification de vos titres et descriptions.</p><a class="btn btn-primary" href="/app/outils">Utiliser</a></div>
<div class="card"><h3>Générateur d’idées</h3><p>Idées de contenu pour vos réseaux sociaux.</p><a class="btn btn-primary" href="/app/outils">Utiliser</a></div></div>
<p class="note">Ces outils utilisent des modèles de texte simples, pas une intelligence artificielle. Aucun fournisseur IA n’est intégré.</p></section>`));
function safePartnerUrl(value) { try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : null; } catch { return null; } }
app.get('/partenaires', (req, res) => {
  const rows = db.prepare('SELECT * FROM partners ORDER BY id DESC').all();
  page(req, res, 'Partenaires', `<section class="wrap"><h1>Partenaires & marketplace</h1><p class="lead">Services de partenaires sélectionnés. Les liens marqués « lien affilié » peuvent générer une commission pour la plateforme, uniquement lorsque le programme le prévoit.</p>
  ${rows.length ? `<div class="grid-3">${rows.map(r => `<div class="card"><h3>${L.esc(r.name)}</h3><p>${L.esc(r.description)}</p><p><strong>${L.esc(r.price)}</strong> · ${L.esc(r.category)}</p><p class="muted">Commission : ${r.commission_status === 'confirmé' ? L.esc(r.commission_rate) + ' % (confirmée)' : 'non confirmée — aucun montant comptabilisé'}</p>${safePartnerUrl(r.url) ? `<a class="btn btn-ghost" href="${L.esc(safePartnerUrl(r.url))}" target="_blank" rel="sponsored noopener">Visiter le fournisseur ${r.commission_status === 'confirmé' ? '(lien affilié)' : ''}</a>` : '<span class="muted">Lien fournisseur indisponible.</span>'}</div>`).join('')}</div>` : '<p>Aucun partenaire publié pour le moment. Les offres partenaires apparaîtront ici dès leur validation.</p>'}</section>`);
});
app.get('/faq', (req, res) => page(req, res, 'FAQ', `<section class="wrap narrow"><h1>Questions fréquentes</h1>
<details><summary>Comment créer mon site ?</summary><p>Utilisez le configurateur en 12 étapes, puis envoyez votre demande de devis depuis votre espace.</p></details>
<details><summary>Comment payer ?</summary><p>Le paiement en ligne et les abonnements ne sont pas intégrés.</p></details>
<details><summary>Comment annuler ?</summary><p>La gestion des abonnements n’est pas encore disponible.</p></details>
<details><summary>Mes données sont-elles en sécurité ?</summary><p>Mots de passe hachés, sessions signées, accès administrateur séparé. Voir la politique de confidentialité.</p></details></section>`));
app.get('/contact', (req, res) => page(req, res, 'Contact', `<section class="wrap narrow"><h1>Contact</h1>${req.query.ok ? msg('Message enregistré. Aucune notification email automatique n’est envoyée.') : ''}<p>Pour toute question, créez une demande d’assistance depuis votre espace (gratuit), ou écrivez-nous via le formulaire ci-dessous.</p><form method="POST" action="/contact"><label>Nom<input name="name" maxlength="160" required></label><label>Email<input name="email" type="email" maxlength="254" required></label><label>Message<textarea name="message" rows="5" maxlength="5000" required></textarea></label><button class="btn btn-primary" type="submit">Envoyer</button></form></section>`));
app.post('/contact', rateLimit, (req, res) => {
  const {name, email, message} = req.body;
  if (typeof name !== 'string' || !name.trim() || name.length > 160 || typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof message !== 'string' || !message.trim() || message.length > 5000) return res.status(400).send('Informations de contact invalides.');
  db.prepare("INSERT INTO support_tickets (user_id, category, subject, message) VALUES (0, 'autre', ?, ?)").run('Contact site : ' + name.trim(), message.trim() + ' — contact : ' + email);
  res.redirect('/contact?ok=1');
});
app.get('/cgv', (req, res) => page(req, res, 'Conditions générales', V.legalPage('Conditions générales', '<p>Les services sont fournis tels quels. Les tarifs affichés sont ceux en vigueur au moment de la commande. Un abonnement n’est actif qu’après confirmation du paiement. Les offres payantes et la résiliation automatique ne sont pas disponibles. Les commissions partenaires ne sont comptabilisées que lorsqu’elles sont confirmées par le fournisseur.</p><p>Ce document est un modèle à faire valider par un professionnel du droit avant exploitation commerciale.</p>')));
app.get('/politique-confidentialite', (req, res) => page(req, res, 'Confidentialité', V.legalPage('Politique de confidentialité', '<p>Nous collectons uniquement les données nécessaires au fonctionnement du service (compte, projets, commandes). Les mots de passe sont hachés et jamais stockés en clair. Vous pouvez télécharger une copie JSON de vos données depuis les paramètres. La suppression du compte est proposée dans les paramètres ; les obligations de conservation et les données hors du compte doivent être examinées avant exploitation. Aucune donnée bancaire n’est stockée par la plateforme.</p><p>Ce document est un modèle à faire valider avant exploitation commerciale.</p>')));
app.get('/mentions-legales', (req, res) => page(req, res, 'Mentions légales', V.legalPage('Mentions légales', '<p>Éditeur : PlateformePro (à compléter : raison sociale, adresse, SIRET, contact). Hébergement : à compléter selon votre hébergeur. Directeur de la publication : à compléter.</p>')));
app.get('/cookies', (req, res) => page(req, res, 'Cookies', V.legalPage('Gestion des cookies', '<p>Ce site utilise un cookie de session strictement nécessaire à la connexion. Aucun cookie publicitaire n’est déposé sans votre consentement.</p>')));
app.get('/sitemap.xml', (req, res) => {
  const base = process.env.BASE_URL || ('http://localhost:' + PORT);
  const urls = ['/', '/fonctionnalites', '/tarifs', '/choisir', '/solutions', '/configurateur', '/outils', '/partenaires', '/faq', '/contact', ...L.SECTORS.map(s => '/solutions/' + encodeURIComponent(s))];
  res.set('Content-Type', 'application/xml');
  res.send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u => `<url><loc>${base}${u}</loc></url>`).join('')}</urlset>`);
});
app.get('/robots.txt', (req, res) => { res.set('Content-Type', 'text/plain'); res.send('User-agent: *\nAllow: /\nDisallow: /app/\nDisallow: /admin/\n'); });
app.get('/sante', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// ================= AUTH =================
app.get('/inscription', (req, res) => page(req, res, 'Inscription', `<section class="wrap narrow"><h1>Créer mon compte gratuitement</h1>${req.query.ok ? msg('Compte créé, vous pouvez vous connecter.') : ''}${req.query.err ? msg('Inscription impossible : vérifiez vos informations ou utilisez une autre adresse email.', false) : ''}<form method="POST" action="/inscription"><label>Nom<input name="name" required></label><label>Email<input name="email" type="email" required></label><label>Mot de passe (8 caractères min.)<input name="password" type="password" minlength="8" required></label><button class="btn btn-primary btn-lg" type="submit">S’inscrire</button></form><p class="muted">20 crédits de texte offerts à l’inscription. Aucune carte bancaire demandée.</p></section>`));
app.post('/inscription', rateLimit, (req, res) => {
  const { name, email, password } = req.body;
  if (typeof name !== 'string' || !name.trim() || name.length > 160 || typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' || password.length < 8 || password.length > 1024) return res.redirect('/inscription?err=1');
  let started = false;
  try {
    db.exec('BEGIN IMMEDIATE'); started = true;
    const info = db.prepare('INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)').run(email.toLowerCase(), L.hashPassword(password), name.trim());
    db.prepare('INSERT INTO credit_tx (user_id, amount, reason) VALUES (?, 20, ?)').run(info.lastInsertRowid, 'Crédits de bienvenue');
    db.exec('COMMIT'); started = false;
    res.redirect('/inscription?ok=1');
  } catch { if (started) db.exec('ROLLBACK'); res.redirect('/inscription?err=1'); }
});
app.get('/connexion', (req, res) => page(req, res, 'Connexion', `<section class="wrap narrow"><h1>Connexion</h1>${req.query.err ? msg('Email ou mot de passe incorrect.', false) : ''}${req.query.reset ? msg('Mot de passe mis à jour. Connectez-vous avec votre nouveau mot de passe.') : ''}<form method="POST" action="/connexion"><input type="hidden" name="next" value="${L.esc(typeof req.query.next === 'string' && req.query.next.startsWith('/') && !req.query.next.startsWith('//') ? req.query.next : '/app')}"><label>Email<input name="email" type="email" required></label><label>Mot de passe<input name="password" type="password" required></label><button class="btn btn-primary btn-lg" type="submit">Se connecter</button></form><p><a href="/mot-de-passe-oublie">Mot de passe oublié ?</a></p><p>Pas encore de compte ? <a href="/inscription">S’inscrire gratuitement</a></p></section>`));
app.post('/connexion', rateLimit, (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const u = email.length <= 254 ? db.prepare('SELECT * FROM users WHERE email = ?').get(email) : null;
  if (!u || password.length > 1024 || !L.verifyPassword(password, u.password_hash)) return res.redirect('/connexion?err=1');
  const cookie = L.createSession(u.id);
  audit(u.id, 'connexion');
  res.setHeader('Set-Cookie', `sid=${encodeURIComponent(cookie)}; HttpOnly; Path=/; SameSite=Lax; ${process.env.BASE_URL?.startsWith('https://') ? 'Secure; ' : ''}Max-Age=${30 * 24 * 3600}`);
  const next = typeof req.body.next === 'string' && /^\/(?!\/|\\)[^\r\n]*$/.test(req.body.next) ? req.body.next : '/app';
  res.redirect(next);
});
app.get('/deconnexion', (req, res) => page(req, res, 'Déconnexion', `<section class="wrap narrow"><h1>Déconnexion</h1><p>Voulez-vous quitter votre session ?</p><form method="POST" action="/deconnexion"><button class="btn btn-primary">Se déconnecter</button></form></section>`));
app.post('/deconnexion', (req, res) => {
  const u = currentUser(req);
  if (u) audit(u.id, 'déconnexion');
  L.destroySession(L.parseCookies(req).sid);
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
  res.redirect('/');
});
// Les jetons sont transmis par email et seuls leurs condensats sont conservés en base.
app.get('/mot-de-passe-oublie', (req, res) => page(req, res, 'Mot de passe oublié', `<section class="wrap narrow"><h1>Mot de passe oublié</h1>${req.query.ok ? msg('Si cette adresse correspond à un compte et si l’envoi est disponible, un lien a été envoyé.') : ''}${Mail.isConfigured() ? `<form method="POST" action="/mot-de-passe-oublie"><label>Adresse email<input name="email" type="email" maxlength="254" required autocomplete="email"></label><button class="btn btn-primary">Demander un lien</button></form>` : '<p>La réinitialisation par email n’est pas disponible : aucun service de messagerie n’est configuré. Contactez l’administrateur par un canal vérifié.</p>'}</section>`));
app.post('/mot-de-passe-oublie', rateLimit, async (req, res) => {
  if (!Mail.isConfigured()) return res.status(503).send('Réinitialisation indisponible : aucun service de messagerie configuré.');
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const u = email.length <= 254 ? db.prepare('SELECT id, email, reset_expires FROM users WHERE email = ?').get(email) : null;
  // Maximum une nouvelle demande par compte et par minute ; réponse identique pour toutes les adresses.
  if (u && (!u.reset_expires || new Date(u.reset_expires).getTime() <= Date.now() + 29 * 60 * 1000)) {
    const token = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    db.prepare('UPDATE users SET reset_token = ?, reset_expires = ? WHERE id = ?').run(hash, new Date(Date.now()+30*60*1000).toISOString(), u.id);
    try { await Mail.sendReset(u.email, token); }
    catch {
      // Ne pas invalider un jeton plus récent si une autre demande a été faite entre-temps.
      db.prepare("UPDATE users SET reset_token = '', reset_expires = '' WHERE id = ? AND reset_token = ?").run(u.id,hash);
      console.error('Échec de l’envoi du lien de réinitialisation. Vérifier la configuration SMTP.');
    }
  }
  res.redirect('/mot-de-passe-oublie?ok=1');
});
app.get('/reinitialiser', (req, res) => {
  res.set('Referrer-Policy', 'no-referrer');
  page(req, res, 'Nouveau mot de passe', `<section class="wrap narrow"><h1>Nouveau mot de passe</h1>${req.query.err ? msg('Lien invalide, expiré ou déjà utilisé, ou mot de passe incorrect. Demandez un nouveau lien.',false) : ''}<p>Ouvrez le lien complet reçu par email. JavaScript est nécessaire pour récupérer le jeton sans l’envoyer dans l’adresse au serveur.</p><form method="POST" action="/reinitialiser" id="resetForm"><input type="hidden" name="token" id="resetToken"><label>Nouveau mot de passe (8 caractères minimum)<input name="password" type="password" minlength="8" maxlength="1024" autocomplete="new-password" required></label><button class="btn btn-primary">Enregistrer le nouveau mot de passe</button></form><p><a href="/mot-de-passe-oublie">Demander un autre lien</a></p></section>`);
});
app.post('/reinitialiser', rateLimit, (req, res) => {
  const {token,password} = req.body;
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || typeof password !== 'string' || password.length < 8 || password.length > 1024) return res.redirect('/reinitialiser?err=1');
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const u = db.prepare('SELECT id FROM users WHERE reset_token = ? AND reset_expires > ?').get(hash,new Date().toISOString());
  if (!u) return res.redirect('/reinitialiser?err=1');
  const passwordHash = L.hashPassword(password);
  db.exec('BEGIN IMMEDIATE');
  try {
    const update = db.prepare("UPDATE users SET password_hash = ?, reset_token = '', reset_expires = '' WHERE id = ? AND reset_token = ? AND reset_expires > ?").run(passwordHash,u.id,hash,new Date().toISOString());
    if (!update.changes) { db.exec('ROLLBACK'); return res.redirect('/reinitialiser?err=1'); }
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
    audit(u.id, 'mot de passe réinitialisé');
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
  res.redirect('/connexion?reset=1');
});

// ================= CONFIGURATEUR (12 étapes) =================
const CFG_STEPS = ['Activité', 'Objectif', 'Type de site', 'Pages', 'Identité visuelle', 'Modèle graphique', 'Fonctionnalités', 'Contenu', 'Référencement', 'Domaine & hébergement', 'Récapitulatif', 'Demande de devis'];
function cfgForm(step, proj, pricing) {
  const P = proj || {};
  const pages = JSON.parse(P.pages || '[]'), feats = JSON.parse(P.features || '[]');
  const optionText = x => { const option = Passport.OPTIONS.find(o => o[0] === x); return option ? '+ ' + L.money(pricing[option[1]]) : 'Sur devis · non chiffré'; };
  const checks = (list, sel, name) => `<div class="choice-grid">${list.map(x => `<label class="choice-card"><input type="checkbox" name="${name}" value="${L.esc(x)}" ${sel.includes(x) ? 'checked' : ''}>${choiceIcon(x)}<span class="choice-body"><span class="choice-label">${L.esc(x)}</span>${name === 'features' ? `<small data-feature-price="${L.esc(x)}">${L.esc(optionText(x))}</small>` : ''}</span></label>`).join('')}</div>`;
  const radios = (list, sel, name) => `<div class="choice-grid">${list.map(x => `<label class="choice-card"><input type="radio" name="${name}" value="${L.esc(x)}" ${sel === x ? 'checked' : ''}>${choiceIcon(x)}<span class="choice-body"><span class="choice-label">${L.esc(x)}</span>${name === 'site_type' ? `<small data-type-price="${L.esc(x)}">Base indicative ${L.money(Passport.estimate({site_type:x},pricing).total)} · ${Passport.BASES[x][2]} page(s) incluse(s)${x === 'Site sur mesure' ? ' · complément sur devis' : ''}</small>` : ''}</span></label>`).join('')}</div>`;
  const idn = JSON.parse(P.identity || '{}'), cont = JSON.parse(P.content || '{}'), seo = JSON.parse(P.seo || '{}'), dom = JSON.parse(P.domain || '{}');
  switch (step) {
    case 1: return `<h2>Étape 1 — Votre activité</h2>${radios(L.SECTORS, P.sector, 'sector')}`;
    case 2: return `<h2>Étape 2 — Objectif du site</h2>${radios(L.OBJECTIVES, P.objective, 'objective')}`;
    case 3: return `<h2>Étape 3 — Type de site</h2>${radios(L.SITE_TYPES, P.site_type, 'site_type')}`;
    case 4: return `<h2>Étape 4 — Pages souhaitées</h2><p class="muted">${P.site_type && Passport.BASES[P.site_type] ? `${Passport.BASES[P.site_type][2]} page(s) incluse(s) dans la base ${L.esc(P.site_type)}.` : 'Choisissez un type de site pour connaître le nombre de pages incluses.'} Au-delà : <span data-page-price>${L.money(pricing.page_supplementaire)}</span> par page supplémentaire.</p>${checks(L.PAGE_CHOICES, pages, 'pages')}<label>Pages personnalisées (une par ligne, maximum 10)<textarea name="custom_page" maxlength="1000" placeholder="Ex : Tarifs spécifiques">${L.esc(pages.filter(x => !L.PAGE_CHOICES.includes(x)).join('\n'))}</textarea></label>`;
    case 5: return `<h2>Étape 5 — Identité visuelle</h2><p class="muted">Aucun supplément calculé pour ces choix. Périmètre à confirmer au devis.</p><label>Couleur principale<input type="color" name="color_main" value="${L.esc(idn.color_main || '#2563eb')}"></label><label>Couleur secondaire<input type="color" name="color_second" value="${L.esc(idn.color_second || '#f59e0b')}"></label><label>Typographie<select name="font"><option ${idn.font === 'Sans-serif' ? 'selected' : ''}>Sans-serif</option><option ${idn.font === 'Serif' ? 'selected' : ''}>Serif</option><option ${idn.font === 'Moderne' ? 'selected' : ''}>Moderne</option></select></label><label>Style général<select name="style"><option ${idn.style === 'Moderne' ? 'selected' : ''}>Moderne</option><option ${idn.style === 'Classique' ? 'selected' : ''}>Classique</option><option ${idn.style === 'Élégant' ? 'selected' : ''}>Élégant</option><option ${idn.style === 'Minimal' ? 'selected' : ''}>Minimal</option></select></label><label>Forme des boutons<select name="btn_shape"><option ${idn.btn_shape === 'Arrondis' ? 'selected' : ''}>Arrondis</option><option ${idn.btn_shape === 'Rectangulaires' ? 'selected' : ''}>Rectangulaires</option></select></label>`;
    case 6: return `<h2>Étape 6 — Direction graphique</h2><p>Directions indicatives, sans supplément calculé : aucun modèle prêt à publier. Périmètre à confirmer au devis.</p><div class="grid-3">${L.TEMPLATES.map(t => `<label class="card check-card"><input type="radio" name="template" value="${t.id}" ${P.template === t.id ? 'checked' : ''}><strong>${t.name}</strong><p>${t.desc}</p></label>`).join('')}</div>`;
    case 7: return `<h2>Étape 7 — Fonctionnalités</h2><p class="muted">Chaque option tarifée s’ajoute à la base, y compris pour un site e-commerce. Les autres fonctionnalités sont à chiffrer sur devis.</p>${checks(L.FEATURE_CHOICES, feats, 'features')}`;
    case 8: return `<h2>Étape 8 — Contenu</h2><p>Possédez-vous déjà ces éléments ?</p>${['logo', 'textes', 'photos', 'coordonnées', 'couleurs', 'infos commerciales'].map(x => `<label class="check"><input type="checkbox" name="have_${x}" ${cont[x] ? 'checked' : ''}> ${x}</label>`).join('')}<p class="muted">Si non, rédaction indicative : ${L.money(pricing.redaction_page)} / page, à confirmer sur devis et non incluse dans le total automatique.</p>`;
    case 9: return `<h2>Étape 9 — Référencement</h2><label>Titre SEO<input name="seo_title" value="${L.esc(seo.title || '')}" placeholder="Ex : Restaurant à Paris — Cuisine maison"></label><label>Description SEO<input name="seo_desc" value="${L.esc(seo.desc || '')}"></label><label>Localisation<input name="seo_local" value="${L.esc(seo.local || '')}"></label>`;
    case 10: return `<h2>Étape 10 — Domaine & hébergement</h2><p class="muted">Aucun domaine gratuit ni hébergement permanent gratuit n’est promis. Choisissez une option :</p><label class="check"><input type="radio" name="hosting" value="Je possède déjà un domaine" ${dom.hosting === 'Je possède déjà un domaine' ? 'checked' : ''}> Je possède déjà un domaine</label><label class="check"><input type="radio" name="hosting" value="Achat d’un domaine à prévoir" ${dom.hosting === 'Achat d’un domaine à prévoir' ? 'checked' : ''}> Achat d’un domaine à prévoir (coût annuel selon extension)</label><label class="check"><input type="radio" name="hosting" value="Hébergement à prévoir" ${dom.hosting === 'Hébergement à prévoir' ? 'checked' : ''}> Hébergement à prévoir (forfait mensuel selon prestataire)</label>`;
    case 11: {
      const breakdown = Passport.estimate(P, pricing);
      const price = breakdown.total;
      return `<h2>Étape 11 — Récapitulatif</h2><ul class="mini-list"><li>Activité : ${L.esc(P.sector || '—')}</li><li>Objectif : ${L.esc(P.objective || '—')}</li><li>Type : ${L.esc(P.site_type || '—')}</li><li>Pages (${pages.length}) : ${pages.map(L.esc).join(', ') || '—'}</li><li>Modèle : ${L.esc(P.template || '—')}</li><li>Fonctionnalités : ${feats.map(L.esc).join(', ') || '—'}</li><li>Identité : ${L.esc(JSON.stringify(idn))}</li><li>Éléments disponibles : ${L.esc(Object.entries(cont).filter(([k,v]) => v).map(([k]) => k).join(', ') || '—')}</li><li>SEO : ${L.esc(JSON.stringify(seo))}</li><li>Domaine et hébergement : ${L.esc(dom.hosting || '—')}</li></ul><h3>Comment est calculée l’estimation</h3><ul class="mini-list">${breakdown.items.map(x => `<li>${L.esc(x.label)} · ${x.quantity} × ${L.money(x.unit)} = ${L.money(x.total)}</li>`).join('')}</ul><p class="price">Prix estimé : ${L.money(price)}</p><p class="muted">Estimation indicative, pas un devis final : Frais externes de domaine et hébergement : à confirmer auprès des fournisseurs, non inclus. TVA, autres frais de tiers et périmètre à confirmer. Chaque option tarifée est ajoutée au prix de base ; vérifiez les inclusions avec le prestataire. Les options non tarifées automatiquement peuvent nécessiter un devis complémentaire.</p>${P.id ? `<a class="btn btn-ghost" href="/app/projets/${P.id}/passeport">Voir mon passeport de projet</a>` : ''}`;
    }
    case 12: return `<h2>Étape 12 — Demande de devis</h2><label>Nom du projet<input name="name" value="${L.esc(P.name || '')}" required></label><p class="muted">Votre demande est enregistrée dans votre espace et visible par l’administrateur. Aucun email ni paiement automatique.</p>`;
  }
  return '';
}
// Prévisualisation sans écriture : le calcul utilise les mêmes règles et tarifs serveur que la demande.
app.post('/configurateur/estimation', requireAuth, (req, res) => {
  const b = req.body;
  if (typeof b.project !== 'string' || !/^[1-9]\d{0,14}$/.test(b.project)) return res.status(400).json({error:'Projet invalide'});
  const p = db.prepare('SELECT * FROM projects WHERE id=? AND user_id=?').get(b.project,req.user.id);
  if (!p) return res.status(404).json({error:'Projet introuvable'});
  if (p.status !== 'brouillon') return res.status(409).json({error:'Demande déjà transmise'});
  const step=Number(b.step), list = v => v === undefined ? [] : Array.isArray(v) ? v : [v];
  if (!Number.isInteger(step) || step < 3 || step > 12) return res.status(400).json({error:'Étape invalide'});
  if (step === 3) {
    if (b.site_type && !L.SITE_TYPES.includes(b.site_type)) return res.status(400).json({error:'Type invalide'});
    p.site_type = b.site_type || '';
  }
  if (step === 4) {
    const pages=list(b.pages), custom=b.custom_page || '';
    if (pages.length>L.PAGE_CHOICES.length || pages.some(x=>typeof x!=='string'||!L.PAGE_CHOICES.includes(x)) || typeof custom!=='string' || custom.length>1000 || custom.split('\n').filter(x=>x.trim()).length>10 || custom.split('\n').some(x=>x.trim().length>100)) return res.status(400).json({error:'Pages invalides'});
    p.pages=JSON.stringify([...new Set([...pages,...custom.split('\n').map(x=>x.trim()).filter(Boolean)])]);
  }
  if (step === 7) {
    const features=list(b.features);
    if(features.length>L.FEATURE_CHOICES.length || features.some(x=>typeof x!=='string'||!L.FEATURE_CHOICES.includes(x))) return res.status(400).json({error:'Options invalides'});
    p.features=JSON.stringify([...new Set(features)]);
  }
  if (!p.site_type) return res.json({ready:false});
  const pricing=getPricing(), estimate=Passport.estimate(p,pricing), features=JSON.parse(p.features || '[]');
  const typePrices=Object.fromEntries(L.SITE_TYPES.map(x=>[x,`Base indicative ${L.money(Passport.estimate({site_type:x},pricing).total)} · ${Passport.BASES[x][2]} page(s) incluse(s)${x === 'Site sur mesure' ? ' · complément sur devis' : ''}`]));
  const featurePrices=Object.fromEntries(Passport.OPTIONS.map(([name,key])=>[name,'+ '+L.money(pricing[key])]));
  res.json({ready:true, total:L.money(estimate.total), count:Array.isArray(features)?features.length:0, items:estimate.items.map(i=>`${i.label} · ${i.quantity} × ${L.money(i.unit)} = ${L.money(i.total)}`), typePrices, featurePrices, pagePrice:L.money(pricing.page_supplementaire)});
});
app.get('/configurateur', (req, res) => {
  const u = currentUser(req);
  let proj = null;
  if (req.query.projet !== undefined && (typeof req.query.projet !== 'string' || !/^[1-9]\d{0,14}$/.test(req.query.projet))) return res.status(400).send('Identifiant de projet invalide.');
  if (req.query.projet && u) proj = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(req.query.projet, u.id);
  const step = Number(req.query.etape || 1);
  if (!Number.isInteger(step) || step < 1 || step > 12) return res.status(400).send('Étape invalide.');
  const pricing = getPricing();
  const stepsNav = CFG_STEPS.map((s, i) => proj ? `<a href="/configurateur?projet=${proj.id}&etape=${i + 1}" class="${i + 1 === step ? 'on' : ''}">${i + 1}. ${s}</a>` : `<span class="${i + 1 === step ? 'on' : ''}">${i + 1}. ${s}</span>`).join('');
  if (!u) return page(req, res, 'Configurateur de site', `<section class="wrap narrow"><h1>Configurateur de site</h1><p>Connectez-vous ou créez un compte gratuit avant de commencer : vos réponses seront enregistrées et vous pourrez reprendre votre projet.</p><div class="cta-row"><a class="btn btn-primary" href="/inscription">Créer un compte</a><a class="btn" href="/connexion?next=%2Fconfigurateur">Se connecter</a></div></section>`);
  if (req.query.projet && !proj) return res.status(404).send('Projet introuvable.');
  if (proj && proj.status !== 'brouillon') return page(req, res, 'Demande transmise', `<section class="wrap narrow"><h1>Demande déjà transmise</h1><p>La demande est figée. Contactez le support pour toute modification.</p><a class="btn btn-primary" href="/app/projets/${proj.id}/passeport">Voir le passeport</a> <a class="btn" href="/app/projets">Mes projets</a></section>`);
  if (!proj && step > 1) return res.redirect('/configurateur');
  const estimate = proj?.site_type ? Passport.estimate(proj,pricing) : null;
  const selectedFeatures = proj ? JSON.parse(proj.features || '[]') : [];
  const panel = step >= 3 && proj ? `<aside class="estimate-panel" id="estimatePanel" data-project="${proj.id}" data-step="${step}"><div class="estimate-heading"><span>VOTRE BUDGET</span><span>${V.brandStar()}</span></div><p class="estimate-label">Estimation actuelle ${V.budgetToken()}</p><strong class="estimate-total" id="estimateTotal" aria-live="polite">${estimate ? L.money(estimate.total) : 'Choisissez un type de site'}</strong><p class="estimate-count" id="estimateCount">${selectedFeatures.length} fonctionnalité(s) sélectionnée(s)</p><details class="estimate-details"><summary>Voir le récapitulatif <span>↗</span></summary><ul id="estimateItems">${estimate ? estimate.items.map(i=>`<li>${L.esc(i.label)} · ${i.quantity} × ${L.money(i.unit)} = ${L.money(i.total)}</li>`).join('') : '<li>Sélectionnez un type de site.</li>'}</ul><p>Montant partiel indicatif. Fonctionnalités non chiffrées, rédaction, TVA et frais externes : sur devis ou à confirmer, non inclus.</p></details><p class="estimate-status" id="estimateStatus" aria-live="polite">Prix selon les choix enregistrés.</p></aside>` : '';
  const body = `<section class="wrap wizard"><div class="wizard-heading"><div class="wizard-heading-row"><div><span class="section-index">VOTRE PROJET / CONFIGURATEUR</span><h1>Une idée prend forme.</h1><p class="muted">Étape ${step} sur 12 · ${CFG_STEPS[step-1]}</p></div>${V.wizardMotion(step)}</div><progress class="wizard-progress" max="12" value="${step}" aria-label="Progression du configurateur : étape ${step} sur 12"></progress><p class="steps-nav">${stepsNav}</p></div>
  ${req.query.ok ? msg('Étape enregistrée.') : ''}${req.query.err ? msg('Veuillez remplir cette étape.', false) : ''}
  <div class="wizard-layout"><div class="wizard-content"><form id="wizardForm" method="POST" action="/configurateur?etape=${step}${proj ? '&projet=' + proj.id : ''}">${cfgForm(step, proj || (L.SECTORS.includes(req.query.secteur) ? {sector:req.query.secteur} : null), pricing)}
  <div class="cta-row wizard-actions">${step > 1 ? `<a class="btn btn-ghost" href="/configurateur?etape=${step - 1}${proj ? '&projet=' + proj.id : ''}">← Retour</a>` : ''}<button class="btn btn-primary" type="submit">${step === 12 ? 'Envoyer ma demande' : 'Continuer →'}</button></div></form>
  <p class="muted">${u.is_guest ? 'Mode invité : réponses temporaires, elles peuvent être effacées après une mise en veille.' : 'Vos réponses sont enregistrées en cliquant sur Continuer. Les modifications non enregistrées sont perdues si vous quittez la page.'}</p></div>${panel}</div></section>`;
  page(req, res, 'Configurateur de site', body);
});
app.post('/configurateur', requireAuth, (req, res) => {
  const u = req.user;
  const step = Number(req.query.etape || 1);
  if (req.query.projet !== undefined && (typeof req.query.projet !== 'string' || !/^[1-9]\d{0,14}$/.test(req.query.projet))) return res.status(400).send('Identifiant de projet invalide.');
  let proj = req.query.projet ? db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(req.query.projet, u.id) : null;
  if (req.query.projet && !proj) return res.status(404).send('Projet introuvable.');
  if (proj && proj.status !== 'brouillon') return res.status(409).send('Demande déjà envoyée : contactez le support pour toute modification.');
  if (!proj && step !== 1) return res.status(400).send('Commencez à la première étape.');
  if (!Number.isInteger(step) || step < 1 || step > 12) return res.status(400).send('Étape invalide.');
  if ((step === 1 && !L.SECTORS.includes(req.body.sector)) || (step === 2 && !L.OBJECTIVES.includes(req.body.objective)) || (step === 3 && !L.SITE_TYPES.includes(req.body.site_type)) || (step === 6 && !L.TEMPLATES.some(t => t.id === req.body.template))) return res.redirect(`/configurateur?etape=${step}${proj ? '&projet=' + proj.id : ''}&err=1`);
  const b = req.body;
  const list = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
  if (step === 4) {
    const pages = list(b.pages), custom = b.custom_page || '';
    if (pages.length > L.PAGE_CHOICES.length || pages.some(x => typeof x !== 'string' || !L.PAGE_CHOICES.includes(x)) || typeof custom !== 'string' || custom.length > 1000 || custom.split('\n').filter(x=>x.trim()).length > 10 || custom.split('\n').some(x=>x.trim().length > 100)) return res.status(400).send('Pages invalides.');
  }
  if (step === 5 && (['color_main','color_second'].some(k => b[k] !== undefined && (typeof b[k] !== 'string' || !/^#[0-9a-f]{6}$/i.test(b[k]))) || (b.font !== undefined && !['Sans-serif','Serif','Moderne'].includes(b.font)) || (b.style !== undefined && !['Moderne','Classique','Élégant','Minimal'].includes(b.style)) || (b.btn_shape !== undefined && !['Arrondis','Rectangulaires'].includes(b.btn_shape)))) return res.status(400).send('Identité visuelle invalide.');
  if (step === 7 && (list(b.features).length > L.FEATURE_CHOICES.length || list(b.features).some(x=>typeof x !== 'string' || !L.FEATURE_CHOICES.includes(x)))) return res.status(400).send('Fonctionnalités invalides.');
  if (step === 8 && ['have_logo','have_textes','have_photos','have_coordonnées','have_couleurs','have_infos commerciales'].some(k => b[k] !== undefined && !['on','1'].includes(b[k]))) return res.status(400).send('Contenu invalide.');
  if (step === 9 && ['seo_title','seo_desc','seo_local'].some(k=>b[k] !== undefined && (typeof b[k] !== 'string' || b[k].length > 500))) return res.status(400).send('Champs SEO invalides.');
  if (step === 10 && b.hosting !== undefined && !['Je possède déjà un domaine','Achat d’un domaine à prévoir','Hébergement à prévoir'].includes(b.hosting)) return res.status(400).send('Option de domaine invalide.');
  const upd = {};
  if (step === 1) upd.sector = b.sector;
  if (step === 2) upd.objective = b.objective;
  if (step === 3) upd.site_type = b.site_type;
  if (step === 4) { const custom = (b.custom_page || '').split('\n').map(x=>x.trim()).filter(Boolean); upd.pages = JSON.stringify([...new Set([...list(b.pages), ...custom])]); }
  if (step === 5) upd.identity = JSON.stringify({ color_main: b.color_main, color_second: b.color_second, font: b.font, style: b.style, btn_shape: b.btn_shape });
  if (step === 6) upd.template = b.template;
  if (step === 7) upd.features = JSON.stringify([...new Set(list(b.features))]);
  if (step === 8) upd.content = JSON.stringify({ logo: !!b.have_logo, textes: !!b.have_textes, photos: !!b.have_photos, coordonnées: !!b.have_coordonnées, couleurs: !!b.have_couleurs, 'infos commerciales': !!b['have_infos commerciales'] });
  if (step === 9) upd.seo = JSON.stringify({ title: b.seo_title, desc: b.seo_desc, local: b.seo_local });
  if (step === 10) upd.domain = JSON.stringify({ hosting: b.hosting });
  // Une seule transaction sérialise modifications et envoi, même sur plusieurs processus.
  db.exec('BEGIN IMMEDIATE');
  try {
    if (!proj) {
      const info = db.prepare('INSERT INTO projects (user_id, name, sector) VALUES (?, ?, ?)').run(u.id, 'Projet de site', b.sector);
      proj = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(info.lastInsertRowid, u.id);
    } else {
      proj = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(proj.id, u.id);
      if (!proj) { db.exec('ROLLBACK'); return res.status(404).send('Projet introuvable.'); }
      if (proj.status !== 'brouillon') { db.exec('ROLLBACK'); return res.status(409).send('Demande déjà envoyée : contactez le support pour toute modification.'); }
    }
    if (step === 12) {
      if (typeof b.name !== 'string' || !b.name.trim() || b.name.length > 200 || !L.SECTORS.includes(proj.sector) || !L.OBJECTIVES.includes(proj.objective) || !L.SITE_TYPES.includes(proj.site_type) || !L.TEMPLATES.some(t=>t.id===proj.template)) { db.exec('ROLLBACK'); return res.status(400).send('Complétez les étapes essentielles avant de demander un devis.'); }
      const estimate = Passport.estimate(proj, getPricing());
      db.prepare("UPDATE projects SET name=?, status='devis demandé', price=?, price_snapshot=?, updated_at=datetime('now') WHERE id=? AND user_id=? AND status='brouillon'").run(b.name.trim(), estimate.total, JSON.stringify(estimate), proj.id, u.id);
      audit(u.id, 'demande de site envoyée');
      db.exec('COMMIT');
      return res.redirect('/app/projets?ok=1');
    }
    const entries = Object.entries(upd).filter(([,v])=>v !== undefined);
    if (entries.length) db.prepare(`UPDATE projects SET ${entries.map(([k])=>`${k}=?`).join(',')}, updated_at=datetime('now') WHERE id=? AND user_id=? AND status='brouillon'`).run(...entries.map(([,v])=>v),proj.id,u.id);
    if (step === 11) {
      const fresh = db.prepare('SELECT * FROM projects WHERE id=? AND user_id=?').get(proj.id,u.id);
      db.prepare('UPDATE projects SET price=? WHERE id=? AND user_id=?').run(L.calcProjectPrice(fresh,getPricing()),proj.id,u.id);
    }
    db.prepare("UPDATE projects SET wizard_step=MAX(wizard_step,?), updated_at=datetime('now') WHERE id=? AND user_id=?").run(step+1,proj.id,u.id);
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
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
  const followups = db.prepare("SELECT id,name,next_action,followup_date FROM clients WHERE user_id = ? AND followup_date != '' ORDER BY followup_date, id LIMIT 5").all(u.id);
  const today = new Date().toISOString().slice(0,10);
  const statLinks = [
    ['projets','Projets de site','/app/projets'], ['clients','Clients','/app/clients'], ['devis','Devis','/app/devis'],
    ['factures','Factures','/app/factures'], ['resa','Réservations','/app/reservations'], ['produits','Produits','/app/boutique']
  ];
  appPage(req, res, 'Tableau de bord', `<section class="overview-hero"><div><span class="section-index">VOTRE ACTIVITÉ / COCKPIT</span><h1>Vue d’ensemble</h1><p>Bonjour ${L.esc(u.name || u.email)} — offre ${L.esc(u.plan)} · ${u.credits} crédits de texte</p><div class="cta-row"><form method="POST" action="/app/projets/rapide"><button class="btn btn-primary" type="submit">+ Site rapide</button></form><a class="btn btn-outline" href="/app/devis/nouveau">+ Nouveau devis</a><a class="btn btn-outline" href="/app/clients">+ Nouveau client</a><a class="btn btn-outline" href="/app/outils">+ Outil de texte</a><a class="btn btn-ghost" href="#mes-services">Tous les outils ↓</a></div></div><div class="overview-orbit" aria-hidden="true"><span>${V.brandStar()}</span><i></i><i></i></div></section>
  <section aria-labelledby="quick-guide-title">
    <div class="overview-section-heading"><div><span class="section-index">DÉMARRAGE RAPIDE</span><h2 id="quick-guide-title">Que souhaitez-vous faire aujourd’hui&nbsp;?</h2></div><span class="muted">Accès directs : créez un site, un devis ou un client en un clic.</span></div>
    <div class="quick-guide-grid">
      <a class="quick-guide-card" href="/app/projets"><strong>Créer ou modifier mon site</strong><span>Éditeur visuel simple, aperçu plein écran ou guide en 12 étapes.</span></a>
      <a class="quick-guide-card" href="/app/devis"><strong>Préparer un devis ou une facture</strong><span>Calcul automatique des montants et aperçu prêt à imprimer.</span></a>
      <a class="quick-guide-card" href="/app/clients"><strong>Suivre mes clients & rendez-vous</strong><span>Fiches clients, rappels visuels et page publique de réservation.</span></a>
      <a class="quick-guide-card" href="/app/outils"><strong>Rédiger un texte ou créer un visuel</strong><span>Modèles de textes prêts et Studio graphique avec export PNG.</span></a>
    </div>
  </section>
  <div class="overview-section-heading"><div><span class="section-index">VOTRE ESPACE</span><h2>L’essentiel, en un regard.</h2></div><span class="muted">DONNÉES DE VOTRE COMPTE</span></div>
  <div class="overview-stats">${statLinks.map(([key,label,url],i) => `<a class="overview-stat" href="${url}"><span class="overview-stat-top"><span>0${i+1} / ${L.esc(label)}</span><span aria-hidden="true">↗</span></span><strong>${stats[key]}</strong><span class="overview-stat-bottom">Voir ${L.esc(label.toLowerCase())}</span></a>`).join('')}</div>
  <div class="overview-lower"><section class="card overview-followups"><span class="section-index">À SUIVRE</span><h2>Prochains suivis clients</h2><p class="muted">Dates en UTC. Rappels visibles ici uniquement : aucun message automatique.</p>${followups.map(c=>`<p><strong>${L.esc(c.name)}</strong> · ${L.esc(c.next_action)} · ${L.esc(c.followup_date)}${c.followup_date < today ? ' — en retard' : c.followup_date === today ? ' — aujourd’hui' : ''}</p>`).join('') || '<p>Aucun suivi planifié.</p>'}<a class="text-link" href="/app/clients">Organiser mes clients ↗</a></section>
  <section class="card overview-actions" id="mes-services"><span class="section-index">VOS OUTILS</span><h2>Choisir un service</h2><div class="overview-action-links"><a href="/app/clients">Clients et prospects <span>↗</span></a><a href="/app/devis">Devis · brouillons <span>↗</span></a><a href="/app/factures">Factures · brouillons <span>↗</span></a><a href="/app/reservations">Réservations <span>↗</span></a><a href="/app/gestion-projets">Projets et tâches <span>↗</span></a><a href="/app/boutique">Catalogue interne <span>↗</span></a><a href="/app/outils">Outils de texte <span>↗</span></a><a href="/app/documents">Documents <span>↗</span></a><a href="/app/studio">Studio graphique <span>↗</span></a><a href="/configurateur">Création de site <span>↗</span></a></div></section></div>`);
});
app.get('/app/projets', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC').all(req.user.id);
  appPage(req, res, 'Mes projets', `<h1>Mes projets</h1>${req.query.ok ? msg('Demande de devis envoyée et projet enregistré.') : ''}
  <div class="cta-row"><a class="btn btn-primary" href="/configurateur">+ Nouveau projet de site</a><form method="POST" action="/app/projets/rapide"><button class="btn btn-outline" type="submit">Créer un site rapidement (accès direct à l’éditeur)</button></form></div>
  ${rows.map(p => `<div class="card"><h3>${L.esc(p.name)}</h3><p>${L.esc(p.sector)} · ${L.esc(p.site_type)} · Statut : ${L.esc(p.status)} · Estimation : ${L.money(Passport.estimateForProject(p, getPricing()).estimate.total)}</p><div class="cta-row">${p.status !== 'brouillon' && Payments.isConfigured() ? `<a class="btn" href="/app/projets/${p.id}/offre-test">Offre de paiement test</a>` : ''}${p.status === 'brouillon' ? `<a class="btn btn-ghost" href="/configurateur?projet=${p.id}&etape=${p.wizard_step}">Reprendre à l’étape ${p.wizard_step}</a>` : '<span class="muted">Demande transmise : contactez le support pour toute modification.</span>'}<a class="btn btn-ghost" href="/app/projets/${p.id}/passeport">Passeport de projet</a><a class="btn btn-primary" href="/app/projets/${p.id}/editeur">Éditeur</a><a class="btn btn-ghost" href="/app/projets/${p.id}/apercu">Aperçu plein écran</a>${p.status === 'brouillon' ? `<form method="POST" action="/app/projets/${p.id}/supprimer" onsubmit="return confirm('Supprimer ce projet ?')"><button class="btn btn-danger" type="submit">Supprimer</button></form>` : ''}</div></div>`).join('') || '<p>Aucun projet pour le moment.</p>'}`);
});
app.post('/app/projets/rapide', requireAuth, (req, res) => {
  const name = I18n.getPrefs(req).lang === 'en' ? 'My Website' : 'Mon site vitrine';
  const info = db.prepare("INSERT INTO projects (user_id, name, sector, objective, site_type, status, wizard_step) VALUES (?, ?, 'Autre', 'Présenter mon entreprise', 'Site vitrine', 'brouillon', 1)").run(req.user.id, name);
  res.redirect(`/app/projets/${info.lastInsertRowid}/editeur`);
});
app.post('/app/projets/:id/supprimer', requireAuth, (req, res) => {
  db.exec('BEGIN IMMEDIATE');
  try {
    const owned = db.prepare('SELECT id, status FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!owned) { db.exec('ROLLBACK'); return res.status(404).send('Projet introuvable.'); }
    if (owned.status !== 'brouillon') { db.exec('ROLLBACK'); return res.status(409).send('Une demande transmise ne peut pas être supprimée ici. Contactez le support.'); }
    db.prepare('DELETE FROM editor_history WHERE project_id = ?').run(owned.id);
    db.prepare('DELETE FROM editor_state WHERE project_id = ?').run(owned.id);
    db.prepare('DELETE FROM site_sections WHERE project_id = ?').run(owned.id);
    db.prepare('DELETE FROM projects WHERE id = ? AND user_id = ?').run(owned.id, req.user.id);
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
  res.redirect('/app/projets');
});
// Le passeport est privé, établi à partir des réponses du client, sans fournisseur externe.
function ownedPassport(req, res, next) {
  const project = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!project) return res.status(404).send('Projet introuvable.');
  res.set('Cache-Control', 'no-store');
  req.passportProject = project; next();
}
app.get('/app/projets/:id/passeport', requireAuth, ownedPassport, (req, res) => {
  const p = req.passportProject, {estimate, source} = Passport.estimateForProject(p, getPricing()), plan = Passport.plan(p);
  const done = plan.checklist.filter(x => x.done).length;
  appPage(req, res, 'Passeport de projet', `<p><a href="/app/projets">← Mes projets</a></p><h1>Passeport de projet</h1><p class="lead">${L.esc(p.name)} · ${L.esc(p.sector || 'Activité à préciser')}</p><p>Un récapitulatif pratique fondé sur vos réponses, sans IA ni crédit consommé. Ce n’est ni un audit professionnel ni une garantie de résultat.</p>
  <section class="card"><span class="badge">Préparation du projet</span><h2>${done} / ${plan.checklist.length} points renseignés</h2><p class="muted">Ce compteur indique uniquement les informations sélectionnées ; il ne mesure ni la qualité du site ni sa performance.</p><ul class="passport-list">${plan.checklist.map(x=>`<li><span aria-hidden="true">${x.done ? '✓' : '○'}</span> <strong>${L.esc(x.label)}</strong>${x.done ? '' : ` — ${L.esc(x.tip)}`}</li>`).join('')}</ul>${p.status === 'brouillon' ? `<a class="btn" href="/configurateur?projet=${p.id}&etape=1">Compléter mon projet</a>` : ''}</section>
  <section class="card"><span class="badge">Transparence</span><h2>Estimation détaillée</h2><p>${L.esc(source)}</p>${estimate.items.length ? `<ul class="passport-list">${estimate.items.map(x=>`<li>${L.esc(x.label)} · ${x.quantity} × ${L.money(x.unit)} <strong>${L.money(x.total)}</strong></li>`).join('')}</ul>` : '<p>Le détail tarifaire n’a pas été conservé pour cette demande antérieure.</p>'}<p class="price">${L.money(estimate.total)}</p><p class="muted">Estimation indicative, pas un devis final. TVA, domaine, hébergement, frais de tiers, options non tarifées et périmètre à confirmer. Chaque option tarifée est ajoutée au prix de base : vérifiez les inclusions avec le prestataire. Les tarifs d’un brouillon peuvent évoluer avant l’envoi.</p></section>
  <section class="card"><span class="badge">Prochaines étapes</span><h2>Votre plan d’action</h2>${plan.actions.map(x=>`<div class="passport-action"><h3>${L.esc(x.phase)}</h3><p>${L.esc(x.text)}</p></div>`).join('')}</section>
  <div class="cta-row"><a class="btn btn-primary" href="/app/projets/${p.id}/passeport.txt">Télécharger mon passeport (texte)</a><a class="btn" href="/app/support">Poser une question</a></div>`);
});
app.get('/app/projets/:id/passeport.txt', requireAuth, ownedPassport, (req, res) => {
  const p = req.passportProject, {estimate, source} = Passport.estimateForProject(p, getPricing()), plan = Passport.plan(p);
  const content = [`PASSEPORT DE PROJET — ${p.name}`, `Activité : ${p.sector || 'à préciser'}`, `Objectif : ${p.objective || 'à préciser'}`, '', source, ...estimate.items.map(x=>`${x.label} : ${x.quantity} × ${L.money(x.unit)} = ${L.money(x.total)}`), `Total estimé : ${L.money(estimate.total)}`, '', 'Estimation indicative, pas un devis final. TVA, domaine, hébergement, frais de tiers, options non tarifées et périmètre à confirmer. Chaque option tarifée est ajoutée au prix de base ; vérifiez les inclusions.', '', 'POINTS RENSEIGNÉS (selon vos déclarations)', ...plan.checklist.map(x=>`${x.done ? '[x]' : '[ ]'} ${x.label}${x.done ? '' : ' — ' + x.tip}`), '', 'PLAN D’ACTION', ...plan.actions.map(x=>`${x.phase} : ${x.text}`), '', 'Ce document est généré selon vos réponses, sans IA. Il ne garantit ni résultats ni conformité.'].join('\n');
  res.set('Cache-Control','no-store'); res.set('Content-Disposition','attachment; filename="passeport-projet.txt"'); res.type('text/plain').send(content);
});
app.get('/app/projets/:id/offre-test', requireAuth, (req,res) => {
  const project=db.prepare('SELECT * FROM projects WHERE id=? AND user_id=?').get(req.params.id,req.user.id);
  if (!project) return res.status(404).send('Projet introuvable.');
  const offer=db.prepare('SELECT * FROM test_payment_offers WHERE project_id=? AND user_id=?').get(project.id,req.user.id);
  appPage(req,res,'Offre de paiement test', `<h1>Offre de paiement test</h1><p class="alert err">Démonstration Stripe en mode test uniquement : aucune somme réelle n’est facturée. Ce parcours n’est pas une commande commerciale.</p>${offer ? `<div class="card"><h2>${L.esc(project.name)}</h2><p>${L.esc(offer.description)}</p><p>Montant fictif : ${L.money(offer.amount_cents/100)} · Statut : ${L.esc(offer.status)}</p>${offer.status === 'offerte' && Payments.isConfigured() ? `<form method="POST" action="/app/projets/${project.id}/offre-test/payer"><button class="btn btn-primary">Ouvrir Stripe en mode test</button></form>` : ''}</div>` : '<p>Aucune offre de test pour ce projet.</p>'}${req.query.retour ? '<p>Le retour depuis Stripe ne confirme pas le paiement : seul le webhook de test vérifié peut mettre à jour son statut.</p>' : ''}${!Payments.isConfigured() ? '<p>Le paiement test n’est pas configuré.</p>' : ''}<p><a href="/app/projets">Retour aux projets</a></p>`);
});
app.post('/app/projets/:id/offre-test/payer', requireAuth, async (req,res) => {
  if (!Payments.isConfigured()) return res.status(503).send('Paiement test non configuré.');
  const offer=db.prepare("SELECT o.* FROM test_payment_offers o JOIN projects p ON p.id=o.project_id WHERE p.id=? AND o.user_id=? AND p.user_id=? AND o.status='offerte'").get(req.params.id,req.user.id,req.user.id);
  if (!offer) return res.status(404).send('Offre de test introuvable ou déjà payée.');
  try { const url=await Payments.checkout(offer); res.redirect(303,url); }
  catch { console.error('Erreur de création d’une session Stripe test.'); res.status(502).send('Session de test indisponible. Réessayez avec la même offre ou vérifiez la configuration.'); }
});
app.get('/app/projets/:id/editeur', requireAuth, (req, res) => {
  const p = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!p) return res.status(404).send('Projet introuvable.');
  const secs = E.sections(p.id);
  const fields = (s = {}) => `<label>Titre<input name="title" value="${L.esc(s.title || '')}" maxlength="200" required></label><label>Texte<textarea name="text" maxlength="3000">${L.esc(s.text || '')}</textarea></label><label>Couleur<input type="color" name="color" value="${L.esc(/^#[0-9a-f]{6}$/i.test(s.color || '') ? s.color : '#18253c')}"></label><label>Image (URL HTTPS)<input name="image_url" value="${L.esc(s.image_url || '')}" placeholder="https://…"></label><label>Texte alternatif de l’image<input name="image_alt" maxlength="200" value="${L.esc(s.image_alt || '')}"></label><label>Texte du bouton (facultatif)<input name="button_text" maxlength="100" value="${L.esc(s.button_text || '')}"></label><label>Lien du bouton (HTTPS, chemin interne ou ancre)<input name="button_url" value="${L.esc(s.button_url || '')}"></label><label>Police<select name="font">${[['sans','Sans-serif'],['serif','Serif'],['mono','Monospace']].map(([k,v])=>`<option value="${k}" ${s.font === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label>Espacement intérieur (0 à 100 px)<input type="number" min="0" max="100" name="spacing" value="${Number.isInteger(s.spacing) && s.spacing >= 0 && s.spacing <= 100 ? s.spacing : 24}"></label>`;
  appPage(req, res, 'Éditeur de site', `<h1>Éditeur — ${L.esc(p.name)}</h1><p class="muted">Enregistrez chaque section avant de changer de page. Vous pouvez voir votre site directement dans le navigateur avec « Aperçu plein écran » ou télécharger le HTML.</p>
  <div class="cta-row"><a class="btn btn-primary" href="/app/projets/${p.id}/apercu">Aperçu plein écran</a><button class="btn btn-ghost" type="button" id="prevDesktop">Aperçu ordinateur</button><button class="btn btn-ghost" type="button" id="prevMobile">Aperçu mobile</button><a class="btn btn-ghost" href="/app/projets/${p.id}/telecharger-html">Télécharger le HTML</a><form method="POST" action="/app/projets/${p.id}/sections/annuler"><button class="btn" type="submit">Annuler la dernière modification</button></form><form method="POST" action="/app/projets/${p.id}/sections/retablir"><button class="btn" type="submit">Rétablir</button></form></div>
  <div class="card"><h3>Modèles prêts à ajouter en 1 clic</h3><div class="cta-row"><form method="POST" action="/app/projets/${p.id}/sections/modele"><input type="hidden" name="preset" value="accueil"><button class="btn btn-outline" type="submit">Ajouter une section Accueil</button></form><form method="POST" action="/app/projets/${p.id}/sections/modele"><input type="hidden" name="preset" value="services"><button class="btn btn-outline" type="submit">Ajouter une section Services</button></form><form method="POST" action="/app/projets/${p.id}/sections/modele"><input type="hidden" name="preset" value="apropos"><button class="btn btn-outline" type="submit">Ajouter une section À propos</button></form><form method="POST" action="/app/projets/${p.id}/sections/modele"><input type="hidden" name="preset" value="contact"><button class="btn btn-outline" type="submit">Ajouter une section Contact</button></form></div></div>
  ${req.query.historique ? msg('Aucune autre modification à ' + (req.query.historique === 'annuler' ? 'annuler.' : 'rétablir.'), false) : ''}
  <div id="preview" class="preview">${secs.map(E.renderSection).join('') || '<p class="muted">Ajoutez votre première section ci-dessous ou cliquez sur un modèle ci-dessus.</p>'}</div><h2>Sections</h2>
  ${secs.map(s => `<div class="card"><form method="POST" action="/app/projets/${p.id}/sections/${s.id}/modifier">${fields(s)}<button class="btn btn-primary" type="submit">Enregistrer</button></form><div class="cta-row"><form method="POST" action="/app/projets/${p.id}/sections/${s.id}/monter"><button class="btn" type="submit">↑ Monter</button></form><form method="POST" action="/app/projets/${p.id}/sections/${s.id}/descendre"><button class="btn" type="submit">↓ Descendre</button></form><form method="POST" action="/app/projets/${p.id}/sections/${s.id}/supprimer" onsubmit="return confirm('Supprimer cette section ?')"><button class="btn btn-danger" type="submit">Supprimer</button></form></div></div>`).join('')}
  <form method="POST" action="/app/projets/${p.id}/sections/ajouter" class="card"><h3>Ajouter une section</h3>${fields()}<button class="btn btn-primary" type="submit">Ajouter</button></form>`);
});
app.get('/app/projets/:id/apercu', requireAuth, (req, res) => {
  const p = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!p) return res.status(404).send('Projet introuvable.');
  const prefs = I18n.getPrefs(req);
  const secs = E.sections(p.id);
  const bar = I18n.localizeHtml(`<div class="preview-toolbar"><strong>Aperçu de votre site : ${L.esc(p.name)}</strong><div class="cta-row" style="margin:0"><a class="btn btn-primary" href="/app/projets/${p.id}/editeur">← Retour à l’éditeur</a><a class="btn btn-ghost" href="/app/projets/${p.id}/telecharger-html">Télécharger le HTML</a></div></div>`, prefs.lang);
  const rendered = secs.map(E.renderSection).join('') || `<section class="card"><p>${prefs.lang === 'en' ? 'No sections added yet. Go back to the editor to add a template block.' : 'Aucune section ajoutée pour le moment. Revenez dans l’éditeur pour ajouter un modèle prêt.'}</p></section>`;
  res.send(`<!doctype html><html lang="${L.esc(prefs.lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${L.esc(p.name)}</title><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/luxury.css"><style>.site-preview-wrap{max-width:1040px;margin:28px auto;padding:0 18px}.site-section{background:#ffffff;color:#141923;border-radius:12px;box-shadow:0 10px 30px rgba(20,25,35,.06);border:1px solid #d4c8b4}</style></head><body>${bar}<main class="site-preview-wrap">${rendered}</main></body></html>`);
});
app.get('/app/projets/:id/telecharger-html', requireAuth, (req, res) => {
  const p = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!p) return res.status(404).send('Projet introuvable.');
  res.set('Cache-Control', 'no-store');
  res.set('Content-Disposition', 'attachment; filename="site.html"');
  res.type('html').send(E.standalone(p, E.sections(p.id)));
});
// Toutes les mutations vérifient le propriétaire du projet et de la section.
app.use('/app/projets/:id/sections', requireAuth, (req, res, next) => {
  const project = db.prepare('SELECT id FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!project) return res.status(404).send('Projet introuvable.');
  const match = req.path.match(/^\/(\d+)\//);
  if (match && !db.prepare('SELECT id FROM site_sections WHERE id = ? AND project_id = ?').get(match[1], project.id)) return res.status(404).send('Section introuvable.');
  next();
});
const SECTION_PRESETS = {
  fr: {
    accueil: { title: 'Bienvenue chez nous', text: 'Découvrez notre savoir-faire, nos valeurs et un accompagnement attentif et transparent.', color: '#18253c', font: 'serif', spacing: 36, button_text: 'Nous contacter', button_url: '#contact' },
    services: { title: 'Nos prestations', text: '• Conseil personnalisé et écoute attentive\n• Devis clair et détaillé sans surprise\n• Suivi sérieux du début à la fin', color: '#825b16', font: 'sans', spacing: 28, button_text: '', button_url: '' },
    apropos: { title: 'À propos & confiance', text: 'Depuis plusieurs années, nous accompagnons nos clients avec patience, clarté et qualité d’exécution.', color: '#1b4332', font: 'serif', spacing: 28, button_text: '', button_url: '' },
    contact: { title: 'Contact & horaires', text: 'Ouvert du lundi au vendredi de 9 h à 18 h.\nAppelez-nous ou écrivez-nous pour convenir d’un rendez-vous.', color: '#18253c', font: 'sans', spacing: 28, button_text: 'Prendre rendez-vous', button_url: '#contact' }
  },
  en: {
    accueil: { title: 'Welcome to our studio', text: 'Discover our craftsmanship, transparent guidance and attentive service at your own pace.', color: '#18253c', font: 'serif', spacing: 36, button_text: 'Contact us', button_url: '#contact' },
    services: { title: 'Our services', text: '• Personal consultation and clear advice\n• Transparent written quote before starting\n• Dedicated follow-up from start to finish', color: '#825b16', font: 'sans', spacing: 28, button_text: '', button_url: '' },
    apropos: { title: 'About & trust', text: 'We pride ourselves on calm, dependable workmanship and straightforward communication.', color: '#1b4332', font: 'serif', spacing: 28, button_text: '', button_url: '' },
    contact: { title: 'Contact & hours', text: 'Open Monday to Friday, 9:00 AM to 6:00 PM.\nWrite or call anytime to arrange a convenient visit.', color: '#18253c', font: 'sans', spacing: 28, button_text: 'Book an appointment', button_url: '#contact' }
  }
};
app.post('/app/projets/:id/sections/modele', requireAuth, (req, res) => {
  const lang = I18n.getPrefs(req).lang === 'en' ? 'en' : 'fr';
  const preset = SECTION_PRESETS[lang][req.body.preset];
  if (!preset) return res.status(400).send('Modèle de section inconnu.');
  if (E.sections(req.params.id).length >= 30) return res.status(400).send('Maximum de 30 sections par projet.');
  E.mutate(req.params.id, () => {
    const max = db.prepare('SELECT COALESCE(MAX(ord),0) m FROM site_sections WHERE project_id = ?').get(req.params.id).m;
    db.prepare('INSERT INTO site_sections (project_id,title,text,color,ord,image_url,image_alt,button_text,button_url,font,spacing) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(req.params.id, preset.title, preset.text, preset.color, max + 1, '', '', preset.button_text, preset.button_url, preset.font, preset.spacing);
    return true;
  });
  res.redirect(`/app/projets/${req.params.id}/editeur`);
});
app.post('/app/projets/:id/sections/ajouter', requireAuth, (req, res) => {
  const data = E.validate(req.body);
  if (!data) return res.status(400).send('Section invalide. Vérifiez le titre, la couleur, les liens HTTPS et les champs du bouton.');
  if (E.sections(req.params.id).length >= 30) return res.status(400).send('Maximum de 30 sections par projet.');
  E.mutate(req.params.id, () => {
    const max = db.prepare('SELECT COALESCE(MAX(ord),0) m FROM site_sections WHERE project_id = ?').get(req.params.id).m;
    db.prepare('INSERT INTO site_sections (project_id,title,text,color,ord,image_url,image_alt,button_text,button_url,font,spacing) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(req.params.id,data.title,data.text,data.color,max+1,data.image_url,data.image_alt,data.button_text,data.button_url,data.font,data.spacing);
    return true;
  });
  res.redirect(`/app/projets/${req.params.id}/editeur`);
});
app.post('/app/projets/:id/sections/:sid/modifier', requireAuth, (req, res) => {
  const data = E.validate(req.body);
  if (!data) return res.status(400).send('Section invalide. Vérifiez le titre, la couleur, les liens HTTPS et les champs du bouton.');
  E.mutate(req.params.id, () => !!db.prepare('UPDATE site_sections SET title=?,text=?,color=?,image_url=?,image_alt=?,button_text=?,button_url=?,font=?,spacing=? WHERE id=? AND project_id=?').run(data.title,data.text,data.color,data.image_url,data.image_alt,data.button_text,data.button_url,data.font,data.spacing,req.params.sid,req.params.id).changes);
  res.redirect(`/app/projets/${req.params.id}/editeur`);
});
app.post('/app/projets/:id/sections/:sid/supprimer', requireAuth, (req, res) => {
  E.mutate(req.params.id, () => !!db.prepare('DELETE FROM site_sections WHERE id=? AND project_id=?').run(req.params.sid,req.params.id).changes);
  res.redirect(`/app/projets/${req.params.id}/editeur`);
});
for (const [action, dir] of [['monter', -1], ['descendre', 1]]) {
  app.post(`/app/projets/:id/sections/:sid/${action}`, requireAuth, (req, res) => {
    E.mutate(req.params.id, () => {
      const rows = E.sections(req.params.id), i = rows.findIndex(s => String(s.id) === req.params.sid), other = rows[i + dir];
      if (i < 0 || !other) return false;
      // Renumérotation stable même si les anciennes sections ont des ordres identiques.
      [rows[i], rows[i+dir]] = [rows[i+dir], rows[i]];
      const update = db.prepare('UPDATE site_sections SET ord = ? WHERE id = ? AND project_id = ?');
      rows.forEach((s,j)=>update.run(j+1,s.id,req.params.id));
      return true;
    });
    res.redirect(`/app/projets/${req.params.id}/editeur`);
  });
}
for (const [action, dir] of [['annuler', -1], ['retablir', 1]]) {
  app.post(`/app/projets/:id/sections/${action}`, requireAuth, (req, res) => {
    const ok = E.history(req.params.id, dir);
    res.redirect(`/app/projets/${req.params.id}/editeur${ok ? '' : '?historique=' + action}`);
  });
}
// Gestion des projets internes, distincte des demandes de site.
app.get('/app/gestion-projets', requireAuth, (req, res) => {
  let filters;
  try { filters = W.parseFilters(req.query, { status: W.MGMT_STATUSES }); }
  catch { return res.status(400).send('Filtres de projets invalides.'); }
  const today = new Date().toISOString().slice(0, 10);
  const all = db.prepare('SELECT * FROM mgmt_projects WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  const taskStmt = db.prepare('SELECT * FROM tasks WHERE project_id = ? ORDER BY id DESC');
  const enriched = all.map(p => ({ ...p, tasks: taskStmt.all(p.id) }));
  const qNorm = W.normalize(filters.q);
  const found = enriched.filter(p => (!filters.status || p.status === filters.status) && (!qNorm || W.normalize(p.name).includes(qNorm) || p.tasks.some(t => W.normalize(t.title).includes(qNorm))));
  const result = W.paginate(found, filters.page, all.length);
  const option = (value, label, selected) => `<option value="${L.esc(value)}" ${selected === value ? 'selected' : ''}>${L.esc(label)}</option>`;
  const pageLink = n => '/app/gestion-projets?' + new URLSearchParams({ q: filters.q, status: filters.status, page: String(n) }).toString();
  const pagination = result.pages > 1 ? `<nav class="quote-pagination" aria-label="Pages de projets">${result.page > 1 ? `<a class="btn" href="${L.esc(pageLink(result.page - 1))}">← Page précédente</a>` : ''}<span>Page ${result.page} / ${result.pages}</span>${result.page < result.pages ? `<a class="btn" href="${L.esc(pageLink(result.page + 1))}">Page suivante →</a>` : ''}</nav>` : '';
  appPage(req, res, 'Projets et tâches', `<h1>Projets et tâches</h1><p class="muted">Suivi interne manuel. Dates en UTC ; aucun rappel automatique.</p>
  <form method="POST" action="/app/gestion-projets/ajouter" class="card"><h2>Nouveau projet</h2><label>Nom<input name="name" maxlength="120" required></label><label>Échéance (UTC, facultatif)<input type="date" name="deadline"></label><button class="btn btn-primary" type="submit">Créer</button></form>
  <form method="GET" action="/app/gestion-projets" class="card quote-search"><div><span class="section-index">VOTRE SUIVI</span><h2>Retrouver un projet ou une tâche</h2></div><div class="search-two"><label>Rechercher<input name="q" type="search" maxlength="160" value="${L.esc(filters.q)}" placeholder="Nom du projet ou d’une tâche"></label><label>Statut<select name="status">${option('', 'Tous', filters.status)}${W.MGMT_STATUSES.map(x => option(x, x, filters.status)).join('')}</select></label></div><div class="cta-row"><button class="btn btn-primary" type="submit">Filtrer</button><a class="btn" href="/app/gestion-projets">Effacer les filtres</a></div><p role="status">${result.count} projet(s) sur ${result.total} · page ${result.page} / ${result.pages}</p></form>
  ${result.rows.map(p => {
    const doneCount = p.tasks.filter(t => t.done).length;
    const overdue = p.deadline && W.isRealDate(p.deadline) && p.deadline < today && p.status !== 'terminé';
    return `<div class="card"><h2>${L.esc(p.name)}</h2><p>Échéance : ${L.esc(p.deadline ? frDate(p.deadline) + ' (UTC)' : 'non définie')}${overdue ? ' — en retard' : ''} · Statut : ${L.esc(p.status)} · Avancement : ${doneCount} / ${p.tasks.length} tâche(s)</p>
    <details><summary>Modifier le projet</summary><form method="POST" action="/app/gestion-projets/${p.id}/modifier"><label>Nom<input name="name" maxlength="120" value="${L.esc(p.name)}" required></label><label>Échéance (UTC)<input type="date" name="deadline" value="${L.esc(p.deadline)}"></label><button class="btn">Enregistrer</button></form></details>
    <form method="POST" action="/app/gestion-projets/${p.id}/statut" class="inline-action-form"><label>Statut<select name="status">${W.MGMT_STATUSES.map(x => `<option ${p.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label><button class="btn" type="submit">Enregistrer le statut</button></form>
    <h3>Tâches</h3>${p.tasks.map(t => {
      const taskOverdue = !t.done && t.due && W.isRealDate(t.due) && t.due < today;
      return `<div class="card"><p>${t.done ? '✓' : '○'} ${L.esc(t.title)} · Échéance : ${L.esc(t.due ? frDate(t.due) + ' (UTC)' : 'non définie')}${taskOverdue ? ' — en retard' : ''}</p><details><summary>Modifier la tâche</summary><form method="POST" action="/app/gestion-projets/${p.id}/taches/${t.id}/modifier"><label>Titre<input name="title" maxlength="200" value="${L.esc(t.title)}" required></label><label>Échéance (UTC)<input type="date" name="due" value="${L.esc(t.due)}"></label><button class="btn">Enregistrer</button></form></details><div class="cta-row"><form method="POST" action="/app/gestion-projets/${p.id}/taches/${t.id}/basculer"><button class="btn" type="submit">${t.done ? 'Marquer à faire' : 'Marquer terminée'}</button></form><form method="POST" action="/app/gestion-projets/${p.id}/taches/${t.id}/supprimer" onsubmit="return confirm('Supprimer cette tâche ?')"><button class="btn btn-danger" type="submit">Supprimer la tâche</button></form></div></div>`;
    }).join('') || '<p>Aucune tâche.</p>'}
    <form method="POST" action="/app/gestion-projets/${p.id}/taches"><label>Nouvelle tâche<input name="title" maxlength="200" required></label><label>Échéance (UTC, facultatif)<input type="date" name="due"></label><button class="btn" type="submit">Ajouter la tâche</button></form>
    <form method="POST" action="/app/gestion-projets/${p.id}/supprimer" onsubmit="return confirm('Supprimer ce projet et ses tâches ?')"><button class="btn btn-danger" type="submit">Supprimer le projet</button></form></div>`;
  }).join('') || (result.total ? '<p>Aucun projet ne correspond à ces filtres.</p>' : '<p>Aucun projet.</p>')}${pagination}`);
});
function ownedMgmt(req, res, next) {
  const p = db.prepare('SELECT id FROM mgmt_projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!p) return res.status(404).send('Projet introuvable.');
  next();
}
app.post('/app/gestion-projets/ajouter', requireAuth, (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const deadline = typeof req.body.deadline === 'string' ? req.body.deadline : '';
  if (!name || name.length > 120 || (deadline && !W.isRealDate(deadline))) return res.status(400).send('Nom ou échéance invalide.');
  db.prepare('INSERT INTO mgmt_projects (user_id, name, deadline) VALUES (?, ?, ?)').run(req.user.id, name, deadline);
  res.redirect('/app/gestion-projets');
});
app.post('/app/gestion-projets/:id/modifier', requireAuth, ownedMgmt, (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const deadline = typeof req.body.deadline === 'string' ? req.body.deadline : '';
  if (!name || name.length > 120 || (deadline && !W.isRealDate(deadline))) return res.status(400).send('Nom ou échéance invalide.');
  db.prepare('UPDATE mgmt_projects SET name = ?, deadline = ? WHERE id = ? AND user_id = ?').run(name, deadline, req.params.id, req.user.id);
  res.redirect('/app/gestion-projets');
});
app.post('/app/gestion-projets/:id/statut', requireAuth, ownedMgmt, (req, res) => {
  if (!W.MGMT_STATUSES.includes(req.body.status)) return res.status(400).send('Statut invalide.');
  db.prepare('UPDATE mgmt_projects SET status = ? WHERE id = ? AND user_id = ?').run(req.body.status, req.params.id, req.user.id);
  res.redirect('/app/gestion-projets');
});
app.post('/app/gestion-projets/:id/taches', requireAuth, ownedMgmt, (req, res) => {
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  const due = typeof req.body.due === 'string' ? req.body.due : '';
  if (!title || title.length > 200 || (due && !W.isRealDate(due))) return res.status(400).send('Tâche ou échéance invalide.');
  db.prepare('INSERT INTO tasks (project_id, title, due) VALUES (?, ?, ?)').run(req.params.id, title, due);
  res.redirect('/app/gestion-projets');
});
app.post('/app/gestion-projets/:id/taches/:tid/modifier', requireAuth, ownedMgmt, (req, res) => {
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  const due = typeof req.body.due === 'string' ? req.body.due : '';
  if (!title || title.length > 200 || (due && !W.isRealDate(due))) return res.status(400).send('Tâche ou échéance invalide.');
  const result = db.prepare('UPDATE tasks SET title = ?, due = ? WHERE id = ? AND project_id = ?').run(title, due, req.params.tid, req.params.id);
  if (!result.changes) return res.status(404).send('Tâche introuvable.');
  res.redirect('/app/gestion-projets');
});
app.post('/app/gestion-projets/:id/taches/:tid/basculer', requireAuth, ownedMgmt, (req, res) => {
  const result = db.prepare('UPDATE tasks SET done = 1 - done WHERE id = ? AND project_id = ?').run(req.params.tid, req.params.id);
  if (!result.changes) return res.status(404).send('Tâche introuvable.');
  res.redirect('/app/gestion-projets');
});
app.post('/app/gestion-projets/:id/taches/:tid/supprimer', requireAuth, ownedMgmt, (req, res) => {
  const result = db.prepare('DELETE FROM tasks WHERE id = ? AND project_id = ?').run(req.params.tid, req.params.id);
  if (!result.changes) return res.status(404).send('Tâche introuvable.');
  res.redirect('/app/gestion-projets');
});
app.post('/app/gestion-projets/:id/supprimer', requireAuth, ownedMgmt, (req, res) => {
  db.exec('BEGIN');
  try { db.prepare('DELETE FROM tasks WHERE project_id = ?').run(req.params.id); db.prepare('DELETE FROM mgmt_projects WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id); db.exec('COMMIT'); }
  catch (err) { db.exec('ROLLBACK'); throw err; }
  res.redirect('/app/gestion-projets');
});
// CRM
app.get('/app/clients', requireAuth, (req, res) => {
  let filters;
  try { filters = W.parseFilters(req.query, { status: W.CLIENT_STATUSES, followup: W.CLIENT_FOLLOWUPS }); }
  catch { return res.status(400).send('Filtre invalide.'); }
  const today = new Date().toISOString().slice(0, 10);
  const all = db.prepare("SELECT * FROM clients WHERE user_id = ? ORDER BY CASE WHEN followup_date = '' THEN 1 ELSE 0 END, followup_date, id DESC").all(req.user.id);
  const qNorm = W.normalize(filters.q);
  const found = all.filter(c => (!filters.status || c.status === filters.status) && (!filters.followup || W.followupBucket(c, today) === filters.followup) && (!qNorm || [c.name, c.company, c.email, c.phone, c.notes].some(v => W.normalize(v).includes(qNorm))));
  const result = W.paginate(found, filters.page, all.length);
  const option = (value, label, selected) => `<option value="${L.esc(value)}" ${selected === value ? 'selected' : ''}>${L.esc(label)}</option>`;
  const pageLink = n => '/app/clients?' + new URLSearchParams({ q: filters.q, status: filters.status, followup: filters.followup, page: String(n) }).toString();
  const pagination = result.pages > 1 ? `<nav class="quote-pagination" aria-label="Pages de clients">${result.page > 1 ? `<a class="btn" href="${L.esc(pageLink(result.page - 1))}">← Page précédente</a>` : ''}<span>Page ${result.page} / ${result.pages}</span>${result.page < result.pages ? `<a class="btn" href="${L.esc(pageLink(result.page + 1))}">Page suivante →</a>` : ''}</nav>` : '';
  appPage(req, res, 'Clients', `<h1>Clients et prospects</h1><p class="lead">Retrouvez vos contacts et gardez une prochaine action en vue.</p><p class="muted">Suivi manuel, dates en UTC : aucun email ni rappel automatique n’est envoyé.</p>
  <form method="GET" action="/app/clients" class="card quote-search"><div><span class="section-index">VOTRE SUIVI</span><h2>Rechercher</h2></div><div class="quote-search-fields"><label>Nom, entreprise, email ou téléphone<input name="q" type="search" maxlength="160" value="${L.esc(filters.q)}"></label><label>Statut<select name="status">${option('', 'Tous', filters.status)}${W.CLIENT_STATUSES.map(x => option(x, x, filters.status)).join('')}</select></label><label>Suivi (UTC)<select name="followup">${option('', 'Tous', filters.followup)}${option('en-retard', 'En retard', filters.followup)}${option('aujourdhui', 'Aujourd’hui', filters.followup)}${option('a-venir', 'À venir', filters.followup)}${option('aucun', 'Sans suivi', filters.followup)}</select></label></div><div class="cta-row"><button class="btn btn-primary" type="submit">Filtrer</button><a class="btn" href="/app/clients">Effacer les filtres</a></div><p role="status">${result.count} résultat(s) sur ${result.total} contact(s) · page ${result.page} / ${result.pages}</p></form>
  <details class="card"><summary>Ajouter un client ou prospect</summary><form method="POST" action="/app/clients/ajouter"><label>Nom<input name="name" maxlength="160" required></label><label>Email<input name="email" type="email"></label><label>Téléphone<input name="phone"></label><label>Entreprise<input name="company"></label><label>Notes<textarea name="notes"></textarea></label><button class="btn btn-primary" type="submit">Ajouter</button></form></details>
  ${result.rows.map(c => `<div class="card"><h3>${L.esc(c.name)}</h3><p>${L.esc(c.email)} · ${L.esc(c.phone)} · ${L.esc(c.company)} · Statut : ${L.esc(c.status)}</p><p>${L.esc(c.notes)}</p><div class="cta-row"><a class="btn btn-ghost" href="/app/devis/nouveau?client=${c.id}">Préparer un devis pour ce contact</a><a class="btn btn-ghost" href="/app/factures/nouveau?client=${c.id}">Préparer un projet de facture</a></div><div class="client-followup"><strong>Prochaine action :</strong> ${c.next_action ? `${L.esc(c.next_action)} · ${L.esc(c.followup_date)}${c.followup_date < today ? ' — en retard' : c.followup_date === today ? ' — aujourd’hui' : ''}` : 'aucune'}<form method="POST" action="/app/clients/${c.id}/suivi"><label>Action à réaliser<input name="next_action" maxlength="200" value="${L.esc(c.next_action)}" placeholder="Ex. : rappeler pour le devis"></label><label>Date de suivi (UTC)<input type="date" name="followup_date" value="${L.esc(c.followup_date)}"></label><button class="btn">Enregistrer le suivi</button><p class="muted">Effacez les deux champs pour retirer le suivi.</p></form></div><details><summary>Modifier le contact</summary><form method="POST" action="/app/clients/${c.id}/modifier"><label>Nom<input name="name" required maxlength="160" value="${L.esc(c.name)}"></label><label>Email<input name="email" type="email" value="${L.esc(c.email)}"></label><label>Téléphone<input name="phone" value="${L.esc(c.phone)}"></label><label>Entreprise<input name="company" value="${L.esc(c.company)}"></label><label>Notes<textarea name="notes">${L.esc(c.notes)}</textarea></label><label>Statut<select name="status">${W.CLIENT_STATUSES.map(x => `<option ${c.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label><button class="btn btn-primary">Enregistrer</button></form></details><form method="POST" action="/app/clients/${c.id}/supprimer" onsubmit="return confirm('Supprimer ce client ?')"><button class="btn btn-danger" type="submit">Supprimer</button></form></div>`).join('') || (result.total ? '<p>Aucun contact ne correspond à cette recherche.</p>' : '<p>Aucun contact.</p>')}${pagination}`);
});
function validFollowupDate(value) { return W.isRealDate(value); }
app.post('/app/clients/:id/suivi', requireAuth, (req, res) => {
  const action = req.body.next_action, date = req.body.followup_date;
  if (typeof action !== 'string' || action.length > 200 || typeof date !== 'string' || (!!action.trim() !== !!date) || (date && !validFollowupDate(date))) return res.status(400).send('Indiquez une action et une date valide, ou effacez les deux champs.');
  const result = db.prepare('UPDATE clients SET next_action = ?, followup_date = ? WHERE id = ? AND user_id = ?').run(action.trim(), date, req.params.id, req.user.id);
  if (!result.changes) return res.status(404).send('Contact introuvable.');
  res.redirect('/app/clients');
});
app.post('/app/clients/ajouter', requireAuth, (req, res) => {
  const { name = '', email = '', phone = '', company = '', notes = '' } = req.body;
  if ([name, email, phone, company, notes].some(x => typeof x !== 'string' || x.length > 5000) || [name, email, phone, company].some(x => /[\u0000-\u001f\u007f]/.test(x)) || !name.trim() || name.length > 160 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return res.status(400).send('Informations du contact invalides.');
  db.prepare('INSERT INTO clients (user_id, name, email, phone, company, notes) VALUES (?, ?, ?, ?, ?, ?)').run(req.user.id, name.trim(), email, phone, company, notes);
  res.redirect('/app/clients');
});
app.post('/app/clients/:id/modifier', requireAuth, (req, res) => {
  const { name, email = '', phone = '', company = '', notes = '', status } = req.body;
  if (typeof name !== 'string' || !name.trim() || name.length > 160 || !W.CLIENT_STATUSES.includes(status) || [email, phone, company, notes].some(x => typeof x !== 'string' || x.length > 5000) || [name, email, phone, company].some(x => /[\u0000-\u001f\u007f]/.test(x)) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return res.status(400).send('Informations du contact invalides.');
  const result = db.prepare('UPDATE clients SET name = ?, email = ?, phone = ?, company = ?, notes = ?, status = ? WHERE id = ? AND user_id = ?').run(name.trim(), email, phone, company, notes, status, req.params.id, req.user.id);
  if (!result.changes) return res.status(404).send('Contact introuvable.');
  res.redirect('/app/clients');
});
app.post('/app/clients/:id/supprimer', requireAuth, (req, res) => {
  db.prepare('DELETE FROM clients WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.redirect('/app/clients');
});
// Devis & factures
function docPage(req, res, title, kind) {
  const table = kind === 'devis' ? 'quotes' : 'invoices';
  const all = db.prepare(`SELECT * FROM ${table} WHERE user_id = ? ORDER BY id DESC`).all(req.user.id);
  const today = new Date().toISOString().slice(0,10);
  let filters, result;
  if (kind==='devis') {
    try { filters=QuoteList.parse(req.query); } catch(e) { return res.status(400).send(e.message); }
    result=QuoteList.filter(all,filters,today);
  }
  const rows=result ? result.rows : all;
  const activeShares = kind === 'devis' ? new Set(db.prepare("SELECT quote_id FROM quote_shares WHERE user_id=? AND revoked_at='' AND expires_at>?").all(req.user.id,new Date().toISOString()).map(x=>x.quote_id)) : new Set();
  const form = kind === 'devis'
    ? `<p>Préparez un devis détaillé avec client, prestations, TVA et aperçu imprimable.</p><div class="cta-row"><a class="btn btn-primary" href="/app/devis/nouveau">+ Préparer un devis</a><a class="btn btn-ghost" href="/app/devis/profil">Profil de devis</a></div>`
    : `<p>Préparez un projet détaillé avec TVA et aperçu imprimable, sans émission.</p><a class="btn btn-primary" href="/app/factures/nouveau">+ Préparer un projet de facture</a><details class="card"><summary>Ancien formulaire de brouillon texte</summary><form method="POST" action="/app/factures/ajouter"><label>Titre<input name="title" required></label><label>Client (nom)<input name="client_name"></label><label>Lignes (une par ligne : description;quantité;prix)<textarea name="items" rows="4" placeholder="Prestation;1;100"></textarea></label><button class="btn btn-primary" type="submit">Créer un brouillon texte</button></form></details>`;
  const option=(value,label,selected)=>`<option value="${L.esc(value)}" ${selected===value?'selected':''}>${L.esc(label)}</option>`;
  const search=result ? `<form method="GET" action="/app/devis" class="card quote-search"><div><span class="section-index">VOTRE SUIVI</span><h2>Retrouver un devis</h2><p class="muted">Recherche par numéro, objet ou client. Dates de validité en UTC ; aucun rappel automatique.</p></div><div class="quote-search-fields"><label>Rechercher<input name="q" type="search" maxlength="160" value="${L.esc(filters.q)}" placeholder="Numéro, objet ou client"></label><label>Statut interne<select name="status">${option('','Tous',filters.status)}${QuoteList.STATUSES.map(x=>option(x,x,filters.status)).join('')}</select></label><label>Date de validité<select name="valid">${option('','Toutes',filters.valid)}${option('en-cours','Date non dépassée',filters.valid)}${option('expire','Date dépassée',filters.valid)}${option('inconnue','Date inconnue',filters.valid)}</select></label></div><div class="cta-row"><button class="btn btn-primary" type="submit">Filtrer</button><a class="btn" href="/app/devis">Effacer les filtres</a></div><p role="status">${result.count} résultat(s) sur ${result.total} devis · page ${result.page} / ${result.pages}</p></form>` : '';
  const pageLink=n=>'/app/devis?'+new URLSearchParams({q:filters.q,status:filters.status,valid:filters.valid,page:String(n)}).toString();
  const pagination=result && result.pages>1 ? `<nav class="quote-pagination" aria-label="Pages de devis">${result.page>1?`<a class="btn" href="${L.esc(pageLink(result.page-1))}">← Page précédente</a>`:''}<span>Page ${result.page} / ${result.pages}</span>${result.page<result.pages?`<a class="btn" href="${L.esc(pageLink(result.page+1))}">Page suivante →</a>`:''}</nav>` : '';
  appPage(req, res, title, `<h1>${title}</h1><p class="alert err">Brouillons uniquement : documents à vérifier et adapter aux obligations applicables avant toute utilisation. Aucun envoi automatique, service de signature certifiée ou facturation électronique n’est intégré.</p>${form}${search}
  ${rows.map(r => { if(kind==='factures' && r.details_json) return `<div class="card"><h3>${L.esc(r.number)} — ${L.esc(r.title)}</h3><p>Client : ${L.esc(r.client_name || 'non renseigné')} · Total TTC : ${L.money(r.total)}</p><p class="muted">Projet non émis : référence interne, aucun paiement enregistré ni numéro légal attribué.</p><div class="cta-row"><a class="btn btn-ghost" href="/app/factures/${r.id}/apercu">Aperçu et impression</a><a class="btn btn-ghost" href="/app/factures/${r.id}/modifier">Modifier</a><form method="POST" action="/app/factures/${r.id}/dupliquer"><button class="btn" type="submit">Dupliquer</button></form></div></div>`; const items = JSON.parse(r.items || '[]'); const detailed=kind==='devis' && !!r.details_json; const linked=activeShares.has(r.id); const validity=kind==='devis'?QuoteList.validity(r,today):null; return `<div class="card"><h3>${L.esc(r.number)} — ${L.esc(r.title)}</h3><p>Client : ${L.esc(r.client_name || 'non renseigné')} · Total ${detailed?'TTC':''} : ${L.money(r.total)} · Statut interne : ${L.esc(r.status)}</p>${kind==='devis'?`<p class="quote-validity">${validity.date ? `Valable jusqu’au ${L.esc(validity.date.split('-').reverse().join('/'))} (UTC)${validity.type==='expire'?' · date dépassée':''}` : 'Date de validité inconnue'}</p>`:''}${detailed ? '<p class="muted">Statut interne, manuel ou mis à jour après réponse par lien : aucune identité n’est vérifiée et aucun envoi automatique n’est effectué. Marquer envoyé ou accepté bloque toute modification ; vous pouvez dupliquer.</p>' : `<ul>${items.map(i => `<li>${L.esc(i.d)} × ${i.q} = ${L.money(i.q * i.p)}</li>`).join('')}</ul>`}<div class="cta-row">${detailed?`<a class="btn btn-ghost" href="/app/devis/${r.id}/apercu">Aperçu et impression</a><a class="btn btn-ghost" href="/app/devis/${r.id}/partage">Partage et réponses</a><a class="btn btn-ghost" href="/app/factures/nouveau?devis=${r.id}">Préparer un projet de facture</a>${r.status==='brouillon'&&!linked?`<a class="btn btn-ghost" href="/app/devis/${r.id}/modifier">Modifier</a>`:linked?'<span class="muted">Devis verrouillé : lien actif.</span>':''}<form method="POST" action="/app/devis/${r.id}/dupliquer"><button class="btn" type="submit">Dupliquer</button></form>`:`<a class="btn btn-ghost" href="/app/${kind}/${r.id}/telecharger">Télécharger</a>`}<form method="POST" action="/app/${kind}/${r.id}/statut"><label>Statut manuel<select name="status"><option ${r.status === 'brouillon' ? 'selected' : ''} ${detailed && r.status!=='brouillon'?'disabled':''}>brouillon</option><option ${r.status === 'envoyé' ? 'selected' : ''} ${detailed && r.status==='accepté'?'disabled':''}>envoyé</option><option ${r.status === 'accepté' ? 'selected' : ''}>accepté</option>${detailed?'':`<option ${r.status === 'payé' ? 'selected' : ''}>payé</option>`}</select></label><button class="btn btn-primary" type="submit">Mettre à jour</button></form></div></div>`; }).join('') || (result && result.total ? '<p>Aucun devis ne correspond à ces filtres.</p>' : '<p>Aucun document.</p>')}${pagination}`);
}
// Les nouveaux devis détaillés restent des brouillons : l'aperçu est privé et non certifié.
function getQuoteProfile(userId) { return db.prepare('SELECT issuer_name,issuer_address,issuer_siren,issuer_vat,payment_terms,tax_mode FROM quote_profiles WHERE user_id=?').get(userId) || {}; }
app.get('/app/devis/profil',requireAuth,(req,res)=>appPage(req,res,'Profil de devis',QuotePages.profile({details:getQuoteProfile(req.user.id),saved:req.query.ok==='1',deleted:req.query.efface==='1'})));
app.post('/app/devis/profil',requireAuth,(req,res)=>{
  let d;try { d=QuoteProfile.parse(req.body); } catch(e) { res.status(400);return appPage(req,res,'Profil de devis',QuotePages.profile({details:QuoteProfile.recover(req.body),error:e.message})); }
  db.prepare(`INSERT INTO quote_profiles (user_id,issuer_name,issuer_address,issuer_siren,issuer_vat,payment_terms,tax_mode) VALUES (?,?,?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET issuer_name=excluded.issuer_name,issuer_address=excluded.issuer_address,issuer_siren=excluded.issuer_siren,issuer_vat=excluded.issuer_vat,payment_terms=excluded.payment_terms,tax_mode=excluded.tax_mode`).run(req.user.id,d.issuer_name,d.issuer_address,d.issuer_siren,d.issuer_vat,d.payment_terms,d.tax_mode);
  res.redirect('/app/devis/profil?ok=1');
});
app.post('/app/devis/profil/effacer',requireAuth,(req,res)=>{
  db.prepare('DELETE FROM quote_profiles WHERE user_id=?').run(req.user.id);res.redirect('/app/devis/profil?efface=1');
});
app.get('/app/devis/nouveau', requireAuth, (req,res) => {
  const details=getQuoteProfile(req.user.id);let clientPrefilled=false;
  if (req.query.client !== undefined) {
    if (typeof req.query.client!=='string' || !/^[1-9]\d{0,14}$/.test(req.query.client)) return res.status(404).send('Contact introuvable.');
    const client=db.prepare('SELECT name FROM clients WHERE id=? AND user_id=?').get(req.query.client,req.user.id);
    if (!client) return res.status(404).send('Contact introuvable.');
    details.client_name=client.name;clientPrefilled=true;
  }
  appPage(req,res,'Préparer un devis',QuotePages.form({details,clientPrefilled}));
});
// Aperçu calculé sans enregistrement ; le même moteur sert au devis final.
app.post('/app/devis/calculer',requireAuth,(req,res)=>{
  try { const totals=Quote.calculate(req.body);res.json({ht:L.money(totals.total_ht_cents/100),tax:L.money(totals.total_tax_cents/100),ttc:L.money(totals.total_ttc_cents/100)}); }
  catch(e) { res.status(400).json({error:e.message}); }
});
app.post('/app/devis/creer', requireAuth, (req,res) => {
  let details; try { details=Quote.parse(req.body); } catch(e) { res.status(400);return appPage(req,res,'Préparer un devis',QuotePages.form({details:QuotePages.recover(req.body),error:e.message})); }
  const number='DV-'+crypto.randomBytes(8).toString('hex').toUpperCase();
  const legacy=details.lines.map(l=>({d:l.description,q:Number(l.quantity),p:l.unit_price_cents/100}));
  const row=db.prepare("INSERT INTO quotes (user_id,number,title,items,total,client_name,status,details_json) VALUES (?,?,?,?,?,?,'brouillon',?)").run(req.user.id,number,details.title,JSON.stringify(legacy),details.total_ttc_cents/100,details.client_name,JSON.stringify(details));
  res.redirect(`/app/devis/${row.lastInsertRowid}/apercu`);
});
function detailedQuote(req,res,next) {
  const row=db.prepare('SELECT * FROM quotes WHERE id=? AND user_id=?').get(req.params.id,req.user.id);
  if (!row || !row.details_json) return res.status(404).send('Devis détaillé introuvable.');
  try { req.quote=row; req.quoteDetails=JSON.parse(row.details_json); } catch { return res.status(500).send('Devis illisible.'); }
  next();
}
app.get('/app/devis/:id/apercu',requireAuth,detailedQuote,(req,res)=>appPage(req,res,'Aperçu du devis',QuotePages.preview(req.quote,req.quoteDetails)));
app.post('/app/devis/:id/dupliquer',requireAuth,detailedQuote,(req,res)=>{
  const number='DV-'+crypto.randomBytes(8).toString('hex').toUpperCase();
  const original=req.quote;
  const row=db.prepare("INSERT INTO quotes (user_id,number,title,items,total,client_name,status,details_json) VALUES (?,?,?,?,?,?,'brouillon',?)").run(req.user.id,number,original.title,original.items,original.total,original.client_name,original.details_json);
  res.redirect(`/app/devis/${row.lastInsertRowid}/modifier`);
});
function quoteVersion(quote) { return crypto.createHash('sha256').update(quote.details_json).digest('hex'); }
app.get('/app/devis/:id/modifier',requireAuth,detailedQuote,(req,res)=>{
  if (req.quote.status!=='brouillon' || QuoteSharing.list(req.quote.id,req.user.id).some(x=>!x.revoked_at && x.expires_at>new Date().toISOString())) return res.status(409).send('Le devis est verrouillé. Révoquez son lien actif avant modification ou dupliquez-le.');
  appPage(req,res,'Modifier un devis',QuotePages.form({details:req.quoteDetails,id:req.quote.id,version:quoteVersion(req.quote)}));
});
function quoteEditConflict(req,res) {
  res.status(409);return appPage(req,res,'Devis verrouillé',QuotePages.form({id:req.quote.id,details:QuotePages.recover(req.body),error:'Le devis a été verrouillé ou modifié entre-temps',locked:true}));
}
app.post('/app/devis/:id/modifier',requireAuth,detailedQuote,(req,res)=>{
  if (req.quote.status!=='brouillon' || QuoteSharing.list(req.quote.id,req.user.id).some(x=>!x.revoked_at && x.expires_at>new Date().toISOString()) || typeof req.body.version!=='string' || req.body.version!==quoteVersion(req.quote)) return quoteEditConflict(req,res);
  let details; try { details=Quote.parse(req.body); } catch(e) { res.status(400);return appPage(req,res,'Modifier un devis',QuotePages.form({id:req.quote.id,details:QuotePages.recover(req.body),version:quoteVersion(req.quote),error:e.message})); }
  const legacy=details.lines.map(l=>({d:l.description,q:Number(l.quantity),p:l.unit_price_cents/100}));
  const updated=db.prepare("UPDATE quotes SET title=?,items=?,total=?,client_name=?,details_json=? WHERE id=? AND user_id=? AND status='brouillon' AND details_json=? AND NOT EXISTS (SELECT 1 FROM quote_shares s WHERE s.quote_id=quotes.id AND s.revoked_at='' AND s.expires_at>?)").run(details.title,JSON.stringify(legacy),details.total_ttc_cents/100,details.client_name,JSON.stringify(details),req.quote.id,req.user.id,req.quote.details_json,new Date().toISOString());
  if (!updated.changes) return quoteEditConflict(req,res);
  res.redirect(`/app/devis/${req.quote.id}/apercu`);
});
// Les liens sont communiqués manuellement. Leur secret n'est jamais stocké en clair.
app.get('/app/devis/:id/partage',requireAuth,detailedQuote,(req,res)=>{
  const shares=QuoteSharing.list(req.quote.id,req.user.id), now=new Date().toISOString();
  const active=shares.some(x=>!x.revoked_at && x.expires_at>now);
  const entries=shares.map(x=>`<li>Créé : ${L.esc(x.created_at)} · expiration : ${L.esc(x.expires_at)} · ${x.revoked_at?'révoqué':x.expires_at<=now?'expiré':'actif'}${x.responded_at?`<br>Accord déclaré par ${L.esc(x.response_name)} le ${L.esc(x.responded_at)} (UTC). Identité non vérifiée.`:'<br>Aucune réponse enregistrée.'}<br><a class="text-link" href="/app/devis/${req.quote.id}/partage/${x.id}/trace">Voir la version partagée</a>${!x.revoked_at?`<form method="POST" action="/app/devis/${req.quote.id}/partage/${x.id}/revoquer"><button class="btn" type="submit">Révoquer ce lien</button></form>`:''}</li>`).join('');
  const canShare=req.quote.status==='brouillon'&&!active;
  appPage(req,res,'Partager un devis',`<section class="wrap narrow"><a href="/app/devis">← Retour aux devis</a><h1>Partage du devis</h1><p>${L.esc(req.quote.number)} — ${L.esc(req.quote.title)}</p><p class="alert err">Fonction expérimentale : ce lien donne accès au devis à toute personne qui le possède. La réponse ne vérifie pas l’identité et n’est pas une signature électronique certifiée. Avant utilisation, vérifiez les obligations de votre activité et protégez les données.</p><p>La plateforme n’envoie aucun message. Le lien confidentiel s’affiche une seule fois, après création, et expire à la date de validité du devis ou après 30 jours maximum (UTC). Le devis est verrouillé pendant que le lien est actif : révoquez-le avant modification. Le lien est confidentiel : transmettez-le seulement au destinataire prévu, par un canal sûr et en HTTPS.</p>${process.env.DEMO_EPHEMERAL==='true'?'<p class="alert err">Démo temporaire : utilisez uniquement des données fictives. Les liens et réponses peuvent disparaître.</p>':''}${canShare?`<form method="POST" action="/app/devis/${req.quote.id}/partage"><button class="btn btn-primary">Créer un lien confidentiel</button></form>`:'<p>Pour créer un lien, utilisez un brouillon non partagé ; si nécessaire, révoquez le lien actif ou dupliquez le devis.</p>'}<h2>Historique des liens</h2><ul>${entries || '<li>Aucun lien créé.</li>'}</ul></section>`);
});
app.post('/app/devis/:id/partage',requireAuth,detailedQuote,(req,res)=>{
  try {
    const share=QuoteSharing.create(req.quote.id,req.user.id), url='/proposition/'+share.token;
    res.set('Referrer-Policy','strict-origin');
    appPage(req,res,'Lien confidentiel',`<section class="wrap narrow"><h1>Lien confidentiel créé</h1><p>Ce lien donne accès aux informations du devis à toute personne qui le possède. Il ne sera plus affiché après avoir quitté cette page. Ouvrez-le puis copiez l’adresse depuis votre navigateur pour la transmettre par votre propre moyen.</p><p>Expiration : ${L.esc(share.expires)} (UTC). Aucun message n’a été envoyé.</p><p><a class="btn btn-primary" href="${L.esc(url)}" target="_blank" rel="noopener noreferrer">Ouvrir le lien à copier ↗</a></p><a href="/app/devis/${req.quote.id}/partage">Revenir au suivi et révoquer le lien si nécessaire</a></section>`);
  } catch(e) { res.status(e.status || 500).send(e.status ? L.esc(e.message) : 'Impossible de créer le lien.'); }
});
app.get('/app/devis/:id/partage/:shareId/trace',requireAuth,detailedQuote,(req,res)=>{
  const row=db.prepare('SELECT snapshot,response_name,responded_at,created_at FROM quote_shares WHERE id=? AND quote_id=? AND user_id=?').get(req.params.shareId,req.quote.id,req.user.id);
  if (!row) return res.status(404).send('Version partagée introuvable.');
  let snapshot;try { snapshot=JSON.parse(row.snapshot); } catch { return res.status(500).send('Version partagée illisible.'); }
  const response=row.responded_at ? {response_name:row.response_name,responded_at:row.responded_at} : null;
  appPage(req,res,'Version partagée du devis',`<p class="alert err quote-public-warning">Instantané partagé le ${L.esc(row.created_at)} (UTC). ${response ? 'La réponse est déclarative et non certifiée.' : 'Aucune réponse n’a été enregistrée pour ce lien.'}</p><p class="quote-public-warning"><a href="/app/devis/${req.quote.id}/partage">← Retour au partage</a></p>${QuotePages.preview({number:snapshot.number},snapshot.details,{response})}`);
});
app.post('/app/devis/:id/partage/:shareId/revoquer',requireAuth,detailedQuote,(req,res)=>{
  try { QuoteSharing.revoke(req.quote.id,req.user.id,req.params.shareId);res.redirect(`/app/devis/${req.quote.id}/partage`); }
  catch(e) { res.status(e.status || 500).send(e.status ? L.esc(e.message) : 'Impossible de révoquer le lien.'); }
});
function publicQuote(req,res,next) {
  res.set('Referrer-Policy','strict-origin');res.set('X-Robots-Tag','noindex, nofollow, noarchive');
  const share=QuoteSharing.get(req.params.token);
  if (!share) return res.status(404).send('Lien indisponible ou expiré.');
  req.sharedQuote=share;next();
}
app.get('/proposition/:token',rateLimit,publicQuote,(req,res)=>{
  const share=req.sharedQuote;
  const response=share.responded_at
    ? `<div class="card quote-response"><h2>Réponse enregistrée</h2><p>Accord déclaré par ${L.esc(share.response_name)} le ${L.esc(share.responded_at)} (UTC). L’identité du déclarant n’a pas été vérifiée. Ce n’est pas une signature électronique certifiée.</p></div>`
    : `<form class="card quote-response" method="POST" action="/proposition/${L.esc(req.params.token)}/repondre"><h2>Répondre à ce devis</h2><p>Vous pouvez indiquer votre accord sur le document ci-dessus. Cet accord peut avoir des conséquences contractuelles. L’identité n’est pas vérifiée et ce procédé n’est pas une signature électronique certifiée.</p><label>Votre nom complet<input name="name" maxlength="160" required autocomplete="name"></label><label class="check"><input type="checkbox" name="confirmation" value="oui" required> Je déclare avoir pris connaissance de ce devis et indique mon accord.</label><button class="btn btn-primary" type="submit">Enregistrer mon accord</button><p class="muted">Aucun paiement n’est effectué. Pour une question ou une modification, contactez directement le professionnel.</p></form>`;
  page(req,res,'Devis partagé',`<section class="wrap narrow"><p class="alert err quote-public-warning">Document transmis à titre expérimental : vérifiez son contenu et les modalités avec le professionnel. Le document reste un brouillon non certifié.</p>${QuotePages.preview({number:share.document.number},share.document.details,{shared:true})}${response}</section>`);
});
app.post('/proposition/:token/repondre',rateLimit,publicQuote,(req,res)=>{
  try { QuoteSharing.respond(req.params.token,req.body.name,req.body.confirmation);res.redirect(`/proposition/${req.params.token}`); }
  catch(e) { res.status(e.status || 500).send(e.status ? L.esc(e.message) : 'Impossible d’enregistrer la réponse.'); }
});
app.get('/app/devis', requireAuth, (req, res) => docPage(req, res, 'Devis', 'devis'));
// Projets de facture privés : aucun document n'est émis, ni règlement enregistré.
app.get('/app/factures/nouveau',requireAuth,(req,res)=>{
  let details=getQuoteProfile(req.user.id);
  if (req.query.client!==undefined) {
    if(typeof req.query.client!=='string' || !/^[1-9]\d{0,14}$/.test(req.query.client)) return res.status(404).send('Contact introuvable.');
    const client=db.prepare('SELECT name FROM clients WHERE id=? AND user_id=?').get(req.query.client,req.user.id);
    if(!client) return res.status(404).send('Contact introuvable.');
    details.client_name=client.name;
  }
  if (req.query.devis!==undefined) {
    if(typeof req.query.devis!=='string' || !/^[1-9]\d{0,14}$/.test(req.query.devis)) return res.status(404).send('Devis introuvable.');
    const quote=db.prepare('SELECT number,details_json FROM quotes WHERE id=? AND user_id=?').get(req.query.devis,req.user.id);
    if(!quote || !quote.details_json) return res.status(404).send('Devis détaillé introuvable.');
    try { details=Invoice.fromQuote(quote,JSON.parse(quote.details_json)); } catch {return res.status(500).send('Devis illisible.');}
  }
  appPage(req,res,'Projet de facture',InvoicePages.form({details}));
});
function invoiceVersion(row){return crypto.createHash('sha256').update(row.details_json).digest('hex');}
function detailedInvoice(req,res,next){
  const row=db.prepare('SELECT * FROM invoices WHERE id=? AND user_id=?').get(req.params.id,req.user.id);
  if(!row || !row.details_json) return res.status(404).send('Projet introuvable.');
  try {req.invoice=row;req.invoiceDetails=JSON.parse(row.details_json);} catch {return res.status(500).send('Projet illisible.');}next();
}
app.post('/app/factures/creer',requireAuth,(req,res)=>{
  let d;try {d=Invoice.parse(req.body)} catch(e){res.status(400);return appPage(req,res,'Projet de facture',InvoicePages.form({details:Invoice.recover(req.body),error:e.message}));}
  const number='PF-'+crypto.randomBytes(8).toString('hex').toUpperCase(),legacy=d.lines.map(l=>({d:l.description,q:Number(l.quantity),p:l.unit_price_cents/100}));
  const row=db.prepare("INSERT INTO invoices (user_id,number,title,items,total,client_name,status,details_json) VALUES (?,?,?,?,?,?,'brouillon',?)").run(req.user.id,number,d.title,JSON.stringify(legacy),d.total_ttc_cents/100,d.client_name,JSON.stringify(d));
  res.redirect(`/app/factures/${row.lastInsertRowid}/apercu`);
});
app.get('/app/factures/:id/apercu',requireAuth,detailedInvoice,(req,res)=>appPage(req,res,'Projet de facture',InvoicePages.preview(req.invoice,req.invoiceDetails)));
app.get('/app/factures/:id/modifier',requireAuth,detailedInvoice,(req,res)=>appPage(req,res,'Modifier le projet',InvoicePages.form({id:req.invoice.id,details:req.invoiceDetails,version:invoiceVersion(req.invoice)})));
app.post('/app/factures/:id/modifier',requireAuth,detailedInvoice,(req,res)=>{
  const conflict=()=>{res.status(409);return appPage(req,res,'Projet modifié',InvoicePages.form({id:req.invoice.id,details:Invoice.recover(req.body),error:'Le projet a été modifié entre-temps.',locked:true}));};
  if(typeof req.body.version!=='string' || req.body.version!==invoiceVersion(req.invoice)) return conflict();
  let d;try {d=Invoice.parse(req.body)} catch(e){res.status(400);return appPage(req,res,'Modifier le projet',InvoicePages.form({id:req.invoice.id,details:Invoice.recover(req.body),error:e.message,version:invoiceVersion(req.invoice)}));}
  const legacy=d.lines.map(l=>({d:l.description,q:Number(l.quantity),p:l.unit_price_cents/100}));
  const updated=db.prepare('UPDATE invoices SET title=?,items=?,total=?,client_name=?,details_json=? WHERE id=? AND user_id=? AND details_json=?').run(d.title,JSON.stringify(legacy),d.total_ttc_cents/100,d.client_name,JSON.stringify(d),req.invoice.id,req.user.id,req.invoice.details_json);
  if(!updated.changes)return conflict();res.redirect(`/app/factures/${req.invoice.id}/apercu`);
});
app.post('/app/factures/:id/dupliquer',requireAuth,detailedInvoice,(req,res)=>{
  const original=req.invoice,number='PF-'+crypto.randomBytes(8).toString('hex').toUpperCase();
  const row=db.prepare("INSERT INTO invoices (user_id,number,title,items,total,client_name,status,details_json) VALUES (?,?,?,?,?,?,'brouillon',?)").run(req.user.id,number,original.title,original.items,original.total,original.client_name,original.details_json);
  res.redirect(`/app/factures/${row.lastInsertRowid}/modifier`);
});
app.get('/app/factures', requireAuth, (req, res) => docPage(req, res, 'Factures', 'factures'));
function addDoc(req, res, kind) {
  if (typeof req.body.items !== 'string') return res.status(400).send('Lignes invalides.');
  const items = req.body.items.split('\n').filter(l => l.trim()).map(l => { const [d, q, p] = l.split(';'); return { d: (d || '').trim(), q: q && q.trim() ? Number(q) : NaN, p: p && p.trim() ? Number(p) : NaN }; });
  const total = items.reduce((a, i) => a + i.q * i.p, 0);
  const table = kind === 'devis' ? 'quotes' : 'invoices';
  if (typeof req.body.title !== 'string' || !req.body.title.trim() || !items.length || !Number.isFinite(total) || items.some(i => !i.d || !Number.isFinite(i.q) || !Number.isFinite(i.p) || i.q <= 0 || i.p < 0)) return res.status(400).send('Document invalide.');
  const clientName = typeof req.body.client_name === 'string' ? req.body.client_name.trim().slice(0, 200) : '';
  const num = (kind === 'devis' ? 'DV-' : 'FC-') + crypto.randomBytes(8).toString('hex').toUpperCase();
  db.prepare(`INSERT INTO ${table} (user_id, number, title, items, total, client_name, status) VALUES (?, ?, ?, ?, ?, ?, 'brouillon')`).run(req.user.id, num, req.body.title.trim(), JSON.stringify(items), total, clientName);
  res.redirect(`/app/${kind}`);
}
app.post('/app/devis/ajouter', requireAuth, (req, res) => addDoc(req, res, 'devis'));
app.post('/app/factures/ajouter', requireAuth, (req, res) => addDoc(req, res, 'factures'));
function docStatus(req, res, kind) {
  const table = kind === 'devis' ? 'quotes' : 'invoices';
  if (!['brouillon', 'envoyé', 'accepté', 'payé'].includes(req.body.status)) return res.status(400).send('Statut invalide.');
  if (kind === 'factures') { const invoice=db.prepare('SELECT details_json FROM invoices WHERE id=? AND user_id=?').get(req.params.id,req.user.id); if(invoice?.details_json) return res.status(409).send('Ce projet n’est pas une facture émise : aucun statut de paiement n’est disponible.'); }
  if (kind === 'devis') {
    const doc=db.prepare('SELECT details_json,status FROM quotes WHERE id=? AND user_id=?').get(req.params.id,req.user.id);
    if (!doc) return res.status(404).send('Introuvable.');
    if (doc.details_json) {
      const allowed={brouillon:['brouillon','envoyé','accepté'],envoyé:['envoyé','accepté'],accepté:['accepté']};
      if (!allowed[doc.status]?.includes(req.body.status)) return res.status(409).send('Statut non disponible. Dupliquez le devis pour le modifier.');
      const result=db.prepare('UPDATE quotes SET status=? WHERE id=? AND user_id=? AND status=?').run(req.body.status,req.params.id,req.user.id,doc.status);
      if (!result.changes) return res.status(409).send('Le devis a changé. Rechargez la page.');
      return res.redirect('/app/devis');
    }
  }
  db.prepare(`UPDATE ${table} SET status = ? WHERE id = ? AND user_id = ?`).run(req.body.status, req.params.id, req.user.id);
  res.redirect(`/app/${kind}`);
}
app.post('/app/devis/:id/statut', requireAuth, (req, res) => docStatus(req, res, 'devis'));
app.post('/app/factures/:id/statut', requireAuth, (req, res) => docStatus(req, res, 'factures'));
function docDownload(req, res, kind) {
  const table = kind === 'devis' ? 'quotes' : 'invoices';
  const r = db.prepare(`SELECT * FROM ${table} WHERE id = ? AND user_id = ?`).get(req.params.id, req.user.id);
  if (!r) return res.status(404).send('Introuvable.');
  if (kind === 'devis' && r.details_json) return res.redirect(`/app/devis/${r.id}/apercu`);
  if (kind === 'factures' && r.details_json) return res.redirect(`/app/factures/${r.id}/apercu`);
  const items = JSON.parse(r.items || '[]');
  const txt = `BROUILLON NON CONFORME — ${kind === 'devis' ? 'DEVIS' : 'FACTURE'} ${r.number}\n${r.title}\nClient : ${r.client_name || 'non renseigné'}\n\n${items.map(i => `- ${i.d} x${i.q} = ${(i.q * i.p).toFixed(2)} EUR`).join('\n')}\n\nTotal : ${r.total.toFixed(2)} EUR\nStatut : ${r.status}\n\nDocument généré par PlateformePro. Vérifiez vos obligations comptables avant émission définitive.`;
  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${r.number}.txt"`);
  res.send(txt);
}
app.get('/app/devis/:id/telecharger', requireAuth, (req, res) => docDownload(req, res, 'devis'));
app.get('/app/factures/:id/telecharger', requireAuth, (req, res) => docDownload(req, res, 'factures'));
// Réservations : horaires UTC explicites, demandes publiques et gestion privée.
const WEEKDAYS = ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
const frDate = value => B.isRealDate(value) ? value.split('-').reverse().join('/') : (value || 'date inconnue');
function reservationServices(userId) { return db.prepare('SELECT * FROM booking_services WHERE user_id = ? ORDER BY active DESC, name ASC, id ASC').all(userId); }
function reservationForm({ services, values = {}, action = '/app/reservations/ajouter', submit = 'Ajouter la réservation', error = '' }) {
  const v = values;
  const serviceOptions = services.map(s => `<option value="${s.id}" ${String(v.service_id) === String(s.id) ? 'selected' : ''}>${L.esc(s.name)} · ${s.duration} min${s.active ? '' : ' (désactivé)'}</option>`).join('');
  const field = (key, label, max, required = false, type = 'text') => `<label>${label}<input name="${key}" type="${type}" maxlength="${max}" value="${L.esc(v[key] || '')}" ${required ? 'required' : ''}></label>`;
  return `${error ? `<p class="alert err" role="alert">${L.esc(error)}</p>` : ''}
  <form method="POST" action="${action}" class="card"><h3>Nouvelle réservation</h3>
  <label>Service configuré<select name="service_id" required><option value="">Choisir un service</option>${serviceOptions}</select></label>
  <div class="quote-grid">${field('client_name', 'Client', 200, true)}${field('email', 'Email (facultatif)', 254, false, 'email')}${field('phone', 'Téléphone (facultatif)', 40)}</div>
  <div class="quote-grid"><label>Date (UTC)<input name="date" type="date" value="${L.esc(v.date || '')}" required></label><label>Heure de début (UTC, multiple de 15 min)<input name="time" type="time" step="900" value="${L.esc(v.time || '')}" required></label></div>
  <label>Message du client / notes internes<textarea name="notes" maxlength="1000" rows="2">${L.esc(v.notes || '')}</textarea></label>
  <p class="muted">La durée vient du service choisi. Le créneau est vérifié contre les autres réservations en attente ou confirmées. Aucune notification n’est envoyée.</p>
  <button class="btn btn-primary" type="submit">${submit}</button></form>`;
}
function validContactFields(body) {
  const name = typeof body.client_name === 'string' ? body.client_name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
  if (!name || name.length > 200) return null;
  if (email.length > 254 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return null;
  if (phone.length > 40 || /[\u0000-\u001f\u007f]/.test(phone)) return null;
  if (notes.length > 1000) return null;
  return { name, email, phone, notes };
}
app.get('/app/reservations', requireAuth, (req, res) => {
  let filters;
  try { filters = ReservationList.parse(req.query); } catch { return res.status(400).send('Filtres invalides.'); }
  const today = new Date().toISOString().slice(0, 10);
  const all = db.prepare("SELECT * FROM reservations WHERE user_id = ? ORDER BY CASE WHEN date = '' THEN 1 ELSE 0 END, date ASC, time ASC, id ASC").all(req.user.id);
  const result = ReservationList.filter(all, filters, today);
  const services = reservationServices(req.user.id);
  const counts = Object.fromEntries(ReservationList.STATUSES.map(s => [s, all.filter(r => r.status === s).length]));
  const option = (value, label, selected) => `<option value="${L.esc(value)}" ${selected === value ? 'selected' : ''}>${L.esc(label)}</option>`;
  const search = `<form method="GET" action="/app/reservations" class="card quote-search"><div><span class="section-index">VOTRE SUIVI</span><h2>Retrouver une réservation</h2><p class="muted">Recherche par service, client, email ou téléphone. Dates en UTC ; aucun rappel automatique.</p></div><div class="quote-search-fields"><label>Rechercher<input name="q" type="search" maxlength="160" value="${L.esc(filters.q)}" placeholder="Service, client, email…"></label><label>Statut<select name="status">${option('', 'Tous', filters.status)}${ReservationList.STATUSES.map(s => option(s, s, filters.status)).join('')}</select></label><label>Période<select name="period">${option('', 'Toutes', filters.period)}${option('a-venir', 'À venir', filters.period)}${option('passees', 'Passées', filters.period)}${option('inconnue', 'Date inconnue', filters.period)}</select></label></div><div class="cta-row"><button class="btn btn-primary" type="submit">Filtrer</button><a class="btn" href="/app/reservations">Effacer les filtres</a></div><p role="status">${result.count} résultat(s) sur ${result.total} réservation(s) · page ${result.page} / ${result.pages} · en attente : ${counts['en attente']} · confirmées : ${counts['confirmée']}</p></form>`;
  const pageLink = n => '/app/reservations?' + new URLSearchParams({ q: filters.q, status: filters.status, period: filters.period, page: String(n) }).toString();
  const pagination = result.pages > 1 ? `<nav class="quote-pagination" aria-label="Pages de réservations">${result.page > 1 ? `<a class="btn" href="${L.esc(pageLink(result.page - 1))}">← Page précédente</a>` : ''}<span>Page ${result.page} / ${result.pages}</span>${result.page < result.pages ? `<a class="btn" href="${L.esc(pageLink(result.page + 1))}">Page suivante →</a>` : ''}</nav>` : '';
  const cards = result.rows.map(r => {
    const allowed = B.TRANSITIONS[r.status] || [r.status];
    const period = ReservationList.periodOf(r, today);
    const periodLabel = period === 'a-venir' ? 'à venir' : period === 'passees' ? 'passée' : 'date inconnue';
    return `<div class="card"><h3>${L.esc(r.service || 'Service non renseigné')}</h3><p>${L.esc(r.client_name || 'Client non renseigné')}${r.email ? ` · ${L.esc(r.email)}` : ''}${r.phone ? ` · ${L.esc(r.phone)}` : ''}<br>${L.esc(frDate(r.date))} ${L.esc(r.time || '')} UTC${r.duration ? ` · ${r.duration} min` : ''} · ${L.esc(r.status)} · ${periodLabel}</p>${r.notes ? `<p class="muted">${L.esc(r.notes)}</p>` : ''}<div class="cta-row"><a class="btn btn-ghost" href="/app/reservations/${r.id}">Détails et modification</a>${allowed.length > 1 ? `<form method="POST" action="/app/reservations/${r.id}/statut"><label>Statut<select name="status">${allowed.map(s => `<option ${s === r.status ? 'selected' : ''}>${L.esc(s)}</option>`).join('')}</select></label><button class="btn btn-primary" type="submit">Mettre à jour</button></form>` : '<span class="muted">Statut final : aucune transition.</span>'}</div></div>`;
  }).join('') || (result.total ? '<p>Aucune réservation ne correspond à ces filtres.</p>' : '<p>Aucune réservation.</p>');
  const structured = services.length ? reservationForm({ services }) : `<p class="alert err">Configurez d’abord un service dans <a href="/app/reservations/disponibilites">Disponibilités</a> pour créer une réservation structurée.</p>`;
  const legacy = `<details class="card"><summary>Ancien formulaire de réservation libre</summary><form method="POST" action="/app/reservations/ajouter"><label>Service<input name="service" required></label><label>Client<input name="client_name"></label><label>Date<input name="date" type="date"></label><label>Heure<input name="time" type="time"></label><button class="btn btn-primary" type="submit">Ajouter (ancien format)</button></form></details>`;
  appPage(req, res, 'Réservations', `<h1>Réservations</h1><p>Les horaires sont en UTC. <a href="/app/reservations/disponibilites">Configurer les services et la réservation publique</a></p>${structured}${legacy}${search}${cards}${pagination}`);
});
app.post('/app/reservations/ajouter', requireAuth, (req, res) => {
  // Nouveau format structuré (service_id) ; l’ancien format libre reste accepté pour compatibilité.
  if (req.body.service_id !== undefined) {
    const contact = validContactFields(req.body);
    const serviceId = typeof req.body.service_id === 'string' && /^\d+$/.test(req.body.service_id) ? Number(req.body.service_id) : null;
    const service = serviceId ? db.prepare('SELECT * FROM booking_services WHERE id = ? AND user_id = ?').get(serviceId, req.user.id) : null;
    const start = B.minutes(req.body.time);
    if (!contact || !service || !B.validPrivateDate(req.body.date) || start === null || start % B.STEP !== 0) return res.status(400).send('Réservation invalide : vérifiez le service, la date future et l’heure (multiple de 15 minutes).');
    const created = B.createPrivate(req.user.id, service, req.body.date, start, contact.name, contact.email, contact.phone, contact.notes);
    if (!created.ok) return res.status(409).send(created.reason === 'overlap' ? 'Ce créneau est déjà occupé.' : 'Réservation invalide.');
    return res.redirect(`/app/reservations/${created.id}`);
  }
  const { service = '', client_name = '', date = '', time = '' } = req.body;
  if ([service, client_name, date, time].some(x => typeof x !== 'string' || x.length > 200) || !service.trim() || (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) || (time && !/^\d{2}:\d{2}$/.test(time))) return res.status(400).send('Réservation invalide.');
  if (date) { const d = new Date(date + 'T00:00:00.000Z'); if (Number.isNaN(d.getTime()) || d.toISOString().slice(0,10) !== date) return res.status(400).send('Date invalide.'); }
  if (time && B.minutes(time) === null) return res.status(400).send('Heure invalide.');
  db.exec('BEGIN IMMEDIATE');
  try {
    if (date && time && B.overlapping(req.user.id, date, B.minutes(time), 15)) { db.exec('ROLLBACK'); return res.status(409).send('Ce créneau est déjà occupé.'); }
    db.prepare('INSERT INTO reservations (user_id, service, client_name, date, time) VALUES (?, ?, ?, ?, ?)').run(req.user.id, service.trim(), client_name, date, time);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  res.redirect('/app/reservations');
});
app.get('/app/reservations/disponibilites', requireAuth, (req, res) => {
  let setting = db.prepare('SELECT * FROM booking_settings WHERE user_id = ?').get(req.user.id);
  if (!setting) {
    db.prepare('INSERT OR IGNORE INTO booking_settings (user_id,token) VALUES (?,?)').run(req.user.id,crypto.randomBytes(24).toString('hex'));
    setting = db.prepare('SELECT * FROM booking_settings WHERE user_id = ?').get(req.user.id);
  }
  const services = db.prepare('SELECT * FROM booking_services WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  const hours = db.prepare('SELECT * FROM booking_hours WHERE user_id = ? ORDER BY weekday').all(req.user.id);
  const serviceCards = services.map(service => {
    const used = db.prepare('SELECT COUNT(*) AS n FROM reservations WHERE user_id = ? AND service_id = ?').get(req.user.id, service.id).n;
    return `<div class="card"><strong>${L.esc(service.name)}</strong> · ${service.duration} min · ${service.active ? 'actif' : 'désactivé'} · ${used} réservation(s)<details><summary>Modifier le service</summary><form method="POST" action="/app/reservations/services/${service.id}/modifier"><label>Nom<input name="name" maxlength="120" value="${L.esc(service.name)}" required></label><label>Durée en minutes (multiple de 15, de 15 à 480)<input name="duration" type="number" min="15" max="480" step="15" value="${service.duration}" required></label><button class="btn">Enregistrer</button></form></details><div class="cta-row"><form method="POST" action="/app/reservations/services/${service.id}/basculer"><button class="btn">${service.active ? 'Désactiver' : 'Activer'}</button></form>${used ? '<span class="muted">Suppression impossible : des réservations utilisent ce service.</span>' : `<form method="POST" action="/app/reservations/services/${service.id}/supprimer" onsubmit="return confirm('Supprimer ce service ?')"><button class="btn btn-danger" type="submit">Supprimer</button></form>`}</div></div>`;
  }).join('') || '<p>Aucun service.</p>';
  appPage(req, res, 'Disponibilités', `<h1>Réservation publique</h1><p>Fuseau UTC : les horaires ne sont pas convertis automatiquement à l’heure locale. Créneaux de 15 minutes, demandes jusqu’à 90 jours. Aucune notification email ni paiement n’est envoyé.</p><p>Statut : <strong>${setting.enabled ? 'activée' : 'désactivée'}</strong>.</p><p>Le lien est non répertorié, mais toute personne qui le possède peut envoyer une demande. Ne partagez pas de données sensibles.</p><p>${setting.enabled ? `<a class="btn" href="/reserver/${L.esc(setting.token)}">Ouvrir mon lien public</a>` : ''}</p><form method="POST" action="/app/reservations/publication"><input type="hidden" name="enabled" value="${setting.enabled ? '0' : '1'}"><button class="btn btn-primary">${setting.enabled ? 'Désactiver les demandes' : 'Activer les demandes'}</button></form>
  <form class="card" method="POST" action="/app/reservations/services"><h2>Ajouter un service</h2><label>Nom<input name="name" maxlength="120" required></label><label>Durée en minutes (multiple de 15, de 15 à 480)<input name="duration" type="number" min="15" max="480" step="15" value="30" required></label><button class="btn">Ajouter</button></form>
  ${serviceCards}
  <h2>Horaires hebdomadaires UTC</h2><p>Une plage par jour. Les rendez-vous existants en attente ou confirmés bloquent les créneaux.</p>${WEEKDAYS.map((day,n)=>{const h=hours.find(x=>x.weekday===n);return `<form class="card" method="POST" action="/app/reservations/horaires"><h3>${day}</h3><input type="hidden" name="weekday" value="${n}"><label>Début UTC<input name="start" type="time" step="900" value="${h ? B.time(h.start_minute) : '09:00'}"></label><label>Fin UTC<input name="end" type="time" step="900" value="${h ? B.time(h.end_minute) : '17:00'}"></label><label class="check"><input type="checkbox" name="enabled" value="1" ${h ? 'checked' : ''}> Disponible ce jour</label><button class="btn">Enregistrer</button></form>`}).join('')}`);
});
function ownedReservation(req, res, next) {
  const row = db.prepare('SELECT * FROM reservations WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!row) return res.status(404).send('Réservation introuvable.');
  req.reservation = row; next();
}
app.get('/app/reservations/:id', requireAuth, ownedReservation, (req, res) => {
  const r = req.reservation, services = reservationServices(req.user.id);
  const today = new Date().toISOString().slice(0, 10);
  const period = ReservationList.periodOf(r, today);
  const periodLabel = period === 'a-venir' ? 'à venir' : period === 'passees' ? 'passée' : 'date inconnue';
  const values = { service_id: r.service_id || '', client_name: r.client_name || '', email: r.email || '', phone: r.phone || '', date: r.date || '', time: r.time || '', notes: r.notes || '' };
  const edit = services.length ? reservationForm({ services, values, action: `/app/reservations/${r.id}/modifier`, submit: 'Enregistrer les modifications' }) : '<p class="alert err">Configurez un service pour modifier cette réservation.</p>';
  appPage(req, res, 'Détails de la réservation', `<div class="quote-heading"><span class="section-index">RÉSERVATIONS / UTC</span><h1>${L.esc(r.service || 'Réservation')}</h1><p>${L.esc(r.client_name || 'Client non renseigné')}${r.email ? ` · ${L.esc(r.email)}` : ''}${r.phone ? ` · ${L.esc(r.phone)}` : ''}<br>${L.esc(frDate(r.date))} ${L.esc(r.time || '')} UTC${r.duration ? ` · ${r.duration} min` : ''} · ${L.esc(r.status)} · ${periodLabel}</p><a href="/app/reservations">← Retour aux réservations</a></div>${r.notes ? `<p class="alert">${L.esc(r.notes)}</p>` : ''}${edit}`);
});
app.post('/app/reservations/:id/modifier', requireAuth, ownedReservation, (req, res) => {
  const contact = validContactFields(req.body);
  const serviceId = typeof req.body.service_id === 'string' && /^\d+$/.test(req.body.service_id) ? Number(req.body.service_id) : null;
  const service = serviceId ? db.prepare('SELECT * FROM booking_services WHERE id = ? AND user_id = ?').get(serviceId, req.user.id) : null;
  const start = B.minutes(req.body.time);
  if (!contact || !service || !B.isRealDate(req.body.date) || start === null || start % B.STEP !== 0) return res.status(400).send('Modification invalide : vérifiez le service, la date et l’heure (multiple de 15 minutes).');
  const updated = B.updateReservation(req.user.id, req.reservation.id, service, req.body.date, start, contact.name, contact.email, contact.phone, contact.notes);
  if (!updated.ok) return res.status(updated.reason === 'overlap' ? 409 : 400).send(updated.reason === 'overlap' ? 'Ce créneau est déjà occupé.' : 'Modification invalide.');
  res.redirect(`/app/reservations/${req.reservation.id}`);
});
app.post('/app/reservations/:id/statut', requireAuth, (req, res) => {
  if (!B.STATUSES.includes(req.body.status)) return res.status(400).send('Statut invalide.');
  const result = B.setStatus(req.user.id, req.params.id, req.body.status);
  if (!result.ok) {
    if (result.reason === 'notfound') return res.status(404).send('Réservation introuvable.');
    if (result.reason === 'overlap') return res.status(409).send('Ce créneau est déjà occupé.');
    return res.status(409).send('Transition de statut non autorisée.');
  }
  res.redirect('/app/reservations');
});
// Services et plages hebdomadaires ; toutes les heures sont explicitement UTC.
app.post('/app/reservations/publication', requireAuth, (req, res) => {
  if (!['0','1'].includes(req.body.enabled)) return res.status(400).send('Statut invalide.');
  const r = db.prepare('UPDATE booking_settings SET enabled = ? WHERE user_id = ?').run(Number(req.body.enabled),req.user.id);
  if (!r.changes) return res.status(400).send('Ouvrez les paramètres de réservation avant activation.');
  res.redirect('/app/reservations/disponibilites');
});
function validServiceFields(body) {
  const {name, duration} = body;
  if (typeof name !== 'string' || !name.trim() || name.length > 120 || typeof duration !== 'string' || !/^\d+$/.test(duration) || Number(duration) < 15 || Number(duration) > 480 || Number(duration)%15) return null;
  return { name: name.trim(), duration: Number(duration) };
}
app.post('/app/reservations/services', requireAuth, (req, res) => {
  const fields = validServiceFields(req.body);
  if (!fields) return res.status(400).send('Service ou durée invalide.');
  if (db.prepare('SELECT COUNT(*) AS n FROM booking_services WHERE user_id = ?').get(req.user.id).n >= 50) return res.status(400).send('Maximum de 50 services.');
  db.prepare('INSERT INTO booking_services (user_id,name,duration) VALUES (?,?,?)').run(req.user.id,fields.name,fields.duration);
  res.redirect('/app/reservations/disponibilites');
});
app.post('/app/reservations/services/:id/modifier', requireAuth, (req, res) => {
  const fields = validServiceFields(req.body);
  if (!fields) return res.status(400).send('Service ou durée invalide.');
  const r = db.prepare('UPDATE booking_services SET name = ?, duration = ? WHERE id = ? AND user_id = ?').run(fields.name, fields.duration, req.params.id, req.user.id);
  if (!r.changes) return res.status(404).send('Service introuvable.');
  res.redirect('/app/reservations/disponibilites');
});
app.post('/app/reservations/services/:id/supprimer', requireAuth, (req, res) => {
  const used = db.prepare('SELECT COUNT(*) AS n FROM reservations WHERE user_id = ? AND service_id = ?').get(req.user.id, req.params.id).n;
  if (used) return res.status(409).send('Suppression impossible : des réservations utilisent ce service. Désactivez-le.');
  const r = db.prepare('DELETE FROM booking_services WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (!r.changes) return res.status(404).send('Service introuvable.');
  res.redirect('/app/reservations/disponibilites');
});
app.post('/app/reservations/services/:id/basculer', requireAuth, (req, res) => {
  const r = db.prepare('UPDATE booking_services SET active = 1 - active WHERE id = ? AND user_id = ?').run(req.params.id,req.user.id);
  if (!r.changes) return res.status(404).send('Service introuvable.');
  res.redirect('/app/reservations/disponibilites');
});
app.post('/app/reservations/horaires', requireAuth, (req, res) => {
  const {weekday, start, end, enabled} = req.body;
  if (typeof weekday !== 'string' || !/^[0-6]$/.test(weekday) || (enabled !== undefined && enabled !== '1')) return res.status(400).send('Jour invalide.');
  if (!enabled) db.prepare('DELETE FROM booking_hours WHERE user_id = ? AND weekday = ?').run(req.user.id,Number(weekday));
  else {
    const a = B.minutes(start), b = B.minutes(end);
    if (a === null || b === null || a%15 || b%15 || a >= b) return res.status(400).send('Plage invalide : utilisez des multiples de 15 minutes.');
    db.prepare('INSERT INTO booking_hours (user_id,weekday,start_minute,end_minute) VALUES (?,?,?,?) ON CONFLICT(user_id,weekday) DO UPDATE SET start_minute=excluded.start_minute,end_minute=excluded.end_minute').run(req.user.id,Number(weekday),a,b);
  }
  res.redirect('/app/reservations/disponibilites');
});
function publicBooking(req, res, next) {
  res.set('X-Robots-Tag', 'noindex, nofollow'); res.set('Cache-Control', 'no-store');
  const setting = db.prepare("SELECT b.*, u.name, u.company FROM booking_settings b JOIN users u ON u.id=b.user_id WHERE b.token = ? AND b.enabled = 1").get(req.params.token);
  if (!setting) return res.status(404).send('Réservation indisponible.');
  req.booking = setting; next();
}
app.get('/reserver/:token', publicBooking, (req, res) => {
  const services = db.prepare('SELECT * FROM booking_services WHERE user_id = ? AND active = 1 ORDER BY name').all(req.booking.user_id);
  const service = services.find(s=>String(s.id) === req.query.service);
  const date = typeof req.query.date === 'string' ? req.query.date : '';
  const times = service && B.validDate(date) ? B.slots(req.booking.user_id,service,date) : [];
  const dest = `/reserver/${encodeURIComponent(req.booking.token)}`;
  page(req, res, 'Demander un rendez-vous', `<section class="wrap narrow"><h1>Demander un rendez-vous</h1><p>Professionnel : <strong>${L.esc(req.booking.company || req.booking.name || 'Professionnel')}</strong></p><p>Tous les horaires sont en UTC. Votre demande devra être confirmée par le professionnel ; aucun paiement ou email automatique n’est envoyé.</p>${req.query.ok ? msg('Demande enregistrée, en attente de confirmation.') : ''}${req.query.err ? msg('Créneau indisponible ou informations invalides. Choisissez un autre créneau.',false) : ''}<form method="GET" action="${dest}" class="card"><label>Service<select name="service" required><option value="">Choisir</option>${services.map(s=>`<option value="${s.id}" ${service?.id === s.id ? 'selected' : ''}>${L.esc(s.name)} · ${s.duration} min</option>`).join('')}</select></label><label>Date (UTC)<input type="date" name="date" value="${L.esc(date)}" required></label><button class="btn">Voir les créneaux</button></form>${service && B.validDate(date) ? (times.length ? `<form method="POST" action="${dest}" class="card"><input type="hidden" name="service" value="${service.id}"><input type="hidden" name="date" value="${L.esc(date)}"><label>Créneau UTC<select name="time" required>${times.map(t=>`<option>${t}</option>`).join('')}</select></label><label>Votre nom<input name="name" maxlength="120" required></label><label>Votre email<input type="email" name="email" maxlength="254" required></label><label>Téléphone (facultatif)<input name="phone" maxlength="40"></label><label>Message (facultatif)<textarea name="message" maxlength="1000" rows="3"></textarea></label><p>Ces informations sont transmises au professionnel pour traiter votre demande.</p><button class="btn btn-primary">Envoyer la demande</button></form>` : '<p>Aucun créneau disponible pour ce jour.</p>') : ''}</section>`);
});
app.post('/reserver/:token', rateLimit, publicBooking, (req, res) => {
  const dest = `/reserver/${encodeURIComponent(req.booking.token)}`;
  const {service, date, time, name, email, phone = '', message = ''} = req.body;
  if (typeof service !== 'string' || !/^\d+$/.test(service) || typeof name !== 'string' || !name.trim() || name.length > 120 || typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof phone !== 'string' || phone.length > 40 || /[\u0000-\u001f\u007f]/.test(phone) || typeof message !== 'string' || message.length > 1000 || B.minutes(time) === null || !B.validDate(date)) return res.redirect(dest+'?err=1');
  const row = db.prepare('SELECT * FROM booking_services WHERE id = ? AND user_id = ? AND active = 1').get(service,req.booking.user_id);
  if (!row || !B.reserve(req.booking.user_id,req.booking.token,row,date,B.minutes(time),name.trim(),email.trim(),phone.trim(),message.trim())) return res.redirect(dest+'?err=1');
  res.redirect(dest+'?ok=1');
});
// Boutique (catalogue et commandes internes uniquement)
app.get('/app/boutique', requireAuth, (req, res) => {
  let filters;
  try { filters = W.parseFilters(req.query, { category: null, stock: W.STOCK_FILTERS, order_status: W.ORDER_STATUSES }); }
  catch { return res.status(400).send('Filtres invalides.'); }
  const allProducts = db.prepare('SELECT * FROM products WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  const categories = [...new Set(allProducts.map(p => p.category).filter(Boolean))].sort((a, b) => W.normalize(a).localeCompare(W.normalize(b), 'fr'));
  if (filters.category && filters.category.length > 160) return res.status(400).send('Filtres invalides.');
  const qNorm = W.normalize(filters.q);
  const filtered = allProducts.filter(p => (!filters.category || p.category === filters.category) && (!filters.stock || (filters.stock === 'en-stock' && p.stock > 5) || (filters.stock === 'faible' && p.stock > 0 && p.stock <= 5) || (filters.stock === 'rupture' && p.stock === 0)) && (!qNorm || [p.name, p.category, p.description].some(x => W.normalize(x).includes(qNorm))));
  const prodRes = W.paginate(filtered, filters.page, allProducts.length);
  const allOrders = db.prepare('SELECT o.*, p.name AS product_name FROM orders o LEFT JOIN products p ON p.id = o.product_id AND p.user_id = o.user_id WHERE o.user_id = ? ORDER BY o.id DESC').all(req.user.id);
  const orders = allOrders.filter(o => !filters.order_status || o.status === filters.order_status);
  const lowStock = allProducts.filter(p => p.stock <= 5).length;
  const option = (value, label, selected) => `<option value="${L.esc(value)}" ${selected === value ? 'selected' : ''}>${L.esc(label)}</option>`;
  const pageLink = n => '/app/boutique?' + new URLSearchParams({ q: filters.q, category: filters.category, stock: filters.stock, order_status: filters.order_status, page: String(n) }).toString();
  const pagination = prodRes.pages > 1 ? `<nav class="quote-pagination" aria-label="Pages de produits">${prodRes.page > 1 ? `<a class="btn" href="${L.esc(pageLink(prodRes.page - 1))}">← Page précédente</a>` : ''}<span>Page ${prodRes.page} / ${prodRes.pages}</span>${prodRes.page < prodRes.pages ? `<a class="btn" href="${L.esc(pageLink(prodRes.page + 1))}">Page suivante →</a>` : ''}</nav>` : '';
  appPage(req, res, 'Boutique', `<h1>Catalogue de produits</h1><p>Gestion interne uniquement : aucune boutique publique ni paiement en ligne.</p>${req.query.err ? msg('Stock insuffisant ou produit introuvable.', false) : ''}${lowStock ? `<p class="alert err">${lowStock} produit(s) en stock faible ou rupture.</p>` : ''}
  <form method="POST" action="/app/boutique/produits/ajouter" class="card"><h3>Ajouter un produit</h3><label>Nom<input name="name" required maxlength="160"></label><label>Prix (€)<input name="price" type="number" step="0.01" min="0" required></label><label>Stock<input name="stock" type="number" min="0" value="0" required></label><label>Catégorie<input name="category" maxlength="160"></label><label>Description<textarea name="description" maxlength="5000"></textarea></label><button class="btn btn-primary" type="submit">Ajouter</button></form>
  <form method="GET" action="/app/boutique" class="card quote-search"><div><span class="section-index">VOTRE CATALOGUE</span><h2>Retrouver un produit</h2></div><div class="quote-search-fields"><label>Rechercher<input name="q" type="search" maxlength="160" value="${L.esc(filters.q)}" placeholder="Nom, catégorie ou description"></label><label>Catégorie<select name="category">${option('', 'Toutes', filters.category)}${categories.map(c => option(c, c, filters.category)).join('')}</select></label><label>Stock<select name="stock">${option('', 'Tous', filters.stock)}${option('en-stock', 'En stock (> 5)', filters.stock)}${option('faible', 'Stock faible (1–5)', filters.stock)}${option('rupture', 'Rupture (0)', filters.stock)}</select></label></div><label>Statut des commandes<select name="order_status">${option('', 'Toutes', filters.order_status)}${W.ORDER_STATUSES.map(s => option(s, s, filters.order_status)).join('')}</select></label><div class="cta-row"><button class="btn btn-primary" type="submit">Filtrer</button><a class="btn" href="/app/boutique">Effacer les filtres</a></div><p role="status">${prodRes.count} produit(s) sur ${prodRes.total} · page ${prodRes.page} / ${prodRes.pages}</p></form>
  ${prodRes.rows.map(p => {
    const stockLabel = p.stock === 0 ? 'rupture' : p.stock <= 5 ? 'stock faible' : 'en stock';
    return `<div class="card"><h3>${L.esc(p.name)}</h3><p>${L.money(p.price)} · Stock : ${p.stock} (${stockLabel})${p.category ? ` · ${L.esc(p.category)}` : ''}</p><p>${L.esc(p.description)}</p><details><summary>Modifier le produit</summary><form method="POST" action="/app/boutique/produits/${p.id}/modifier"><label>Nom<input name="name" value="${L.esc(p.name)}" required maxlength="160"></label><label>Prix (€)<input type="number" min="0" step="0.01" name="price" value="${p.price}" required></label><label>Stock<input type="number" min="0" name="stock" value="${p.stock}" required></label><label>Catégorie<input name="category" value="${L.esc(p.category)}" maxlength="160"></label><label>Description<textarea name="description" maxlength="5000">${L.esc(p.description)}</textarea></label><button class="btn" type="submit">Enregistrer</button></form></details><div class="cta-row"><form method="POST" action="/app/boutique/produits/${p.id}/commander" class="inline-action-form"><label>Quantité<input name="qty" type="number" min="1" max="${Math.max(1, p.stock)}" value="1" required></label><button class="btn btn-primary" type="submit" ${p.stock < 1 ? 'disabled' : ''}>Enregistrer une commande interne</button></form><form method="POST" action="/app/boutique/produits/${p.id}/dupliquer"><button class="btn" type="submit">Dupliquer</button></form><form method="POST" action="/app/boutique/produits/${p.id}/supprimer" onsubmit="return confirm('Supprimer ce produit ?')"><button class="btn btn-danger" type="submit">Supprimer</button></form></div></div>`;
  }).join('') || (prodRes.total ? '<p>Aucun produit ne correspond à ces filtres.</p>' : '<p>Aucun produit.</p>')}${pagination}
  <h2>Commandes internes (${orders.length})</h2>${orders.map(o => {
    const allowed = W.ORDER_TRANSITIONS[o.status] || [];
    return `<div class="card"><p>Commande #${o.id}${o.product_name ? ` · ${L.esc(o.product_name)}` : o.product_id ? ` · Produit #${o.product_id}` : ''} · Quantité : ${o.qty || 1} · ${L.money(o.total)} · ${L.esc(o.status)} · ${L.esc(o.created_at)}</p>${allowed.length ? `<form method="POST" action="/app/boutique/commandes/${o.id}/statut" class="inline-action-form"><label>Statut<select name="status">${allowed.map(s => `<option>${L.esc(s)}</option>`).join('')}</select></label><button class="btn btn-primary" type="submit">Mettre à jour</button></form>` : '<p class="muted">Statut final : aucune transition.</p>'}</div>`;
  }).join('') || '<p>Aucune commande.</p>'}`);
});
function validProduct(body) {
  const { name, price, stock, category = '', description = '' } = body;
  if (typeof name !== 'string' || !name.trim() || name.length > 160 || typeof price !== 'string' || price.trim() === '' || typeof stock !== 'string' || stock.trim() === '' || typeof category !== 'string' || typeof description !== 'string') return null;
  const amount = Number(price), count = Number(stock);
  if (!Number.isFinite(amount) || amount < 0 || amount > 1000000 || !Number.isSafeInteger(count) || count < 0 || count > 1000000 || category.length > 160 || description.length > 5000) return null;
  return { name: name.trim(), price: Math.round(amount * 100) / 100, stock: count, category: category.trim(), description };
}
app.post('/app/boutique/produits/ajouter', requireAuth, (req, res) => {
  const p = validProduct(req.body);
  if (!p) return res.status(400).send('Produit invalide : vérifiez le prix et le stock.');
  db.prepare('INSERT INTO products (user_id, name, price, stock, category, description) VALUES (?, ?, ?, ?, ?, ?)').run(req.user.id, p.name, p.price, p.stock, p.category, p.description);
  res.redirect('/app/boutique');
});
app.post('/app/boutique/produits/:id/modifier', requireAuth, (req, res) => {
  const p = validProduct(req.body);
  if (!p) return res.status(400).send('Produit invalide : vérifiez le prix et le stock.');
  const result = db.prepare('UPDATE products SET name = ?, price = ?, stock = ?, category = ?, description = ? WHERE id = ? AND user_id = ?').run(p.name, p.price, p.stock, p.category, p.description, req.params.id, req.user.id);
  if (!result.changes) return res.status(404).send('Produit introuvable.');
  res.redirect('/app/boutique');
});
app.post('/app/boutique/produits/:id/dupliquer', requireAuth, (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!p) return res.status(404).send('Produit introuvable.');
  const name = (p.name + ' (copie)').slice(0, 160);
  db.prepare('INSERT INTO products (user_id, name, price, stock, category, description) VALUES (?, ?, ?, ?, ?, ?)').run(req.user.id, name, p.price, p.stock, p.category, p.description);
  res.redirect('/app/boutique');
});
app.post('/app/boutique/produits/:id/commander', requireAuth, (req, res) => {
  const qtyRaw = req.body.qty === undefined ? '1' : req.body.qty;
  if (typeof qtyRaw !== 'string' || !/^[1-9]\d{0,6}$/.test(qtyRaw) || Number(qtyRaw) > 1000000) return res.status(400).send('Quantité invalide.');
  const qty = Number(qtyRaw);
  db.exec('BEGIN IMMEDIATE');
  try {
    const p = db.prepare('SELECT * FROM products WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!p || p.stock < qty) { db.exec('ROLLBACK'); return res.redirect('/app/boutique?err=stock'); }
    const total = Math.round(p.price * qty * 100) / 100;
    if (!Number.isFinite(total) || total > 100000000) { db.exec('ROLLBACK'); return res.status(400).send('Montant trop élevé.'); }
    const updated = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND user_id = ? AND stock >= ?').run(qty, p.id, req.user.id, qty);
    if (!updated.changes) { db.exec('ROLLBACK'); return res.redirect('/app/boutique?err=stock'); }
    db.prepare('INSERT INTO orders (user_id, product_id, qty, total, status) VALUES (?, ?, ?, ?, ?)').run(req.user.id, p.id, qty, total, 'en attente');
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
  res.redirect('/app/boutique');
});
app.post('/app/boutique/commandes/:id/statut', requireAuth, (req, res) => {
  if (!['confirmée', 'livrée', 'annulée'].includes(req.body.status)) return res.status(400).send('Statut invalide.');
  db.exec('BEGIN IMMEDIATE');
  try {
    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!order) { db.exec('ROLLBACK'); return res.status(404).send('Commande introuvable.'); }
    if (!(W.ORDER_TRANSITIONS[order.status] || []).includes(req.body.status)) { db.exec('ROLLBACK'); return res.status(409).send('Transition de statut non autorisée.'); }
    if (req.body.status === 'annulée' && order.product_id) db.prepare('UPDATE products SET stock = stock + ? WHERE id = ? AND user_id = ?').run(order.qty || 1, order.product_id, req.user.id);
    db.prepare('UPDATE orders SET status = ? WHERE id = ? AND user_id = ?').run(req.body.status, order.id, req.user.id);
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
  res.redirect('/app/boutique');
});
app.post('/app/boutique/produits/:id/supprimer', requireAuth, (req, res) => {
  db.exec('BEGIN IMMEDIATE');
  try {
    const p = db.prepare('SELECT id FROM products WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!p) { db.exec('ROLLBACK'); return res.status(404).send('Produit introuvable.'); }
    const used = db.prepare('SELECT COUNT(*) AS n FROM orders WHERE user_id = ? AND product_id = ?').get(req.user.id, p.id).n;
    if (used) { db.exec('ROLLBACK'); return res.status(409).send('Suppression impossible : des commandes utilisent ce produit.'); }
    db.prepare('DELETE FROM products WHERE id = ? AND user_id = ?').run(p.id, req.user.id);
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
  res.redirect('/app/boutique');
});
// Outils de texte déterministes locaux (1 crédit par génération)
app.get('/app/outils', requireAuth, (req, res) => {
  let filters;
  try { filters = W.parseFilters(req.query, { type: W.TEXT_TOOL_TYPES }); }
  catch { return res.status(400).send('Filtres invalides.'); }
  const allHistory = db.prepare('SELECT * FROM text_generations WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  const qNorm = W.normalize(filters.q);
  const found = allHistory.filter(g => (!filters.type || g.type === filters.type) && (!qNorm || [g.type, g.sujet, g.benefice, g.result].some(v => W.normalize(v).includes(qNorm))));
  const histRes = W.paginate(found, filters.page, allHistory.length);
  const tx = db.prepare('SELECT * FROM credit_tx WHERE user_id = ? ORDER BY id DESC LIMIT 20').all(req.user.id);
  const option = (value, label, selected) => `<option value="${L.esc(value)}" ${selected === value ? 'selected' : ''}>${L.esc(label)}</option>`;
  const pageLink = n => '/app/outils?' + new URLSearchParams({ q: filters.q, type: filters.type, page: String(n) }).toString();
  const pagination = histRes.pages > 1 ? `<nav class="quote-pagination" aria-label="Pages d’historique">${histRes.page > 1 ? `<a class="btn" href="${L.esc(pageLink(histRes.page - 1))}">← Page précédente</a>` : ''}<span>Page ${histRes.page} / ${histRes.pages}</span>${histRes.page < histRes.pages ? `<a class="btn" href="${L.esc(pageLink(histRes.page + 1))}">Page suivante →</a>` : ''}</nav>` : '';
  appPage(req, res, 'Outils de texte', `<h1>Outils de texte</h1><p class="muted">Mode local (sans fournisseur externe). Solde : <strong>${req.user.credits} crédits</strong> · 1 crédit par génération. Achat de crédits indisponible.</p>
  ${req.query.err === 'credits' ? msg('Crédits insuffisants : aucun achat de crédits n’est disponible.', false) : ''}${typeof req.query.result === 'string' && req.query.result ? `<div class="card"><h3>Résultat</h3><pre>${L.esc(req.query.result)}</pre><button class="btn btn-ghost" type="button" data-copy-btn>Copier</button></div>` : ''}
  <div class="grid-2">
  <form method="POST" action="/app/outils/generer" class="card"><h3>Description commerciale</h3><input type="hidden" name="type" value="description"><label>Produit / service<input name="sujet" required maxlength="500"></label><label>Bénéfice principal<input name="benefice" maxlength="1000"></label><div class="cta-row"><button class="btn btn-primary" type="submit">Générer</button><button class="btn btn-ghost" type="button" data-fill-tool data-fr-subject="Rénovation intérieure soignée" data-fr-benefit="devis détaillé et travail soigné" data-en-subject="Bespoke home renovation" data-en-benefit="clear written quote and trusted finish">Remplir un exemple</button></div></form>
  <form method="POST" action="/app/outils/generer" class="card"><h3>Idées de contenu</h3><input type="hidden" name="type" value="idees"><label>Thème<input name="sujet" required maxlength="500"></label><label>Nombre d’idées<input name="nombre" type="number" value="5" min="1" max="10"></label><div class="cta-row"><button class="btn btn-primary" type="submit">Générer</button><button class="btn btn-ghost" type="button" data-fill-tool data-fr-subject="Boulangerie artisanale" data-en-subject="Artisan bakery">Remplir un exemple</button></div></form>
  <form method="POST" action="/app/outils/generer" class="card"><h3>Assistant SEO</h3><input type="hidden" name="type" value="seo"><label>Titre à vérifier<input name="sujet" required maxlength="500"></label><label>Description à vérifier<textarea name="benefice" maxlength="1000"></textarea></label><div class="cta-row"><button class="btn btn-primary" type="submit">Analyser</button><button class="btn btn-ghost" type="button" data-fill-tool data-fr-subject="Atelier de couture à Lyon — Retouches et sur-mesure" data-fr-benefit="Retouches rapides et créations sur mesure." data-en-subject="Bespoke tailoring studio — Alterations and custom fit" data-en-benefit="Careful alterations and clear turnaround.">Remplir un exemple</button></div></form>
  <form method="POST" action="/app/outils/generer" class="card"><h3>Réponse à un client</h3><input type="hidden" name="type" value="reponse"><label>Sujet du message<input name="sujet" required maxlength="500"></label><label>Ton<select name="benefice"><option value="professionnel">professionnel</option><option value="chaleureux">chaleureux</option><option value="concis">concis</option></select></label><div class="cta-row"><button class="btn btn-primary" type="submit">Générer</button><button class="btn btn-ghost" type="button" data-fill-tool data-fr-subject="Votre demande de rendez-vous" data-en-subject="Your appointment inquiry">Remplir un exemple</button></div></form>
  </div>
  <h2>Historique de mes générations</h2>
  <form method="GET" action="/app/outils" class="card quote-search"><div class="search-two"><label>Rechercher dans l’historique<input name="q" type="search" maxlength="160" value="${L.esc(filters.q)}"></label><label>Outil<select name="type">${option('', 'Tous', filters.type)}${W.TEXT_TOOL_TYPES.map(x => option(x, x, filters.type)).join('')}</select></label></div><div class="cta-row"><button class="btn btn-primary" type="submit">Filtrer</button><a class="btn" href="/app/outils">Effacer les filtres</a></div><p role="status">${histRes.count} génération(s) sur ${histRes.total} · page ${histRes.page} / ${histRes.pages}</p></form>
  ${histRes.rows.map(g => `<div class="card"><p><strong>${L.esc(g.type)}</strong> · ${L.esc(g.sujet)} · ${L.esc(g.created_at)}</p><pre>${L.esc(g.result)}</pre><div class="cta-row"><button class="btn btn-ghost" type="button" data-copy-btn>Copier</button><form method="POST" action="/app/outils/historique/${g.id}/supprimer" onsubmit="return confirm('Supprimer cette génération ?')"><button class="btn btn-danger" type="submit">Supprimer</button></form></div></div>`).join('') || '<p>Aucune génération enregistrée.</p>'}${pagination}
  <h2>Mouvements de crédits</h2>${tx.map(t => `<p>${L.esc(t.created_at)} · ${t.amount} crédit(s) · ${L.esc(t.reason)}</p>`).join('') || '<p>Aucun mouvement.</p>'}`);
});
app.post('/app/outils/generer', requireAuth, (req, res) => {
  const { sujet, benefice = '', nombre, type = 'description' } = req.body;
  if (typeof sujet !== 'string' || !sujet.trim() || sujet.length > 500 || typeof benefice !== 'string' || benefice.length > 1000 || !W.TEXT_TOOL_TYPES.includes(type) || (type === 'idees' && (typeof nombre !== 'string' || !/^(?:[1-9]|10)$/.test(nombre))) || (type === 'reponse' && !['professionnel', 'chaleureux', 'concis'].includes(benefice))) return res.status(400).send('Informations invalides : aucun crédit n’a été utilisé.');
  const s = sujet.trim(), b = benefice.trim();
  const lang = I18n.getPrefs(req).lang === 'en' ? 'en' : 'fr';
  let out = '';
  if (lang === 'en') {
    if (type === 'idees') {
      const angles = ['behind the scenes', 'common mistakes to avoid', 'before / after transformation', 'frequently asked question', 'approved client feedback', 'expert tip', 'service in real action', 'clear comparison', 'helpful figure', 'friendly invitation to contact'];
      out = Array.from({ length: Number(nombre) }, (_, i) => `${i + 1}. ${s}: ${angles[i]}`).join('\n');
    } else if (type === 'seo') {
      out = `Indicative review of "${s}":\n- Title length: ${s.length} characters (${s.length >= 30 && s.length <= 60 ? 'OK' : 'guide: 30–60 characters'})\n- Description length: ${b.length} characters (${b.length >= 120 && b.length <= 160 ? 'OK' : 'guide: 120–160 characters'})\n- Tip: include your city/area and a clear call to action when helpful. No ranking is guaranteed.`;
    } else if (type === 'reponse') {
      const opening = b === 'chaleureux' ? 'Hello and thank you very much for reaching out' : b === 'concis' ? 'Hello, thank you for your message' : 'Hello, we appreciate your message';
      out = `${opening} regarding "${s}".\nCould you let us know a little more about what you need so we can prepare a clear reply?\nWarm regards, ${req.user.company || 'your team'}.`;
    } else {
      out = `${s} — ${b || 'tailored clearly to your needs'}.\n\nIntroduce your service here and highlight the concrete value clients can expect. Contact us to learn more and request a personal quote.`;
    }
  } else {
    if (type === 'idees') {
      const angles = ['les coulisses', 'les erreurs à éviter', 'le avant/après', 'la question fréquente', 'un retour client autorisé', 'le conseil d’expert', 'le produit en situation réelle', 'la comparaison', 'un chiffre vérifié', 'l’appel à l’action'];
      out = Array.from({ length: Number(nombre) }, (_, i) => `${i + 1}. ${s} : ${angles[i]}`).join('\n');
    } else if (type === 'seo') {
      out = `Analyse indicative de « ${s} » :\n- Longueur du titre : ${s.length} caractères (${s.length >= 30 && s.length <= 60 ? 'OK' : 'repère : 30–60 caractères'})\n- Longueur de la description : ${b.length} caractères (${b.length >= 120 && b.length <= 160 ? 'OK' : 'repère : 120–160 caractères'})\n- Conseil : si pertinent, incluez votre localisation et un appel à l’action. Aucun classement n’est garanti.`;
    } else if (type === 'reponse') {
      const opening = b === 'chaleureux' ? 'Bonjour et merci beaucoup pour votre message' : b === 'concis' ? 'Bonjour, merci pour votre message' : 'Bonjour, nous vous remercions pour votre message';
      out = `${opening} concernant « ${s} ».\nPouvez-vous nous préciser vos besoins afin de préparer notre réponse ?\nCordialement, ${req.user.company || 'votre entreprise'}.`;
    } else {
      out = `${s} — ${b || 'à présenter selon vos besoins'}.\n\nPrésentez ici votre service et les bénéfices que vous pouvez justifier. Contactez-nous pour en savoir plus et recevoir un devis personnalisé.`;
    }
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    const updated = db.prepare('UPDATE users SET credits = credits - 1 WHERE id = ? AND credits >= 1').run(req.user.id);
    if (!updated.changes) { db.exec('ROLLBACK'); return res.redirect('/app/outils?err=credits'); }
    db.prepare("INSERT INTO credit_tx (user_id, amount, reason) VALUES (?, -1, 'Génération de texte')").run(req.user.id);
    db.prepare('INSERT INTO text_generations (user_id, type, sujet, benefice, result) VALUES (?, ?, ?, ?, ?)').run(req.user.id, type, s, b, out);
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
  res.redirect('/app/outils?result=' + encodeURIComponent(out));
});
app.post('/app/outils/historique/:id/supprimer', requireAuth, (req, res) => {
  const result = db.prepare('DELETE FROM text_generations WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (!result.changes) return res.status(404).send('Génération introuvable.');
  res.redirect('/app/outils');
});
// Studio graphique (canvas, export PNG réel)
app.get('/app/studio', requireAuth, (req, res) => {
  const isEn = I18n.getPrefs(req).lang === 'en';
  const defTitle = isEn ? 'Your headline here' : 'Votre titre';
  const defSub = isEn ? 'Calm, clear message' : 'Votre accroche';
  appPage(req, res, 'Studio graphique', `<h1>Studio graphique</h1><p class="muted">Créez un visuel soigné et exportez-le en PNG. Aucun service externe requis.</p>
  <noscript><p class="alert err">Le studio graphique utilise Canvas et nécessite JavaScript pour générer et exporter un visuel PNG.</p></noscript>
  <div class="card">
    <p><strong>Palettes harmonieuses en 1 clic :</strong></p>
    <div class="cta-row">
      <button class="btn btn-outline" type="button" data-studio-palette data-bg="#18253c" data-fg="#f7f4ec">Nuit &amp; Ivoire</button>
      <button class="btn btn-outline" type="button" data-studio-palette data-bg="#faf7f1" data-fg="#141923">Ivoire &amp; Encre</button>
      <button class="btn btn-outline" type="button" data-studio-palette data-bg="#2a241b" data-fg="#e8cf97">Bronze &amp; Champagne</button>
      <button class="btn btn-outline" type="button" data-studio-palette data-bg="#1b3a2e" data-fg="#f4efe4">Forêt &amp; Lin</button>
    </div>
    <div class="grid-2">
      <label>Titre<input id="stTitle" value="${defTitle}" maxlength="160"></label>
      <label>Sous-titre<input id="stSub" value="${defSub}" maxlength="240"></label>
      <label>Couleur de fond<input id="stBg" type="color" value="#18253c"></label>
      <label>Couleur du texte<input id="stFg" type="color" value="#f7f4ec"></label>
    </div>
    <label>Format<select id="stSize"><option value="1200x628">Bannière 1200×628</option><option value="1200x750">Carte présentation 1200×750</option><option value="1080x1080">Carré 1080×1080</option><option value="1080x1350">Portrait 1080×1350</option><option value="1400x600">En-tête large 1400×600</option></select></label>
    <canvas id="stCanvas" width="1200" height="628" style="width:100%;border-radius:10px;margin:14px 0"></canvas>
    <div class="cta-row"><button class="btn btn-primary" id="stDraw" type="button">Mettre à jour</button><button class="btn btn-ghost" id="stDownload" type="button">Télécharger en PNG</button></div>
  </div>
  <script src="/studio.js" defer></script>`);
});
// Documents
app.get('/app/documents', requireAuth, (req, res) => {
  let filters;
  try { filters = W.parseFilters(req.query, { type: W.DOC_TYPES }); }
  catch { return res.status(400).send('Filtres de documents invalides.'); }
  const all = db.prepare('SELECT * FROM documents WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  const qNorm = W.normalize(filters.q);
  const found = all.filter(d => (!filters.type || (d.type || 'note') === filters.type) && (!qNorm || [d.name, d.type || 'note', d.content].some(x => W.normalize(x).includes(qNorm))));
  const result = W.paginate(found, filters.page, all.length);
  const option = (value, label, selected) => `<option value="${L.esc(value)}" ${selected === value ? 'selected' : ''}>${L.esc(label)}</option>`;
  const pageLink = n => '/app/documents?' + new URLSearchParams({ q: filters.q, type: filters.type, page: String(n) }).toString();
  const pagination = result.pages > 1 ? `<nav class="quote-pagination" aria-label="Pages de documents">${result.page > 1 ? `<a class="btn" href="${L.esc(pageLink(result.page - 1))}">← Page précédente</a>` : ''}<span>Page ${result.page} / ${result.pages}</span>${result.page < result.pages ? `<a class="btn" href="${L.esc(pageLink(result.page + 1))}">Page suivante →</a>` : ''}</nav>` : '';
  appPage(req, res, 'Documents', `<h1>Documents</h1><p class="muted">Notes et documents texte privés. Export en texte brut uniquement.</p>
  <form method="POST" action="/app/documents/ajouter" class="card"><h3>Nouveau document</h3><label>Nom<input name="name" maxlength="200" required></label><label>Catégorie<select name="type">${W.DOC_TYPES.map(t => `<option>${L.esc(t)}</option>`).join('')}</select></label><label>Contenu<textarea name="content" rows="4" maxlength="50000"></textarea></label><button class="btn btn-primary" type="submit">Enregistrer</button></form>
  <form method="GET" action="/app/documents" class="card quote-search"><div><span class="section-index">VOS ARCHIVES</span><h2>Retrouver un document</h2></div><div class="search-two"><label>Rechercher<input name="q" type="search" maxlength="160" value="${L.esc(filters.q)}" placeholder="Nom ou contenu"></label><label>Catégorie<select name="type">${option('', 'Toutes', filters.type)}${W.DOC_TYPES.map(t => option(t, t, filters.type)).join('')}</select></label></div><div class="cta-row"><button class="btn btn-primary" type="submit">Filtrer</button><a class="btn" href="/app/documents">Effacer les filtres</a></div><p role="status">${result.count} document(s) sur ${result.total} · page ${result.page} / ${result.pages}</p></form>
  ${result.rows.map(d => `<div class="card"><h3>${L.esc(d.name)}</h3><p class="muted">${L.esc(d.type || 'note')} · ${L.esc(d.created_at || '')}</p><p>${L.esc(d.content.slice(0, 160))}${d.content.length > 160 ? '…' : ''}</p><div class="cta-row"><a class="btn btn-primary" href="/app/documents/${d.id}">Ouvrir et modifier</a><a class="btn btn-ghost" href="/app/documents/${d.id}/telecharger">Télécharger (.txt)</a><form method="POST" action="/app/documents/${d.id}/supprimer" onsubmit="return confirm('Supprimer ce document ?')"><button class="btn btn-danger" type="submit">Supprimer</button></form></div></div>`).join('') || (result.total ? '<p>Aucun document ne correspond à ces filtres.</p>' : '<p>Aucun document.</p>')}${pagination}`);
});
function validDocumentFields(body) {
  const { name, content = '', type = 'note' } = body;
  if (typeof name !== 'string' || !name.trim() || name.length > 200 || /[\u0000-\u001f\u007f]/.test(name) || typeof content !== 'string' || content.length > 50000 || typeof type !== 'string' || !W.DOC_TYPES.includes(type)) return null;
  return { name: name.trim(), content, type };
}
app.post('/app/documents/ajouter', requireAuth, (req, res) => {
  const doc = validDocumentFields(req.body);
  if (!doc) return res.status(400).send('Document invalide : nom, catégorie ou contenu incorrect.');
  db.prepare('INSERT INTO documents (user_id, name, type, content) VALUES (?, ?, ?, ?)').run(req.user.id, doc.name, doc.type, doc.content);
  res.redirect('/app/documents');
});
app.get('/app/documents/:id', requireAuth, (req, res) => {
  const d = db.prepare('SELECT * FROM documents WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!d) return res.status(404).send('Document introuvable.');
  appPage(req, res, d.name, `<p><a href="/app/documents">← Retour aux documents</a></p><h1>${L.esc(d.name)}</h1><p class="muted">${L.esc(d.type || 'note')} · ${L.esc(d.created_at || '')}</p>${req.query.ok ? msg('Document mis à jour.') : ''}
  <form method="POST" action="/app/documents/${d.id}/modifier" class="card"><label>Nom<input name="name" maxlength="200" value="${L.esc(d.name)}" required></label><label>Catégorie<select name="type">${W.DOC_TYPES.map(t => `<option ${(d.type || 'note') === t ? 'selected' : ''}>${L.esc(t)}</option>`).join('')}</select></label><label>Contenu<textarea name="content" rows="12" maxlength="50000">${L.esc(d.content)}</textarea></label><div class="cta-row"><button class="btn btn-primary" type="submit">Enregistrer</button><a class="btn btn-ghost" href="/app/documents/${d.id}/telecharger">Télécharger (.txt)</a></div></form>
  <form method="POST" action="/app/documents/${d.id}/supprimer" onsubmit="return confirm('Supprimer ce document ?')"><button class="btn btn-danger" type="submit">Supprimer ce document</button></form>`);
});
app.post('/app/documents/:id/modifier', requireAuth, (req, res) => {
  const doc = validDocumentFields(req.body);
  if (!doc) return res.status(400).send('Document invalide : nom, catégorie ou contenu incorrect.');
  const result = db.prepare('UPDATE documents SET name = ?, type = ?, content = ? WHERE id = ? AND user_id = ?').run(doc.name, doc.type, doc.content, req.params.id, req.user.id);
  if (!result.changes) return res.status(404).send('Document introuvable.');
  res.redirect(`/app/documents/${req.params.id}?ok=1`);
});
app.post('/app/documents/:id/supprimer', requireAuth, (req, res) => {
  const result = db.prepare('DELETE FROM documents WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (!result.changes) return res.status(404).send('Document introuvable.');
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
app.get('/app/commandes', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM purchases WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  const catalogOrders = db.prepare('SELECT o.*, p.name AS product_name FROM orders o LEFT JOIN products p ON p.id = o.product_id AND p.user_id = o.user_id WHERE o.user_id = ? ORDER BY o.id DESC').all(req.user.id);
  appPage(req, res, 'Commandes', `<h1>Commandes</h1><p class="muted">Aucun paiement réel n’est traité ici. Cette page récapitule vos commandes enregistrées dans la plateforme.</p>
  <h2>Achats et offres plateforme (${rows.length})</h2>${rows.map(m => `<div class="card"><p>${L.esc(m.label)} · ${L.money(m.amount)} · ${L.esc(m.status)} · ${L.esc(m.created_at)}</p></div>`).join('') || '<p>Aucun achat plateforme. <a href="/app/abonnement">Voir les offres indicatives</a></p>'}
  <h2>Commandes internes du catalogue (${catalogOrders.length})</h2>${catalogOrders.map(o => `<div class="card"><p>Commande #${o.id}${o.product_name ? ` · ${L.esc(o.product_name)}` : o.product_id ? ` · Produit #${o.product_id}` : ''} · Quantité : ${o.qty || 1} · ${L.money(o.total)} · ${L.esc(o.status)} · ${L.esc(o.created_at)}</p></div>`).join('') || '<p>Aucune commande catalogue.</p>'}<p><a class="btn btn-ghost" href="/app/boutique">Gérer le catalogue et les commandes internes</a></p>`);
});
// Support
function ticketMessages(id) { return db.prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY id').all(id); }
function ticketThread(ticket) {
  const oldReply = ticket.reply ? `<p><strong>Réponse précédente :</strong> ${L.esc(ticket.reply)}</p>` : '';
  return `<p><strong>Demande initiale :</strong> ${L.esc(ticket.message)}</p>${oldReply}${ticketMessages(ticket.id).map(m => `<p><strong>${m.sender === 'admin' ? 'Assistance' : 'Client'}</strong> · ${L.esc(m.created_at)}<br>${L.esc(m.message)}</p>`).join('')}`;
}
app.get('/app/support', requireAuth, (req, res) => {
  let filters;
  try { filters = W.parseFilters(req.query, { status: W.SUPPORT_STATUSES }); }
  catch { return res.status(400).send('Filtres de support invalides.'); }
  const all = db.prepare('SELECT * FROM support_tickets WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  const openCount = all.filter(t => t.status === 'ouvert').length;
  const qNorm = W.normalize(filters.q);
  const found = all.filter(t => (!filters.status || t.status === filters.status) && (!qNorm || [t.subject, t.category, t.message].some(x => W.normalize(x).includes(qNorm))));
  const result = W.paginate(found, filters.page, all.length);
  const option = (value, label, selected) => `<option value="${L.esc(value)}" ${selected === value ? 'selected' : ''}>${L.esc(label)}</option>`;
  const pageLink = n => '/app/support?' + new URLSearchParams({ q: filters.q, status: filters.status, page: String(n) }).toString();
  const pagination = result.pages > 1 ? `<nav class="quote-pagination" aria-label="Pages de support">${result.page > 1 ? `<a class="btn" href="${L.esc(pageLink(result.page - 1))}">← Page précédente</a>` : ''}<span>Page ${result.page} / ${result.pages}</span>${result.page < result.pages ? `<a class="btn" href="${L.esc(pageLink(result.page + 1))}">Page suivante →</a>` : ''}</nav>` : '';
  appPage(req, res, 'Assistance', `<h1>Assistance</h1><p>Les échanges sont disponibles ici ; aucun email automatique n’est envoyé. Demandes ouvertes : <strong>${openCount}</strong>.</p>${req.query.ok ? msg('Demande enregistrée.') : ''}
  <form method="POST" action="/app/support/creer" class="card"><h3>Nouvelle demande</h3><label>Catégorie<select name="category"><option>facturation</option><option>abonnement</option><option>création de site</option><option>problème technique</option><option>compte</option><option>partenaires</option><option>autre</option></select></label><label>Sujet<input name="subject" maxlength="200" required></label><label>Message<textarea name="message" rows="4" maxlength="5000" required></textarea></label><button class="btn btn-primary" type="submit">Envoyer</button></form>
  <form method="GET" action="/app/support" class="card quote-search"><div class="search-two"><label>Rechercher une demande<input name="q" type="search" maxlength="160" value="${L.esc(filters.q)}"></label><label>Statut<select name="status">${option('', 'Tous', filters.status)}${W.SUPPORT_STATUSES.map(x => option(x, x, filters.status)).join('')}</select></label></div><div class="cta-row"><button class="btn btn-primary" type="submit">Filtrer</button><a class="btn" href="/app/support">Effacer les filtres</a></div><p role="status">${result.count} demande(s) sur ${result.total} · page ${result.page} / ${result.pages}</p></form>
  ${result.rows.map(t => `<div class="card"><h3>${L.esc(t.subject)}</h3><p>${L.esc(t.category)} · <strong>${L.esc(t.status)}</strong> · ${L.esc(t.created_at || '')}</p>${ticketThread(t)}<form method="POST" action="/app/support/${t.id}/repondre"><label>Votre réponse<textarea name="message" maxlength="5000" required></textarea></label><button class="btn" type="submit">Répondre</button></form>${t.status !== 'résolu' ? `<form method="POST" action="/app/support/${t.id}/cloturer"><button class="btn btn-ghost" type="submit">Marquer comme résolu</button></form>` : ''}</div>`).join('') || (result.total ? '<p>Aucune demande ne correspond à ces filtres.</p>' : '<p>Aucune demande.</p>')}${pagination}`);
});
app.post('/app/support/creer', requireAuth, (req, res) => {
  const { category, subject, message } = req.body;
  if (!['facturation','abonnement','création de site','problème technique','compte','partenaires','autre'].includes(category) || typeof subject !== 'string' || !subject.trim() || subject.length > 200 || typeof message !== 'string' || !message.trim() || message.length > 5000) return res.status(400).send('Demande invalide.');
  db.prepare('INSERT INTO support_tickets (user_id, category, subject, message) VALUES (?, ?, ?, ?)').run(req.user.id, category, subject.trim(), message.trim());
  res.redirect('/app/support?ok=1');
});
app.post('/app/support/:id/repondre', requireAuth, (req, res) => {
  const ticket = db.prepare('SELECT id FROM support_tickets WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!ticket) return res.status(404).send('Demande introuvable.');
  if (typeof req.body.message !== 'string' || !req.body.message.trim() || req.body.message.length > 5000) return res.status(400).send('Réponse invalide.');
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare("INSERT INTO ticket_messages (ticket_id, sender, message) VALUES (?, 'user', ?)").run(ticket.id, req.body.message.trim());
    db.prepare("UPDATE support_tickets SET status = 'ouvert' WHERE id = ?").run(ticket.id);
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
  res.redirect('/app/support');
});
app.post('/app/support/:id/cloturer', requireAuth, (req, res) => {
  const result = db.prepare("UPDATE support_tickets SET status = 'résolu' WHERE id = ? AND user_id = ?").run(req.params.id, req.user.id);
  if (!result.changes) return res.status(404).send('Demande introuvable.');
  res.redirect('/app/support');
});
// Paramètres
app.get('/app/parametres', requireAuth, (req, res) => {
  const events = db.prepare('SELECT action, created_at FROM audit_events WHERE user_id = ? ORDER BY id DESC LIMIT 20').all(req.user.id);
  if (req.user.is_guest) return appPage(req, res, 'Paramètres', `<h1>Paramètres</h1><p>Vous utilisez un espace invité temporaire sans mot de passe. Les données peuvent disparaître et ne peuvent pas être récupérées.</p><a class="btn" href="/app/parametres/export">Télécharger mes données (JSON)</a>`);
  appPage(req, res, 'Paramètres', `<h1>Paramètres</h1><details><summary>Activité récente du compte</summary>${events.map(e=>`<p>${L.esc(e.created_at)} · ${L.esc(e.action)}</p>`).join('') || '<p>Aucune activité.</p>'}</details><p><a class="btn btn-ghost" href="/app/parametres/export">Télécharger mes données (JSON)</a></p><form method="POST" action="/app/parametres" class="card"><label>Nom<input name="name" value="${L.esc(req.user.name)}"></label><label>Entreprise<input name="company" value="${L.esc(req.user.company)}"></label><button class="btn btn-primary" type="submit">Enregistrer</button></form>
  <form method="POST" action="/app/parametres/mot-de-passe" class="card"><h2>Changer mon mot de passe</h2><label>Mot de passe actuel<input name="current_password" type="password" autocomplete="current-password" required></label><label>Nouveau mot de passe (8 caractères minimum)<input name="new_password" type="password" minlength="8" maxlength="1024" autocomplete="new-password" required></label><p class="muted">Toutes vos sessions seront déconnectées après modification.</p><button class="btn btn-primary">Changer mon mot de passe</button></form>
  <form method="POST" action="/app/parametres/supprimer-compte" onsubmit="return confirm('Supprimer définitivement votre compte et vos données ?')" class="card"><h3>Supprimer mon compte</h3><p class="muted">Cette action est irréversible. Les obligations de conservation doivent être vérifiées avant exploitation commerciale.</p><label>Confirmez votre mot de passe<input name="password" type="password" autocomplete="current-password" required></label><button class="btn btn-danger" type="submit">Supprimer mon compte</button></form>`);
});
app.get('/app/parametres/export', requireAuth, (req, res) => {
  const uid = req.user.id;
  const account = db.prepare('SELECT id, email, name, company, role, plan, credits, created_at FROM users WHERE id = ?').get(uid);
  const data = { exporte_le: new Date().toISOString(), compte: account };
  for (const table of ['projects', 'clients', 'quotes', 'invoices', 'mgmt_projects', 'reservations', 'products', 'orders', 'purchases', 'documents', 'text_generations', 'support_tickets', 'credit_tx', 'referrals']) data[table] = db.prepare(`SELECT * FROM ${table} WHERE user_id = ?`).all(uid);
  data.quote_profile = db.prepare('SELECT issuer_name,issuer_address,issuer_siren,issuer_vat,payment_terms,tax_mode FROM quote_profiles WHERE user_id=?').get(uid) || null;
  data.quote_shares = db.prepare('SELECT id,quote_id,snapshot,created_at,expires_at,revoked_at,response_name,responded_at FROM quote_shares WHERE user_id=?').all(uid);
  data.test_payment_offers = db.prepare('SELECT * FROM test_payment_offers WHERE user_id = ?').all(uid);
  data.test_payment_sessions = db.prepare('SELECT s.* FROM test_payment_sessions s JOIN test_payment_offers o ON s.offer_id=o.id WHERE o.user_id=?').all(uid);
  data.audit_events = db.prepare('SELECT * FROM audit_events WHERE user_id = ? ORDER BY id').all(uid);
  data.booking_settings = db.prepare('SELECT enabled FROM booking_settings WHERE user_id = ?').all(uid);
  data.booking_services = db.prepare('SELECT * FROM booking_services WHERE user_id = ?').all(uid);
  data.booking_hours = db.prepare('SELECT * FROM booking_hours WHERE user_id = ?').all(uid);
  data.editor_history = db.prepare('SELECT h.* FROM editor_history h JOIN projects p ON h.project_id = p.id WHERE p.user_id = ?').all(uid);
  data.site_sections = db.prepare('SELECT s.* FROM site_sections s JOIN projects p ON s.project_id = p.id WHERE p.user_id = ?').all(uid);
  data.ticket_messages = db.prepare('SELECT m.* FROM ticket_messages m JOIN support_tickets t ON m.ticket_id = t.id WHERE t.user_id = ?').all(uid);
  data.tasks = db.prepare('SELECT t.* FROM tasks t JOIN mgmt_projects p ON t.project_id = p.id WHERE p.user_id = ?').all(uid);
  res.set('Cache-Control', 'no-store');
  res.set('Content-Disposition', 'attachment; filename="mes-donnees.json"');
  res.json(data);
});
app.post('/app/parametres', requireAuth, (req, res) => {
  const {name = '', company = ''} = req.body;
  if (typeof name !== 'string' || typeof company !== 'string' || name.length > 160 || company.length > 160) return res.status(400).send('Informations du compte invalides.');
  db.prepare('UPDATE users SET name = ?, company = ? WHERE id = ?').run(name.trim(), company.trim(), req.user.id);
  res.redirect('/app/parametres?ok=1');
});
app.post('/app/parametres/mot-de-passe', requireAuth, rateLimit, (req, res) => {
  const {current_password, new_password} = req.body;
  if (typeof current_password !== 'string' || current_password.length > 1024 || !L.verifyPassword(current_password,req.user.password_hash)) return res.status(403).send('Mot de passe actuel incorrect.');
  if (typeof new_password !== 'string' || new_password.length < 8 || new_password.length > 1024) return res.status(400).send('Le nouveau mot de passe doit contenir entre 8 et 1024 caractères.');
  const hash = L.hashPassword(new_password);
  db.exec('BEGIN IMMEDIATE');
  try {
    // Ne pas écraser un changement concurrent effectué depuis une autre session.
    const changed = db.prepare("UPDATE users SET password_hash = ?, reset_token = '', reset_expires = '' WHERE id = ? AND password_hash = ?").run(hash,req.user.id,req.user.password_hash);
    if (!changed.changes) { db.exec('ROLLBACK'); return res.status(409).send('Le compte a changé ; reconnectez-vous.'); }
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.user.id);
    audit(req.user.id, 'mot de passe modifié');
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
  res.redirect('/connexion?reset=1');
});
app.post('/app/parametres/supprimer-compte', requireAuth, (req, res) => {
  const uid = req.user.id;
  if (typeof req.body.password !== 'string' || !L.verifyPassword(req.body.password, req.user.password_hash)) return res.status(403).send('Mot de passe incorrect.');
  if (req.user.role === 'admin' && db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get().n <= 1) return res.status(409).send('Le dernier administrateur ne peut pas supprimer son compte.');
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM test_payment_events WHERE offer_id IN (SELECT id FROM test_payment_offers WHERE user_id=?)').run(uid);
    db.prepare('DELETE FROM test_payment_sessions WHERE offer_id IN (SELECT id FROM test_payment_offers WHERE user_id=?)').run(uid);
    db.prepare('DELETE FROM test_payment_offers WHERE user_id = ?').run(uid);
    db.prepare('DELETE FROM audit_events WHERE user_id = ?').run(uid);
    db.prepare('DELETE FROM booking_settings WHERE user_id = ?').run(uid);
    db.prepare('DELETE FROM booking_services WHERE user_id = ?').run(uid);
    db.prepare('DELETE FROM booking_hours WHERE user_id = ?').run(uid);
    db.prepare('DELETE FROM editor_history WHERE project_id IN (SELECT id FROM projects WHERE user_id = ?)').run(uid);
    db.prepare('DELETE FROM editor_state WHERE project_id IN (SELECT id FROM projects WHERE user_id = ?)').run(uid);
    db.prepare('DELETE FROM site_sections WHERE project_id IN (SELECT id FROM projects WHERE user_id = ?)').run(uid);
    db.prepare('DELETE FROM ticket_messages WHERE ticket_id IN (SELECT id FROM support_tickets WHERE user_id = ?)').run(uid);
    db.prepare('DELETE FROM tasks WHERE project_id IN (SELECT id FROM mgmt_projects WHERE user_id = ?)').run(uid);
    db.prepare('DELETE FROM quote_shares WHERE user_id = ?').run(uid);
    db.prepare('DELETE FROM quote_profiles WHERE user_id = ?').run(uid);
    for (const t of ['projects', 'clients', 'quotes', 'invoices', 'mgmt_projects', 'reservations', 'products', 'orders', 'purchases', 'documents', 'text_generations', 'support_tickets', 'credit_tx', 'referrals']) db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).run(uid);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(uid);
    db.prepare('DELETE FROM users WHERE id = ?').run(uid);
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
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
  <div class="cta-row"><a class="btn btn-primary" href="/admin/projets">Demandes de sites</a><a class="btn btn-primary" href="/admin/utilisateurs">Utilisateurs</a><a class="btn btn-primary" href="/admin/commandes">Commandes</a><a class="btn btn-primary" href="/admin/tarifs">Tarifs</a><a class="btn btn-primary" href="/admin/finances">Finances</a><a class="btn btn-primary" href="/admin/partenaires">Partenaires</a><a class="btn btn-primary" href="/admin/support">Support</a><a class="btn btn-primary" href="/admin/parametres">Paramètres</a></div>`);
});
const PROJECT_STATUSES = ['devis demandé', 'à étudier', 'devis transmis', 'en cours', 'terminé', 'refusé'];
app.get('/admin/projets', requireAdmin, (req, res) => {
  let filters;
  try { filters = W.parseFilters(req.query, { status: PROJECT_STATUSES }); }
  catch { return res.status(400).send('Filtres invalides.'); }
  const all = db.prepare("SELECT p.*, u.email, u.name AS client_name FROM projects p JOIN users u ON u.id = p.user_id WHERE p.status != 'brouillon' ORDER BY p.updated_at DESC, p.id DESC").all();
  const qNorm = W.normalize(filters.q);
  const found = all.filter(p => (!filters.status || p.status === filters.status) && (!qNorm || [p.name, p.client_name, p.email, p.sector].some(x => W.normalize(x).includes(qNorm))));
  const result = W.paginate(found, filters.page, all.length);
  const option = (value, label, selected) => `<option value="${L.esc(value)}" ${selected === value ? 'selected' : ''}>${L.esc(label)}</option>`;
  const pageLink = n => '/admin/projets?' + new URLSearchParams({ q: filters.q, status: filters.status, page: String(n) }).toString();
  const pagination = result.pages > 1 ? `<nav class="quote-pagination" aria-label="Pages de demandes">${result.page > 1 ? `<a class="btn" href="${L.esc(pageLink(result.page - 1))}">← Page précédente</a>` : ''}<span>Page ${result.page} / ${result.pages}</span>${result.page < result.pages ? `<a class="btn" href="${L.esc(pageLink(result.page + 1))}">Page suivante →</a>` : ''}</nav>` : '';
  appPage(req, res, 'Demandes de sites', `<h1>Demandes de sites</h1><p>Demandes de devis : ce ne sont ni des factures ni des paiements. Aucun email automatique n’est envoyé.</p>
  <form method="GET" action="/admin/projets" class="card quote-search"><div class="search-two"><label>Rechercher<input name="q" type="search" maxlength="160" value="${L.esc(filters.q)}" placeholder="Projet, client ou email"></label><label>Statut<select name="status">${option('', 'Tous', filters.status)}${PROJECT_STATUSES.map(x => option(x, x, filters.status)).join('')}</select></label></div><div class="cta-row"><button class="btn btn-primary" type="submit">Filtrer</button><a class="btn" href="/admin/projets">Effacer les filtres</a></div><p role="status">${result.count} demande(s) sur ${result.total} · page ${result.page} / ${result.pages}</p></form>
  ${result.rows.map(p => `<div class="card"><h2>${L.esc(p.name)}</h2><p>Client : ${L.esc(p.client_name)} · ${L.esc(p.email)}<br>Statut : ${L.esc(p.status)} · Estimation indicative : ${L.money(p.price)}</p><a class="btn btn-ghost" href="/admin/projets/${p.id}">Voir la demande</a></div>`).join('') || (result.total ? '<p>Aucune demande ne correspond à ces filtres.</p>' : '<p>Aucune demande.</p>')}${pagination}`);
});
app.get('/admin/projets/:id', requireAdmin, (req, res) => {
  const p = db.prepare("SELECT p.*, u.email, u.name AS client_name FROM projects p JOIN users u ON u.id = p.user_id WHERE p.id = ? AND p.status != 'brouillon'").get(req.params.id);
  if (!p) return res.status(404).send('Demande introuvable.');
  const testOffer = db.prepare('SELECT * FROM test_payment_offers WHERE project_id=?').get(p.id);
  const fields = [['Client', `${p.client_name} · ${p.email}`], ['Activité', p.sector], ['Objectif', p.objective], ['Type', p.site_type], ['Pages', JSON.parse(p.pages).join(', ')], ['Identité', JSON.stringify(JSON.parse(p.identity), null, 2)], ['Style', p.template], ['Fonctionnalités', JSON.parse(p.features).join(', ')], ['Contenu', JSON.stringify(JSON.parse(p.content), null, 2)], ['SEO', JSON.stringify(JSON.parse(p.seo), null, 2)], ['Domaine', JSON.stringify(JSON.parse(p.domain), null, 2)]];
  appPage(req, res, 'Détail de la demande', `<h1>${L.esc(p.name)}</h1><p>Estimation indicative : ${L.money(p.price)}. Aucun paiement n’a été demandé automatiquement.</p><dl>${fields.map(([k,v])=>`<dt><strong>${L.esc(k)}</strong></dt><dd><pre>${L.esc(v || '—')}</pre></dd>`).join('')}</dl><form class="card" method="POST" action="/admin/projets/${p.id}/statut"><label>Statut<select name="status">${PROJECT_STATUSES.map(status=>`<option ${p.status === status ? 'selected' : ''}>${L.esc(status)}</option>`).join('')}</select></label><button class="btn btn-primary">Enregistrer</button></form><h2>Paiement expérimental (test uniquement)</h2><p>Les montants sont fictifs, séparés de la comptabilité réelle. Aucune clé live n’est acceptée.</p>${testOffer ? `<p>${L.esc(testOffer.description)} · ${L.money(testOffer.amount_cents/100)} · ${L.esc(testOffer.status)}</p>` : Payments.isConfigured() ? `<form class="card" method="POST" action="/admin/projets/${p.id}/offre-test"><label>Périmètre de test<textarea name="description" maxlength="1000" required></textarea></label><label>Montant fictif en euros<input type="number" min="0.01" step="0.01" name="amount" required></label><button class="btn">Créer l’offre de test</button></form>` : '<p>Stripe test non configuré.</p>'}<p><a href="/admin/projets">Retour aux demandes</a></p>`);
});
app.post('/admin/projets/:id/offre-test', requireAdmin, (req,res) => {
  if (!Payments.isConfigured()) return res.status(503).send('Paiement test non configuré.');
  const project=db.prepare("SELECT * FROM projects WHERE id=? AND status!='brouillon'").get(req.params.id);
  if (!project) return res.status(404).send('Demande introuvable.');
  const amount=Payments.parseAmount(req.body.amount), description=req.body.description;
  if (!amount || typeof description !== 'string' || !description.trim() || description.length>1000) return res.status(400).send('Montant ou description invalide.');
  const result=db.prepare('INSERT OR IGNORE INTO test_payment_offers (project_id,user_id,amount_cents,description) VALUES (?,?,?,?)').run(project.id,project.user_id,amount,description.trim());
  if (!result.changes) return res.status(409).send('Une offre de test existe déjà pour ce projet.');
  audit(req.user.id, 'offre de paiement test créée');
  res.redirect('/admin/projets/'+project.id);
});
app.post('/admin/projets/:id/statut', requireAdmin, (req, res) => {
  if (!PROJECT_STATUSES.includes(req.body.status)) return res.status(400).send('Statut invalide.');
  const result = db.prepare("UPDATE projects SET status = ?, updated_at = datetime('now') WHERE id = ? AND status != 'brouillon'").run(req.body.status, req.params.id);
  if (!result.changes) return res.status(404).send('Demande introuvable.');
  audit(req.user.id, 'statut de demande modifié');
  res.redirect('/admin/projets/' + req.params.id);
});
app.get('/admin/utilisateurs', requireAdmin, (req, res) => {
  let filters;
  try { filters = W.parseFilters(req.query, { role: ['user', 'admin'] }); }
  catch { return res.status(400).send('Filtres utilisateurs invalides.'); }
  const all = db.prepare('SELECT id, email, name, company, role, plan, credits, is_guest, created_at FROM users ORDER BY id DESC').all();
  const qNorm = W.normalize(filters.q);
  const found = all.filter(u => (!filters.role || u.role === filters.role) && (!qNorm || [u.name, u.email, u.company].some(x => W.normalize(x).includes(qNorm))));
  const result = W.paginate(found, filters.page, all.length);
  const option = (value, label, selected) => `<option value="${L.esc(value)}" ${selected === value ? 'selected' : ''}>${L.esc(label)}</option>`;
  const pageLink = n => '/admin/utilisateurs?' + new URLSearchParams({ q: filters.q, role: filters.role, page: String(n) }).toString();
  const pagination = result.pages > 1 ? `<nav class="quote-pagination" aria-label="Pages d’utilisateurs">${result.page > 1 ? `<a class="btn" href="${L.esc(pageLink(result.page - 1))}">← Page précédente</a>` : ''}<span>Page ${result.page} / ${result.pages}</span>${result.page < result.pages ? `<a class="btn" href="${L.esc(pageLink(result.page + 1))}">Page suivante →</a>` : ''}</nav>` : '';
  appPage(req, res, 'Admin — Utilisateurs', `<h1>Utilisateurs</h1>
  <form method="GET" action="/admin/utilisateurs" class="card quote-search"><div class="search-two"><label>Rechercher<input name="q" type="search" maxlength="160" value="${L.esc(filters.q)}" placeholder="Nom, email ou entreprise"></label><label>Rôle<select name="role">${option('', 'Tous', filters.role)}${option('user', 'user', filters.role)}${option('admin', 'admin', filters.role)}</select></label></div><div class="cta-row"><button class="btn btn-primary" type="submit">Filtrer</button><a class="btn" href="/admin/utilisateurs">Effacer les filtres</a></div><p role="status">${result.count} utilisateur(s) sur ${result.total} · page ${result.page} / ${result.pages}</p></form>
  ${result.rows.map(u => `<div class="card"><h3>${L.esc(u.name || u.email)} (${L.esc(u.email)})</h3><p>Rôle : ${L.esc(u.role)} · Offre : ${L.esc(u.plan)} · Crédits : ${u.credits}${u.is_guest ? ' · Compte invité de démo' : ''}</p>${u.is_guest ? '<p class="muted">Compte invité : promotion administrateur bloquée.</p>' : `<form method="POST" action="/admin/utilisateurs/${u.id}/role" class="inline-action-form"><label>Rôle<select name="role"><option ${u.role === 'user' ? 'selected' : ''}>user</option><option ${u.role === 'admin' ? 'selected' : ''}>admin</option></select></label><button class="btn btn-primary" type="submit">Mettre à jour le rôle</button></form>`}</div>`).join('') || '<p>Aucun utilisateur.</p>'}${pagination}`);
});
app.post('/admin/utilisateurs/:id/role', requireAdmin, (req, res) => {
  if (!['user', 'admin'].includes(req.body.role)) return res.status(400).send('Rôle invalide.');
  const target = db.prepare('SELECT role, is_guest FROM users WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).send('Utilisateur introuvable.');
  if (target.is_guest && req.body.role === 'admin') return res.status(409).send('Un compte invité de démonstration ne peut pas être administrateur.');
  if (target.role === 'admin' && req.body.role !== 'admin' && db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get().n <= 1) return res.status(409).send('Le dernier administrateur ne peut pas être rétrogradé.');
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(req.body.role, req.params.id);
  audit(req.user.id, 'rôle utilisateur modifié');
  res.redirect('/admin/utilisateurs');
});
app.get('/admin/commandes', requireAdmin, (req, res) => {
  const rows = db.prepare('SELECT p.*, u.email FROM purchases p JOIN users u ON u.id = p.user_id ORDER BY p.id DESC').all();
  appPage(req, res, 'Admin — Commandes', `<h1>Commandes & abonnements</h1>${rows.map(m => `<div class="card"><p>${L.esc(m.email)} · ${L.esc(m.label)} · ${L.money(m.amount)} · ${L.esc(m.status)}</p>${m.status === 'en attente' ? `<form method="POST" action="/admin/commandes/${m.id}/confirmer"><button class="btn btn-primary" type="submit">Confirmer le paiement</button></form>` : '<p class="muted">Statut confirmé.</p>'}</div>`).join('') || '<p>Aucune commande.</p>'}`);
});
app.post('/admin/commandes/:id/confirmer', requireAdmin, (req, res) => {
  db.exec('BEGIN IMMEDIATE');
  try {
    const m = db.prepare('SELECT * FROM purchases WHERE id = ?').get(req.params.id);
    if (!m || m.status !== 'en attente') { db.exec('ROLLBACK'); return res.redirect('/admin/commandes'); }
    db.prepare("UPDATE purchases SET status = 'payé' WHERE id = ? AND status = 'en attente'").run(m.id);
    if (m.kind === 'abonnement') {
      const plan = m.label.replace('Abonnement ', '');
      db.prepare('UPDATE users SET plan = ? WHERE id = ?').run(plan, m.user_id);
    }
    if (m.kind === 'credits') {
      const n = Number((m.label.match(/\d+/) || [0])[0]);
      if (n > 0) L.addCredits(m.user_id, n, 'Achat de crédits confirmé');
    }
    audit(req.user.id, 'commande confirmée');
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
  res.redirect('/admin/commandes');
});
app.get('/admin/prix-juste', requireAdmin, (req, res) => {
  const fields = [['hours','Temps de travail (heures)'],['hourly','Coût horaire souhaité (€)'],['fixed','Autres coûts directs (€)'],['margin','Marge brute souhaitée sur le prix (%)']];
  const requested = Object.keys(req.query).length > 0;
  let result = '';
  if (requested) {
    const vals = fields.map(([key]) => req.query[key]);
    if (vals.some(v=>typeof v !== 'string' || !/^(?:0|[1-9]\d{0,5})(?:[.,]\d{1,2})?$/.test(v))) return res.status(400).send('Saisissez des montants positifs valides (deux décimales au maximum).');
    const [hours, hourly, fixed, margin] = vals.map(v=>Number(v.replace(',','.')));
    if (margin >= 100 || hours * hourly + fixed > 100000000) return res.status(400).send('Marge inférieure à 100 % et coûts raisonnables requis.');
    const cost = hours*hourly+fixed;
    const target = Math.ceil((cost / (1-margin/100))*100 - 1e-8)/100;
    result = `<section class="card"><h2>Repère calculé</h2><p>Coût direct saisi : <strong>${L.money(cost)}</strong></p><p>Prix indicatif pour cette marge : <strong>${L.money(target)}</strong></p><p>Calcul : (temps × coût horaire + autres coûts directs) ÷ (1 − marge / 100), arrondi au centime supérieur.</p><p>Ce repère ne garantit ni vente ni bénéfice net : estimez séparément TVA, impôts, frais fixes, frais de paiement, temps non facturé et aléas. Ne modifie aucun tarif.</p></section>`;
  }
  appPage(req, res, 'Calculer un prix', `<h1>Construire un prix accessible et viable</h1><p class="lead">Saisissez vos propres coûts pour éclairer le choix d’un tarif. Aucune donnée de marché ni garantie de rentabilité n’est supposée.</p><form class="card" method="GET" action="/admin/prix-juste">${fields.map(([key,label])=>`<label>${L.esc(label)}<input name="${key}" type="number" min="0" ${key==='margin'?'max="99.99"':'max="999999.99"'} step="0.01" value="${L.esc(typeof req.query[key] === 'string' ? req.query[key] : '')}" required></label>`).join('')}<button class="btn btn-primary">Calculer mon repère</button></form>${result}<a class="btn" href="/admin/tarifs">Revenir aux tarifs administrables</a>`);
});
app.get('/admin/tarifs', requireAdmin, (req, res) => {
  const p = getPricing();
  appPage(req, res, 'Admin — Tarifs', `<h1>Tarifs administrables</h1><p>Ces montants sont indicatifs et modifient les nouvelles estimations, pas les demandes déjà envoyées. Vérifiez vos coûts avant de choisir un prix.</p><a class="btn" href="/admin/prix-juste">Calculer un repère de prix</a><form method="POST" action="/admin/tarifs" class="card">${Object.entries(p).map(([k, v]) => `<label>${L.esc(k)}<input name="${L.esc(k)}" value="${L.esc(v)}"></label>`).join('')}<button class="btn btn-primary" type="submit">Enregistrer les tarifs</button></form>`);
});
app.post('/admin/tarifs', requireAdmin, (req, res) => {
  const keys = Object.keys(getPricing());
  for (const k of keys) { const v = req.body[k]; if (typeof v !== 'string' || !v.trim() || !Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > 1000000 || (k.startsWith('commission_') && Number(v) > 100)) return res.status(400).send('Tarifs invalides : saisissez des valeurs de 0 à 1 000 000 (commissions de 0 à 100 %).'); }
  db.exec('BEGIN IMMEDIATE');
  try { for (const k of keys) setPricing(k, req.body[k]); audit(req.user.id, 'tarifs modifiés'); db.exec('COMMIT'); }
  catch (err) { db.exec('ROLLBACK'); throw err; }
  res.redirect('/admin/tarifs?ok=1');
});
const EXPENSE_CATEGORIES = ['hébergement','api','fournisseur','paiement','logiciel','publicité','remboursement','autre'];
app.get('/admin/finances', requireAdmin, (req, res) => {
  let filters;
  try { filters = W.parseFilters(req.query, { category: EXPENSE_CATEGORIES }); }
  catch { return res.status(400).send('Filtres de dépenses invalides.'); }
  const byKind = db.prepare("SELECT kind, COALESCE(SUM(amount),0) s FROM purchases WHERE status = 'payé' GROUP BY kind").all();
  const encaisse = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM purchases WHERE status = 'payé'").get().s;
  const facture = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM purchases WHERE status = 'en attente'").get().s;
  const depenses = db.prepare('SELECT COALESCE(SUM(amount),0) s FROM expenses').get().s;
  const allExp = db.prepare('SELECT * FROM expenses ORDER BY id DESC').all();
  const qNorm = W.normalize(filters.q);
  const expRows = allExp.filter(e => (!filters.category || e.category === filters.category) && (!qNorm || W.normalize(e.label).includes(qNorm)));
  const option = (value, label, selected) => `<option value="${L.esc(value)}" ${selected === value ? 'selected' : ''}>${L.esc(label)}</option>`;

  appPage(req, res, 'Admin — Finances', `<h1>Tableau de bord financier</h1>
  <div class="grid-4"><div class="card"><div class="price">${L.money(facture)}</div><p>Demandes en attente (non facturées)</p></div><div class="card"><div class="price">${L.money(encaisse)}</div><p>Revenus encaissés</p></div><div class="card"><div class="price">${L.money(depenses)}</div><p>Dépenses</p></div><div class="card"><div class="price">${L.money(encaisse - depenses)}</div><p>Solde indicatif (encaissé − dépenses, hors impôts)</p></div></div>
  <h2>Revenus encaissés par catégorie</h2>${byKind.map(r => `<p>${L.esc(r.kind)} : ${L.money(r.s)}</p>`).join('') || '<p>Aucun revenu encaissé.</p>'}
  <p class="muted">Les commissions ne sont pas suivies en montant : aucun revenu partenaire n’est comptabilisé.</p>
  <h2>Ajouter une dépense</h2><form method="POST" action="/admin/finances/depense" class="card"><label>Libellé<input name="label" maxlength="200" required></label><label>Montant (€)<input name="amount" type="number" min="0" max="100000000" step="0.01" required></label><label>Catégorie<select name="category">${EXPENSE_CATEGORIES.map(c => `<option>${L.esc(c)}</option>`).join('')}</select></label><button class="btn btn-primary" type="submit">Ajouter</button></form>
  <h2>Dépenses enregistrées (${expRows.length} / ${allExp.length})</h2>
  <form method="GET" action="/admin/finances" class="card quote-search"><div class="search-two"><label>Rechercher une dépense<input name="q" type="search" maxlength="160" value="${L.esc(filters.q)}"></label><label>Catégorie<select name="category">${option('', 'Toutes', filters.category)}${EXPENSE_CATEGORIES.map(c => option(c, c, filters.category)).join('')}</select></label></div><div class="cta-row"><button class="btn btn-primary" type="submit">Filtrer</button><a class="btn" href="/admin/finances">Effacer les filtres</a></div></form>
  ${expRows.map(e => `<div class="card"><p>${L.esc(e.label)} · ${L.money(e.amount)} · ${L.esc(e.category)} · ${L.esc(e.created_at)}</p><form method="POST" action="/admin/finances/depense/${e.id}/supprimer" onsubmit="return confirm('Supprimer cette dépense ?')"><button class="btn btn-danger" type="submit">Supprimer</button></form></div>`).join('') || '<p>Aucune dépense.</p>'}
  <h2>Simulateur de revenus (illustratif)</h2><p>Les montants sont des hypothèses et ne modifient pas les finances réelles. La commission partenaire est incluse seulement dans le scénario et ne signifie pas qu’un contrat existe.</p>
  <form class="card" id="scenarioForm">
  ${[['sites','Sites vendus',5],['sitePrice','Prix par site (€)',getPricing().site_pro],['starter','Abonnés Starter',50],['starterPrice','Prix Starter (€)',getPricing().plan_starter],['pro','Abonnés Pro',30],['proPrice','Prix Pro (€)',getPricing().plan_pro],['business','Abonnés Business',10],['businessPrice','Prix Business (€)',getPricing().plan_business],['packs','Packs de crédits',50],['packPrice','Prix par pack (€)',getPricing().credits_300],['partners','Ventes partenaires',20],['partnerPrice','Valeur moyenne d’une vente partenaire (€)',20],['commission','Commission hypothétique (%)',getPricing().commission_marketplace],['direct','Coûts directs (€)',0],['overhead','Autres dépenses (€)',0],['refunds','Remboursements (€)',0]].map(([id,label,value])=>`<label>${label}<input name="${id}" type="number" min="0" step="any" value="${L.esc(value)}" required></label>`).join('')}
  <button class="btn btn-primary" type="submit">Calculer</button><div id="scenarioResult" role="status" aria-live="polite"></div><p class="muted">Marge indicative = revenus − remboursements − coûts directs. Résultat avant impôts = marge − autres dépenses. Ce n’est ni une prévision garantie ni le bénéfice net.</p></form><script src="/simulator.js" defer></script>`);
});
app.post('/admin/finances/depense', requireAdmin, (req, res) => {
  const { label, amount, category } = req.body;
  if (typeof label !== 'string' || !label.trim() || label.length > 200 || typeof amount !== 'string' || !amount.trim() || !Number.isFinite(Number(amount)) || Number(amount) < 0 || Number(amount) > 100000000 || !EXPENSE_CATEGORIES.includes(category)) return res.status(400).send('Dépense invalide.');
  db.prepare('INSERT INTO expenses (label, amount, category) VALUES (?, ?, ?)').run(label.trim(), Math.round(Number(amount) * 100) / 100, category);
  audit(req.user.id, 'dépense ajoutée');
  res.redirect('/admin/finances');
});
app.post('/admin/finances/depense/:id/supprimer', requireAdmin, (req, res) => {
  const result = db.prepare('DELETE FROM expenses WHERE id = ?').run(req.params.id);
  if (!result.changes) return res.status(404).send('Dépense introuvable.');
  audit(req.user.id, 'dépense supprimée');
  res.redirect('/admin/finances');
});
function validPartnerFields(body) {
  let url;
  try { url = new URL(body.url); if (url.protocol !== 'https:' || url.username || url.password) throw new Error(); } catch { return null; }
  const { name = '', category = '', description = '', price = '', commission_rate = '0', commission_status = 'non confirmé' } = body;
  if ([name, category, description, price, commission_rate].some(x => typeof x !== 'string' || x.length > 5000) || !name.trim() || name.length > 160 || !['non confirmé', 'confirmé'].includes(commission_status) || !Number.isFinite(Number(commission_rate)) || Number(commission_rate) < 0 || Number(commission_rate) > 100) return null;
  return { name: name.trim(), category: category.trim(), description, price: price.trim(), url: url.href, commission_rate: Number(commission_rate), commission_status };
}
app.get('/admin/partenaires', requireAdmin, (req, res) => {
  const rows = db.prepare('SELECT * FROM partners ORDER BY id DESC').all();
  appPage(req, res, 'Admin — Partenaires', `<h1>Partenaires</h1><form method="POST" action="/admin/partenaires/ajouter" class="card"><h3>Ajouter un partenaire</h3><label>Nom<input name="name" maxlength="160" required></label><label>Catégorie<input name="category" maxlength="160"></label><label>Description<textarea name="description" maxlength="5000"></textarea></label><label>Prix affiché<input name="price" maxlength="160"></label><label>URL<input name="url" placeholder="https://…" required></label><label>Taux de commission (%)<input name="commission_rate" type="number" min="0" max="100" step="0.1" value="0"></label><label>Statut commission<select name="commission_status"><option>non confirmé</option><option>confirmé</option></select></label><button class="btn btn-primary" type="submit">Ajouter</button></form>
  ${rows.map(r => `<div class="card"><h3>${L.esc(r.name)}</h3><p>${L.esc(r.category)} · ${L.esc(r.description)} · ${L.esc(r.price)} · Commission : ${L.esc(r.commission_rate)} % (${L.esc(r.commission_status)})</p><details><summary>Modifier</summary><form method="POST" action="/admin/partenaires/${r.id}/modifier"><label>Nom<input name="name" maxlength="160" value="${L.esc(r.name)}" required></label><label>Catégorie<input name="category" maxlength="160" value="${L.esc(r.category)}"></label><label>Description<textarea name="description" maxlength="5000">${L.esc(r.description)}</textarea></label><label>Prix affiché<input name="price" maxlength="160" value="${L.esc(r.price)}"></label><label>URL<input name="url" value="${L.esc(r.url)}" required></label><label>Taux de commission (%)<input name="commission_rate" type="number" min="0" max="100" step="0.1" value="${L.esc(r.commission_rate)}"></label><label>Statut commission<select name="commission_status"><option ${r.commission_status === 'non confirmé' ? 'selected' : ''}>non confirmé</option><option ${r.commission_status === 'confirmé' ? 'selected' : ''}>confirmé</option></select></label><button class="btn">Enregistrer</button></form></details><form method="POST" action="/admin/partenaires/${r.id}/supprimer" onsubmit="return confirm('Supprimer ?')"><button class="btn btn-danger" type="submit">Supprimer</button></form></div>`).join('') || '<p>Aucun partenaire.</p>'}`);
});
app.post('/admin/partenaires/ajouter', requireAdmin, (req, res) => {
  const partner = validPartnerFields(req.body);
  if (!partner) return res.status(400).send('Offre partenaire ou URL HTTPS invalide.');
  db.prepare('INSERT INTO partners (name, category, description, price, url, commission_rate, commission_status) VALUES (?, ?, ?, ?, ?, ?, ?)').run(partner.name, partner.category, partner.description, partner.price, partner.url, partner.commission_rate, partner.commission_status);
  res.redirect('/admin/partenaires');
});
app.post('/admin/partenaires/:id/modifier', requireAdmin, (req, res) => {
  const partner = validPartnerFields(req.body);
  if (!partner) return res.status(400).send('Offre partenaire ou URL HTTPS invalide.');
  const result = db.prepare('UPDATE partners SET name = ?, category = ?, description = ?, price = ?, url = ?, commission_rate = ?, commission_status = ? WHERE id = ?').run(partner.name, partner.category, partner.description, partner.price, partner.url, partner.commission_rate, partner.commission_status, req.params.id);
  if (!result.changes) return res.status(404).send('Partenaire introuvable.');
  res.redirect('/admin/partenaires');
});
app.post('/admin/partenaires/:id/supprimer', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM partners WHERE id = ?').run(req.params.id);
  res.redirect('/admin/partenaires');
});
app.get('/admin/support', requireAdmin, (req, res) => {
  let filters;
  try { filters = W.parseFilters(req.query, { status: W.SUPPORT_STATUSES, kind: ['clients', 'visiteurs'] }); }
  catch { return res.status(400).send('Filtres de support invalides.'); }
  const all = db.prepare('SELECT t.*, u.email FROM support_tickets t LEFT JOIN users u ON u.id = t.user_id ORDER BY t.id DESC').all();
  const qNorm = W.normalize(filters.q);
  const found = all.filter(t => (!filters.status || t.status === filters.status) && (!filters.kind || (filters.kind === 'clients' ? t.user_id > 0 : t.user_id === 0)) && (!qNorm || [t.subject, t.email || 'visiteur', t.category, t.message].some(x => W.normalize(x).includes(qNorm))));
  const result = W.paginate(found, filters.page, all.length);
  const option = (value, label, selected) => `<option value="${L.esc(value)}" ${selected === value ? 'selected' : ''}>${L.esc(label)}</option>`;
  const pageLink = n => '/admin/support?' + new URLSearchParams({ q: filters.q, status: filters.status, kind: filters.kind, page: String(n) }).toString();
  const pagination = result.pages > 1 ? `<nav class="quote-pagination" aria-label="Pages de support">${result.page > 1 ? `<a class="btn" href="${L.esc(pageLink(result.page - 1))}">← Page précédente</a>` : ''}<span>Page ${result.page} / ${result.pages}</span>${result.page < result.pages ? `<a class="btn" href="${L.esc(pageLink(result.page + 1))}">Page suivante →</a>` : ''}</nav>` : '';
  appPage(req, res, 'Admin — Support', `<h1>Demandes de support</h1><p>Les réponses sont visibles dans l’espace du client ; aucun email n’est envoyé. Les messages de visiteurs doivent être traités via leur adresse de contact.</p>
  <form method="GET" action="/admin/support" class="card quote-search"><div class="quote-search-fields"><label>Rechercher<input name="q" type="search" maxlength="160" value="${L.esc(filters.q)}" placeholder="Sujet, email ou message"></label><label>Statut<select name="status">${option('', 'Tous', filters.status)}${W.SUPPORT_STATUSES.map(x => option(x, x, filters.status)).join('')}</select></label><label>Origine<select name="kind">${option('', 'Toutes', filters.kind)}${option('clients', 'Comptes clients', filters.kind)}${option('visiteurs', 'Visiteurs (/contact)', filters.kind)}</select></label></div><div class="cta-row"><button class="btn btn-primary" type="submit">Filtrer</button><a class="btn" href="/admin/support">Effacer les filtres</a></div><p role="status">${result.count} demande(s) sur ${result.total} · page ${result.page} / ${result.pages}</p></form>
  ${result.rows.map(t => `<div class="card"><h3>${L.esc(t.subject)}</h3><p>${L.esc(t.email || 'visiteur')} · ${L.esc(t.category)} · <strong>${L.esc(t.status)}</strong> · ${L.esc(t.created_at || '')}</p>${ticketThread(t)}${t.user_id ? `<form method="POST" action="/admin/support/${t.id}/repondre"><label>Réponse<textarea name="reply" maxlength="5000" required></textarea></label><button class="btn btn-primary" type="submit">Répondre et clôturer</button></form>` : ''}<form method="POST" action="/admin/support/${t.id}/statut" class="inline-action-form"><label>Statut<select name="status">${W.SUPPORT_STATUSES.map(x => `<option ${t.status === x ? 'selected' : ''}>${L.esc(x)}</option>`).join('')}</select></label><button class="btn" type="submit">Mettre à jour</button></form></div>`).join('') || (result.total ? '<p>Aucune demande ne correspond à ces filtres.</p>' : '<p>Aucune demande.</p>')}${pagination}`);
});
app.post('/admin/support/:id/repondre', requireAdmin, (req, res) => {
  const ticket = db.prepare('SELECT id FROM support_tickets WHERE id = ? AND user_id != 0').get(req.params.id);
  if (!ticket) return res.status(404).send('Demande introuvable.');
  if (typeof req.body.reply !== 'string' || !req.body.reply.trim() || req.body.reply.length > 5000) return res.status(400).send('Réponse invalide.');
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare("INSERT INTO ticket_messages (ticket_id, sender, message) VALUES (?, 'admin', ?)").run(ticket.id, req.body.reply.trim());
    db.prepare("UPDATE support_tickets SET status = 'résolu' WHERE id = ?").run(ticket.id);
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
  res.redirect('/admin/support');
});
app.post('/admin/support/:id/statut', requireAdmin, (req, res) => {
  if (!W.SUPPORT_STATUSES.includes(req.body.status)) return res.status(400).send('Statut invalide.');
  const result = db.prepare('UPDATE support_tickets SET status = ? WHERE id = ?').run(req.body.status, req.params.id);
  if (!result.changes) return res.status(404).send('Demande introuvable.');
  res.redirect('/admin/support');
});
app.get('/admin/parametres', requireAdmin, (req, res) => {
  const smtp = Mail.isConfigured() ? 'configuré (à vérifier en conditions réelles)' : 'non configuré';
  const stripe = Payments.isConfigured() ? 'mode test configuré (aucun encaissement réel)' : 'non configuré';
  const demo = process.env.DEMO_EPHEMERAL === 'true' ? 'actif (base éphémère)' : 'inactif';
  appPage(req, res, 'Admin — Paramètres', `<h1>Intégrations et état système</h1><p>Paiement réel, fournisseur IA et publication de sites non intégrés. Aucun secret ne doit être saisi dans l’interface.</p>
  <div class="card"><ul><li><strong>Messagerie SMTP (réinitialisation) :</strong> ${smtp}</li><li><strong>Stripe (tests uniquement) :</strong> ${stripe}</li><li><strong>Mode invité démo :</strong> ${demo}</li><li><strong>Environnement Node :</strong> ${L.esc(process.env.NODE_ENV || 'development')}</li></ul></div>
  <a class="btn btn-ghost" href="/admin/tarifs">Modifier les tarifs indicatifs</a>`);
});

app.use((req, res) => res.status(404).send('Page introuvable. <a href="/">Retour à l’accueil</a>'));
app.listen(PORT, '0.0.0.0', () => console.log(`PlateformePro en écoute sur le port ${PORT}`));
