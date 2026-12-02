// Vues publiques et gabarit général
const { esc, money, SECTORS, TEMPLATES } = require('./lib');

// Symbole vectoriel : ne dépend pas du rendu emoji du système.
function brandStar() { return `<svg class="brand-star" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path fill="currentColor" d="M32 10 35 24 44 18 40 27 54 32 40 36 46 46 36 40 32 54 28 40 18 46 24 36 10 32 24 28 18 18 28 24Z"/></svg>`; }

// Dessins vectoriels décoratifs : aucun objet n'est un contrôle ou une donnée réelle.
const MOTION_ICONS = {
  building:'<path d="M13 51h38M18 51V18l14-7 14 7v33M25 25h3m8 0h3M25 33h3m8 0h3M29 51V40h6v11"/>',
  target:'<circle cx="32" cy="32" r="22"/><circle cx="32" cy="32" r="13"/><circle cx="32" cy="32" r="4"/><path d="M33 31l15-15m-1-6v7h7"/>',
  browser:'<rect x="9" y="13" width="46" height="38" rx="3"/><path d="M9 23h46M15 18h2m5 0h2m5 0h2M16 31h14v13H16zM36 32h12m-12 6h12m-12 6h8"/>',
  pages:'<path d="M19 15h28v35H19zM14 20h-4v35h28v-5M25 24h16M25 30h16M25 36h11"/>',
  palette:'<path d="M32 10c-13 0-22 9-22 21s9 22 22 22h4c5 0 7-4 5-7-2-3-1-5 3-5h3c6 0 8-4 8-9 0-13-10-22-23-22z"/><circle cx="22" cy="29" r="2"/><circle cx="29" cy="20" r="2"/><circle cx="40" cy="21" r="2"/><circle cx="46" cy="30" r="2"/>',
  layers:'<path d="M32 10L8 23l24 13 24-13L32 10zM10 32l22 12 22-12M10 41l22 12 22-12"/>',
  nodes:'<circle cx="14" cy="32" r="5"/><circle cx="48" cy="17" r="5"/><circle cx="48" cy="47" r="5"/><circle cx="33" cy="32" r="5"/><path d="M19 32h9m9-3l7-9m-7 15l7 9"/>',
  document:'<path d="M17 10h22l9 9v35H17zM39 10v10h9M23 28h19M23 35h19M23 42h13"/>',
  search:'<circle cx="28" cy="28" r="15"/><path d="M39 39l14 14M22 28h12m-6-6v12"/>',
  globe:'<circle cx="32" cy="32" r="23"/><path d="M9 32h46M32 9c-7 7-10 15-10 23s3 16 10 23M32 9c7 7 10 15 10 23s-3 16-10 23M14 20h36M14 44h36"/>',
  checklist:'<path d="M17 10h30v44H17zM23 23l2 2 4-5m4 3h8M23 33l2 2 4-5m4 3h8M23 43l2 2 4-5m4 3h8"/>',
  send:'<path d="M8 15l48 17-48 17 7-17-7-17zM15 32h26"/>',
  calendar:'<rect x="11" y="15" width="42" height="39" rx="4"/><path d="M11 25h42M21 10v10m22-10v10M20 33h5m7 0h5m7 0h2M20 41h5m7 0h5"/>',
  users:'<circle cx="25" cy="24" r="8"/><path d="M9 52c0-9 7-15 16-15s16 6 16 15M43 19a7 7 0 010 14m2 5c6 2 10 7 10 14"/>',
  credit:'<rect x="9" y="17" width="46" height="33" rx="5"/><path d="M9 27h46M17 41h12"/>',
  message:'<path d="M10 13h44v32H27L16 53v-8h-6zM19 24h26M19 32h19"/>',
  food:'<path d="M16 10v17c0 5 3 8 7 8s7-3 7-8V10M23 10v44M45 10c-5 5-7 13-7 21h7v23M45 10v21"/>',
  tool:'<path d="M38 12a12 12 0 00-13 16L11 42a7 7 0 0010 10l14-14a12 12 0 0016-13l-8 8-8-2-2-8z"/>',
  scissors:'<circle cx="18" cy="44" r="7"/><circle cx="18" cy="20" r="7"/><path d="M24 24l29 25M24 40l29-25"/>',
  camera:'<path d="M10 21h10l5-7h14l5 7h10v30H10z"/><circle cx="32" cy="35" r="9"/><circle cx="48" cy="27" r="1"/>',
  bag:'<path d="M14 22h36l-3 32H17zM23 24v-6a9 9 0 0118 0v6"/>',
  home:'<path d="M9 30L32 11l23 19M15 27v26h34V27M27 53V39h10v14"/>',
  heart:'<path d="M32 52S10 39 10 24c0-12 15-16 22-5 7-11 22-7 22 5 0 15-22 28-22 28z"/>',
  briefcase:'<rect x="9" y="20" width="46" height="33" rx="3"/><path d="M23 20v-5c0-2 2-4 4-4h10c2 0 4 2 4 4v5M9 31h46M28 31v5h8v-5"/>',
  pencil:'<path d="M13 44l-2 9 9-2 29-29-7-7zM37 20l7 7M11 53l9-2M46 11l7 7"/>',
  gear:'<path d="M27 8h10l2 7 6 3 7-3 5 9-5 5v6l5 5-5 9-7-3-6 3-2 7H27l-2-7-6-3-7 3-5-9 5-5v-6l-5-5 5-9 7 3 6-3z"/><circle cx="32" cy="32" r="8"/>'
};
function motionIcon(name) {
  return `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MOTION_ICONS[name] || MOTION_ICONS.layers}</svg>`;
}

// Monnaies illustratives, sans montant ni interaction, pour les scènes liées au budget.
function coin(className) { return `<span class="floating-coin ${className}" aria-hidden="true"><span class="coin-face">€</span></span>`; }
function moneyMotion() {
  return `<div class="money-scene" data-motion-scene aria-hidden="true"><span class="money-orbit money-orbit-a"></span><span class="money-orbit money-orbit-b"></span><span class="money-card"><span class="money-card-top">◆ &nbsp; VOTRE PROJET</span><span class="money-card-icon">${motionIcon('credit')}</span><span class="money-card-bottom">ESTIMATION &nbsp; / &nbsp; 01</span></span>${coin('money-coin-one')}${coin('money-coin-two')}${coin('money-coin-three')}${coin('money-coin-four')}${coin('money-coin-five')}${coin('money-coin-six')}<span class="money-particle money-particle-one"></span><span class="money-particle money-particle-two"></span></div>`;
}
function budgetToken() { return `<span class="budget-token" aria-hidden="true"><span class="coin-face">€</span></span>`; }
const WIZARD_MOTION = [
  ['building','target','document'],['target','nodes','search'],['browser','pages','layers'],['pages','browser','document'],
  ['palette','layers','browser'],['layers','palette','browser'],['nodes','browser','calendar'],['document','pages','palette'],
  ['search','globe','document'],['globe','browser','search'],['checklist','pages','credit'],['send','document','checklist']
];
function motionScene(icons, extraClass = '') {
  const [center, left, right] = icons;
  return `<div class="motion-scene ${extraClass}" data-motion-scene aria-hidden="true"><span class="motion-orbit motion-orbit-one"></span><span class="motion-orbit motion-orbit-two"></span><span class="motion-halo"></span><span class="motion-object motion-object-main">${motionIcon(center)}</span><span class="motion-object motion-object-left">${motionIcon(left)}</span><span class="motion-object motion-object-right">${motionIcon(right)}</span><span class="motion-object motion-object-mini">${motionIcon(left)}</span><span class="motion-particle motion-particle-one"></span><span class="motion-particle motion-particle-two"></span><span class="motion-particle motion-particle-three"></span></div>`;
}
function wizardMotion(step) {
  // Les gabarits proviennent uniquement des pictogrammes locaux ci-dessus.
  const templates = Object.keys(MOTION_ICONS).map(name => `<template data-motion-icon="${name}">${motionIcon(name)}</template>`).join('');
  return motionScene(WIZARD_MOTION[step - 1] || WIZARD_MOTION[0], 'wizard-motion').replace('</div>', templates + '</div>');
}
function appMotion(path) {
  const icons = {
    '/app':['layers','browser','nodes'], '/app/projets':['browser','pages','layers'], '/app/gestion-projets':['checklist','calendar','pages'],
    '/app/clients':['users','message','calendar'], '/app/devis':['document','credit','send'], '/app/factures':['document','credit','checklist'],
    '/app/reservations':['calendar','users','checklist'], '/app/boutique':['browser','credit','pages'], '/app/outils':['document','search','pages'],
    '/app/studio':['palette','layers','browser'], '/app/documents':['pages','document','checklist'], '/app/abonnement':['credit','calendar','checklist'],
    '/app/commandes':['checklist','credit','pages'], '/app/support':['message','users','send'], '/app/parametres':['nodes','users','checklist']
  };
  const section = Object.keys(icons).filter(key => key !== '/app' && path.startsWith(key + '/')).sort((a,b) => b.length-a.length)[0];
  const scene = motionScene(icons[path] || icons[section] || ['layers','pages','nodes'], 'app-motion');
  const moneyPage = ['/app/devis','/app/factures','/app/boutique','/app/abonnement','/app/commandes'].some(prefix => path === prefix || path.startsWith(prefix + '/'));
  return moneyPage ? scene.replace('</div>', coin('app-coin') + '</div>') : scene;
}

function layout({ title, desc, body, user, pricing, active = '', prefs = {} }) {
  const demo = process.env.DEMO_EPHEMERAL === 'true';
  const lang = prefs.lang === 'en' ? 'en' : 'fr';
  const theme = prefs.theme === 'dark' ? 'dark' : 'light';
  const reading = prefs.reading === 'large' ? 'large' : 'normal';
  const motion = prefs.motion === 'off' ? 'off' : 'on';
  const htmlClasses = [theme === 'dark' ? 'dark' : '', reading === 'large' ? 'large-text' : ''].filter(Boolean).join(' ');
  const nav = demo && user?.is_guest
    ? `<a class="btn btn-primary" href="/app">Mon espace invité</a>`
    : user
      ? `<a href="/app">Mon espace</a><a href="/app/abonnement">Abonnement</a><form method="POST" action="/deconnexion"><button class="nav-link" type="submit">Déconnexion</button></form>`
      : demo ? `<a class="btn btn-primary" href="/app">Accéder à la démo</a>` : `<a href="/connexion">Connexion</a><a class="btn btn-primary" href="/inscription">Commencer gratuitement</a>`;
  if (demo) body = body.replaceAll('href="/inscription"', 'href="/app"').replaceAll('Créer un compte gratuitement', 'Accéder à la démo').replaceAll('Créer un compte gratuit', 'Accéder à la démo').replaceAll('Créer un compte', 'Accéder à la démo').replaceAll('Créer mon compte gratuitement', 'Accéder à la démo').replaceAll('Commencer gratuitement', 'Accéder à la démo').replace('Compte gratuit nécessaire :', 'Accès invité automatique :').replace('Créez votre compte</li>', 'Ouvrez la démo</li>');
  return `<!DOCTYPE html>
<html lang="${esc(lang)}"${htmlClasses ? ` class="${htmlClasses}"` : ''}${motion === 'off' ? ' data-motion="off"' : ''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — Plateforme Pro</title>
<meta name="description" content="${esc(desc || 'Tous les outils essentiels pour créer, développer et gérer votre activité au même endroit.')}">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/finish.css">
<link rel="stylesheet" href="/ambient.css">
<link rel="stylesheet" href="/luxury.css">
<script>try{if(document.cookie.indexOf('theme=')===-1&&localStorage.getItem('theme')==='dark')document.documentElement.classList.add('dark');if(document.cookie.indexOf('read=')===-1&&localStorage.getItem('reading')==='large')document.documentElement.classList.add('large-text');if(document.cookie.indexOf('motion=')===-1&&localStorage.getItem('motion')==='off')document.documentElement.dataset.motion='off'}catch(e){}</script>
</head><body>
<div class="ambient-background" aria-hidden="true"><span class="ambient-grid"></span><span class="ambient-glow ambient-glow-a"></span><span class="ambient-glow ambient-glow-b"></span><span class="ambient-arc ambient-arc-a"></span><span class="ambient-arc ambient-arc-b"></span><span class="ambient-spark ambient-spark-a"></span><span class="ambient-spark ambient-spark-b"></span><span class="ambient-spark ambient-spark-c"></span><span class="starfield starfield-base"></span><span class="starfield starfield-twinkle"></span><span class="shooting-star shooting-star-a"></span><span class="shooting-star shooting-star-b"></span><span class="shooting-star shooting-star-c"></span><span class="shooting-star shooting-star-d"></span></div>
<a class="skip-link" href="#main-content">Aller au contenu</a>
${process.env.DEMO_EPHEMERAL === 'true' ? '<div class="demo-warning" role="status">Démo temporaire sans connexion : session invitée, données non récupérables et susceptibles d’être effacées. Ne saisissez aucune donnée réelle de client.</div>' : ''}
<header class="site-header"><div class="wrap header-in">
<a class="logo" href="/"><span class="logo-mark" aria-hidden="true"><img src="/favicon.svg" alt="" width="31" height="31"></span><span class="logo-word">Plateforme<b>Pro</b></span></a>
<nav class="main-nav" id="mainNav" aria-label="Navigation principale">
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
<div class="lang-group" role="group" aria-label="Langue"><a href="/preferences?lang=fr" ${lang === 'fr' ? 'aria-current="true"' : ''}>FR</a><a href="/preferences?lang=en" ${lang === 'en' ? 'aria-current="true"' : ''}>EN</a></div>
<button class="a11y-pill" id="textSizeBtn" type="button" aria-pressed="${reading === 'large' ? 'true' : 'false'}" title="Agrandir ou réduire la taille du texte">${reading === 'large' ? 'Texte normal' : 'A+ Texte agrandi'}</button>
<button class="a11y-pill" id="themeBtn" type="button" aria-pressed="${theme === 'dark' ? 'true' : 'false'}" title="Basculer entre mode jour clair et mode nuit">${theme === 'dark' ? 'Mode jour' : 'Mode nuit'}</button>
<button class="icon-btn motion-toggle" id="motionBtn" aria-label="Mettre les animations en pause" aria-pressed="${motion === 'off' ? 'true' : 'false'}" title="Mettre les animations en pause">${motion === 'off' ? '▶' : 'Ⅱ Pause'}</button>
<button class="icon-btn burger" id="burger" aria-label="Ouvrir le menu" aria-controls="mainNav" aria-expanded="false">☰ Menu</button>
</div></div></header>
<main id="main-content" tabindex="-1">${body}</main>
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
<section class="home-hero" data-motion-scene><div class="wrap hero-layout">
  <div class="hero-copy"><div class="eyebrow"><span class="status-dot"></span> L’ESPACE DE VOTRE ACTIVITÉ <span class="eyebrow-divider"></span> PLATEFORME PRO</div>
    <h1>Les grandes idées méritent <em>un espace.</em></h1>
    <p class="hero-intro">Clients, devis, réservations, projets et création de site. Choisissez les outils adaptés à votre activité.</p>
    <div class="cta-row"><a class="btn btn-primary btn-lg" href="/app">Découvrir la plateforme <span aria-hidden="true">↗</span></a><a class="btn btn-outline btn-lg" href="#services">Choisir un service <span aria-hidden="true">↓</span></a></div>
    <div class="hero-footnote"><span class="tiny-orbit">${brandStar()}</span><span>UN POINT DE DÉPART, DES POSSIBILITÉS À EXPLORER</span></div>
  </div>
  <div class="hero-visual" data-motion-scene aria-label="Illustration de l’espace de travail"><div class="visual-glow"></div>${coin('hero-coin-one')}${coin('hero-coin-two')}${coin('hero-coin-three')}${coin('hero-coin-four')}<span class="hero-gear" aria-hidden="true">${motionIcon('gear')}</span><div class="hero-motion-orbit" aria-hidden="true"></div><span class="hero-object hero-object-site" aria-hidden="true">${motionIcon('browser')}<small>SITE</small></span><span class="hero-object hero-object-client" aria-hidden="true">${motionIcon('users')}<small>CLIENTS</small></span><span class="hero-object hero-object-task" aria-hidden="true">${motionIcon('checklist')}<small>PROJETS</small></span><div class="visual-topline"><span>VOTRE ESPACE DE TRAVAIL</span><span>01 / 04</span></div>
    <div class="workspace-illustration"><div class="workspace-top"><span class="workspace-mark">${brandStar()}</span><span>VOTRE ESPACE</span><span class="workspace-dots">•••</span></div><div class="workspace-inner"><div class="workspace-side"><i></i><i></i><i></i><i></i></div><div class="workspace-main"><small>VUE D’ENSEMBLE</small><strong>Bonjour, créateur.</strong><p>Votre activité prend forme.</p><div class="workspace-stats"><span><small>PROJETS DE SITE</small><b>01</b></span><span><small>CLIENTS</small><b>03</b></span></div><div class="workspace-project"><span class="project-icon">◈</span><span><b>Mon projet de site</b><small>En préparation</small></span><span>↗</span></div></div></div></div>
    <div class="visual-caption"><span>UN SEUL ESPACE. TOUTE VOTRE VISION.</span><span>APERÇU ILLUSTRATIF ↗</span></div>
  </div>
</div><div class="wrap hero-bottom"><span>CONÇU POUR LES IDÉES QUI AVANCENT</span><span class="hero-chapters" aria-hidden="true"><span>01 &nbsp; CRÉER</span><span>02 &nbsp; ORGANISER</span><span>03 &nbsp; ÉVOLUER</span></span><a href="#decouvrir">FAIRE DÉFILER <span aria-hidden="true">↓</span></a></div></section>
<section class="home-intro wrap" id="decouvrir"><div class="section-index">01 / L’ESSENTIEL</div><div><h2>Moins de dispersion. <em>Plus de possibilités.</em></h2><p>Un espace pour donner forme à vos idées et garder l’essentiel à portée de main.</p></div><span class="intro-symbol" aria-hidden="true">${brandStar()}</span></section>
<section class="trust-band wrap" aria-labelledby="trust-title">
  <div class="trust-head"><span class="section-index">PENSÉ POUR LE CONFORT DE LECTURE</span><h2 id="trust-title">Simple, lisible et rassurant à tout âge.</h2><p>Nous avons soigné chaque contraste, agrandi les textes par défaut et supprimé le jargon inutile afin que chacun puisse travailler sereinement, en français comme en anglais.</p></div>
  <div class="trust-grid">
    <article class="trust-card"><h3>Lecture confortable A+</h3><p>Polices généreuses, boutons larges et passage instantané en mode Jour clair ou Texte agrandi.</p></article>
    <article class="trust-card"><h3>Un parcours guidé pas à pas</h3><p>Chaque rubrique vous explique clairement où vous êtes et comment revenir en arrière.</p></article>
    <article class="trust-card"><h3>Maîtrise totale de vos données</h3><p>Exportez toutes vos informations en un clic ou supprimez votre compte quand vous le souhaitez.</p></article>
  </div>
</section>
<section class="luxury-showcase wrap" aria-labelledby="steps-title">
  <div class="showcase-grid">
    <figure class="showcase-photo"><img src="/luxe-atelier.jpg" alt="Atelier calme avec tablette de présentation lumineuse" decoding="async"><figcaption>Un environnement serein pour préparer vos projets et documents sans distraction.</figcaption></figure>
    <div><span class="section-index">COMMENT COMMENCER</span><h2 id="steps-title">Trois étapes simples pour démarrer sereinement.</h2>
      <ol class="steps-list-calm">
        <li><strong>1. Choisissez un outil ou configurez votre site</strong><span>Commencez par un client, un devis ou les 12 étapes simples de votre projet web.</span></li>
        <li><strong>2. Préparez et vérifiez à votre rythme</strong><span>Enregistrez vos brouillons, prévisualisez votre site directement à l’écran et gardez tout sous la main.</span></li>
        <li><strong>3. Partagez et exportez quand vous êtes prêt</strong><span>Envoyez un lien de réservation ou de proposition, ou exportez vos documents et données à tout moment.</span></li>
      </ol>
    </div>
  </div>
</section>
<section class="services-directory wrap" id="services" aria-labelledby="services-title">
  <div class="services-heading"><div><span class="section-index">VOS BESOINS / VOS OUTILS</span><h2 id="services-title">Par quoi voulez-vous <em>commencer ?</em></h2></div><p>Choisissez librement : chaque service ouvre l’outil correspondant. Les fonctions encore incomplètes sont indiquées.</p></div>
  <div class="services-list">
    <a class="service-link" href="/app/clients"><span class="service-icon" aria-hidden="true">${motionIcon('users')}</span><span><strong>Clients et prospects</strong><small>Contacts, notes et suivi manuel</small></span><span class="service-arrow" aria-hidden="true">↗</span></a>
    <a class="service-link" href="/app/devis"><span class="service-icon" aria-hidden="true">${motionIcon('document')}</span><span><strong>Devis</strong><small>Brouillons à vérifier avant émission</small></span><span class="service-arrow" aria-hidden="true">↗</span></a>
    <a class="service-link" href="/app/factures"><span class="service-icon" aria-hidden="true">${motionIcon('credit')}</span><span><strong>Factures</strong><small>Brouillons non conformes à vérifier</small></span><span class="service-arrow" aria-hidden="true">↗</span></a>
    <a class="service-link" href="/app/reservations"><span class="service-icon" aria-hidden="true">${motionIcon('calendar')}</span><span><strong>Réservations</strong><small>Demandes et disponibilités en UTC, sans paiement</small></span><span class="service-arrow" aria-hidden="true">↗</span></a>
    <a class="service-link" href="/app/gestion-projets"><span class="service-icon" aria-hidden="true">${motionIcon('checklist')}</span><span><strong>Projets et tâches</strong><small>Suivi de vos actions et échéances</small></span><span class="service-arrow" aria-hidden="true">↗</span></a>
    <a class="service-link" href="/app/boutique"><span class="service-icon" aria-hidden="true">${motionIcon('bag')}</span><span><strong>Catalogue de produits</strong><small>Catalogue interne, sans vente en ligne</small></span><span class="service-arrow" aria-hidden="true">↗</span></a>
    <a class="service-link" href="/app/outils"><span class="service-icon" aria-hidden="true">${motionIcon('pencil')}</span><span><strong>Outils de texte</strong><small>Modèles locaux, sans IA externe</small></span><span class="service-arrow" aria-hidden="true">↗</span></a>
    <a class="service-link" href="/app/documents"><span class="service-icon" aria-hidden="true">${motionIcon('pages')}</span><span><strong>Documents</strong><small>Notes et documents texte dans votre espace</small></span><span class="service-arrow" aria-hidden="true">↗</span></a>
    <a class="service-link" href="/app/studio"><span class="service-icon" aria-hidden="true">${motionIcon('palette')}</span><span><strong>Studio graphique</strong><small>Outils de création disponibles dans l’espace</small></span><span class="service-arrow" aria-hidden="true">↗</span></a>
    <a class="service-link" href="/configurateur"><span class="service-icon" aria-hidden="true">${motionIcon('browser')}</span><span><strong>Création de site</strong><small>Projet en 12 étapes, publication non intégrée</small></span><span class="service-arrow" aria-hidden="true">↗</span></a>
  </div><p class="services-note">Le site est en cours de développement : les paiements réels et les abonnements ne sont pas disponibles. <a href="/fonctionnalites">Voir toutes les fonctionnalités et leurs limites ↗</a></p>
</section>
<section class="feature-editorial wrap"><div class="feature-copy"><span class="section-index">02 / CRÉATION DE SITE</span><h2>Votre vision. <em>Votre point de départ.</em></h2><p>Du premier choix à la demande de devis, construisez votre projet à votre rythme.</p><a class="text-link" href="/configurateur">Explorer le configurateur <span>↗</span></a><div class="feature-meta"><span>12 ÉTAPES GUIDÉES</span><span>ESTIMATION DÉTAILLÉE</span></div></div><div class="site-composition" data-motion-scene><div class="build-object build-object-pages" aria-hidden="true">${motionIcon('pages')}</div><div class="build-object build-object-palette" aria-hidden="true">${motionIcon('palette')}</div><div class="build-object build-object-code" aria-hidden="true">${motionIcon('browser')}</div>${coin('build-coin')}<div class="site-browser"><div class="browser-bar"><span>● ● ●</span><span>VOTRE PROJET / CONFIGURATEUR</span><span>↗</span></div><img class="site-browser-image" src="/apercu-configurateur.png" alt="Aperçu du configurateur : choix de l’objectif du site" decoding="async"><small class="capture-caption">CAPTURE DU CONFIGURATEUR · EXEMPLE DE PROJET</small></div><div class="floating-note"><span>VOTRE PASSEPORT</span><strong>Une idée plus claire de votre projet.</strong><span>01 — 03 &nbsp; ↗</span></div></div></section>
<section class="tools-strip"><div class="wrap tools-grid"><div><span class="section-index">03 / OUTILS DE TEXTE</span><h2>Des mots pour <em>aller plus loin.</em></h2><p>Descriptions, idées et réponses : des modèles de texte locaux pour vous aider à démarrer.</p><a class="text-link" href="/outils">Découvrir les outils <span>↗</span></a><p class="fine-print">Sans IA externe : les textes sont générés à partir de modèles.</p></div><div class="text-composition" data-motion-scene><span class="text-spark" aria-hidden="true">${brandStar()}</span><span class="text-object" aria-hidden="true">${motionIcon('document')}</span><span class="text-pencil" aria-hidden="true">${motionIcon('pencil')}</span><div class="text-card"><div class="browser-bar"><span>OUTILS DE TEXTE</span><span>✦</span></div><small>UN PREMIER BROUILLON</small><p>« Présentez votre activité avec des mots qui vous ressemblent. »</p><div class="text-lines"><i></i><i></i><i></i></div><span class="text-tag">MODÈLES LOCAUX &nbsp; ↗</span></div></div></div></section>
<section class="management wrap"><div class="management-heading"><span class="section-index">04 / AU QUOTIDIEN</span><h2>Tout ce qui compte, <em>au même endroit.</em></h2><p>Clients, projets, documents : retrouvez les outils essentiels dans votre espace.</p><a class="text-link" href="/app">Visiter mon espace <span>↗</span></a><figure class="showcase-photo" style="margin-top:24px"><img src="/luxe-conciergerie.jpg" alt="Carnet relié, stylo laiton et dossier de gestion sur pierre claire" decoding="async"></figure></div><div class="management-visual" data-motion-scene><div class="management-object" aria-hidden="true">${motionIcon('calendar')}</div><div class="management-title"><span>VOTRE ACTIVITÉ</span><span>VUE D’ENSEMBLE ↗</span></div><div class="management-row"><span class="management-number">01</span><strong>Projets & tâches</strong><span>↗</span></div><div class="management-row"><span class="management-number">02</span><strong>Clients & suivi</strong><span>↗</span></div><div class="management-row"><span class="management-number">03</span><strong>Documents & devis</strong><span>↗</span></div><small>APERÇU ILLUSTRATIF · FONCTIONS EN COURS DE DÉVELOPPEMENT</small></div></section>
<section class="home-final wrap"><div class="final-content"><span class="section-index">VOTRE PROCHAINE ÉTAPE</span><h2>À vous de <em>créer la suite.</em></h2><p>Une idée suffit pour commencer.</p><div class="cta-row"><a class="btn btn-primary btn-lg" href="/app">Découvrir la plateforme <span>↗</span></a><a class="btn btn-outline btn-lg" href="/configurateur">Créer mon projet <span>→</span></a></div></div><span class="final-orbit" aria-hidden="true">${brandStar()}</span></section>
<section class="wrap home-disclaimer"><p>Votre passeport de projet rassemble vos réponses et une estimation indicative. Paiements réels, publication de sites et abonnements payants ne sont pas disponibles.</p><a href="/tarifs">Voir les tarifs et disponibilités ↗</a></section>`;
}

function featuresPage() {
  const cats = [
    ['Création web', [['Configurateur de site', 'Définissez votre site en 12 étapes guidées.', '/configurateur'], ['Passeport de projet', 'Estimation détaillée, points à préparer et plan d’action adapté à vos réponses.', '/app/projets'], ['Éditeur de site', 'Modifiez les sections de votre projet, utilisez des blocs prêts et prévisualisez le résultat.', '/app/projets'], ['Bibliothèque de modèles', 'Six directions graphiques indicatives, non des modèles prêts à publier.', '/configurateur'], ['Gestion des pages', 'Sélectionnez les pages de votre site (accueil, services, contact…).', '/configurateur'], ['Prévisualisation responsive', 'Aperçu ordinateur, mobile et plein écran directement dans votre navigateur.', '/app/projets'], ['Publication', 'Non disponible : export HTML manuel disponible, publication automatique à développer.', '/app/projets']]],
    ['Outils de texte sans IA', [['Assistant rédactionnel', 'Génération locale de descriptions et de textes.', '/outils'], ['Aide au référencement', 'Vérification de vos titres et descriptions SEO.', '/outils'], ['Aide commerciale', 'Modèles de réponses et de relances clients.', '/outils'], ['Génération d’idées', 'Idées de contenu pour vos réseaux sociaux.', '/outils']]],
    ['Gestion d’entreprise', [['CRM', 'Clients, notes et suivi des prospects.', '/app/clients'], ['Devis', 'Préparez un brouillon détaillé ; suivi manuel et vérification nécessaires.', '/app/devis'], ['Factures', 'Créez des brouillons à faire vérifier avant émission.', '/app/factures'], ['Projets et tâches', 'Suivez vos projets internes, tâches et échéances.', '/app/gestion-projets'], ['Documents', 'Centralisez vos documents.', '/app/documents']]],
    ['Marketing', [['SEO', 'Pages sectorielles et métadonnées optimisées.', '/solutions'], ['Analyses', 'Tableau de bord financier réservé à l’administration.', '/admin/finances']]],
    ['Commerce', [['Boutique', 'Produits, stocks et commandes.', '/app/boutique'], ['Réservations', 'Demandes publiques, disponibilités hebdomadaires UTC et suivi des rendez-vous.', '/app/reservations'], ['Partenaires', 'Catalogue indicatif de partenaires, sans achat intégré.', '/partenaires']]]
  ];
  return `<section class="wrap"><h1>Fonctionnalités</h1><p class="lead">Les outils sont en cours de développement ; les fonctions et intégrations indisponibles sont signalées.</p>
  ${cats.map(([t, items]) => `<h2>${t}</h2><div class="grid-3">${items.map(i => `<div class="card"><h3>${i[0]}</h3><p>${i[1]}</p><a class="btn btn-ghost" href="${i[2]}">Ouvrir</a></div>`).join('')}</div>`).join('')}</section>`;
}

const SECTOR_SUGGESTIONS = {
  'Restaurant': ['Carte et menus du jour faciles à mettre à jour', 'Horaires d’ouverture et plan d’accès', 'Lien vers les demandes de réservation de table'],
  'Artisan': ['Galerie avant / après de vos chantiers', 'Zones d’intervention et assurance affichées clairement', 'Formulaire simple de demande de devis'],
  'Coiffeur': ['Liste des prestations, durées et tarifs indicatifs', 'Lien de réservation en ligne avec créneaux', 'Présentation de l’équipe et de l’ambiance du salon'],
  'Garage': ['Détail des services (entretien, diagnostic, pneus)', 'Numéro d’urgence et horaires bien visibles', 'Demande de rendez-vous rapide'],
  'Entreprise de services': ['Présentation claire de vos prestations B2B / B2C', 'Témoignages et réalisations rassurantes', 'Prise de rendez-vous et demande de proposition'],
  'Boutique': ['Catalogue structuré de vos produits phares', 'Horaires, retrait en boutique et contact direct', 'Mise en avant des nouveautés saisonnières'],
  'Immobilier': ['Présentation de l’agence et des honoraires', 'Estimation de bien et prise de rendez-vous', 'Fiches secteurs et conseils vendeurs/acheteurs'],
  'Santé et bien-être': ['Approche apaisante, formations et parcours', 'Prise de rendez-vous claire sans jargon', 'Accès, accessibilité et informations pratiques'],
  'Association': ['Présentation de la mission et des actions', 'Calendrier des événements et adhésions', 'Contact facile pour bénévoles et partenaires'],
  'Consultant': ['Méthode d’accompagnement en 3 étapes', 'Études de cas et domaines d’expertise', 'Réservation d’un premier appel découverte'],
  'Photographe': ['Galeries thématiques sobres et haute lisibilité', 'Forfaits clairs (portrait, événement, entreprise)', 'Formulaire de disponibilité et réservation']
};

function sectorPage(sector, pricing) {
  const highlights = SECTOR_SUGGESTIONS[sector] || ['Présentation claire de votre savoir-faire', 'Coordonnées, horaires et carte d’accès', 'Formulaire de prise de contact ou devis'];
  return `<section class="wrap"><p><a href="/solutions">← Solutions</a></p><h1>Création de site internet pour ${esc(sector.toLowerCase())}</h1>
  <p class="lead">Un site clair, lisible et adapté à votre activité, configuré en quelques minutes puis personnalisable dans votre espace.</p>
  <div class="grid-3">
  <div class="card"><h3>Structure suggérée pour votre site</h3><ul>${highlights.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="muted">Chaque bloc est modulable ensuite dans l’éditeur.</p></div>
  <div class="card"><h3>Options à discuter</h3><ul><li>Pages essentielles (accueil, services, contact)</li><li>Formulaire de demande de devis</li><li>Carte géographique et avis clients</li><li>Structure SEO de base</li></ul><p>Le périmètre exact et les intégrations sont à confirmer dans le devis.</p></div>
  <div class="card"><h3>Estimations indicatives</h3><p>Site essentiel : <strong>${money(pricing.site_essentiel)}</strong><br>Site professionnel : <strong>${money(pricing.site_pro)}</strong><br>Page supplémentaire : <strong>${money(pricing.page_supplementaire)}</strong></p><h3>Comment démarrer</h3><p>1. Configurez votre site<br>2. Recevez un récapitulatif chiffré<br>3. Prévisualisez et ajustez depuis votre espace</p></div>
  </div>
  <div class="cta-row"><a class="btn btn-primary btn-lg" href="/configurateur?secteur=${encodeURIComponent(sector)}">Configurer mon site</a><a class="btn btn-outline btn-lg" href="/app/projets">Accéder à mon espace</a></div></section>`;
}

function legalPage(title, body) {
  return `<section class="wrap narrow"><h1>${esc(title)}</h1>${body}</section>`;
}

module.exports = { layout, homePage, featuresPage, sectorPage, legalPage, wizardMotion, appMotion, moneyMotion, budgetToken, brandStar };
