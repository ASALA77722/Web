// Vues publiques et gabarit général
const { esc, money, SECTORS, TEMPLATES } = require('./lib');

function layout({ title, desc, body, user, pricing, active = '' }) {
  const demo = process.env.DEMO_EPHEMERAL === 'true';
  const nav = demo && user?.is_guest
    ? `<a class="btn btn-primary" href="/app">Mon espace invité</a>`
    : user
      ? `<a href="/app">Mon espace</a><a href="/app/abonnement">Abonnement</a><form method="POST" action="/deconnexion"><button class="nav-link" type="submit">Déconnexion</button></form>`
      : demo ? `<a class="btn btn-primary" href="/app">Accéder à la démo</a>` : `<a href="/connexion">Connexion</a><a class="btn btn-primary" href="/inscription">Commencer gratuitement</a>`;
  if (demo) body = body.replaceAll('href="/inscription"', 'href="/app"').replaceAll('Créer un compte gratuitement', 'Accéder à la démo').replaceAll('Créer un compte gratuit', 'Accéder à la démo').replaceAll('Créer un compte', 'Accéder à la démo').replaceAll('Créer mon compte gratuitement', 'Accéder à la démo').replaceAll('Commencer gratuitement', 'Accéder à la démo').replace('Compte gratuit nécessaire :', 'Accès invité automatique :').replace('Créez votre compte</li>', 'Ouvrez la démo</li>');
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — Plateforme Pro</title>
<meta name="description" content="${esc(desc || 'Tous les outils essentiels pour créer, développer et gérer votre activité au même endroit.')}">
<link rel="stylesheet" href="/style.css">
<script>try{if(localStorage.getItem('theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}</script>
</head><body>
${process.env.DEMO_EPHEMERAL === 'true' ? '<div class="demo-warning" role="status">Démo temporaire sans connexion : session invitée, données non récupérables et susceptibles d’être effacées. Ne saisissez aucune donnée réelle de client.</div>' : ''}
<header class="site-header"><div class="wrap header-in">
<a class="logo" href="/">◆ Plateforme<span>Pro</span></a>
<nav class="main-nav" id="mainNav">
<a href="/" class="${active==='accueil'?'on':''}">Accueil</a>
<a href="/fonctionnalites">Fonctionnalités</a>
<a href="/solutions">Solutions</a>
<a href="/configurateur">Création de site</a>
<a href="/outils">Outils</a>
<a href="/tarifs">Tarifs</a>
<a href="/partenaires">Partenaires</a>
${nav}
</nav>
<div class="header-actions">
<button class="icon-btn" id="themeBtn" aria-label="Basculer le thème">◐</button>
<button class="icon-btn burger" id="burger" aria-label="Ouvrir le menu" aria-controls="mainNav" aria-expanded="false">☰</button>
</div></div></header>
<main>${body}</main>
<footer class="site-footer"><div class="wrap footer-grid">
<div><strong>◆ PlateformePro</strong><p>Tous les outils essentiels pour créer, développer et gérer votre activité au même endroit.</p></div>
<div><strong>Produit</strong><a href="/fonctionnalites">Fonctionnalités</a><a href="/tarifs">Tarifs</a><a href="/configurateur">Configurateur de site</a><a href="/outils">Outils de texte</a></div>
<div><strong>Aide</strong><a href="/faq">FAQ</a><a href="/contact">Contact</a><a href="/app/support">Assistance</a></div>
<div><strong>Légal</strong><a href="/cgv">Conditions générales</a><a href="/politique-confidentialite">Politique de confidentialité</a><a href="/mentions-legales">Mentions légales</a><a href="/cookies">Gestion des cookies</a></div>
</div><div class="wrap footer-base"><small>© ${new Date().getFullYear()} PlateformePro — Les liens partenaires sont signalés « lien affilié » lorsqu’ils le sont.</small></div></footer>
<script src="/app.js"></script>
</body></html>`;
}

function homePage(pricing) {
  const plans = [
    { name: 'Gratuit', price: '0 €', desc: 'Découvrir la plateforme', feats: ['Tableau de bord', 'Configurateur de site', '20 crédits pour modèles de texte'] },
    { name: 'Starter', price: money(pricing.plan_starter) + '/mois', desc: 'Indépendants et petites activités', feats: ['Offre envisagée', 'Limites à définir', 'Souscription indisponible'] },
    { name: 'Pro', price: money(pricing.plan_pro) + '/mois', desc: 'Professionnels actifs', feats: ['Offre envisagée', 'Limites à définir', 'Souscription indisponible'] },
    { name: 'Business', price: money(pricing.plan_business) + '/mois', desc: 'Petites entreprises', feats: ['Offre envisagée', 'Limites à définir', 'Souscription indisponible'] }
  ];
  const cards = [
    ['🌐', 'Création de site', 'Configurez votre futur site en 12 étapes simples, sans aucune compétence technique.', '/configurateur'],
    ['🤖', 'Outils de texte', 'Descriptions, idées et modèles de réponses : génération locale sans modèle IA externe.', '/outils'],
    ['💼', 'Gestion d’entreprise', 'CRM, devis, factures, projets et documents centralisés dans un seul espace.', '/app'],
    ['📅', 'Réservations', 'Définissez des créneaux UTC et recevez des demandes de rendez-vous.', '/app/reservations'],
    ['🛒', 'Catalogue produits', 'Ajoutez des produits et suivez vos stocks en interne. Aucune vitrine publique ni paiement intégré.', '/app/boutique'],
    ['🎨', 'Studio graphique', 'Créez des visuels et bannières, puis exportez-les en PNG.', '/app/studio']
  ];
  return `
<section class="hero"><div class="wrap hero-in">
<div><span class="badge">Plateforme tout-en-un pour professionnels</span>
<h1>Tous les outils essentiels pour créer, développer et gérer votre activité au même endroit.</h1>
<p class="lead">Préparez votre projet de site internet et organisez vos clients et documents dans un même espace.</p>
<div class="cta-row"><a class="btn btn-primary btn-lg" href="/inscription">Commencer gratuitement</a><a class="btn btn-ghost btn-lg" href="/choisir">Comparer selon mon budget</a></div>
<p class="note">Sans engagement. Paiement en ligne et abonnements payants non disponibles pour le moment.</p></div>
<div class="hero-card"><h3>Aperçu de votre espace</h3><ul class="mini-list">
<li>📁 Projets de site suivis étape par étape</li><li>👥 Clients, devis et factures</li><li>🤖 Crédits de texte et historique de consommation</li><li>📅 Rendez-vous et suivi des demandes</li></ul>
<a class="btn btn-primary" href="/configurateur">Configurer mon site</a></div>
</div></section>
<section class="wrap" id="fonctionnalites"><h2>Les problèmes que nous résolvons</h2>
<div class="grid-3">
<div class="card"><h3>Site trop compliqué à créer</h3><p>Notre configurateur guidé vous aide à définir votre site en quelques minutes, sans code.</p></div>
<div class="card"><h3>Multiplication des abonnements</h3><p>Centralisez vos outils de gestion au même endroit, avec une offre gratuite pour démarrer.</p></div>
<div class="card"><h3>Gestion commerciale dispersée</h3><p>Clients, devis, factures et projets réunis dans un tableau de bord unique.</p></div>
</div></section>
<section class="wrap"><h2>Fonctionnalités principales</h2><div class="grid-3">
${cards.map(c => `<div class="card"><div class="card-ico">${c[0]}</div><h3>${c[1]}</h3><p>${c[2]}</p><a class="btn btn-ghost" href="${c[3]}">Découvrir</a></div>`).join('')}
</div></section>
<section class="passport-band"><div class="wrap passport-hero"><div><span class="badge">Un projet plus clair dès le départ</span><h2>Votre passeport de projet</h2><p class="lead">Transformez vos réponses en un dossier utile : estimation expliquée, points à préparer et plan d’action adapté à votre activité.</p><p>Compte gratuit nécessaire : consultez et téléchargez votre passeport depuis votre espace, sans crédit ni service externe. L’estimation reste indicative et ne remplace pas un devis final.</p><a class="btn btn-primary btn-lg" href="/configurateur">Créer mon passeport gratuitement</a></div><div class="passport-demo" aria-label="Ce que contient le passeport"><div class="passport-demo-head"><span>VOTRE PASSEPORT</span><strong>Projet de site</strong><small>Construit à partir de vos réponses</small></div><div class="passport-demo-row"><span class="passport-icon">01</span><div><strong>Préparer</strong><small>Les informations à rassembler</small></div></div><div class="passport-demo-row"><span class="passport-icon">02</span><div><strong>Comprendre le prix</strong><small>Base, pages et options tarifées</small></div></div><div class="passport-demo-row"><span class="passport-icon">03</span><div><strong>Passer à l’action</strong><small>Étapes adaptées à votre objectif</small></div></div></div></div></section>
<section class="band"><div class="wrap"><h2>Créez votre site en 6 étapes</h2>
<ol class="steps"><li>Créez votre compte</li><li>Choisissez vos outils ou services</li><li>Configurez votre projet</li><li>Consultez les tarifs</li><li>Transmettez votre demande de devis</li><li>Suivez votre projet depuis votre espace</li></ol>
<a class="btn btn-primary btn-lg" href="/configurateur">Configurer mon site</a></div></section>
<section class="wrap" id="tarifs"><h2>Commencer gratuitement, préparer la suite</h2><p>Le compte gratuit est disponible. Les prix des abonnements ci-dessous sont envisagés : souscription et paiement indisponibles.</p>
<div class="grid-4">${plans.map(p => `<div class="card price-card"><h3>${p.name}</h3><div class="price">${p.price}</div><p>${p.desc}</p><ul>${p.feats.map(f => `<li>✓ ${f}</li>`).join('')}</ul><a class="btn btn-primary" href="/inscription">Créer un compte</a></div>`).join('')}</div>
<p class="note">Création de site sur mesure : Essentiel ${money(pricing.site_essentiel)} · Professionnel ${money(pricing.site_pro)} · Premium ${money(pricing.site_premium)} · E-commerce dès ${money(pricing.site_ecommerce)}. Estimations indicatives modifiables par l’administrateur ; options et frais à confirmer.</p></section>
<section class="wrap"><h2>Questions fréquentes</h2>
<details><summary>La plateforme est-elle vraiment gratuite au départ ?</summary><p>Oui. L’offre Gratuite (0 €) donne accès au tableau de bord, au configurateur et à 20 crédits de texte. Aucune carte bancaire n’est demandée à l’inscription.</p></details>
<details><summary>Comment fonctionne le paiement ?</summary><p>Le paiement en ligne et la souscription ne sont pas disponibles. Les demandes de site sont enregistrées pour étude.</p></details>
<details><summary>Les outils de texte sont-ils illimités ?</summary><p>Non. Chaque génération consomme des crédits, avec un solde et un historique visibles. Aucun crédit illimité n’est proposé.</p></details>
<details><summary>Puis-je annuler mon abonnement ?</summary><p>La souscription et l’annulation automatisées ne sont pas encore disponibles.</p></details>
</section>
<section class="band"><div class="wrap center"><h2>Centralisez votre activité et développez votre présence en ligne.</h2><a class="btn btn-primary btn-lg" href="/inscription">Créer mon compte gratuitement</a></div></section>`;
}

function featuresPage() {
  const cats = [
    ['Création web', [['Configurateur de site', 'Définissez votre site en 12 étapes guidées.', '/configurateur'], ['Passeport de projet', 'Estimation détaillée, points à préparer et plan d’action adapté à vos réponses.', '/app/projets'], ['Éditeur de site', 'Modifiez les sections de votre projet et prévisualisez le résultat.', '/app/projets'], ['Bibliothèque de modèles', 'Six directions graphiques indicatives, non des modèles prêts à publier.', '/configurateur'], ['Gestion des pages', 'Sélectionnez les pages de votre site (accueil, services, contact…).', '/configurateur'], ['Prévisualisation responsive', 'Aperçu ordinateur et mobile dans l’éditeur.', '/app/projets'], ['Publication', 'Non disponible : intégration de publication à développer.', '/app/projets']]],
    ['Outils de texte sans IA', [['Assistant rédactionnel', 'Génération locale de descriptions et de textes.', '/outils'], ['Aide au référencement', 'Vérification de vos titres et descriptions SEO.', '/outils'], ['Aide commerciale', 'Modèles de réponses et de relances clients.', '/outils'], ['Génération d’idées', 'Idées de contenu pour vos réseaux sociaux.', '/outils']]],
    ['Gestion d’entreprise', [['CRM', 'Clients, notes et suivi des prospects.', '/app/clients'], ['Devis', 'Créez et suivez vos devis.', '/app/devis'], ['Factures', 'Créez des brouillons à faire vérifier avant émission.', '/app/factures'], ['Projets et tâches', 'Suivez vos projets internes, tâches et échéances.', '/app/gestion-projets'], ['Documents', 'Centralisez vos documents.', '/app/documents']]],
    ['Marketing', [['SEO', 'Pages sectorielles et métadonnées optimisées.', '/solutions'], ['Analyses', 'Tableau de bord financier réservé à l’administration.', '/admin/finances']]],
    ['Commerce', [['Boutique', 'Produits, stocks et commandes.', '/app/boutique'], ['Réservations', 'Demandes publiques, disponibilités hebdomadaires UTC et suivi des rendez-vous.', '/app/reservations'], ['Partenaires', 'Catalogue indicatif de partenaires, sans achat intégré.', '/partenaires']]]
  ];
  return `<section class="wrap"><h1>Fonctionnalités</h1><p class="lead">Les outils sont en cours de développement ; les fonctions et intégrations indisponibles sont signalées.</p>
  ${cats.map(([t, items]) => `<h2>${t}</h2><div class="grid-3">${items.map(i => `<div class="card"><h3>${i[0]}</h3><p>${i[1]}</p><a class="btn btn-ghost" href="${i[2]}">Ouvrir</a></div>`).join('')}</div>`).join('')}</section>`;
}

function sectorPage(sector, pricing) {
  return `<section class="wrap"><p><a href="/solutions">← Solutions</a></p><h1>Création de site internet pour ${esc(sector.toLowerCase())}</h1>
  <p class="lead">Un site clair, rapide et adapté à votre activité, configuré en quelques minutes puis réalisé sur mesure.</p>
  <div class="grid-3">
  <div class="card"><h3>Options à discuter</h3><ul><li>Pages essentielles (accueil, services, contact)</li><li>Formulaire de demande de devis</li><li>Carte géographique et avis clients</li><li>Structure SEO de base</li></ul><p>Le périmètre exact et les intégrations sont à confirmer dans le devis.</p></div>
  <div class="card"><h3>Estimations indicatives</h3><p>Site essentiel : <strong>${money(pricing.site_essentiel)}</strong><br>Site professionnel : <strong>${money(pricing.site_pro)}</strong><br>Page supplémentaire : <strong>${money(pricing.page_supplementaire)}</strong></p></div>
  <div class="card"><h3>Comment démarrer</h3><p>1. Configurez votre site<br>2. Recevez un récapitulatif chiffré<br>3. Suivez l’avancement depuis votre espace</p></div>
  </div>
  <a class="btn btn-primary btn-lg" href="/configurateur?secteur=${encodeURIComponent(sector)}">Configurer mon site</a></section>`;
}

function legalPage(title, body) {
  return `<section class="wrap narrow"><h1>${esc(title)}</h1>${body}</section>`;
}

module.exports = { layout, homePage, featuresPage, sectorPage, legalPage };
