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
<button class="icon-btn" id="themeBtn" aria-label="Changer le contraste">◐</button>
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
  return `
<section class="home-hero"><div class="wrap hero-layout">
  <div class="hero-copy"><div class="eyebrow"><span class="status-dot"></span> L’ESPACE DE VOTRE ACTIVITÉ <span class="eyebrow-divider"></span> PLATEFORME PRO</div>
    <h1>Les grandes idées<br>méritent <em>un espace.</em></h1>
    <p class="hero-intro">Imaginez votre site. Organisez votre activité.<br>Avancez, à votre façon.</p>
    <div class="cta-row"><a class="btn btn-primary btn-lg" href="/app">Découvrir la plateforme <span aria-hidden="true">↗</span></a><a class="btn btn-outline btn-lg" href="/configurateur">Créer mon projet <span aria-hidden="true">→</span></a></div>
    <div class="hero-footnote"><span class="tiny-orbit">✳</span><span>UN POINT DE DÉPART, DES POSSIBILITÉS À EXPLORER</span></div>
  </div>
  <div class="hero-visual" aria-label="Illustration de l’espace de travail"><div class="visual-glow"></div><div class="visual-topline"><span>VOTRE ESPACE DE TRAVAIL</span><span>01 / 04</span></div>
    <div class="workspace-illustration"><div class="workspace-top"><span class="workspace-mark">✳</span><span>VOTRE ESPACE</span><span class="workspace-dots">•••</span></div><div class="workspace-inner"><div class="workspace-side"><i></i><i></i><i></i><i></i></div><div class="workspace-main"><small>VUE D’ENSEMBLE</small><strong>Bonjour, créateur.</strong><p>Votre activité prend forme.</p><div class="workspace-stats"><span><small>PROJETS DE SITE</small><b>01</b></span><span><small>CLIENTS</small><b>03</b></span></div><div class="workspace-project"><span class="project-icon">◈</span><span><b>Mon projet de site</b><small>En préparation</small></span><span>↗</span></div></div></div></div>
    <div class="visual-caption"><span>UN SEUL ESPACE.<br>TOUTE VOTRE VISION.</span><span>APERÇU ILLUSTRATIF ↗</span></div>
  </div>
</div><div class="wrap hero-bottom"><span>CONÇU POUR LES IDÉES QUI AVANCENT</span><a href="#decouvrir">FAIRE DÉFILER <span aria-hidden="true">↓</span></a></div></section>
<section class="home-intro wrap" id="decouvrir"><div class="section-index">01 / L’ESSENTIEL</div><div><h2>Moins de dispersion.<br><em>Plus de possibilités.</em></h2><p>Un espace pour donner forme à vos idées et garder l’essentiel à portée de main.</p></div><span class="intro-symbol" aria-hidden="true">✳</span></section>
<section class="feature-editorial wrap"><div class="feature-copy"><span class="section-index">02 / CRÉATION DE SITE</span><h2>Votre vision.<br><em>Votre point de départ.</em></h2><p>Du premier choix à la demande de devis, construisez votre projet à votre rythme.</p><a class="text-link" href="/configurateur">Explorer le configurateur <span>↗</span></a><div class="feature-meta"><span>12 ÉTAPES GUIDÉES</span><span>ESTIMATION DÉTAILLÉE</span></div></div><div class="site-composition"><div class="site-browser"><div class="browser-bar"><span>● ● ●</span><span>VOTRE PROJET / CONFIGURATEUR</span><span>↗</span></div><img class="site-browser-image" src="/apercu-configurateur.png" alt="Aperçu du configurateur : choix de l’objectif du site" loading="lazy"><small class="capture-caption">CAPTURE DU CONFIGURATEUR · EXEMPLE DE PROJET</small></div><div class="floating-note"><span>VOTRE PASSEPORT</span><strong>Une idée plus claire<br>de votre projet.</strong><span>01 — 03 &nbsp; ↗</span></div></div></section>
<section class="tools-strip"><div class="wrap tools-grid"><div><span class="section-index">03 / OUTILS DE TEXTE</span><h2>Des mots pour<br><em>aller plus loin.</em></h2><p>Descriptions, idées et réponses : des modèles de texte locaux pour vous aider à démarrer.</p><a class="text-link" href="/outils">Découvrir les outils <span>↗</span></a><p class="fine-print">Sans IA externe : les textes sont générés à partir de modèles.</p></div><div class="text-composition"><span class="text-spark">✳</span><div class="text-card"><div class="browser-bar"><span>OUTILS DE TEXTE</span><span>✦</span></div><small>UN PREMIER BROUILLON</small><p>« Présentez votre activité avec des mots qui vous ressemblent. »</p><div class="text-lines"><i></i><i></i><i></i></div><span class="text-tag">MODÈLES LOCAUX &nbsp; ↗</span></div></div></div></section>
<section class="management wrap"><div class="management-heading"><span class="section-index">04 / AU QUOTIDIEN</span><h2>Tout ce qui compte,<br><em>au même endroit.</em></h2><p>Clients, projets, documents : retrouvez les outils essentiels dans votre espace.</p><a class="text-link" href="/app">Visiter mon espace <span>↗</span></a></div><div class="management-visual"><div class="management-title"><span>VOTRE ACTIVITÉ</span><span>VUE D’ENSEMBLE ↗</span></div><div class="management-row"><span class="management-number">01</span><strong>Projets & tâches</strong><span>↗</span></div><div class="management-row"><span class="management-number">02</span><strong>Clients & suivi</strong><span>↗</span></div><div class="management-row"><span class="management-number">03</span><strong>Documents & devis</strong><span>↗</span></div><small>APERÇU ILLUSTRATIF · FONCTIONS EN COURS DE DÉVELOPPEMENT</small></div></section>
<section class="home-final wrap"><div class="final-content"><span class="section-index">VOTRE PROCHAINE ÉTAPE</span><h2>À vous de<br><em>créer la suite.</em></h2><p>Une idée suffit pour commencer.</p><div class="cta-row"><a class="btn btn-primary btn-lg" href="/app">Découvrir la plateforme <span>↗</span></a><a class="btn btn-outline btn-lg" href="/configurateur">Créer mon projet <span>→</span></a></div></div><span class="final-orbit" aria-hidden="true">✳</span></section>
<section class="wrap home-disclaimer"><p>Votre passeport de projet rassemble vos réponses et une estimation indicative. Paiements réels, publication de sites et abonnements payants ne sont pas disponibles.</p><a href="/tarifs">Voir les tarifs et disponibilités ↗</a></section>`;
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
