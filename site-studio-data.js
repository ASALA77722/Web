// Données métier, catalogue administrable et moteur d'estimation du studio de création de sites web
const { db, runWithBusyRetry, getPricing, getSetting, setSetting } = require('./db');
const { esc, money } = require('./lib');

const WORKFLOW_STAGES = [
  'Demande reçue',
  'Étude du projet',
  'Devis envoyé',
  'Devis accepté',
  'Création en cours',
  'Aperçu envoyé',
  'Modifications',
  'Livraison'
];

const PROJECT_TYPES = [
  {
    id: 'Site vitrine',
    label: 'Site vitrine',
    desc: 'Présenter clairement votre activité, vos services et faciliter la prise de contact.',
    pricingKey: 'site_essentiel',
    defaultPrice: 499,
    includedPages: 3,
    minDays: 5,
    maxDays: 8,
    quoteOnly: false
  },
  {
    id: 'Site professionnel',
    label: 'Site professionnel / entreprise',
    desc: 'Structure complète multi-pages conçue pour rassurer vos clients et générer des demandes qualifiées.',
    pricingKey: 'site_pro',
    defaultPrice: 899,
    includedPages: 5,
    minDays: 7,
    maxDays: 12,
    quoteOnly: false
  },
  {
    id: 'Site e-commerce',
    label: 'Site e-commerce',
    desc: 'Catalogue structuré, fiches produits, panier et préparation de vente en ligne.',
    pricingKey: 'site_ecommerce',
    defaultPrice: 1499,
    includedPages: 5,
    minDays: 12,
    maxDays: 20,
    quoteOnly: false
  },
  {
    id: 'Portfolio',
    label: 'Portfolio / vitrine créative',
    desc: 'Mettre en valeur vos créations, réalisations visuelles et parcours dans une mise en page épurée.',
    pricingKey: 'site_pro',
    defaultPrice: 899,
    includedPages: 4,
    minDays: 7,
    maxDays: 11,
    quoteOnly: false
  },
  {
    id: 'Site de réservation',
    label: 'Site de réservation / prise de rendez-vous',
    desc: 'Présentation de vos prestations avec parcours fluide de demande ou prise de rendez-vous.',
    pricingKey: 'site_pro',
    defaultPrice: 899,
    includedPages: 5,
    minDays: 8,
    maxDays: 14,
    quoteOnly: false
  },
  {
    id: 'Landing page',
    label: 'Landing page / page de présentation',
    desc: 'Une page unique ciblée pour présenter une offre précise et convertir rapidement.',
    pricingKey: 'site_essentiel',
    defaultPrice: 499,
    includedPages: 1,
    minDays: 3,
    maxDays: 5,
    quoteOnly: false
  },
  {
    id: 'Blog / média',
    label: 'Blog / média',
    desc: 'Publication éditoriale structurée avec catégories, articles et lecture confortable.',
    pricingKey: 'site_pro',
    defaultPrice: 899,
    includedPages: 4,
    minDays: 7,
    maxDays: 12,
    quoteOnly: false
  },
  {
    id: 'Refonte d’un site existant',
    label: 'Refonte d’un site existant',
    desc: 'Moderniser votre site actuel (design, lisibilité, mobile, structure) en conservant vos bases utiles.',
    pricingKey: 'site_pro',
    defaultPrice: 899,
    includedPages: 5,
    minDays: 8,
    maxDays: 14,
    quoteOnly: false
  },
  {
    id: 'Site sur mesure',
    label: 'Site sur mesure',
    desc: 'Architecture, parcours ou fonctionnalités spécifiques étudiés intégralement sur cahier des charges.',
    pricingKey: 'site_premium',
    defaultPrice: 1499,
    includedPages: 8,
    minDays: 15,
    maxDays: 25,
    quoteOnly: true
  },
  {
    id: 'Autre besoin spécifique',
    label: 'Autre besoin spécifique',
    desc: 'Projet particulier ou hybride : décrivez librement votre idée pour recevoir une étude adaptée.',
    pricingKey: 'site_premium',
    defaultPrice: 1499,
    includedPages: 5,
    minDays: 10,
    maxDays: 20,
    quoteOnly: true
  }
];

const ACCENT_PRESETS = [
  { id: 'platine', name: 'Argent Platine', hex: '#e4e4e7', soft: 'rgba(228, 228, 231, 0.14)' },
  { id: 'champagne', name: 'Titane Champagne', hex: '#d8cbb8', soft: 'rgba(216, 203, 184, 0.15)' },
  { id: 'emeraude', name: 'Émeraude Sobre', hex: '#6ee7b7', soft: 'rgba(110, 231, 183, 0.14)' },
  { id: 'ambre', name: 'Ambre Discret', hex: '#e5c185', soft: 'rgba(229, 193, 133, 0.14)' },
  { id: 'quartz', name: 'Quartz Rosé', hex: '#e2b8c6', soft: 'rgba(226, 184, 198, 0.14)' }
];

const DESIGN_PALETTES = [
  { id: 'obsidian', name: 'Noir Absolu & Platine', main: '#09090b', accent: '#e4e4e7', surface: '#141418' },
  { id: 'graphite', name: 'Graphite & Titane Chaud', main: '#111114', accent: '#d8cbb8', surface: '#1b1b20' },
  { id: 'ivory', name: 'Ivoire & Carbone', main: '#f6f5f2', accent: '#18181b', surface: '#ffffff' },
  { id: 'forest', name: 'Anthracite & Émeraude', main: '#0a0e0c', accent: '#6ee7b7', surface: '#131a16' },
  { id: 'terracotta', name: 'Lin & Cuivre Discret', main: '#fbf8f4', accent: '#9a5b3c', surface: '#ffffff' },
  { id: 'plum', name: 'Noir Velours & Quartz', main: '#0d090c', accent: '#e2b8c6', surface: '#181116' }
];

const DESIGN_FONTS = [
  { id: 'Moderne géométrique', label: 'Moderne géométrique (Space Grotesk / DM Sans)' },
  { id: 'Éditoriale raffinée', label: 'Éditoriale raffinée (Serif élégant)' },
  { id: 'Neutre et lisible', label: 'Neutre & ultra-lisible (Sans-serif épuré)' },
  { id: 'Technique structurée', label: 'Technique & structurée (Contraste typographique)' }
];

const DESIGN_LAYOUTS = [
  { id: 'Classique structurée', label: 'Classique structurée (sections claires et ordonnées)' },
  { id: 'Éditoriale aérée', label: 'Éditoriale aérée (grands espaces et typographie forte)' },
  { id: 'Plein écran immersif', label: 'Plein écran immersif (visuel large et défilement fluide)' },
  { id: 'Grille vitrine', label: 'Grille vitrine (mise en avant rapide de services ou produits)' }
];

const DESIGN_BUTTONS = [
  { id: 'Arrondis subtils', label: 'Arrondis subtils (8–12 px)' },
  { id: 'Pilule fluide', label: 'Pilule fluide (999 px)' },
  { id: 'Rectangulaires nets', label: 'Rectangulaires nets (4 px)' }
];

const DEFAULT_PACKAGES = [
  {
    slug: 'site-vitrine',
    name: 'Site vitrine',
    tagline: 'Une présence claire, rapide et élégante pour votre activité.',
    price_label: 'Dès 499 €',
    base_price: 499,
    is_quote_only: 0,
    included_pages: 3,
    delay_label: '5 à 8 jours ouvrés',
    highlights: [
      'Design adapté mobile, tablette et ordinateur',
      'Jusqu’à 3 pages structurées (ex. Accueil, Services, Contact)',
      'Formulaire de contact clair et structure SEO de base',
      'Aperçu validé ensemble avant livraison'
    ],
    description: 'Exemple de prix de départ indicatif pour une vitrine soignée. Ajustable selon vos pages et fonctionnalités.',
    ord: 1
  },
  {
    slug: 'site-professionnel',
    name: 'Site professionnel',
    tagline: 'Pour convaincre, détailler vos prestations et structurer vos demandes.',
    price_label: 'Dès 899 €',
    base_price: 899,
    is_quote_only: 0,
    included_pages: 5,
    delay_label: '7 à 12 jours ouvrés',
    highlights: [
      'Direction graphique sur mesure selon votre secteur',
      'Jusqu’à 5 pages structurées avec appels à l’action clairs',
      'Présentation détaillée de vos offres, FAQ et prise de contact',
      'Suivi complet en 8 étapes depuis votre espace client'
    ],
    description: 'Exemple de prix de départ indicatif pour entreprises, artisans, cabinets et indépendants exigeants.',
    ord: 2
  },
  {
    slug: 'site-ecommerce',
    name: 'Site e-commerce',
    tagline: 'Une boutique structurée pour présenter et vendre vos produits en ligne.',
    price_label: 'Dès 1 499 €',
    base_price: 1499,
    is_quote_only: 0,
    included_pages: 5,
    delay_label: '12 à 20 jours ouvrés',
    highlights: [
      'Catalogue organisé par catégories et fiches produits claires',
      'Panier, tunnel de commande et préparation paiement prestataire',
      'Gestion des stocks, pages légales e-commerce et fiches pratiques',
      'Accompagnement transparent sur les frais de prestataires externes'
    ],
    description: 'Exemple de prix de départ indicatif. Le coût exact dépend du volume de produits et des moyens de paiement choisis.',
    ord: 3
  },
  {
    slug: 'site-sur-mesure',
    name: 'Site sur mesure',
    tagline: 'Architecture dédiée, besoins spécifiques ou parcours personnalisés.',
    price_label: 'Sur devis',
    base_price: 1499,
    is_quote_only: 1,
    included_pages: 8,
    delay_label: 'Selon cahier des charges',
    highlights: [
      'Étude personnalisée de votre besoin et de vos contraintes métier',
      'Design, arborescence et fonctionnalités spécifiques dédiés',
      'Chiffrage détaillé avant tout démarrage des travaux',
      'Suivi direct avec le créateur et ajustements itératifs'
    ],
    description: 'Tarif établi uniquement sur devis après étude de votre cahier des charges, sans engagement préalable.',
    ord: 4
  }
];

const ALL_TYPES = PROJECT_TYPES.map(t => t.id);
const ECOM_COMPAT = ['Site e-commerce', 'Site sur mesure', 'Autre besoin spécifique'];
const BOOKING_COMPAT = ['Site vitrine', 'Site professionnel', 'Site de réservation', 'Site sur mesure', 'Autre besoin spécifique'];
const BLOG_COMPAT = ['Site vitrine', 'Site professionnel', 'Portfolio', 'Blog / média', 'Refonte d’un site existant', 'Site sur mesure', 'Autre besoin spécifique'];

const DEFAULT_OPTIONS = [
  // Fonctionnalités (étape 5)
  { opt_key: 'feat_contact', name: 'Formulaire de contact', category: 'feature', description: 'Formulaire clair avec champs adaptés à vos demandes.', price: 0, delay_days: 0, compatible_types: ALL_TYPES, external_note: 'Inclus dans la base. Notification email nécessitant une messagerie configurée.', ord: 1 },
  { opt_key: 'feat_devis', name: 'Demande de devis', category: 'feature', description: 'Formulaire qualifié avec choix de prestations ou budget indicatif.', price: 0, delay_days: 1, compatible_types: ['Site vitrine', 'Site professionnel', 'Portfolio', 'Landing page', 'Refonte d’un site existant', 'Site sur mesure', 'Autre besoin spécifique'], external_note: 'Inclus dans la base.', ord: 2 },
  { opt_key: 'feat_galerie', name: 'Galerie', category: 'feature', description: 'Mise en valeur structurée de vos photos ou réalisations.', price: 0, delay_days: 1, compatible_types: ALL_TYPES, external_note: 'Inclus dans la base.', ord: 3 },
  { opt_key: 'feat_carte', name: 'Carte géographique', category: 'feature', description: 'Localisation claire de votre adresse et zone d’intervention.', price: 0, delay_days: 0, compatible_types: ALL_TYPES, external_note: 'Carte statique ou lien cartographique externe.', ord: 4 },
  { opt_key: 'feat_avis', name: 'Avis clients', category: 'feature', description: 'Bloc dédié pour vos vrais avis vérifiés (aucun faux avis).', price: 0, delay_days: 0, compatible_types: ALL_TYPES, external_note: 'Vous fournissez vos avis réels autorisés.', ord: 5 },
  { opt_key: 'feat_newsletter', name: 'Newsletter', category: 'feature', description: 'Bloc d’inscription préparé pour votre outil d’envoi.', price: 0, delay_days: 1, compatible_types: ALL_TYPES, external_note: 'Connexion à votre outil d’emailing externe à prévoir.', ord: 6 },
  { opt_key: 'feat_blog', name: 'Blog', category: 'feature', description: 'Espace d’articles et actualités classés par rubriques.', price: 0, delay_days: 2, compatible_types: BLOG_COMPAT, external_note: 'Inclus pour publier vos articles.', ord: 7 },
  { opt_key: 'feat_reservation', name: 'Réservation', category: 'feature', description: 'Module de prise de rendez-vous ou créneaux en ligne.', price: 120, delay_days: 2, compatible_types: BOOKING_COMPAT, external_note: 'Option payante ajoutée au chiffrage.', ord: 8 },
  { opt_key: 'feat_boutique', name: 'Boutique', category: 'feature', description: 'Gestion de catalogue produits, fiches et panier structuré.', price: 300, delay_days: 4, compatible_types: ECOM_COMPAT, external_note: 'Déjà prévue comme cœur du site e-commerce ou en option sur mesure.', ord: 9 },
  { opt_key: 'feat_paiement', name: 'Paiement en ligne', category: 'feature', description: 'Intégration technique vers un prestataire de paiement (ex. Stripe).', price: 150, delay_days: 3, compatible_types: ['Site e-commerce', 'Site de réservation', 'Site sur mesure', 'Autre besoin spécifique'], external_note: 'Nécessite votre propre compte prestataire de paiement (frais de transaction du prestataire non inclus).', ord: 10 },
  { opt_key: 'feat_espace_client', name: 'Espace client', category: 'feature', description: 'Zone connectée privée pour vos clients ou commandes.', price: 180, delay_days: 4, compatible_types: ['Site professionnel', 'Site e-commerce', 'Site de réservation', 'Site sur mesure', 'Autre besoin spécifique'], external_note: 'Option dédiée nécessitant authentification sécurisée.', ord: 11 },
  { opt_key: 'feat_multilingue', name: 'Multilingue', category: 'feature', description: 'Structure bilingue ou multilingue (ex. FR / EN).', price: 120, delay_days: 2, compatible_types: ALL_TYPES, external_note: 'Textes traduits fournis ou rédaction complémentaire sur devis.', ord: 12 },
  { opt_key: 'feat_chat', name: 'Chat', category: 'feature', description: 'Bulle de contact rapide ou intégration d’un widget de discussion.', price: 90, delay_days: 1, compatible_types: ALL_TYPES, external_note: 'Selon solution tierce choisie (gratuite ou payante).', ord: 13 },

  // Services supplémentaires (étape 6)
  { opt_key: 'srv_domaine', name: 'Accompagnement nom de domaine', category: 'service', description: 'Conseil de choix et configuration DNS lors de l’achat chez votre registrar.', price: 29, delay_days: 0, compatible_types: ALL_TYPES, external_note: 'Coût annuel du nom de domaine non inclus (payé directement au bureau d’enregistrement, env. 10–20 €/an selon extension).', ord: 20 },
  { opt_key: 'srv_hebergement', name: 'Mise en place hébergement', category: 'service', description: 'Préparation et configuration de votre hébergement web et certificat HTTPS.', price: 49, delay_days: 1, compatible_types: ALL_TYPES, external_note: 'Abonnement d’hébergement externe non inclus (payé directement à l’hébergeur choisi).', ord: 21 },
  { opt_key: 'srv_maintenance', name: 'Maintenance & mises à jour (mensuel indicatif)', category: 'service', description: 'Suivi technique, sauvegardes et petites évolutions courantes.', price: 39, delay_days: 0, compatible_types: ALL_TYPES, external_note: 'Tarif mensuel indicatif à confirmer au devis ; aucune facturation automatique en ligne.', ord: 22 },
  { opt_key: 'srv_redaction', name: 'Aide à la rédaction des textes (par page)', category: 'service', description: 'Structuration et mise au propre de vos textes de présentation.', price: 39, delay_days: 2, compatible_types: ALL_TYPES, external_note: 'Montant indicatif pour 1 base de rédaction ; ajusté au nombre de pages à rédiger lors du devis.', ord: 23 },
  { opt_key: 'srv_logo', name: 'Création d’un logo simple', category: 'service', description: 'Logotype typographique et icône sobre assortis à votre site.', price: 149, delay_days: 2, compatible_types: ALL_TYPES, external_note: 'Livré avec déclinaisons web.', ord: 24 },
  { opt_key: 'srv_seo', name: 'Référencement technique de base', category: 'service', description: 'Titres, méta-descriptions, balises sémantiques, sitemap et structure locale.', price: 149, delay_days: 1, compatible_types: ALL_TYPES, external_note: 'Optimisation technique propre : aucun classement Google précis n’est garanti.', ord: 25 },
  { opt_key: 'srv_stats', name: 'Suivi statistique respectueux', category: 'service', description: 'Intégration d’un compteur de visites sobre et paramétrage initial.', price: 49, delay_days: 0, compatible_types: ALL_TYPES, external_note: 'Outil statistique tiers à configurer selon les règles cookies applicables.', ord: 26 }
];

const DEFAULT_TEMPLATES = [
  {
    slug: 'minimal',
    name: 'Minimaliste',
    tagline: 'Pureté, respiration et clarté absolue',
    description: 'Grands espaces ouverts, contrastes nets et hiérarchie précise pour aller droit à l’essentiel.',
    bg_hex: '#09090b',
    surface_hex: '#121216',
    ink_hex: '#fafafa',
    accent_hex: '#e4e4e7',
    font_style: 'Neutre et lisible',
    layout_style: 'Éditoriale aérée',
    button_style: 'Rectangulaires nets',
    ord: 1
  },
  {
    slug: 'luxe',
    name: 'Luxe / Haut de gamme',
    tagline: 'Noir profond, détails fins et prestance éditoriale',
    description: 'Atmosphère feutrée avec typographie raffinée, bordures capillaires et touches titane champagne.',
    bg_hex: '#050507',
    surface_hex: '#101014',
    ink_hex: '#f8f6f2',
    accent_hex: '#d8cbb8',
    font_style: 'Éditoriale raffinée',
    layout_style: 'Plein écran immersif',
    button_style: 'Arrondis subtils',
    ord: 2
  },
  {
    slug: 'moderne',
    name: 'Moderne / Tech',
    tagline: 'Structure géométrique et précision contemporaine',
    description: 'Inspiré des meilleurs produits numériques : grilles propres, cartes contrastées et fluidité immédiate.',
    bg_hex: '#0a0a0d',
    surface_hex: '#15151b',
    ink_hex: '#f8fafc',
    accent_hex: '#6ee7b7',
    font_style: 'Moderne géométrique',
    layout_style: 'Classique structurée',
    button_style: 'Arrondis subtils',
    ord: 3
  },
  {
    slug: 'elegant',
    name: 'Épuré / Élégant',
    tagline: 'Douceur visuelle et équilibre soigné',
    description: 'Mélange équilibré de sobriété contemporaine et de chaleur discrète, idéal pour marques de soin ou conseil.',
    bg_hex: '#141315',
    surface_hex: '#1e1c20',
    ink_hex: '#faf7f5',
    accent_hex: '#e2b8c6',
    font_style: 'Éditoriale raffinée',
    layout_style: 'Éditoriale aérée',
    button_style: 'Pilule fluide',
    ord: 4
  },
  {
    slug: 'commercial',
    name: 'Dynamique / Commercial',
    tagline: 'Lisibilité forte et conversion structurée',
    description: 'Met immédiatement vos offres phares, arguments de confiance et boutons d’action au premier plan.',
    bg_hex: '#09090b',
    surface_hex: '#16161c',
    ink_hex: '#ffffff',
    accent_hex: '#e5c185',
    font_style: 'Moderne géométrique',
    layout_style: 'Grille vitrine',
    button_style: 'Pilule fluide',
    ord: 5
  },
  {
    slug: 'artisanal',
    name: 'Chaleureux / Artisanal',
    tagline: 'Authenticité, matière et proximité locale',
    description: 'Tons terre et graphite chaleureux pour valoriser un savoir-faire concret et inspirer une confiance immédiate.',
    bg_hex: '#13110f',
    surface_hex: '#1d1a16',
    ink_hex: '#f8f5f0',
    accent_hex: '#d6a97a',
    font_style: 'Éditoriale raffinée',
    layout_style: 'Classique structurée',
    button_style: 'Arrondis subtils',
    ord: 6
  },
  {
    slug: 'classique',
    name: 'Classique / Professionnel',
    tagline: 'Sobre, institutionnel et immédiatement crédible',
    description: 'Architecture claire et rassurante pensée pour cabinets, entreprises établies et professions réglementées.',
    bg_hex: '#0d0e11',
    surface_hex: '#18191f',
    ink_hex: '#f4f4f6',
    accent_hex: '#d4d4d8',
    font_style: 'Technique structurée',
    layout_style: 'Classique structurée',
    button_style: 'Rectangulaires nets',
    ord: 7
  }
];

const DEFAULT_PORTFOLIO = [
  {
    slug: 'maison-sorel-restaurant',
    title: 'Maison Sorel — Table & Cave',
    sector: 'Restauration',
    style_name: 'Luxe / Haut de gamme',
    template_slug: 'luxe',
    site_type: 'Site vitrine',
    summary: 'Démonstration fictive de site vitrine gastronomique : mise en valeur de la carte de saison, ambiance sombre raffinée et demande de table.',
    features: ['Carte de saison structurée', 'Galerie d’ambiance', 'Horaires & accès', 'Formulaire de réservation de table'],
    pages: ['Accueil', 'La Carte', 'Le Lieu', 'Réserver'],
    demo_headline: 'Cuisine de feu et de saison, au cœur de la ville.',
    demo_subheadline: 'Exemple de présentation fictive conçue pour un restaurant souhaitant inspirer confiance et faciliter les demandes de réservation.',
    demo_cta: 'Demander une table',
    demo_blocks: [
      { label: '01 · Carte évolutive', text: 'Menus midi et soir mis à jour facilement, accords et mentions allergènes claires.' },
      { label: '02 · Ambiance visuelle', text: 'Photographies soignées et contraste sombre mettant en valeur les assiettes.' },
      { label: '03 · Accès direct', text: 'Horaires visibles dès le haut de page et bouton de réservation immédiat.' }
    ],
    bg_hex: '#08080a',
    accent_hex: '#d8cbb8',
    is_featured: 1,
    ord: 1
  },
  {
    slug: 'kinetix-architecture-logicielle',
    title: 'Kinetix Systems — Conseil IT',
    sector: 'Entreprise de services',
    style_name: 'Moderne / Tech',
    template_slug: 'moderne',
    site_type: 'Site professionnel',
    summary: 'Démonstration fictive de site corporate B2B : présentation méthodique des expertises, cas d’usage et qualification de devis.',
    features: ['Pages expertises dédiées', 'Parcours de demande de devis', 'FAQ technique', 'Interface claire mobile & desktop'],
    pages: ['Accueil', 'Expertises', 'Approche', 'Contact'],
    demo_headline: 'Des systèmes fiables, livrés avec méthode.',
    demo_subheadline: 'Exemple de site professionnel fictif structuré pour des sociétés de conseil ou prestataires B2B.',
    demo_cta: 'Planifier un échange',
    demo_blocks: [
      { label: 'Architecture & Audit', text: 'Cartographie technique, sécurité applicative et plans d’évolution pragmatiques.' },
      { label: 'Ingénierie sur mesure', text: 'Développement rigoureux avec documentation et passation complète.' },
      { label: 'Qualification de demande', text: 'Formulaire structuré pour qualifier budget, délais et périmètre dès le premier contact.' }
    ],
    bg_hex: '#0a0b0e',
    accent_hex: '#6ee7b7',
    is_featured: 1,
    ord: 2
  },
  {
    slug: 'atelier-nord-menuiserie',
    title: 'Atelier Nord — Agencement Bois',
    sector: 'Artisan',
    style_name: 'Chaleureux / Artisanal',
    template_slug: 'artisanal',
    site_type: 'Portfolio',
    summary: 'Démonstration fictive pour artisan menuisier : galerie avant/après, zones d’intervention et formulaire de devis chantier.',
    features: ['Galerie de chantiers', 'Zone d’intervention claire', 'Formulaire de devis détaillé', 'Présentation savoir-faire'],
    pages: ['Accueil', 'Réalisations', 'Savoir-faire', 'Devis'],
    demo_headline: 'Le bois travaillé avec précision, pour durer.',
    demo_subheadline: 'Exemple fictif pensé pour artisans du bâtiment, décorateurs et métiers manuels souhaitant montrer leur vrai travail.',
    demo_cta: 'Demander un devis chantier',
    demo_blocks: [
      { label: 'Bibliothèques & Cuisines', text: 'Conception sur plan, essences locales et finitions durables adaptées à chaque pièce.' },
      { label: 'Galerie structurée', text: 'Comparaison claire des projets avec dimensions, matériaux et délais moyens.' },
      { label: 'Prise de contact locale', text: 'Zone d’intervention indiquée avec précision pour éviter les demandes hors secteur.' }
    ],
    bg_hex: '#14110f',
    accent_hex: '#d6a97a',
    is_featured: 1,
    ord: 3
  },
  {
    slug: 'lumina-botanica-boutique',
    title: 'Lumina Botanica — Soins Naturels',
    sector: 'Boutique',
    style_name: 'Épuré / Élégant',
    template_slug: 'elegant',
    site_type: 'Site e-commerce',
    summary: 'Démonstration fictive de boutique en ligne : catalogue clair, fiches produits détaillées, panier et préparation au paiement.',
    features: ['Catalogue par gammes', 'Fiches produits complètes', 'Panier & livraison', 'Espace suivi commande'],
    pages: ['Accueil', 'Boutique', 'Ingrédients', 'Panier', 'Contact'],
    demo_headline: 'Formules botaniques simples, transparentes et efficaces.',
    demo_subheadline: 'Exemple fictif d’e-commerce mettant l’accent sur la lisibilité des fiches produits et la confiance.',
    demo_cta: 'Explorer le catalogue',
    demo_blocks: [
      { label: 'Catalogue filtré', text: 'Accès immédiat par type de besoin, format et disponibilité en stock.' },
      { label: 'Transparence ingrédients', text: 'Détail lisible de la composition, conseils d’usage et conditions de livraison.' },
      { label: 'Commande sereine', text: 'Tunnel de commande épuré et récapitulatif clair avant paiement via prestataire.' }
    ],
    bg_hex: '#141215',
    accent_hex: '#e2b8c6',
    is_featured: 0,
    ord: 4
  },
  {
    slug: 'vespera-galerie-photo',
    title: 'Vespera — Direction & Image',
    sector: 'Photographe',
    style_name: 'Minimaliste',
    template_slug: 'minimal',
    site_type: 'Portfolio',
    summary: 'Démonstration fictive de portfolio créatif : priorité totale à l’image, navigation silencieuse et prise de brief.',
    features: ['Grille éditoriale épurée', 'Séries thématiques', 'Dossier prestation', 'Contact direct'],
    pages: ['Travaux', 'À propos', 'Commandes', 'Contact'],
    demo_headline: 'Images calmes pour marques et architectures contemporaines.',
    demo_subheadline: 'Exemple fictif pour photographes, architectes ou designers voulant une vitrine intemporelle sans surcharge.',
    demo_cta: 'Vérifier mes disponibilités',
    demo_blocks: [
      { label: 'Séries immersives', text: 'Mise en page respirante mettant chaque série photographique au centre de l’attention.' },
      { label: 'Prestations lisibles', text: 'Formats d’intervention clairs (reportage, studio, architecture).' },
      { label: 'Brief simplifié', text: 'Formulaire léger pour dates, lieu et nature du projet.' }
    ],
    bg_hex: '#09090b',
    accent_hex: '#e4e4e7',
    is_featured: 0,
    ord: 5
  },
  {
    slug: 'cabinet-valen-conseil',
    title: 'Cabinet Valen — Conseil & Stratégie',
    sector: 'Consultant',
    style_name: 'Classique / Professionnel',
    template_slug: 'classique',
    site_type: 'Site de réservation',
    summary: 'Démonstration fictive de site pour cabinet de conseil ou profession libérale : crédibilité, équipe et prise de rendez-vous.',
    features: ['Présentation des pôles', 'Prise de rendez-vous en ligne', 'Articles & ressources', 'Mentions conformes'],
    pages: ['Accueil', 'Le Cabinet', 'Domaines', 'Rendez-vous', 'Contact'],
    demo_headline: 'Un accompagnement structuré à chaque étape de vos décisions.',
    demo_subheadline: 'Exemple fictif conçu pour consultants, experts-comptables, thérapeutes ou cabinets indépendants.',
    demo_cta: 'Réserver un premier entretien',
    demo_blocks: [
      { label: 'Domaines d’intervention', text: 'Présentation claire, sans jargon inutile, des situations accompagnées.' },
      { label: 'Rendez-vous encadré', text: 'Choix du motif, durée et confirmation manuelle ou créneau horaire.' },
      { label: 'Ressources utiles', text: 'Guides pratiques et réponses aux questions fréquentes de vos futurs clients.' }
    ],
    bg_hex: '#0d0e11',
    accent_hex: '#d4d4d8',
    is_featured: 0,
    ord: 6
  }
];

const DEFAULT_FAQ = [
  {
    q: 'Comment fonctionne le configurateur en 7 étapes ?',
    a: 'Vous choisissez votre type de site, décrivez votre activité, explorez les styles visuels, sélectionnez vos pages, vos fonctionnalités compatibles et vos éventuels services complémentaires. Vous obtenez aussitôt une estimation indicative et un délai estimatif, et vous pouvez revenir sur chaque étape sans rien perdre avant d’envoyer votre projet.'
  },
  {
    q: 'Les prix affichés sont-ils définitifs ?',
    a: 'Non : les prix de départ et les calculs du configurateur sont des repères indicatifs transparents pour situer votre budget. Chaque projet envoyé est étudié avec soin avant l’établissement d’un devis officiel clair et détaillé.'
  },
  {
    q: 'Y a-t-il des frais cachés pour le nom de domaine ou l’hébergement ?',
    a: 'Jamais. Le nom de domaine et l’hébergement restent des services externes réglés directement auprès du fournisseur de votre choix (ou accompagnés sur devis). Aucun abonnement caché ni frais surprise ne vous est imposé automatiquement.'
  },
  {
    q: 'Comment puis-je suivre l’avancement de mon site après l’envoi ?',
    a: 'Depuis votre espace client, vous suivez l’avancement exact en 8 étapes : Demande reçue, Étude du projet, Devis envoyé, Devis accepté, Création en cours, Aperçu envoyé, Modifications et Livraison. Vous pouvez y accepter/refuser votre devis, envoyer vos textes et images, tester l’aperçu et demander vos modifications.'
  },
  {
    q: 'Les réalisations du portfolio sont-elles de vrais clients ?',
    a: 'Non, nous faisons preuve d’une transparence totale : les réalisations visibles dans notre portfolio sont des démonstrations fictives conçues pour vous montrer concrètement les différents styles graphiques et mises en page disponibles.'
  }
];

const DEFAULT_SITE_CONTENT = {
  brand_name: 'AtelierWeb',
  brand_suffix: 'Pro',
  accent_preset: 'platine',
  hero_eyebrow: 'CRÉATION DE SITES SUR MESURE',
  hero_title: 'Votre prochain site internet commence ici.',
  hero_subtitle: 'Imaginez, personnalisez et commandez un site internet conçu pour votre activité.',
  pricing_intro: 'Des repères transparents pour concevoir votre site, sans faux prix barrés ni frais cachés. Les tarifs de départ sont des exemples indicatifs et ajustables après étude de votre besoin.',
  contact_email: 'contact@atelierweb-pro.example',
  contact_phone: 'Sur rendez-vous via votre espace client',
  contact_hours: 'Lundi – Vendredi · 9h00 – 18h30',
  creator_bio: 'Accompagnement dédié à la création de sites internet clairs, rapides et soignés pour entreprises et particuliers.'
};

function parseJson(raw, fallback) {
  try {
    if (!raw) return fallback;
    const v = JSON.parse(raw);
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function seedDefaultsIfEmpty() {
  runWithBusyRetry(() => db.exec('BEGIN IMMEDIATE'));
  try {
    if (getSetting('studio_seeded_v1', '') === '1') {
      db.exec('COMMIT');
      return;
    }
    const pkgCount = db.prepare('SELECT COUNT(*) AS c FROM site_packages').get().c;
    if (pkgCount === 0) {
      const stmt = db.prepare('INSERT OR IGNORE INTO site_packages (slug, name, tagline, price_label, base_price, is_quote_only, included_pages, delay_label, highlights_json, description, active, ord) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)');
      for (const p of DEFAULT_PACKAGES) {
        stmt.run(p.slug, p.name, p.tagline, p.price_label, p.base_price, p.is_quote_only, p.included_pages, p.delay_label, JSON.stringify(p.highlights), p.description, p.ord);
      }
    }
    const optCount = db.prepare('SELECT COUNT(*) AS c FROM site_options').get().c;
    if (optCount === 0) {
      const stmt = db.prepare('INSERT OR IGNORE INTO site_options (opt_key, name, category, description, price, delay_days, compatible_types, external_note, active, ord) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)');
      for (const o of DEFAULT_OPTIONS) {
        stmt.run(o.opt_key, o.name, o.category, o.description, o.price, o.delay_days, JSON.stringify(o.compatible_types), o.external_note, o.ord);
      }
    }
    const tplCount = db.prepare('SELECT COUNT(*) AS c FROM site_templates').get().c;
    if (tplCount === 0) {
      const stmt = db.prepare('INSERT OR IGNORE INTO site_templates (slug, name, tagline, description, bg_hex, surface_hex, ink_hex, accent_hex, font_style, layout_style, button_style, active, ord) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)');
      for (const t of DEFAULT_TEMPLATES) {
        stmt.run(t.slug, t.name, t.tagline, t.description, t.bg_hex, t.surface_hex, t.ink_hex, t.accent_hex, t.font_style, t.layout_style, t.button_style, t.ord);
      }
    }
    const portCount = db.prepare('SELECT COUNT(*) AS c FROM portfolio_items').get().c;
    if (portCount === 0) {
      const stmt = db.prepare('INSERT OR IGNORE INTO portfolio_items (slug, title, sector, style_name, template_slug, site_type, summary, features_json, pages_json, demo_headline, demo_subheadline, demo_cta, demo_blocks_json, bg_hex, accent_hex, is_featured, active, ord) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)');
      for (const item of DEFAULT_PORTFOLIO) {
        stmt.run(item.slug, item.title, item.sector, item.style_name, item.template_slug, item.site_type, item.summary, JSON.stringify(item.features), JSON.stringify(item.pages), item.demo_headline, item.demo_subheadline, item.demo_cta, JSON.stringify(item.demo_blocks), item.bg_hex, item.accent_hex, item.is_featured, item.ord);
      }
    }
    for (const [k, v] of Object.entries(DEFAULT_SITE_CONTENT)) {
      db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').run('site_' + k, v);
    }
    db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').run('site_faq_json', JSON.stringify(DEFAULT_FAQ));
    db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('studio_seeded_v1', '1')").run();
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (_) {}
    throw err;
  }
}

seedDefaultsIfEmpty();

function getSiteContent() {
  const out = {};
  for (const [k, def] of Object.entries(DEFAULT_SITE_CONTENT)) {
    out[k] = getSetting('site_' + k, def);
  }
  out.faq = parseJson(getSetting('site_faq_json', ''), DEFAULT_FAQ);
  if (!Array.isArray(out.faq)) out.faq = DEFAULT_FAQ;
  out.accent = ACCENT_PRESETS.find(a => a.id === out.accent_preset) || ACCENT_PRESETS[0];
  return out;
}

function setSiteContent(key, value) {
  setSetting('site_' + key, value);
}

function getPackages(onlyActive = true) {
  const sql = onlyActive ? 'SELECT * FROM site_packages WHERE active = 1 ORDER BY ord ASC, id ASC' : 'SELECT * FROM site_packages ORDER BY ord ASC, id ASC';
  return db.prepare(sql).all().map(r => ({ ...r, highlights: parseJson(r.highlights_json, []) }));
}

function getOptions(onlyActive = true, category = null) {
  const clauses = [];
  const params = [];
  if (onlyActive) clauses.push('active = 1');
  if (category) { clauses.push('category = ?'); params.push(category); }
  const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
  return db.prepare(`SELECT * FROM site_options${where} ORDER BY ord ASC, id ASC`).all(...params).map(r => ({
    ...r,
    compatible_types: parseJson(r.compatible_types, ALL_TYPES)
  }));
}

function getCompatibleOptions(siteType, category = null, onlyActive = true) {
  const opts = getOptions(onlyActive, category);
  if (!siteType) return opts;
  return opts.filter(o => !o.compatible_types.length || o.compatible_types.includes(siteType));
}

function getTemplates(onlyActive = true) {
  const sql = onlyActive ? 'SELECT * FROM site_templates WHERE active = 1 ORDER BY ord ASC, id ASC' : 'SELECT * FROM site_templates ORDER BY ord ASC, id ASC';
  return db.prepare(sql).all();
}

function getPortfolio(onlyActive = true) {
  const sql = onlyActive ? 'SELECT * FROM portfolio_items WHERE active = 1 ORDER BY ord ASC, id ASC' : 'SELECT * FROM portfolio_items ORDER BY ord ASC, id ASC';
  return db.prepare(sql).all().map(r => ({
    ...r,
    features: parseJson(r.features_json, []),
    pages: parseJson(r.pages_json, []),
    demo_blocks: parseJson(r.demo_blocks_json, [])
  }));
}

function getProjectTypeMeta(typeId) {
  return PROJECT_TYPES.find(t => t.id === typeId || t.label === typeId) || PROJECT_TYPES[1];
}

const OPT_PRICING_MAP = {
  feat_boutique: 'option_boutique',
  feat_paiement: 'option_paiement',
  feat_reservation: 'option_reservation',
  feat_espace_client: 'option_espace_client',
  feat_multilingue: 'option_multilingue',
  feat_chat: 'option_chat',
  srv_redaction: 'redaction_page',
  srv_domaine: 'service_domaine_accompagnement',
  srv_hebergement: 'service_hebergement_installation',
  srv_maintenance: 'maint_pro',
  srv_logo: 'service_logo_simple',
  srv_seo: 'service_seo_base',
  srv_stats: 'service_stats'
};

function syncPricingToCatalog(pricing) {
  for (const [optKey, priceKey] of Object.entries(OPT_PRICING_MAP)) {
    if (pricing[priceKey] !== undefined && Number.isFinite(Number(pricing[priceKey]))) {
      db.prepare('UPDATE site_options SET price = ? WHERE opt_key = ?').run(Number(pricing[priceKey]), optKey);
    }
  }
  const pkgMap = {
    'site-vitrine': 'site_essentiel',
    'site-professionnel': 'site_pro',
    'site-ecommerce': 'site_ecommerce',
    'site-sur-mesure': 'site_premium'
  };
  for (const [slug, priceKey] of Object.entries(pkgMap)) {
    if (pricing[priceKey] !== undefined && Number.isFinite(Number(pricing[priceKey]))) {
      const val = Number(pricing[priceKey]);
      const pkg = db.prepare('SELECT is_quote_only FROM site_packages WHERE slug = ?').get(slug);
      if (pkg && !pkg.is_quote_only) {
        const formatted = Number.isInteger(val) ? String(val) : val.toFixed(2).replace('.', ',');
        db.prepare('UPDATE site_packages SET base_price = ?, price_label = ? WHERE slug = ?').run(val, `Dès ${formatted} €`, slug);
      }
    }
  }
}

function getEffectiveOptionPrice(opt, pricing) {
  const mappedKey = OPT_PRICING_MAP[opt.opt_key];
  if (mappedKey && pricing && pricing[mappedKey] !== undefined) {
    const n = Number(pricing[mappedKey]);
    if (Number.isFinite(n) && n >= 0) return Math.round(n * 100) / 100;
  }
  const n = Number(opt.price || 0);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0;
}

function estimateWebProject(project, pricingOverride = null) {
  const pricing = pricingOverride || getPricing();
  const meta = getProjectTypeMeta(project.site_type);
  const pages = Array.isArray(project.pages) ? project.pages : parseJson(project.pages, []);
  const features = Array.isArray(project.features) ? project.features : parseJson(project.features, []);
  const services = Array.isArray(project.services) ? project.services : parseJson(project.services_json, []);
  const allOptions = getOptions(false);

  // Vérifier si une formule administrable surcharge includedPages/base_price
  const pkgSlugMap = {
    'Site vitrine': 'site-vitrine',
    'Site professionnel': 'site-professionnel',
    'Site e-commerce': 'site-ecommerce',
    'Site sur mesure': 'site-sur-mesure'
  };
  const pkg = pkgSlugMap[meta.id] ? db.prepare('SELECT * FROM site_packages WHERE slug = ?').get(pkgSlugMap[meta.id]) : null;
  const includedPages = pkg ? Number(pkg.included_pages || meta.includedPages) : meta.includedPages;

  const baseRaw = Number(pricing[meta.pricingKey] ?? (pkg ? pkg.base_price : meta.defaultPrice));
  const basePrice = Number.isFinite(baseRaw) && baseRaw >= 0 ? Math.round(baseRaw * 100) / 100 : meta.defaultPrice;
  const items = [{
    label: `${meta.label}${project.site_type ? '' : ' (hypothèse par défaut)'} — ${includedPages} page(s) incluse(s)`,
    quantity: 1,
    unit: basePrice,
    total: basePrice
  }];

  const extraPages = Math.max(0, pages.length - includedPages);
  if (extraPages > 0) {
    const unitRaw = Number(pricing.page_supplementaire ?? 59);
    const unit = Number.isFinite(unitRaw) && unitRaw >= 0 ? Math.round(unitRaw * 100) / 100 : 59;
    items.push({
      label: `Pages supplémentaires au-delà des ${includedPages} incluse(s)`,
      quantity: extraPages,
      unit,
      total: Math.round(extraPages * unit * 100) / 100
    });
  }

  let extraDays = 0;
  for (const featName of features) {
    const opt = allOptions.find(o => o.category === 'feature' && o.name === featName);
    if (!opt) continue;
    extraDays += Number(opt.delay_days || 0);
    const price = getEffectiveOptionPrice(opt, pricing);
    if (price > 0) {
      items.push({
        label: `Option : ${opt.name}`,
        quantity: 1,
        unit: price,
        total: price
      });
    }
  }

  for (const srvName of services) {
    const opt = allOptions.find(o => o.category === 'service' && (o.name === srvName || o.opt_key === srvName));
    if (!opt) continue;
    extraDays += Number(opt.delay_days || 0);
    const price = getEffectiveOptionPrice(opt, pricing);
    if (price > 0) {
      items.push({
        label: `Service : ${opt.name}`,
        quantity: 1,
        unit: price,
        total: price
      });
    }
  }

  const total = Math.round(items.reduce((s, i) => s + i.total, 0) * 100) / 100;
  const minD = meta.minDays + Math.floor(extraDays * 0.6) + (extraPages > 3 ? 1 : 0);
  const maxD = meta.maxDays + extraDays + Math.ceil(extraPages * 0.5);
  const delayLabel = meta.quoteOnly
    ? `${minD} à ${maxD} jours ouvrés (indicatif sur étude)`
    : `${minD} à ${maxD} jours ouvrés`;

  return {
    version: 2,
    items,
    total,
    quoteOnly: !!meta.quoteOnly,
    includedPages,
    delayLabel
  };
}

// Génère une vraie mini-maquette HTML/CSS fidèle pour chaque style graphique
function renderStylePreview(template, opts = {}) {
  const t = template || DEFAULT_TEMPLATES[0];
  const bg = /^#[0-9a-f]{6}$/i.test(opts.bg_hex || '') ? opts.bg_hex : (t.bg_hex || '#09090b');
  const surface = /^#[0-9a-f]{6}$/i.test(opts.surface_hex || '') ? opts.surface_hex : (t.surface_hex || '#141418');
  const ink = /^#[0-9a-f]{6}$/i.test(opts.ink_hex || '') ? opts.ink_hex : (t.ink_hex || '#f8fafc');
  const accent = /^#[0-9a-f]{6}$/i.test(opts.accent_hex || '') ? opts.accent_hex : (t.accent_hex || '#e4e4e7');
  const isLight = bg.toLowerCase().startsWith('#f') || bg.toLowerCase().startsWith('#e');
  const btnText = isLight ? '#ffffff' : '#09090b';
  const radius = (opts.button_style || t.button_style || '').includes('Pilule')
    ? '999px'
    : (opts.button_style || t.button_style || '').includes('Rectangulaires') ? '4px' : '9px';
  const titleFont = (opts.font_style || t.font_style || '').includes('Éditoriale')
    ? "Georgia, 'Times New Roman', serif"
    : (opts.font_style || t.font_style || '').includes('Technique')
      ? "'Space Grotesk', ui-monospace, monospace"
      : "'Space Grotesk', system-ui, sans-serif";
  const headline = esc(opts.headline || t.name);
  const sub = esc(opts.subheadline || t.tagline);
  const cta = esc(opts.cta || 'Découvrir');
  return `<div class="style-mockup" style="--mk-bg:${esc(bg)};--mk-surface:${esc(surface)};--mk-ink:${esc(ink)};--mk-accent:${esc(accent)};--mk-btn-ink:${btnText};--mk-radius:${radius};--mk-font:${titleFont};">
    <div class="mk-bar"><span class="mk-dots"><i></i><i></i><i></i></span><span class="mk-url">${esc(t.slug || 'apercu')}.demo</span></div>
    <div class="mk-canvas">
      <div class="mk-nav"><strong>${headline}</strong><span>Accueil · Offres · Contact</span></div>
      <div class="mk-hero">
        <span class="mk-kicker">${esc(t.layout_style || 'Structure')}</span>
        <div class="mk-h">${sub}</div>
        <div class="mk-cta-row"><span class="mk-btn">${cta}</span><span class="mk-btn-ghost">En savoir plus</span></div>
      </div>
      <div class="mk-cards">
        <div class="mk-mini-card"><span>01</span><b>Présentation claire</b></div>
        <div class="mk-mini-card"><span>02</span><b>Contact direct</b></div>
      </div>
    </div>
  </div>`;
}

module.exports = {
  WORKFLOW_STAGES,
  PROJECT_TYPES,
  ACCENT_PRESETS,
  DESIGN_PALETTES,
  DESIGN_FONTS,
  DESIGN_LAYOUTS,
  DESIGN_BUTTONS,
  DEFAULT_FAQ,
  OPT_PRICING_MAP,
  parseJson,
  seedDefaultsIfEmpty,
  getSiteContent,
  setSiteContent,
  getPackages,
  getOptions,
  getCompatibleOptions,
  getTemplates,
  getPortfolio,
  getProjectTypeMeta,
  syncPricingToCatalog,
  getEffectiveOptionPrice,
  estimateWebProject,
  renderStylePreview
};
