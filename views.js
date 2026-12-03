// Vues publiques, gabarit général et composants visuels du studio de création de sites web
const { esc, money, SECTORS } = require('./lib');
const Studio = require('./site-studio-data');
const CS = require('./commercial-strategy');

// Symbole vectoriel minimaliste : indépendant du rendu emoji système.
function brandStar() {
  return `<svg class="brand-star" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path fill="currentColor" d="M32 10 35 24 44 18 40 27 54 32 40 36 46 46 36 40 32 54 28 40 18 46 24 36 10 32 24 28 18 18 28 24Z"/></svg>`;
}

// Dessins vectoriels décoratifs : aucun élément n'est un contrôle ni une donnée réelle.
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

function coin(className) {
  return `<span class="floating-coin ${className}" aria-hidden="true"><span class="coin-face">€</span></span>`;
}

function moneyMotion() {
  return `<div class="money-scene" data-motion-scene aria-hidden="true"><span class="money-orbit money-orbit-a"></span><span class="money-orbit money-orbit-b"></span><span class="money-card"><span class="money-card-top">◆ &nbsp; ESTIMATION</span><span class="money-card-icon">${motionIcon('credit')}</span><span class="money-card-bottom">SUR MESURE &nbsp; / &nbsp; 01</span></span>${coin('money-coin-one')}${coin('money-coin-two')}${coin('money-coin-three')}${coin('money-coin-four')}${coin('money-coin-five')}${coin('money-coin-six')}<span class="money-particle money-particle-one"></span><span class="money-particle money-particle-two"></span></div>`;
}

function budgetToken() {
  return `<span class="budget-token" aria-hidden="true"><span class="coin-face">€</span></span>`;
}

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
  const templates = Object.keys(MOTION_ICONS).map(name => `<template data-motion-icon="${name}">${motionIcon(name)}</template>`).join('');
  return motionScene(WIZARD_MOTION[step - 1] || WIZARD_MOTION[0], 'wizard-motion').replace('</div>', templates + '</div>');
}

function appMotion(path) {
  const icons = {
    '/app': ['browser','layers','checklist'],
    '/app/projets': ['browser','pages','layers'],
    '/app/abonnement': ['credit','calendar','checklist'],
    '/app/clients': ['users','message','calendar'],
    '/app/reservations': ['calendar','users','checklist'],
    '/app/devis': ['document','credit','send'],
    '/app/factures': ['document','credit','checklist'],
    '/app/support': ['message','users','send'],
    '/app/parametres': ['nodes','users','checklist'],
    '/admin': ['layers','nodes','checklist'],
    '/admin/projets': ['browser','checklist','document'],
    '/admin/catalogue': ['credit','layers','pages'],
    '/admin/strategie': ['target','credit','nodes'],
    '/admin/indicateurs': ['search','checklist','credit'],
    '/admin/conformite': ['document','checklist','globe'],
    '/admin/tarifs': ['credit','layers','pages'],
    '/admin/modeles': ['palette','layers','browser'],
    '/admin/realisations': ['camera','browser','layers'],
    '/admin/contenus': ['pencil','document','pages']
  };
  const section = Object.keys(icons).filter(key => key !== '/app' && key !== '/admin' && (path === key || path.startsWith(key + '/'))).sort((a, b) => b.length - a.length)[0];
  const scene = motionScene(icons[path] || icons[section] || ['browser','pages','layers'], 'app-motion');
  const moneyPage = ['/admin/tarifs', '/admin/catalogue', '/admin/strategie', '/app/devis', '/app/factures', '/app/abonnement'].some(prefix => path === prefix || path.startsWith(prefix + '/'));
  return moneyPage ? scene.replace('</div>', coin('app-coin') + '</div>') : scene;
}

function layout({ title, desc, body, user, pricing, active = '', prefs = {}, siteContent = null }) {
  const demo = process.env.DEMO_EPHEMERAL === 'true';
  const content = siteContent || Studio.getSiteContent();
  const lang = prefs.lang === 'en' ? 'en' : 'fr';
  const theme = prefs.theme === 'light' ? 'light' : 'dark';
  const reading = prefs.reading === 'large' ? 'large' : 'normal';
  const motion = prefs.motion === 'off' ? 'off' : 'on';
  const accent = content.accent || Studio.ACCENT_PRESETS[0];
  const htmlClasses = [theme === 'light' ? 'light' : 'dark', reading === 'large' ? 'large-text' : ''].filter(Boolean).join(' ');
  const brandFull = `${content.brand_name || 'AtelierWeb'}${content.brand_suffix ? ' ' + content.brand_suffix : ''}`.trim();

  const accountLinks = demo && user?.is_guest
    ? `<a class="nav-account" href="/app">Espace démo</a>`
    : user
      ? `<a class="nav-account ${active==='app'?'on':''}" href="/app">Espace client</a>${user.role === 'admin' ? `<a class="nav-account ${active==='admin'?'on':''}" href="/admin">Admin</a>` : ''}<form method="POST" action="/deconnexion"><button class="nav-link" type="submit">Déconnexion</button></form>`
      : `<a class="nav-account" href="/connexion">Espace client</a>`;

  const ctaNav = `<a class="btn btn-primary nav-cta" href="/configurateur">Créer mon site</a>`;

  if (demo) {
    body = body
      .replaceAll('href="/inscription"', 'href="/app"')
      .replaceAll('Créer un compte gratuitement', 'Accéder à la démo')
      .replaceAll('Créer un compte gratuit', 'Accéder à la démo')
      .replaceAll('Créer mon compte gratuitement', 'Accéder à la démo');
  }

  return `<!DOCTYPE html>
<html lang="${esc(lang)}"${htmlClasses ? ` class="${htmlClasses}"` : ''}${motion === 'off' ? ' data-motion="off"' : ''} style="--studio-accent:${esc(accent.hex)};--studio-accent-soft:${esc(accent.soft)};"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — ${esc(brandFull)}</title>
<meta name="description" content="${esc(desc || content.hero_subtitle)}">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/finish.css">
<link rel="stylesheet" href="/ambient.css">
<link rel="stylesheet" href="/luxury.css">
<script>try{if(document.cookie.indexOf('theme=')===-1&&localStorage.getItem('theme')==='light'){document.documentElement.classList.remove('dark');document.documentElement.classList.add('light');}if(document.cookie.indexOf('read=')===-1&&localStorage.getItem('reading')==='large')document.documentElement.classList.add('large-text');if(document.cookie.indexOf('motion=')===-1&&localStorage.getItem('motion')==='off')document.documentElement.dataset.motion='off'}catch(e){}</script>
</head><body>
<div class="ambient-background" aria-hidden="true"><span class="ambient-grid"></span><span class="ambient-glow ambient-glow-a"></span><span class="ambient-glow ambient-glow-b"></span><span class="starfield starfield-base"></span><span class="starfield starfield-twinkle"></span><span class="shooting-star shooting-star-a"></span><span class="shooting-star shooting-star-b"></span><span class="shooting-star shooting-star-c"></span><span class="shooting-star shooting-star-d"></span></div>
<a class="skip-link" href="#main-content">Aller au contenu</a>
${demo ? '<div class="demo-warning" role="status">Démo temporaire sans connexion : session invitée, données non récupérables et susceptibles d’être effacées. Ne saisissez aucune donnée réelle de client.</div>' : ''}
<header class="site-header"><div class="wrap header-in">
<a class="logo" href="/"><span class="logo-mark" aria-hidden="true"><img src="/favicon.svg" alt="" width="31" height="31"></span><span class="logo-word">${esc(content.brand_name)}<b>${esc(content.brand_suffix)}</b></span></a>
<nav class="main-nav" id="mainNav" aria-label="Navigation principale">
<a href="/" class="${active==='accueil'?'on':''}">Accueil</a>
<a href="/realisations" class="${active==='realisations'?'on':''}">Nos créations</a>
<a href="/tarifs" class="${active==='tarifs'?'on':''}">Tarifs</a>
<a href="/comparer" class="${active==='comparer'?'on':''}">Comparer</a>
<a href="/#fonctionnement" class="${active==='fonctionnement'?'on':''}">Fonctionnement</a>
<a href="/faq" class="${active==='faq'?'on':''}">FAQ</a>
<a href="/contact" class="${active==='contact'?'on':''}">Contact</a>
${accountLinks}
${ctaNav}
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
<div><strong>◆ ${esc(brandFull)}</strong><p>${esc(content.creator_bio)}</p></div>
<div><strong>Création de sites</strong><a href="/">Accueil</a><a href="/configurateur">Créer mon site</a><a href="/realisations">Nos créations</a><a href="/tarifs">Tarifs</a><a href="/comparer">Comparateur &amp; marché</a></div>
<div><strong>Accompagnement</strong><a href="/solutions">Solutions métiers</a><a href="/#fonctionnement">Fonctionnement</a><a href="/faq">FAQ</a><a href="/contact">Contact</a><a href="/app">Espace client</a></div>
<div><strong>Informations légales</strong><a href="/mentions-legales">Mentions légales</a><a href="/cgv">Conditions générales</a><a href="/politique-confidentialite">Confidentialité</a><a href="/cookies">Cookies</a></div>
</div><div class="wrap footer-base"><small>© ${new Date().getFullYear()} ${esc(brandFull)} — Création de sites internet sur mesure. Les réalisations présentées sont des démonstrations fictives.</small></div></footer>
<script src="/app.js"></script>
<script src="/home-demo.js" defer></script>
</body></html>`;
}

function homePage(pricing) {
  const content = Studio.getSiteContent();
  const packages = Studio.getPackages(true);
  const templates = Studio.getTemplates(true);
  const portfolio = Studio.getPortfolio(true);
  const featured = portfolio.filter(p => p.is_featured).slice(0, 3);
  const displayPortfolio = featured.length ? featured : portfolio.slice(0, 3);
  const demoStyles = templates.slice(0, 8);
  const firstStyle = demoStyles[0] || templates[0];

  const typesSummary = [
    { id: 'Site vitrine', badge: 'Essentiel', label: 'Site vitrine', desc: 'Présentez votre savoir-faire, vos services et vos coordonnées avec clarté.' },
    { id: 'Site professionnel', badge: 'Populaire', label: 'Site professionnel', desc: 'Architecture multi-pages pensée pour convaincre et générer des demandes qualifiées.' },
    { id: 'Site e-commerce', badge: 'Boutique', label: 'Site e-commerce', desc: 'Catalogue structuré, fiches produits claires, panier et préparation au paiement.' },
    { id: 'Portfolio', badge: 'Créatif', label: 'Portfolio', desc: 'Valorisez vos réalisations et projets visuels dans une mise en page épurée.' },
    { id: 'Site de réservation', badge: 'Rendez-vous', label: 'Site de réservation', desc: 'Fluidifiez la prise de rendez-vous ou demande de créneau selon vos prestations.' },
    { id: 'Landing page', badge: 'Rapide', label: 'Landing page', desc: 'Une page unique ciblée pour lancer un service, une offre ou une campagne.' },
    { id: 'Site sur mesure', badge: 'Dédié', label: 'Site sur mesure', desc: 'Parcours particuliers, refonte complète ou besoins spécifiques étudiés sur devis.' }
  ];

  return `
<section class="studio-hero" data-motion-scene>
  <div class="wrap studio-hero-inner">
    <div class="eyebrow"><span class="status-dot"></span> ${esc(content.hero_eyebrow)}</div>
    <h1 class="studio-hero-title">${esc(content.hero_title)}</h1>
    <p class="studio-hero-sub">${esc(content.hero_subtitle)}</p>
    <div class="cta-row studio-hero-cta">
      <a class="btn btn-primary btn-lg" href="/configurateur">Créer mon site <span aria-hidden="true">→</span></a>
      <a class="btn btn-outline btn-lg" href="/comparer">Comparer &amp; packs 2026</a>
      <a class="btn btn-ghost btn-lg" href="/realisations">Découvrir nos réalisations</a>
    </div>
  </div>

  <div class="wrap style-showcase" id="stylesShowcase" aria-label="Démonstration interactive des styles de sites">
    <div class="showcase-head">
      <div>
        <span class="section-index">APERÇU DE STYLES</span>
        <h2>Explorez l’esthétique qui correspond à votre activité</h2>
      </div>
      <div class="style-pills" role="tablist" aria-label="Choisir un style d’aperçu">
        ${demoStyles.map((st, idx) => `<button type="button" class="style-pill ${idx === 0 ? 'is-active' : ''}" role="tab" aria-selected="${idx === 0 ? 'true' : 'false'}" data-style-switch="${esc(st.slug)}">${esc(st.name)}</button>`).join('')}
      </div>
    </div>
    <div class="showcase-panels">
      ${demoStyles.map((st, idx) => `
      <div class="showcase-panel ${idx === 0 ? 'is-active' : ''}" data-style-panel="${esc(st.slug)}" ${idx === 0 ? '' : 'hidden'}>
        <div class="showcase-preview-frame">
          ${Studio.renderStylePreview(st, {
            headline: content.brand_name + ' · ' + st.name,
            subheadline: st.tagline,
            cta: 'Démarrer un projet'
          })}
        </div>
        <div class="showcase-meta">
          <span class="badge">${esc(st.layout_style)} · ${esc(st.font_style)}</span>
          <h3>${esc(st.name)}</h3>
          <p>${esc(st.description)}</p>
          <ul class="showcase-specs">
            <li>Palette : <code>${esc(st.bg_hex)}</code> / accent <code>${esc(st.accent_hex)}</code></li>
            <li>Boutons : ${esc(st.button_style)}</li>
            <li>100 % adaptable à vos couleurs et textes à l’étape 3</li>
          </ul>
          <div class="cta-row">
            <a class="btn btn-primary" href="/configurateur?style=${encodeURIComponent(st.slug)}">Choisir ce style →</a>
            <a class="btn btn-ghost" href="/realisations">Voir les démos complètes</a>
          </div>
        </div>
      </div>`).join('')}
    </div>
  </div>
</section>

<section class="wrap studio-section" aria-labelledby="advantagesTitle">
  <div class="section-head">
    <div><span class="section-index">01 / SUR MESURE</span><h2 id="advantagesTitle">Pensé pour votre activité, sans usine à gaz</h2></div>
    <p class="lead">Chaque site est préparé autour de votre métier, de vos clients et d’un budget annoncé avant tout engagement.</p>
  </div>
  <div class="grid-4 studio-pillars">
    <article class="card pillar-card"><span class="pillar-num">01</span><h3>Design adapté à votre image</h3><p>Couleurs, typographies, mise en page et ton ajustés à votre domaine plutôt qu’un modèle figé générique.</p></article>
    <article class="card pillar-card"><span class="pillar-num">02</span><h3>Estimation claire dès le départ</h3><p>Le configurateur calcule votre base indicative et vos options en direct, sans frais cachés ni promesse floue.</p></article>
    <article class="card pillar-card"><span class="pillar-num">03</span><h3>Suivi transparent en 8 étapes</h3><p>Consultez et validez votre devis, déposez vos textes et images et suivez l’avancement depuis votre espace client.</p></article>
    <article class="card pillar-card"><span class="pillar-num">04</span><h3>Validation sur aperçu réel</h3><p>Vous testez l’aperçu de votre site et demandez vos modifications avant la livraison finale.</p></article>
  </div>
</section>

<section class="wrap studio-section" aria-labelledby="typesTitle">
  <div class="section-head">
    <div><span class="section-index">02 / FORMATS</span><h2 id="typesTitle">Des sites conçus pour chaque objectif</h2></div>
    <a class="btn btn-ghost" href="/configurateur">Tous les 10 formats dans le configurateur →</a>
  </div>
  <div class="grid-3 types-grid">
    ${typesSummary.map(t => {
      const est = Studio.estimateWebProject({ site_type: t.id }, pricing);
      const isQuote = t.id === 'Site sur mesure';
      return `<article class="card type-card"><div class="type-card-top"><span class="badge">${esc(t.badge)}</span><span class="type-price">${isQuote ? 'Sur devis' : 'Dès ' + esc(money(est.total).replace(',00 ', ' '))}</span></div><h3>${esc(t.label)}</h3><p>${esc(t.desc)}</p><a class="text-link" href="/configurateur?type=${encodeURIComponent(t.id)}">Configurer ce type →</a></article>`;
    }).join('')}
  </div>
</section>

<section class="wrap studio-section" id="fonctionnement" aria-labelledby="processTitle">
  <div class="section-head">
    <div><span class="section-index">03 / FONCTIONNEMENT</span><h2 id="processTitle">De l’idée à la mise en ligne, simplement</h2></div>
    <p class="lead">Un parcours guidé sans jargon technique, avec un interlocuteur humain derrière chaque étape.</p>
  </div>
  <div class="grid-4 process-grid">
    <article class="card process-step"><span class="step-index">Étape 1</span><h3>Configurez votre projet</h3><p>En 7 étapes guidées, choisissez votre type de site, votre style visuel, vos pages et vos fonctionnalités compatibles.</p></article>
    <article class="card process-step"><span class="step-index">Étape 2</span><h3>Recevez votre devis clair</h3><p>Votre demande arrive directement au créateur. Vous recevez un devis structuré à consulter, accepter ou refuser en ligne.</p></article>
    <article class="card process-step"><span class="step-index">Étape 3</span><h3>Suivez et envoyez vos contenus</h3><p>Déposez vos textes, photos ou logos directement dans votre espace client et suivez l’avancement étape par étape.</p></article>
    <article class="card process-step"><span class="step-index">Étape 4</span><h3>Testez l’aperçu et ajustez</h3><p>Explorez la version présentée, formulez vos demandes de modifications puis validez la livraison finale de votre site.</p></article>
  </div>
</section>

<section class="wrap studio-section" aria-labelledby="portfolioHomeTitle">
  <div class="section-head">
    <div><span class="section-index">04 / RÉALISATIONS DÉMO</span><h2 id="portfolioHomeTitle">Exemples visuels de ce que nous pouvons concevoir</h2></div>
    <a class="btn btn-outline" href="/realisations">Voir tout le portfolio démo →</a>
  </div>
  <p class="muted demo-honesty-note">Transparence : ces présentations sont des démonstrations fictives destinées à illustrer des styles et structures de sites possibles (aucun faux client).</p>
  <div class="grid-3 portfolio-grid">
    ${displayPortfolio.map(item => `
    <article class="card portfolio-card">
      <div class="portfolio-thumb">
        ${Studio.renderStylePreview({ slug: item.template_slug, name: item.style_name, bg_hex: item.bg_hex, accent_hex: item.accent_hex, layout_style: item.site_type, font_style: item.style_name.includes('Luxe') || item.style_name.includes('Épuré') ? 'Éditoriale raffinée' : 'Moderne géométrique' }, {
          headline: item.title.split('—')[0].trim(),
          subheadline: item.demo_headline,
          cta: item.demo_cta
        })}
      </div>
      <div class="portfolio-body">
        <div class="portfolio-badges"><span class="badge">Démonstration fictive</span><span class="badge">${esc(item.sector)}</span></div>
        <h3>${esc(item.title)}</h3>
        <p>${esc(item.summary)}</p>
        <p class="muted">Style : ${esc(item.style_name)}</p>
        <div class="cta-row"><a class="btn btn-primary" href="/realisations/${esc(item.slug)}">Voir la démo</a><a class="btn btn-ghost" href="/configurateur?style=${encodeURIComponent(item.template_slug)}&type=${encodeURIComponent(item.site_type)}">S’en inspirer</a></div>
      </div>
    </article>`).join('')}
  </div>
</section>

<section class="wrap studio-section" aria-labelledby="pricingHomeTitle">
  <div class="section-head">
    <div><span class="section-index">05 / TARIFS INDICATIFS</span><h2 id="pricingHomeTitle">Des repères clairs avant de commencer</h2></div>
    <div class="cta-row"><a class="btn btn-outline" href="/comparer">Comparer nos offres &amp; le marché</a><a class="btn btn-ghost" href="/tarifs">Voir le détail des formules &amp; options →</a></div>
  </div>
  <p class="muted">${esc(content.pricing_intro)}</p>
  <div class="grid-4 pricing-home-grid">
    ${packages.map(pkg => `
    <article class="card pricing-home-card">
      <span class="badge">Tarif indicatif de départ</span>
      <h3>${esc(pkg.name)}</h3>
      <div class="price-display">${esc(pkg.price_label)}</div>
      <p>${esc(pkg.tagline)}</p>
      <ul class="clean-list">${pkg.highlights.slice(0, 3).map(h => `<li>✓ ${esc(h)}</li>`).join('')}</ul>
      <p class="muted">Délai moyen indicatif : ${esc(pkg.delay_label)}</p>
      <a class="btn btn-primary" href="/configurateur?formule=${encodeURIComponent(pkg.slug)}">${pkg.is_quote_only ? 'Demander un devis' : 'Configurer ce projet'}</a>
    </article>`).join('')}
  </div>
  ${(() => {
    const packs = CS.getPacks(true);
    const tax = CS.getTaxConfig();
    if (!packs.length) return '';
    return `<div class="packs-home-block">
      <div class="section-head">
        <div><span class="section-index">PACKS CLÉS EN MAIN 2026</span><h3>Offres groupées avec économie réelle vérifiée</h3></div>
        <span class="badge">${esc(tax.regimeLabel)}</span>
      </div>
      <div class="grid-3">
        ${packs.map(p => `<article class="card pricing-home-card">
          <div class="type-card-top"><span class="badge">Pack tout inclus</span><span class="badge badge-ok">Économie : ${esc(money(p.savingsEur))}</span></div>
          <h3>${esc(p.name)}</h3>
          <div class="price-display">${esc(money(p.pack_price_ht))} ${tax.regime === 'normal' ? '<small class="muted">HT</small>' : '<small class="muted">(TVA non appl.)</small>'}</div>
          <p class="muted">${esc(p.tagline)}</p>
          <ul class="clean-list">${p.items.slice(0, 3).map(it => `<li>✓ ${esc(it.label)}</li>`).join('')}</ul>
          <a class="btn btn-primary" href="/configurateur?pack=${encodeURIComponent(p.slug)}">Choisir ce pack →</a>
        </article>`).join('')}
      </div>
    </div>`;
  })()}
</section>

<section class="wrap studio-section" aria-labelledby="guaranteesTitle">
  <div class="section-head">
    <div><span class="section-index">06 / ENGAGEMENTS HONNÊTES</span><h2 id="guaranteesTitle">Zéro surprise, zéro promesse artificielle</h2></div>
  </div>
  <div class="grid-2 guarantees-grid">
    <article class="card"><h3>Coûts externes expliqués clairement</h3><p>Nom de domaine, hébergement tiers ou prestataire de paiement restent clairement séparés et payés auprès des fournisseurs concernés. Aucun surcoût masqué n’est ajouté automatiquement.</p></article>
    <article class="card"><h3>Aucun faux avis ni chiffre inventé</h3><p>Nous ne publions ni faux témoignages ni fausses promotions limitées dans le temps. Vos choix guident simplement un chiffrage transparent et vérifiable.</p></article>
  </div>
</section>

<section class="wrap studio-section narrow" aria-labelledby="faqHomeTitle">
  <div class="section-head">
    <div><span class="section-index">07 / QUESTIONS FRÉQUENTES</span><h2 id="faqHomeTitle">Vos questions principales</h2></div>
    <a class="btn btn-ghost" href="/faq">Toutes les questions →</a>
  </div>
  <div class="faq-list">
    ${content.faq.slice(0, 4).map(item => `<details class="faq-item"><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`).join('')}
  </div>
</section>

<section class="wrap studio-final-cta">
  <div class="final-cta-card">
    <span class="section-index">PRÊT À DÉMARRER ?</span>
    <h2>Donnons une forme claire à votre projet web.</h2>
    <p>Configurez votre site en quelques minutes ou posez-nous vos questions directement.</p>
    <div class="cta-row">
      <a class="btn btn-primary btn-lg" href="/configurateur">Créer mon site →</a>
      <a class="btn btn-outline btn-lg" href="/contact">Nous contacter</a>
    </div>
  </div>
</section>`;
}

function featuresPage() {
  return `<section class="wrap studio-section">
    <h1>Création de sites internet sur mesure</h1>
    <p class="lead">Tout est concentré sur la conception, la personnalisation et le suivi de votre site professionnel ou personnel.</p>
    <div class="grid-3">
      <article class="card"><h3>Configurateur guidé en 7 étapes</h3><p>Définissez votre type de site, vos coordonnées, votre style graphique, vos pages, vos fonctionnalités et vos services en direct.</p><a class="btn btn-primary" href="/configurateur">Ouvrir le configurateur</a></article>
      <article class="card"><h3>Portfolio démo</h3><p>Parcourez nos démonstrations fictives par secteur et visualisez chaque style sur ordinateur, tablette ou mobile.</p><a class="btn btn-outline" href="/realisations">Voir les démos</a></article>
      <article class="card"><h3>Espace client en 8 étapes</h3><p>Consultez et validez votre devis, envoyez vos textes et images, testez l’aperçu et demandez vos modifications.</p><a class="btn btn-outline" href="/app">Accéder à l’espace client</a></article>
    </div>
  </section>`;
}

const SECTOR_SUGGESTIONS = {
  'Restaurant': ['Carte et menus du jour faciles à mettre à jour', 'Horaires d’ouverture et plan d’accès', 'Lien ou formulaire vers les demandes de réservation de table'],
  'Artisan': ['Galerie avant / après de vos chantiers', 'Zones d’intervention et garanties affichées clairement', 'Formulaire simple de demande de devis'],
  'Coiffeur': ['Liste des prestations, durées et tarifs indicatifs', 'Prise de rendez-vous claire en ligne', 'Présentation de l’équipe et de l’ambiance du salon'],
  'Garage': ['Détail des interventions (entretien, diagnostic, pneus)', 'Coordonnées et horaires immédiatement visibles', 'Demande de rendez-vous atelier rapide'],
  'Entreprise de services': ['Présentation claire de vos prestations B2B / B2C', 'Méthode de travail et réalisations', 'Demande de devis ou prise de contact qualifiée'],
  'Boutique': ['Catalogue structuré de vos produits phares', 'Fiches détaillées, stocks et modalités de livraison', 'Préparation panier et paiement via prestataire'],
  'Immobilier': ['Présentation de l’agence, des secteurs et des honoraires', 'Demande d’estimation et prise de rendez-vous', 'Fiches biens ou annonces claires'],
  'Santé et bien-être': ['Approche apaisante, formations et parcours', 'Prise de rendez-vous simple sans jargon', 'Accès, accessibilité et informations pratiques'],
  'Association': ['Présentation de la mission et des actions', 'Agenda des événements et adhésions', 'Contact facile pour bénévoles et partenaires'],
  'Consultant': ['Méthode d’accompagnement structurée', 'Domaines d’expertise et cas concrets', 'Réservation d’un premier appel découverte'],
  'Photographe': ['Galeries thématiques sobres à haute lisibilité', 'Forfaits clairs (portrait, événement, entreprise)', 'Formulaire de disponibilité et brief projet']
};

function sectorPage(sector, pricing) {
  const highlights = SECTOR_SUGGESTIONS[sector] || ['Présentation claire de votre savoir-faire', 'Coordonnées, horaires et localisation', 'Formulaire de prise de contact ou devis'];
  return `<section class="wrap studio-section"><p><a href="/configurateur">← Configurer votre site</a></p><h1>Création de site internet pour ${esc(sector.toLowerCase())}</h1>
  <p class="lead">Un site clair, lisible et conçu pour votre métier, configuré en 7 étapes puis suivi jusqu’à la livraison dans votre espace client.</p>
  <div class="grid-3">
  <div class="card"><h3>Structure recommandée</h3><ul>${highlights.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
  <div class="card"><h3>Options à ajuster selon votre besoin</h3><ul><li>Pages essentielles (accueil, services, contact)</li><li>Formulaire de demande de devis ou rendez-vous</li><li>Galerie de réalisations et structure SEO de base</li></ul></div>
  <div class="card"><h3>Repères tarifaires indicatifs</h3><p>Site vitrine : <strong>dès ${money(pricing.site_essentiel)}</strong><br>Site professionnel : <strong>dès ${money(pricing.site_pro)}</strong><br>Site e-commerce : <strong>dès ${money(pricing.site_ecommerce)}</strong></p></div>
  </div>
  <div class="cta-row"><a class="btn btn-primary btn-lg" href="/configurateur?secteur=${encodeURIComponent(sector)}">Configurer mon site →</a><a class="btn btn-outline btn-lg" href="/realisations">Voir nos démos</a></div></section>`;
}

function legalPage(title, body) {
  return `<section class="wrap narrow studio-section"><h1>${esc(title)}</h1>${body}</section>`;
}

module.exports = { layout, homePage, featuresPage, sectorPage, legalPage, wizardMotion, appMotion, moneyMotion, budgetToken, brandStar, motionIcon };
