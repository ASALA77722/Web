// Moteur commercial centralisé : étude de marché 2026 sourcée, catalogue unifié, rentabilité,
// scénarios, packs, promotions conformes DGCCRF Omnibus, abonnements, alertes, analytique & conformité France.
const { db, runWithBusyRetry, getPricing, getSetting, setSetting } = require('./db');

const VALIDATION_STATUSES = [
  'PRÊTE À PUBLIER',
  'À VALIDER',
  'À COMPLÉTER',
  'INDISPONIBLE',
  'DÉSACTIVÉE'
];

const TAX_REGIMES = {
  franchise: { id: 'franchise', label: 'Franchise en base de TVA (0 % — art. L. 223 CIBS / 293 B CGI)', vatRate: 0 },
  normal: { id: 'normal', label: 'TVA normale applicable (20 % — prix affichés HT + TTC)', vatRate: 20 }
};

const DEFAULT_STUDIO_SETTINGS = {
  studio_tax_regime: 'franchise',
  studio_vat_rate: '0',
  studio_hourly_cost: '30',
  studio_monthly_overhead: '120',
  legal_company_name: '',
  legal_form: 'Entrepreneur individuel (EI) — À compléter avant mise en ligne',
  legal_siren: '',
  legal_rcs_rne: '',
  legal_address: '',
  legal_host_name: '',
  legal_host_address: '',
  legal_host_phone: '',
  legal_mediator_name: '',
  legal_mediator_url: '',
  referral_enabled: '0',
  referral_budget_cap: '500',
  referral_min_order: '499'
};

const DEFAULT_CATEGORIES = [
  {
    slug: 'sites-vitrines',
    name: 'Sites vitrines & pages de présentation',
    description: 'Présenter une activité locale, un artisan, un restaurant ou une offre ciblée avec un budget maîtrisé et un code propre.',
    target_audience: 'Indépendants, artisans, commerces locaux, restaurants, associations',
    pricing_model: 'forfait',
    tax_mode: 'franchise',
    vat_rate: 0,
    validation_status: 'PRÊTE À PUBLIER',
    is_public: 1,
    differentiation_note: 'Propriété réelle du site (export HTML/code), zéro abonnement obligatoire imposé pour garder le site en ligne, prix annoncé avant démarrage.',
    acquisition_note: 'Pages sectorielles SEO locales (/solutions/:secteur), configurateur 7 étapes, portfolio démo transparent.'
  },
  {
    slug: 'sites-professionnels',
    name: 'Sites professionnels, portfolios & réservation',
    description: 'Architecture multi-pages conçue pour convaincre, qualifier les demandes de devis ou prendre des rendez-vous.',
    target_audience: 'Entreprises de services, cabinets, consultants, garages, photographes',
    pricing_model: 'forfait',
    tax_mode: 'franchise',
    vat_rate: 0,
    validation_status: 'PRÊTE À PUBLIER',
    is_public: 1,
    differentiation_note: 'Moins cher qu’une agence locale (3 000–8 000 €) tout en incluant espace client 8 étapes, devis en ligne et aperçu validé avant livraison.',
    acquisition_note: 'Comparateur transparent (/comparer), guides métiers, démonstrations interactives Desktop/Tablette/Mobile.'
  },
  {
    slug: 'sites-ecommerce',
    name: 'Boutiques en ligne & e-commerce',
    description: 'Catalogue structuré, panier, gestion des stocks et préparation de paiement via prestataire externe (Stripe).',
    target_audience: 'Boutiques indépendantes, créateurs, commerçants souhaitant vendre sans commission plateforme récurrente',
    pricing_model: 'forfait',
    tax_mode: 'franchise',
    vat_rate: 0,
    validation_status: 'À VALIDER',
    is_public: 1,
    differentiation_note: '0 % de commission plateforme sur vos ventes (contrairement aux 2 % tiers de Shopify Basic ou frais d’apps cumulés), paiement connecté uniquement sur votre propre compte.',
    acquisition_note: 'Comparaison coût total sur 36 mois vs Shopify / Wix eCommerce.'
  },
  {
    slug: 'sites-sur-mesure',
    name: 'Architecture & projets sur mesure',
    description: 'Développement spécifique sur cahier des charges, parcours métier ou plateforme dédiée.',
    target_audience: 'PME, projets hybrides ou besoins fonctionnels particuliers',
    pricing_model: 'sur_devis',
    tax_mode: 'franchise',
    vat_rate: 0,
    validation_status: 'PRÊTE À PUBLIER',
    is_public: 1,
    differentiation_note: 'Cadrage clair sur devis avant toute facturation, estimation indicative transparente dès 1 499 € selon charge réelle.',
    acquisition_note: 'Qualification via configurateur étape 1–7 et messagerie projet.'
  },
  {
    slug: 'maintenance-hebergement',
    name: 'Maintenance, suivi & accompagnement technique',
    description: 'Abonnements facultatifs de suivi technique, mises à jour, sauvegardes et petites évolutions avec quota horaire clair.',
    target_audience: 'Clients souhaitant déléguer la tranquillité technique sans forfait agence à 150–400 €/mois',
    pricing_model: 'mensuel_annuel',
    tax_mode: 'franchise',
    vat_rate: 0,
    validation_status: 'À VALIDER',
    is_public: 1,
    differentiation_note: 'Quotas d’heures transparents (pas de faux « illimité »), résiliation simple en ligne sans engagement opaque, remise annuelle réelle de 2 mois (-16,7 %).',
    acquisition_note: 'Proposée en continuité post-livraison dans l’espace client et à l’étape 6.'
  },
  {
    slug: 'abonnements-outils-credits',
    name: 'Outils de gestion, rédaction locale & crédits',
    description: 'Plans mensuels/annuels et packs de crédits pour les outils internes (devis, factures, générateur de texte local sans API payante).',
    target_audience: 'Entrepreneurs gérant devis, factures, réservations et textes marketing',
    pricing_model: 'pack_credits',
    tax_mode: 'franchise',
    vat_rate: 0,
    validation_status: 'INDISPONIBLE',
    is_public: 0,
    differentiation_note: 'Coût marginal quasi nul (traitement local sans API externe), quotas plafonnés protégeant la marge ; paiement en ligne non encore connecté (statut indisponible pour achat direct).',
    acquisition_note: '20 crédits offerts à l’inscription pour tester gratuitement.'
  },
  {
    slug: 'prestations-identite-seo',
    name: 'Identité visuelle, rédaction & visibilité SEO',
    description: 'Options et services complémentaires à la carte : logo typographique, rédaction structurée, SEO technique de base, stats respectueuses.',
    target_audience: 'Clients préparant le lancement complet de leur présence en ligne',
    pricing_model: 'a_la_carte',
    tax_mode: 'franchise',
    vat_rate: 0,
    validation_status: 'PRÊTE À PUBLIER',
    is_public: 1,
    differentiation_note: 'Tarifs unitaires transparents sélectionnables uniquement si nécessaires, plus économiques que des prestataires séparés via nos packs.',
    acquisition_note: 'Intégré au configurateur étape 6 et aux packs transparents.'
  }
];

// Données concurrentielles réelles relevées et datées (sources publiques Sept–Nov 2026)
const DEFAULT_BENCHMARKS = [
  // 1. Sites vitrines
  {
    category_slug: 'sites-vitrines',
    competitor_name: 'Wix France (Forfait Light)',
    competitor_type: 'direct_saas',
    official_url: 'https://fr.wix.com/pricing',
    service_name: 'Créateur de site DIY Light (annuel)',
    price_display: '16,80 € TTC / mois (201,60 €/an)',
    tax_basis: 'TTC',
    setup_fees: '0 € (tout à construire soi-même)',
    monthly_price: '201,60 €/an payés d’avance',
    annual_price: '201,60 € TTC / an (puis +14,95 à 24,95 €/an domaine an 2)',
    extra_fees: 'Apps payantes 3–20 €/mois, e-mail pro ~6 €/mois, temps passé par le client',
    included_features: 'Hébergement Wix, 2 Go stockage, domaine offert 1re année',
    limitations: 'Pas d’e-commerce, site non exportable hors serveurs Wix, conception à faire soi-même',
    cancellation_terms: 'Remboursement 14 j. puis renouvellement annuel',
    delivery_delay: 'Dépend du temps du client (1–4 semaines)',
    guarantees: 'Satisfait ou remboursé 14 jours',
    support_level: 'Support standard en ligne, pas de créateur dédié',
    strengths: 'Coût initial bas la 1re année si l’on fait tout soi-même',
    weaknesses: 'Dépendance propriétaire totale, coût cumulé ~635–950 € sur 3 ans, pas de sur-mesure humain',
    source_url: 'https://www.lafabriquedunet.fr/logiciels/tendances/prix-site-wix',
    checked_date: '2026-10-12',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-vitrines',
    competitor_name: 'Squarespace (Basic)',
    competitor_type: 'direct_saas',
    official_url: 'https://fr.squarespace.com/pricing',
    service_name: 'Forfait Basic (mensuel ou annuel)',
    price_display: '12 € / mois (annuel) ou 17 € / mois (mensuel)',
    tax_basis: 'Non précisé',
    setup_fees: '0 € (auto-réalisation)',
    monthly_price: '17 € / mois sans engagement annuel',
    annual_price: '144 € / an',
    extra_fees: 'Renouvellement domaine tarif plein an 2+, 2 % frais transaction e-commerce sur Basic',
    included_features: 'Modèles design, hébergement inclus, domaine 1 an si paiement annuel',
    limitations: 'Export limité à un XML basique sans mise en page, zéro accompagnement création',
    cancellation_terms: 'Résiliable avant renouvellement',
    delivery_delay: 'Auto-édition client',
    guarantees: 'Essai gratuit limité',
    support_level: 'Aide en ligne / email uniquement',
    strengths: 'Esthétique des modèles prêts à l’emploi',
    weaknesses: 'Aucune création clé en main, client bloqué dans l’écosystème pour le design',
    source_url: 'https://curieux-du-web.com/prix-site-vitrine-wix-prestataire-trois-ans/',
    checked_date: '2026-10-01',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-vitrines',
    competitor_name: 'Webador (Lite / Pro)',
    competitor_type: 'direct_saas',
    official_url: 'https://www.webador.fr/tarifs',
    service_name: 'Créateur simplifié TPE/PME',
    price_display: '6,60 € à 12 € TTC / mois (hors promo 1re année)',
    tax_basis: 'TTC',
    setup_fees: '0 € (DIY)',
    monthly_price: 'Paiement annuel courant (promo -50 % an 1 puis plein tarif)',
    annual_price: '79,20 € à 144 € TTC / an hors domaine an 2 (20 €/an)',
    extra_fees: 'Domaine 20 €/an dès l’an 2, boîte mail extra 15 €/an',
    included_features: 'Hébergement, éditeur glisser-déposer ; Pro retire la publicité Webador',
    limitations: 'Formule Lite conserve de la publicité ; design très contraint, pas de code arbitraire',
    cancellation_terms: 'Préavis d’un mois avant échéance',
    delivery_delay: 'Auto-édition client',
    guarantees: 'Version gratuite limitée avec pub',
    support_level: 'Support éditeur en ligne',
    strengths: 'Très abordable pour démarrer soi-même',
    weaknesses: 'Rendu générique, publicité sur Lite, préavis de résiliation d’un mois',
    source_url: 'https://compado.com/fr-fr/createurs-de-sites-web/webador/',
    checked_date: '2026-10-14',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-vitrines',
    competitor_name: 'Hostinger Website Builder (Premium)',
    competitor_type: 'direct_saas',
    official_url: 'https://www.hostinger.fr',
    service_name: 'Hébergement + éditeur IA sur engagement 48 mois',
    price_display: '1,99 € HT/mois (engagement 48 mois) puis 9,99 € HT/mois',
    tax_basis: 'HT',
    setup_fees: '95,52 € HT payés d’avance pour 48 mois',
    monthly_price: '9,99 € HT / mois au renouvellement',
    annual_price: '119,88 € HT / an au renouvellement',
    extra_fees: 'Renouvellement ×5 après promo, aucune réalisation humaine incluse',
    included_features: 'Hébergement mutualisé, 2 adresses email, éditeur basique',
    limitations: 'Engagement long 48 mois pour obtenir le prix d’appel, tout à concevoir soi-même',
    cancellation_terms: 'Remboursement 30 jours initiaux',
    delivery_delay: 'Auto-édition client',
    guarantees: '30 jours satisfait ou remboursé',
    support_level: 'Chat technique hébergement uniquement',
    strengths: 'Prix d’entrée très agressif sur 4 ans',
    weaknesses: 'Écart ×5 au renouvellement, zéro conseil stratégique ou rédaction',
    source_url: 'https://fr.headtopics.com/news/co-t-site-internet-analyse-des-prix-wix-webador-et-90242063',
    checked_date: '2026-11-27',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-vitrines',
    competitor_name: 'Freelance WordPress sur template (Marché FR)',
    competitor_type: 'freelance',
    official_url: 'https://codalune.fr/blog/prix-site-internet-2026',
    service_name: 'Site vitrine clé en main sur thème acheté',
    price_display: '400 € à 1 200 € (repère typique 900–1 450 € HT)',
    tax_basis: 'HT',
    setup_fees: 'Inclus dans forfait',
    monthly_price: 'Optionnel (50–150 € maintenance)',
    annual_price: 'Domaine + hébergement en sus (70–150 €/an)',
    extra_fees: 'Licences thème/plugins parfois facturées à l’année',
    included_features: '3 à 5 pages, formulaire, SEO basique',
    limitations: 'Personnalisation limitée par le thème WordPress, sécurité dépendante des plugins',
    cancellation_terms: 'Selon devis',
    delivery_delay: '1 à 3 semaines',
    guarantees: 'Recette avant mise en ligne selon devis',
    support_level: 'Variable selon freelance (pas toujours de portail suivi)',
    strengths: 'Exécution humaine à budget modéré',
    weaknesses: 'Opacité fréquente sur les coûts de maintenance et absence d’outil suivi structuré',
    source_url: 'https://codalune.fr/blog/prix-site-internet-2026',
    checked_date: '2026-09-25',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-vitrines',
    competitor_name: 'Agence web locale TPE/PME',
    competitor_type: 'agence',
    official_url: 'https://synergie-web.fr/prix-site-internet-vitrine/',
    service_name: 'Site vitrine sur mesure 3–8 pages',
    price_display: '1 500 € à 8 000 € HT (moyenne agence locale 3 000–8 000 €)',
    tax_basis: 'HT',
    setup_fees: 'Inclus dans forfait projet',
    monthly_price: 'Maintenance souvent facturée 80–250 € HT/mois',
    annual_price: 'Hébergement géré à part',
    extra_fees: 'Rédaction, RGPD (100–300 €), photos ou SEO facturés en plus',
    included_features: 'Direction artistique, développement, recette, formation',
    limitations: 'Ticket d’entrée élevé pour artisans et jeunes entreprises, délais 4 à 8 semaines',
    cancellation_terms: 'Acompte 30–50 % non remboursable après démarrage selon CGV',
    delivery_delay: '4 à 8 semaines',
    guarantees: 'Garantie de conformité au cahier des charges',
    support_level: 'Chef de projet dédié',
    strengths: 'Accompagnement complet et sur-mesure',
    weaknesses: 'Budget et délais souvent incompatibles avec les petites structures',
    source_url: 'https://synergie-web.fr/prix-site-internet-vitrine/',
    checked_date: '2026-08-27',
    reliability: 'haute'
  },

  // 2. Sites professionnels
  {
    category_slug: 'sites-professionnels',
    competitor_name: 'Wix Studio / Business (Annuel)',
    competitor_type: 'direct_saas',
    official_url: 'https://fr.wix.com/pricing',
    service_name: 'Wix Essentiel à Business / Studio Plus',
    price_display: '24 € à 40,80 € TTC / mois (288–489,60 €/an)',
    tax_basis: 'TTC',
    setup_fees: '0 € (ou prestation externe en sus)',
    monthly_price: '24–40,80 € TTC/mois facturés annuellement',
    annual_price: '288 € à 489,60 € TTC / an',
    extra_fees: 'Domaine dès an 2 + email pro + apps de réservation/formulaires avancés',
    included_features: '50 à 120 Go stockage, formulaires, réservations basiques',
    limitations: 'Verrouillage plateforme (non exportable), création par le client lui-même',
    cancellation_terms: 'Renouvellement annuel tacite',
    delivery_delay: 'Auto-édition ou recours à une agence Wix',
    guarantees: '14 jours remboursement',
    support_level: 'Support Wix',
    strengths: 'Nombreuses fonctionnalités intégrées',
    weaknesses: 'Coût récurrent élevé à 3 ans (1 200 €+ avec options) sans accompagnement humain',
    source_url: 'https://www.lafabriquedunet.fr/logiciels/tendances/prix-site-wix',
    checked_date: '2026-10-12',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-professionnels',
    competitor_name: 'Freelance confirmé (Baromètre Malt 2026)',
    competitor_type: 'freelance',
    official_url: 'https://www.tiz.fr/actualites/conseils/combien-coute-un-site-internet-2026/',
    service_name: 'Site professionnel sur mesure 5–10 pages',
    price_display: '2 000 € à 5 000 € HT (TJM 423–561 €/j)',
    tax_basis: 'HT',
    setup_fees: 'Inclus',
    monthly_price: 'Maintenance optionnelle 80–130 € HT/mois',
    annual_price: 'Hébergement/domaine à part (~100–250 €/an)',
    extra_fees: 'Surcoût fréquent si pages supplémentaires ou réservation ajoutée en cours de projet',
    included_features: 'Design sur mesure, 5–10 pages, SEO technique, responsive, RGPD',
    limitations: 'Devis long à obtenir, pas toujours de configurateur de prix instantané',
    cancellation_terms: 'Selon devis signé',
    delivery_delay: '2 à 5 semaines',
    guarantees: 'Corrections post-recette (souvent 15–30 jours)',
    support_level: 'Contact direct freelance',
    strengths: 'Très bonne qualité technique sur mesure',
    weaknesses: 'Tarifs élevés (2 000 €+) et peu de visibilité tarifaire avant appel',
    source_url: 'https://synergie-web.fr/prix-site-internet-vitrine/',
    checked_date: '2026-08-27',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-professionnels',
    competitor_name: 'Plateforme Codeur.com (Profils généralistes)',
    competitor_type: 'freelance',
    official_url: 'https://creation-site-pro.fr/blog/tarifs-webmaster-freelance-france-2026-tjm-tarif-horaire-maintenance',
    service_name: 'Mise en relation freelances (TJM moyen 130 €/j)',
    price_display: 'Sur devis (TJM moyen 70–175 €/j)',
    tax_basis: 'HT',
    setup_fees: 'Variable selon prestataire',
    monthly_price: 'Variable',
    annual_price: 'Variable',
    extra_fees: 'Risque fort d’allers-retours ou reprise qualité si prestataire low-cost',
    included_features: 'Variable selon devis sélectionné',
    limitations: 'Qualité très hétérogène, pas de méthodologie unifiée ni de garanties homogènes',
    cancellation_terms: 'Conditions propres à chaque freelance',
    delivery_delay: '1 à 4 semaines',
    guarantees: 'Aucune garantie homogène de qualité',
    support_level: 'Dépend du freelance choisi',
    strengths: 'Devis rapides à bas coût apparent',
    weaknesses: 'Forte dispersion de qualité, coûts cachés de reprise/maintenance fréquents',
    source_url: 'https://creation-site-pro.fr/blog/tarifs-webmaster-freelance-france-2026-tjm-tarif-horaire-maintenance',
    checked_date: '2026-11-01',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-professionnels',
    competitor_name: 'Agence web locale / régionale',
    competitor_type: 'agence',
    official_url: 'https://creagenzia.fr/tarif-creation-site-internet-2026/',
    service_name: 'Site professionnel enrichi 5–15 pages',
    price_display: '3 000 € à 6 000 € HT',
    tax_basis: 'HT',
    setup_fees: 'Inclus',
    monthly_price: 'Contrat maintenance 140–220 € HT/mois',
    annual_price: 'Hébergement infogéré en sus',
    extra_fees: 'Rédaction, shootings, réservations avancées souvent facturés séparément',
    included_features: 'Stratégie, maquettes Figma, intégration, formation back-office',
    limitations: 'Coût important et délais 4–8 semaines',
    cancellation_terms: 'Selon contrat agence',
    delivery_delay: '4 à 8 semaines',
    guarantees: 'Garantie contractuelle de livraison',
    support_level: 'Équipe pluridisciplinaire',
    strengths: 'Prestation haut de gamme clé en main',
    weaknesses: 'Tarif 3× à 6× supérieur au besoin d’une TPE/indépendant',
    source_url: 'https://creagenzia.fr/tarif-creation-site-internet-2026/',
    checked_date: '2026-09-20',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-professionnels',
    competitor_name: 'Squarespace (Essentiel / Plus)',
    competitor_type: 'direct_saas',
    official_url: 'https://lejournaldelatech.fr/saas-logiciels/meilleurs-saas-ecommerce-2026',
    service_name: 'Squarespace Essentiel / Plus',
    price_display: '18 € à 32 € / mois en annuel',
    tax_basis: 'Non précisé',
    setup_fees: '0 € (DIY)',
    monthly_price: '24–40 €/mois en paiement mensuel indicatif',
    annual_price: '216 € à 384 € / an',
    extra_fees: 'Domaine an 2+, modules réservation Acuity en option payante',
    included_features: 'Hébergement, modèles visuels soignés',
    limitations: 'Outil DIY sans développeur ni suivi personnalisé',
    cancellation_terms: 'Résiliable avant renouvellement',
    delivery_delay: 'Auto-édition',
    guarantees: 'Essai gratuit court',
    support_level: 'Support client Squarespace standard',
    strengths: 'Bons templates visuels',
    weaknesses: 'Peu évolutif sur des besoins métier précis, client reste seul face à l’outil',
    source_url: 'https://lejournaldelatech.fr/saas-logiciels/meilleurs-saas-ecommerce-2026',
    checked_date: '2026-10-26',
    reliability: 'haute'
  },

  // 3. E-commerce
  {
    category_slug: 'sites-ecommerce',
    competitor_name: 'Shopify France (Basic)',
    competitor_type: 'direct_saas',
    official_url: 'https://www.shopify.com/fr/tarifs',
    service_name: 'Shopify Basic (mensuel vs annuel)',
    price_display: '27 € / mois (annuel) ou 36 € / mois (mensuel)',
    tax_basis: 'Non précisé',
    setup_fees: '0 € (thème payant optionnel 150–380 € + configuration)',
    monthly_price: '36 € / mois',
    annual_price: '324 € / an (économie 108 €/an vs mensuel)',
    extra_fees: '1,5 % + 0,25 € Shopify Payments OU +2 % frais de tiers + apps mensuelles (20–100 €/mois)',
    included_features: 'Boutique illimitée, panier abandonné, hébergement Shopify',
    limitations: 'Frais supplémentaires 2 % si autre passerelle, apps vite coûteuses, dépendance SaaS',
    cancellation_terms: 'Changement mensuel/annuel contraignant (contact support pour passer à mensuel)',
    delivery_delay: 'Auto-installation ou prestataire externe en sus',
    guarantees: 'Essai 3 jours puis 1 €/mois pendant 3 mois (promo relevée 05/10/2026)',
    support_level: 'Support plateforme uniquement (pas de création sur mesure)',
    strengths: 'Écosystème e-commerce éprouvé',
    weaknesses: 'Coût cumulé sur 3 ans élevé (4 500–6 500 € avec apps/prestation), commissions si tiers',
    source_url: 'https://getkanal.com/fr/blog/prix-shopify',
    checked_date: '2026-09-29',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-ecommerce',
    competitor_name: 'Shopify France (Grow)',
    competitor_type: 'direct_saas',
    official_url: 'https://www.shopify.com/fr/tarifs',
    service_name: 'Shopify Grow pour petites équipes',
    price_display: '79 € / mois (annuel) ou 105 € / mois (mensuel)',
    tax_basis: 'Non précisé',
    setup_fees: 'Configuration client ou prestataire en sus',
    monthly_price: '105 € / mois',
    annual_price: '948 € / an',
    extra_fees: '1,3 % + 0,25 € carte ou +1 % passerelle tierce + apps',
    included_features: 'Comptes collaborateurs, rapports avancés',
    limitations: 'Abonnement fixe lourd (> 948 €/an) avant même de vendre',
    cancellation_terms: 'Cycle mensuel ou annuel payé d’avance',
    delivery_delay: 'Auto-édition',
    guarantees: 'Essai court',
    support_level: 'Support Shopify',
    strengths: 'Fonctionnalités multi-collaborateurs avancées',
    weaknesses: 'Charges fixes importantes dès le lancement',
    source_url: 'https://infosdivers.com/wix-vs-shopify-2025/',
    checked_date: '2026-10-05',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-ecommerce',
    competitor_name: 'Wix eCommerce (Essentiel / Business)',
    competitor_type: 'direct_saas',
    official_url: 'https://fr.wix.com/pricing',
    service_name: 'Boutique Wix Essentiel / Business',
    price_display: '30 € à 40,80 € TTC / mois (360–489,60 €/an)',
    tax_basis: 'TTC',
    setup_fees: '0 € (auto-réalisation)',
    monthly_price: 'Facturation annuelle d’avance',
    annual_price: '360 € à 489,60 € TTC / an',
    extra_fees: 'Wix Payments 1,9 % + 0,30 €, domaine dès an 2 (15–25 €/an)',
    included_features: 'Produits illimités, panier, domaine offert 1re année',
    limitations: 'Site non portable hors Wix, design à réaliser soi-même',
    cancellation_terms: '14 jours remboursement',
    delivery_delay: 'Auto-édition',
    guarantees: '14 jours satisfait ou remboursé',
    support_level: 'Support standard Wix',
    strengths: 'Tout-en-un rapide à prendre en main',
    weaknesses: 'Taux carte plus élevé (1,9 % + 0,30 € vs Stripe 1,5 % + 0,25 €) et enfermement propriétaire',
    source_url: 'https://infosdivers.com/wix-vs-shopify-2025/',
    checked_date: '2026-10-05',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-ecommerce',
    competitor_name: 'Freelance WooCommerce / PrestaShop (< 100 produits)',
    competitor_type: 'freelance',
    official_url: 'https://creagenzia.fr/tarif-creation-site-internet-2026/',
    service_name: 'Boutique sur mesure freelance (< 100 références)',
    price_display: '2 500 € à 8 000 € HT',
    tax_basis: 'HT',
    setup_fees: 'Inclus',
    monthly_price: 'Maintenance quasi indispensable (80–200 €/mois)',
    annual_price: 'Hébergement Performance (~120–240 € HT/an)',
    extra_fees: 'Modules payants WooCommerce/PrestaShop souvent facturés 60–250 €/an chacun',
    included_features: 'Catalogue, fiches produits, paiement, transporteurs, mentions e-commerce',
    limitations: 'Budget de départ minimum ~2 500 € HT et mises à jour CMS délicates',
    cancellation_terms: 'Selon devis',
    delivery_delay: '3 à 6 semaines',
    guarantees: 'Recette avant mise en ligne',
    support_level: 'Selon forfait maintenance',
    strengths: 'Propriété complète et sur-mesure',
    weaknesses: 'Ticket initial élevé pour démarrer une petite boutique test',
    source_url: 'https://creagenzia.fr/tarif-creation-site-internet-2026/',
    checked_date: '2026-09-20',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-ecommerce',
    competitor_name: 'Agence e-commerce France',
    competitor_type: 'agence',
    official_url: 'https://codalune.fr/blog/prix-site-internet-2026',
    service_name: 'Boutique e-commerce agence TPE/PME',
    price_display: '6 000 € à 15 000 €+ HT (jusqu’à 30 000 €+)',
    tax_basis: 'HT',
    setup_fees: 'Inclus',
    monthly_price: 'TMA mensuelle 150–400 € HT/mois',
    annual_price: 'Infogérance en sus',
    extra_fees: 'ERP/CRM, shooting produits, SEO et publicité en sus',
    included_features: 'UX dédiée, intégration catalogue, tunnel optimisé, recettes, formation',
    limitations: 'Hors de portée financière de la majorité des créateurs d’entreprise',
    cancellation_terms: 'Selon contrat',
    delivery_delay: '6 à 12 semaines',
    guarantees: 'Contrat agence complet',
    support_level: 'Équipe dédiée',
    strengths: 'Niveau de personnalisation maximal',
    weaknesses: 'Coût disproportionné pour catalogues simples de démarrage',
    source_url: 'https://codalune.fr/blog/prix-site-internet-2026',
    checked_date: '2026-09-25',
    reliability: 'haute'
  },

  // 4. Projets sur mesure
  {
    category_slug: 'sites-sur-mesure',
    competitor_name: 'Développeur Fullstack / Back-end (Malt 2026)',
    competitor_type: 'freelance',
    official_url: 'https://www.tiz.fr/actualites/conseils/combien-coute-un-site-internet-2026/',
    service_name: 'Développement Node.js / PHP / React sur mesure',
    price_display: 'Sur devis (TJM moyen 503–577 €/jour sur 8–15 ans exp.)',
    tax_basis: 'HT',
    setup_fees: 'Inclus au TJM',
    monthly_price: 'Sur devis',
    annual_price: 'Sur devis',
    extra_fees: 'UX designer (506 €/j) et chef de projet (664 €/j) souvent facturés en plus',
    included_features: 'Développement applicatif dédié',
    limitations: 'Absence d’interface packagée pour cadrer rapidement le besoin',
    cancellation_terms: 'Contrat prestation',
    delivery_delay: '3 à 10 semaines',
    guarantees: 'Garantie contractuelle selon devis',
    support_level: 'Direct développeur',
    strengths: 'Maîtrise technique approfondie',
    weaknesses: 'Coût journalier élevé si besoin de designer + dev séparés',
    source_url: 'https://www.tiz.fr/actualites/conseils/combien-coute-un-site-internet-2026/',
    checked_date: '2026-08-20',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-sur-mesure',
    competitor_name: 'UX Designer / Webdesigner indépendant (Malt 2026)',
    competitor_type: 'freelance',
    official_url: 'https://www.tiz.fr/actualites/conseils/combien-coute-un-site-internet-2026/',
    service_name: 'Maquettage UX/UI sur mesure (hors intégration)',
    price_display: 'Sur devis (TJM 423–506 €/jour)',
    tax_basis: 'HT',
    setup_fees: 'Inclus',
    monthly_price: '—',
    annual_price: '—',
    extra_fees: 'Développement à payer à un second prestataire',
    included_features: 'Maquettes UI/UX et parcours utilisateurs',
    limitations: 'Ne livre pas de site fonctionnel seul',
    cancellation_terms: 'Selon devis',
    delivery_delay: '1 à 3 semaines',
    guarantees: 'Selon devis',
    support_level: 'Direct designer',
    strengths: 'Design sur mesure poussé',
    weaknesses: 'Double facturation design + développement',
    source_url: 'https://www.tiz.fr/actualites/conseils/combien-coute-un-site-internet-2026/',
    checked_date: '2026-08-20',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-sur-mesure',
    competitor_name: 'Agence web spécialisée / sur mesure',
    competitor_type: 'agence',
    official_url: 'https://creagenzia.fr/tarif-creation-site-internet-2026/',
    service_name: 'Projet web sur mesure clé en main',
    price_display: 'À partir de 15 000 € HT (8 000–15 000 €+)',
    tax_basis: 'HT',
    setup_fees: 'Inclus',
    monthly_price: 'TMA 250–400 €+ HT/mois',
    annual_price: 'Serveur/cloud dédié en sus',
    extra_fees: 'Ateliers UX, tests charge, sécurité avancée en options',
    included_features: 'Équipe complète, cahier des charges, architecture, recette',
    limitations: 'Budget minimal très élevé',
    cancellation_terms: 'Contrat d’entreprise',
    delivery_delay: '6 à 12 semaines',
    guarantees: 'Contractuelles étendues',
    support_level: 'Équipe complète + SLA',
    strengths: 'Capacité sur très grands projets',
    weaknesses: 'Inadapté aux budgets TPE/PME de 1 500 à 5 000 €',
    source_url: 'https://creagenzia.fr/tarif-creation-site-internet-2026/',
    checked_date: '2026-09-20',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-sur-mesure',
    competitor_name: 'Agence digitale locale (TPE/PME)',
    competitor_type: 'agence',
    official_url: 'https://synergie-web.fr/prix-site-internet-vitrine/',
    service_name: 'Architecture spécifique PME',
    price_display: 'Sur devis (souvent 5 000–12 000 € HT)',
    tax_basis: 'HT',
    setup_fees: 'Inclus',
    monthly_price: '140–220 € HT/mois',
    annual_price: 'Variable',
    extra_fees: 'Intégrations API et modules tiers en sus',
    included_features: 'Design, développement, tests, formation',
    limitations: 'Devis longs à cadrer',
    cancellation_terms: 'Selon devis',
    delivery_delay: '4 à 10 semaines',
    guarantees: 'Recette contractuelle',
    support_level: 'Interlocuteur local',
    strengths: 'Proximité',
    weaknesses: 'Peu de transparence tarifaire initiale',
    source_url: 'https://synergie-web.fr/prix-site-internet-vitrine/',
    checked_date: '2026-08-27',
    reliability: 'haute'
  },
  {
    category_slug: 'sites-sur-mesure',
    competitor_name: 'Wix Entreprise',
    competitor_type: 'direct_saas',
    official_url: 'https://infosdivers.com/wix-vs-shopify-2025/',
    service_name: 'Wix Business Plus / Entreprise',
    price_display: '178,80 € TTC / mois (Business Plus) ou Sur devis (Entreprise)',
    tax_basis: 'TTC',
    setup_fees: 'Sur démonstration',
    monthly_price: '178,80 € TTC/mois (annuel)',
    annual_price: '2 145,60 € TTC / an',
    extra_fees: 'Développements spécifiques Velo en sus',
    included_features: 'Stockage élevé, multi-équipes, support prioritaire',
    limitations: 'Code captif sur infrastructure Wix',
    cancellation_terms: 'Contrat annuel ou entreprise',
    delivery_delay: 'Variable',
    guarantees: 'SLA entreprise sur devis',
    support_level: 'Dédié sur devis',
    strengths: 'Scalabilité SaaS sans serveur à gérer',
    weaknesses: 'Coût annuel récurrent lourd et absence de propriété libre du code',
    source_url: 'https://www.lafabriquedunet.fr/logiciels/tendances/prix-site-wix',
    checked_date: '2026-10-12',
    reliability: 'haute'
  },

  // 5. Maintenance & hébergement
  {
    category_slug: 'maintenance-hebergement',
    competitor_name: 'OVHcloud (Perso / Pro — Hébergement seul)',
    competitor_type: 'hebergeur',
    official_url: 'https://www.ovhcloud.com/fr/web-hosting/',
    service_name: 'Hébergement mutualisé sans maintenance humaine',
    price_display: '5,99 € HT/mois (Perso) à 9,99 € HT/mois (Pro) au renouvellement',
    tax_basis: 'HT',
    setup_fees: 'Prix d’appel 1re année (23,88–35,88 € HT) puis ×2 à ×5 au renouvellement',
    monthly_price: '5,99–9,99 € HT / mois renouvellement 12 mois',
    annual_price: '71,88 € à 119,88 € HT / an (+ domaine .fr ~7,79 € HT/an)',
    extra_fees: 'Aucune maintenance applicative ni intervention humaine incluse',
    included_features: 'Espace serveur, SSL Let’s Encrypt, emails inclus selon gamme',
    limitations: 'Vous gérez seul pannes, sauvegardes applicatives, mises à jour et sécurité',
    cancellation_terms: 'Résiliation depuis espace client avant échéance',
    delivery_delay: 'Activation rapide (< 24 h)',
    guarantees: 'Disponibilité infrastructure hébergeur',
    support_level: 'Support hébergeur uniquement (pas de webmaster)',
    strengths: 'Infrastructure française économique',
    weaknesses: 'Zéro accompagnement sur le code, les contenus ou la sécurité applicative',
    source_url: 'https://osmova.com/prix-hebergement-site-professionnel/',
    checked_date: '2026-09-26',
    reliability: 'haute'
  },
  {
    category_slug: 'maintenance-hebergement',
    competitor_name: 'Maintenance Freelance TPE/WordPress',
    competitor_type: 'freelance',
    official_url: 'https://creation-site-pro.fr/blog/tarifs-webmaster-freelance-france-2026-tjm-tarif-horaire-maintenance',
    service_name: 'Forfait maintenance mensuel standard',
    price_display: '80 € à 130 € HT / mois (repère 50–150 €)',
    tax_basis: 'HT',
    setup_fees: 'Audit reprise parfois facturé 300–600 € HT',
    monthly_price: '80 € à 130 € HT / mois',
    annual_price: '960 € à 1 560 € HT / an',
    extra_fees: 'Heures hors forfait 40–90 € HT/h',
    included_features: 'Mises à jour mensuelles, sauvegardes, petites vérifications',
    limitations: 'Qualité inégale des tests de restauration et délais parfois flous',
    cancellation_terms: 'Selon contrat (souvent préavis 1 mois)',
    delivery_delay: 'Sous 24–72 h selon SLA',
    guarantees: 'Variable selon contrat',
    support_level: 'Direct webmaster',
    strengths: 'Interlocuteur unique',
    weaknesses: 'Souvent 2× à 3× plus cher qu’un forfait essentiel ciblé à 19–39 €/mois',
    source_url: 'https://creation-site-pro.fr/blog/tarifs-webmaster-freelance-france-2026-tjm-tarif-horaire-maintenance',
    checked_date: '2026-11-01',
    reliability: 'haute'
  },
  {
    category_slug: 'maintenance-hebergement',
    competitor_name: 'Agence web (Maintenance Essentielle)',
    competitor_type: 'agence',
    official_url: 'https://www.pulsar-agency.com/actus-blog/budget-2027-de-votre-site-web-ce-qui-augmente-ce-qui-se-negocie',
    service_name: 'Contrat maintenance agence niveau 1',
    price_display: '80 € à 120 € HT / mois',
    tax_basis: 'HT',
    setup_fees: 'Audit d’entrée 300–600 € HT fréquent si site externe',
    monthly_price: '80 € à 120 € HT / mois',
    annual_price: '960 € à 1 440 € HT / an',
    extra_fees: 'Heures hors forfait 60–95 € HT/h',
    included_features: 'Mises à jour sécurité, supervision basique',
    limitations: 'Peu ou pas d’évolutions fonctionnelles incluses à ce palier',
    cancellation_terms: 'Engagement souvent annuel',
    delivery_delay: 'Sous 48 h ouvrées',
    guarantees: 'Délais de prise en charge contractuels',
    support_level: 'Ticket support agence',
    strengths: 'Processus structuré',
    weaknesses: 'Ticket mensuel élevé pour un simple site vitrine',
    source_url: 'https://www.pulsar-agency.com/actus-blog/budget-2027-de-votre-site-web-ce-qui-augmente-ce-qui-se-negocie',
    checked_date: '2026-11-23',
    reliability: 'haute'
  },
  {
    category_slug: 'maintenance-hebergement',
    competitor_name: 'Agence web (Maintenance Intermédiaire / Avancée)',
    competitor_type: 'agence',
    official_url: 'https://www.pulsar-agency.com/actus-blog/budget-2027-de-votre-site-web-ce-qui-augmente-ce-qui-se-negocie',
    service_name: 'Contrat TMA intermédiaire à infogérance',
    price_display: '150 € à 400 € HT / mois',
    tax_basis: 'HT',
    setup_fees: 'Sur devis',
    monthly_price: '150 € à 400 € HT / mois',
    annual_price: '1 800 € à 4 800 € HT / an',
    extra_fees: 'Migrations et grosses évolutions facturées au TJM',
    included_features: 'Supervision 24/7, préproduction, banque d’heures évolutions',
    limitations: 'Dimensionné pour sites à fort trafic ou e-commerce critique',
    cancellation_terms: 'Engagement 12 mois courant',
    delivery_delay: 'Sous 4–24 h',
    guarantees: 'SLA strict',
    support_level: 'Équipe technique dédiée',
    strengths: 'Haute réactivité',
    weaknesses: 'Budget excessif pour une TPE/PME standard',
    source_url: 'https://www.pulsar-agency.com/actus-blog/budget-2027-de-votre-site-web-ce-qui-augmente-ce-qui-se-negocie',
    checked_date: '2026-11-23',
    reliability: 'haute'
  },
  {
    category_slug: 'maintenance-hebergement',
    competitor_name: 'Hébergement géré + Infogérance spécialisée',
    competitor_type: 'hebergeur',
    official_url: 'https://www.pulsar-agency.com/actus-blog/budget-2027-de-votre-site-web-ce-qui-augmente-ce-qui-se-negocie',
    service_name: 'Serveur infogéré VPS / agence',
    price_display: '25 € à 75 € HT / mois (hébergement seul géré)',
    tax_basis: 'HT',
    setup_fees: 'Variable',
    monthly_price: '25 € à 75 € HT / mois',
    annual_price: '300 € à 900 € HT / an',
    extra_fees: 'Modifications de contenu ou design facturées en plus (60–95 €/h)',
    included_features: 'Gestion serveur, sauvegardes, sécurité système',
    limitations: 'Ne couvre pas les ajustements visuels ou textes du client',
    cancellation_terms: 'Mensuel ou annuel',
    delivery_delay: 'Imméd./24 h',
    guarantees: 'Disponibilité serveur',
    support_level: 'Adminsys',
    strengths: 'Tranquillité serveur',
    weaknesses: 'Aucune heure d’évolution de contenu incluse',
    source_url: 'https://www.pulsar-agency.com/actus-blog/budget-2027-de-votre-site-web-ce-qui-augmente-ce-qui-se-negocie',
    checked_date: '2026-11-23',
    reliability: 'haute'
  },

  // 6. Outils de gestion & crédits
  {
    category_slug: 'abonnements-outils-credits',
    competitor_name: 'Henrri (Facturation gratuite)',
    competitor_type: 'outil_gestion',
    official_url: 'https://www.kelyseo.com/blog/meilleur-logiciel-facturation-graphiste-2026',
    service_name: 'Logiciel devis & facturation TPE',
    price_display: '0 € base (options payantes avancées)',
    tax_basis: 'HT',
    setup_fees: '0 €',
    monthly_price: '0 € base',
    annual_price: '0 € base',
    extra_fees: 'Modules avancés/relances en options payantes',
    included_features: 'Devis, factures conformes sans limite de volume',
    limitations: 'Ne crée pas votre site web ni vos pages clients',
    cancellation_terms: 'Libre',
    delivery_delay: 'Immédiat',
    guarantees: 'Conformité facturation de base',
    support_level: 'Base gratuite limitée',
    strengths: 'Gratuité de l’outil de facturation',
    weaknesses: 'Aucun configurateur de site ni portail projet inclus',
    source_url: 'https://www.kelyseo.com/blog/meilleur-logiciel-facturation-graphiste-2026',
    checked_date: '2026-08-21',
    reliability: 'haute'
  },
  {
    category_slug: 'abonnements-outils-credits',
    competitor_name: 'Abby (Offre Payante Micro)',
    competitor_type: 'outil_gestion',
    official_url: 'https://www.kelyseo.com/blog/meilleur-logiciel-facturation-graphiste-2026',
    service_name: 'Gestion micro-entrepreneur',
    price_display: 'Gratuit limité puis ~10 à 15 € / mois',
    tax_basis: 'HT',
    setup_fees: '0 €',
    monthly_price: '10–15 € / mois',
    annual_price: 'Variable',
    extra_fees: 'Facturation multi-taux réservée aux plans payants',
    included_features: 'Devis, factures, suivi seuils micro-entreprise',
    limitations: 'Uniquement orienté gestion administrative micro-entreprise',
    cancellation_terms: 'Mensuel/annuel',
    delivery_delay: 'Immédiat',
    guarantees: 'Standard SaaS',
    support_level: 'Support en ligne',
    strengths: 'Ergonomie micro-entreprise',
    weaknesses: 'Pas de création de site ni d’outils rédactionnels web intégrés',
    source_url: 'https://www.kelyseo.com/blog/meilleur-logiciel-facturation-graphiste-2026',
    checked_date: '2026-08-21',
    reliability: 'haute'
  },
  {
    category_slug: 'abonnements-outils-credits',
    competitor_name: 'Freebe',
    competitor_type: 'outil_gestion',
    official_url: 'https://www.kelyseo.com/blog/meilleur-logiciel-facturation-graphiste-2026',
    service_name: 'Gestion freelances en micro',
    price_display: 'Environ 9 à 12 € / mois',
    tax_basis: 'HT',
    setup_fees: '0 €',
    monthly_price: '9–12 € / mois',
    annual_price: 'Variable',
    extra_fees: 'Aucune',
    included_features: 'Facturation, suivi CA, déclaration URSSAF',
    limitations: 'Multi-taux TVA partiel, uniquement gestion administrative',
    cancellation_terms: 'Sans engagement',
    delivery_delay: 'Immédiat',
    guarantees: 'Essai gratuit',
    support_level: 'Chat',
    strengths: 'Simplicité micro-BNC',
    weaknesses: 'Aucune brique présence web ou CRM chantier',
    source_url: 'https://www.kelyseo.com/blog/meilleur-logiciel-facturation-graphiste-2026',
    checked_date: '2026-08-21',
    reliability: 'haute'
  },
  {
    category_slug: 'abonnements-outils-credits',
    competitor_name: 'Kelyseo',
    competitor_type: 'outil_gestion',
    official_url: 'https://www.kelyseo.com/blog/meilleur-logiciel-facturation-graphiste-2026',
    service_name: 'Devis, acomptes et multi-TVA TPE',
    price_display: '19 € / mois (essai 14 j.)',
    tax_basis: 'HT',
    setup_fees: '0 €',
    monthly_price: '19 € / mois',
    annual_price: 'Variable',
    extra_fees: '—',
    included_features: 'Devis, acomptes multiples, multi-taux TVA',
    limitations: 'Logiciel de facturation seul',
    cancellation_terms: 'Mensuel',
    delivery_delay: 'Immédiat',
    guarantees: '14 jours d’essai sans carte',
    support_level: 'Support client FR',
    strengths: 'Gestion fine des acomptes et taux de TVA',
    weaknesses: 'Pas de suivi site web ou portail de conception client',
    source_url: 'https://www.kelyseo.com/blog/meilleur-logiciel-facturation-graphiste-2026',
    checked_date: '2026-08-21',
    reliability: 'haute'
  },
  {
    category_slug: 'abonnements-outils-credits',
    competitor_name: 'Indy (Plans payants)',
    competitor_type: 'outil_gestion',
    official_url: 'https://www.kelyseo.com/blog/meilleur-logiciel-facturation-graphiste-2026',
    service_name: 'Comptabilité BNC + facturation',
    price_display: 'Gratuit base puis ~20 à 30 € / mois',
    tax_basis: 'HT',
    setup_fees: '0 €',
    monthly_price: '20–30 € / mois',
    annual_price: 'Variable',
    extra_fees: 'Options comptables avancées sur forfait supérieur',
    included_features: 'Facturation + liasse fiscale BNC',
    limitations: 'Outil comptable, pas de studio web',
    cancellation_terms: 'Selon formule',
    delivery_delay: 'Immédiat',
    guarantees: 'Standard SaaS',
    support_level: 'Support comptable en ligne',
    strengths: 'Automatisation comptable BNC',
    weaknesses: 'Plus coûteux que Starter/Pro si seul le suivi devis/textes est utile',
    source_url: 'https://www.kelyseo.com/blog/meilleur-logiciel-facturation-graphiste-2026',
    checked_date: '2026-08-21',
    reliability: 'haute'
  },

  // 7. Identité visuelle & SEO
  {
    category_slug: 'prestations-identite-seo',
    competitor_name: 'Graphiste freelance débutant / junior (Logo)',
    competitor_type: 'freelance',
    official_url: 'https://www.vert-mer.fr/tarif-graphiste-freelance/',
    service_name: 'Logo seul (sans charte étendue)',
    price_display: '150 € à 500 € (junior 500–1 200 € avec déclinaisons)',
    tax_basis: 'HT',
    setup_fees: 'Inclus',
    monthly_price: '—',
    annual_price: '—',
    extra_fees: 'Cession étendue des droits souvent +30 % à +100 %',
    included_features: '2 à 3 concepts, fichiers web/PNG/SVG de base',
    limitations: 'Cession de droits souvent restreinte si non précisée',
    cancellation_terms: 'Selon devis',
    delivery_delay: '5 à 15 jours',
    guarantees: '2–3 allers-retours inclus',
    support_level: 'Direct graphiste',
    strengths: 'Création originale dédiée',
    weaknesses: 'Prix minimal déjà à 150–400 € seul, hors site web',
    source_url: 'https://www.vert-mer.fr/tarif-graphiste-freelance/',
    checked_date: '2026-05-21',
    reliability: 'haute'
  },
  {
    category_slug: 'prestations-identite-seo',
    competitor_name: 'Graphiste confirmé (Logo + mini-charte)',
    competitor_type: 'freelance',
    official_url: 'https://sidebizstarter.com/tarif-graphiste-freelance-2026/',
    service_name: 'Identité visuelle structurée',
    price_display: '1 200 € à 3 500 € HT',
    tax_basis: 'HT',
    setup_fees: 'Inclus',
    monthly_price: '—',
    annual_price: '—',
    extra_fees: 'Charte complète 2 000–6 000 €, cession totale +50–100 %',
    included_features: 'Moodboard, 3 concepts, palette, typos, vectoriel complet',
    limitations: 'Budget identité seul supérieur à un site vitrine complet',
    cancellation_terms: 'Selon devis',
    delivery_delay: '2 à 4 semaines',
    guarantees: 'Cession encadrée au devis',
    support_level: 'Direct graphiste senior',
    strengths: 'Identité de marque complète',
    weaknesses: 'Disproportionné pour un artisan ou indépendant qui lance son premier site',
    source_url: 'https://sidebizstarter.com/tarif-graphiste-freelance-2026/',
    checked_date: '2026-08-27',
    reliability: 'haute'
  },
  {
    category_slug: 'prestations-identite-seo',
    competitor_name: 'Consultant SEO freelance Junior (1–3 ans)',
    competitor_type: 'freelance',
    official_url: 'https://fabrique-a-trafic.com/articles/consultant-seo-freelance-tarif',
    service_name: 'Audit technique / accompagnement SEO',
    price_display: '250 € à 400 € / jour (audit dès 500 € ; mensuel 300–800 €/mois)',
    tax_basis: 'HT',
    setup_fees: 'Audit initial 500–1 500 €',
    monthly_price: '300 € à 800 € / mois',
    annual_price: '—',
    extra_fees: 'Rédaction & netlinking en sus',
    included_features: 'Audit technique, balises, structure sémantique',
    limitations: 'Minimum d’entrée ~500 € pour un audit indépendant',
    cancellation_terms: 'Selon devis/mission',
    delivery_delay: '1 à 2 semaines',
    guarantees: 'Livrables techniques (aucun classement Google garanti)',
    support_level: 'Direct consultant',
    strengths: 'Travail SEO spécialisé',
    weaknesses: 'Budget élevé pour de simples bases techniques à la création du site',
    source_url: 'https://fabrique-a-trafic.com/articles/consultant-seo-freelance-tarif',
    checked_date: '2026-07-30',
    reliability: 'haute'
  },
  {
    category_slug: 'prestations-identite-seo',
    competitor_name: 'Consultant SEO Confirmé (3–7 ans)',
    competitor_type: 'freelance',
    official_url: 'https://fabrique-a-trafic.com/articles/consultant-seo-freelance-tarif',
    service_name: 'Audit & stratégie SEO avancée',
    price_display: '400 € à 650 € / jour (mensuel 800–1 500 €/mois)',
    tax_basis: 'HT',
    setup_fees: 'Audit 1 000–2 500 €',
    monthly_price: '800 € à 1 500 € / mois',
    annual_price: '—',
    extra_fees: 'Contenus et liens en sus',
    included_features: 'Audit technique, sémantique, concurrence, roadmap',
    limitations: 'Adapté aux sites générant déjà du trafic important',
    cancellation_terms: 'Selon contrat',
    delivery_delay: '2 à 4 semaines',
    guarantees: 'Méthodologie et livrables écrits',
    support_level: 'Consultant senior',
    strengths: 'Impact stratégique élevé',
    weaknesses: 'Hors budget au lancement d’un site TPE',
    source_url: 'https://fabrique-a-trafic.com/articles/consultant-seo-freelance-tarif',
    checked_date: '2026-07-30',
    reliability: 'haute'
  },
  {
    category_slug: 'prestations-identite-seo',
    competitor_name: 'Rédacteur web freelance (Malt / Fabrique à Trafic 2026)',
    competitor_type: 'freelance',
    official_url: 'https://fabrique-a-trafic.com/articles/consultant-seo-freelance-tarif',
    service_name: 'Rédaction d’article ou page web optimisée',
    price_display: '80 € à 400 € par page/article (TJM moyen 373 €/j Malt)',
    tax_basis: 'HT',
    setup_fees: 'Inclus',
    monthly_price: '—',
    annual_price: '—',
    extra_fees: 'Brief et intégration parfois facturés séparément',
    included_features: 'Brief, rédaction, structuration Hn',
    limitations: 'Prix unitaire à la page souvent 2× à 5× supérieur à une aide à la structuration de textes fournis',
    cancellation_terms: 'Selon devis',
    delivery_delay: '3 à 7 jours',
    guarantees: 'Relecture et 1–2 retouches',
    support_level: 'Direct rédacteur',
    strengths: 'Rédaction sur mesure complète',
    weaknesses: 'Coût important sur 5 à 10 pages',
    source_url: 'https://www.tiz.fr/actualites/conseils/combien-coute-un-site-internet-2026/',
    checked_date: '2026-08-20',
    reliability: 'haute'
  }
];

const DEFAULT_OFFERS = [
  // Sites vitrines (3 niveaux clairs)
  {
    code: 'vitrine-essentielle',
    category_slug: 'sites-vitrines',
    name: 'Site Vitrine — Essentielle',
    tier: 'essentielle',
    description: 'Jusqu’à 3 pages structurées (Accueil, Services, Contact), responsive mobile/tablette/PC et formulaire clair. Idéal pour lancer une présence fiable avec un budget maîtrisé.',
    pricing_type: 'a_partir_de',
    price_ht: 499,
    estimated_hours: 10,
    hourly_cost: 30,
    direct_cost: 15,
    other_fixed_cost: 10,
    usage_quota_label: 'Jusqu’à 3 pages incluses · 2 cycles d’ajustements avant livraison',
    conditions: 'Textes de base et photos fournis par le client. Domaine et hébergement externes séparés.',
    cancellation_terms: 'Sans abonnement obligatoire : votre site vous appartient après livraison.',
    is_recommended: 0,
    validation_status: 'PRÊTE À PUBLIER',
    ord: 1
  },
  {
    code: 'vitrine-pro',
    category_slug: 'sites-vitrines',
    name: 'Site Vitrine — Professionnelle',
    tier: 'professionnelle',
    description: 'Jusqu’à 5 pages avec direction visuelle personnalisée, SEO technique initial et mise en ligne accompagnée.',
    pricing_type: 'a_partir_de',
    price_ht: 699,
    estimated_hours: 13,
    hourly_cost: 30,
    direct_cost: 20,
    other_fixed_cost: 15,
    usage_quota_label: 'Jusqu’à 5 pages incluses · SEO technique initial + mise en ligne accompagnée',
    conditions: 'Validation intermédiaire sur aperçu réel depuis l’espace client.',
    cancellation_terms: 'Paiement projet sans abonnement contraint.',
    is_recommended: 1,
    validation_status: 'PRÊTE À PUBLIER',
    ord: 2
  },
  {
    code: 'vitrine-premium',
    category_slug: 'sites-vitrines',
    name: 'Site Vitrine — Premium',
    tier: 'premium',
    description: 'Jusqu’à 8 pages sur mesure, aide à la rédaction de 3 pages clés, logo typographique simple et suivi statistique sobre.',
    pricing_type: 'a_partir_de',
    price_ht: 990,
    estimated_hours: 18,
    hourly_cost: 30,
    direct_cost: 25,
    other_fixed_cost: 20,
    usage_quota_label: 'Jusqu’à 8 pages · logo simple + 3 pages structurées + 3 cycles d’ajustements',
    conditions: 'Accompagnement complet du brief à la mise en ligne.',
    cancellation_terms: 'Devis détaillé signé avant démarrage.',
    is_recommended: 0,
    validation_status: 'PRÊTE À PUBLIER',
    ord: 3
  },

  // Sites professionnels (3 niveaux clairs)
  {
    code: 'pro-essentielle',
    category_slug: 'sites-professionnels',
    name: 'Site Professionnel — Essentielle',
    tier: 'essentielle',
    description: 'Structure multi-pages (5 pages incluses) pour entreprises, cabinets ou artisans souhaitant présenter leurs prestations et recevoir des demandes qualifiées.',
    pricing_type: 'a_partir_de',
    price_ht: 899,
    estimated_hours: 16,
    hourly_cost: 30,
    direct_cost: 25,
    other_fixed_cost: 20,
    usage_quota_label: '5 pages incluses · Suivi espace client 8 étapes',
    conditions: 'Formulaire de devis qualifié inclus. Réservation en ligne ou paiement en option.',
    cancellation_terms: 'Sans engagement mensuel.',
    is_recommended: 0,
    validation_status: 'PRÊTE À PUBLIER',
    ord: 10
  },
  {
    code: 'pro-croissance',
    category_slug: 'sites-professionnels',
    name: 'Site Professionnel — Professionnelle',
    tier: 'professionnelle',
    description: 'Meilleur équilibre : 7 pages incluses, module de réservation ou demande de devis avancé, SEO technique de base et suivi statistique.',
    pricing_type: 'a_partir_de',
    price_ht: 1199,
    estimated_hours: 21,
    hourly_cost: 30,
    direct_cost: 30,
    other_fixed_cost: 25,
    usage_quota_label: '7 pages incluses · Prise de RDV + SEO technique de base inclus',
    conditions: 'Inclut les fonctionnalités réellement utiles à la conversion B2B/B2C sans surcharge.',
    cancellation_terms: 'Devis clair validé en ligne avant travaux.',
    is_recommended: 1,
    validation_status: 'PRÊTE À PUBLIER',
    ord: 11
  },
  {
    code: 'pro-premium',
    category_slug: 'sites-professionnels',
    name: 'Site Professionnel — Premium',
    tier: 'premium',
    description: 'Jusqu’à 10 pages, version bilingue FR/EN ou espace client dédié, aide à la rédaction de 5 pages et accompagnement complet.',
    pricing_type: 'a_partir_de',
    price_ht: 1599,
    estimated_hours: 28,
    hourly_cost: 30,
    direct_cost: 40,
    other_fixed_cost: 30,
    usage_quota_label: '10 pages incluses · Bilingue ou espace client + accompagnement prioritaire',
    conditions: 'Textes sources fournis ou accompagnement rédactionnel défini au devis.',
    cancellation_terms: 'Échéancier transparent à la commande et livraison.',
    is_recommended: 0,
    validation_status: 'PRÊTE À PUBLIER',
    ord: 12
  },

  // E-commerce (3 niveaux)
  {
    code: 'ecom-essentielle',
    category_slug: 'sites-ecommerce',
    name: 'E-commerce — Essentielle',
    tier: 'essentielle',
    description: 'Boutique structurée jusqu’à 25 produits, panier, gestion de stocks, pages légales e-commerce et préparation Stripe/virement (0 % commission AtelierWeb).',
    pricing_type: 'a_partir_de',
    price_ht: 1499,
    estimated_hours: 26,
    hourly_cost: 30,
    direct_cost: 40,
    other_fixed_cost: 30,
    external_costs_note: 'Frais du prestataire de paiement (ex. Stripe France 1,5 % + 0,25 € par carte EEE standard) et hébergement payés directement par le marchand.',
    usage_quota_label: 'Jusqu’à 25 produits intégrés au démarrage · Zéro commission sur vos ventes',
    conditions: 'Nécessite un compte prestataire de paiement validé par le commerçant.',
    cancellation_terms: 'Sans abonnement plateforme propriétaire.',
    is_recommended: 0,
    validation_status: 'À VALIDER',
    ord: 20
  },
  {
    code: 'ecom-pro',
    category_slug: 'sites-ecommerce',
    name: 'E-commerce — Professionnelle',
    tier: 'professionnelle',
    description: 'Catalogue jusqu’à 80 produits, variantes, codes promotionnels conformes, SEO fiches produits et espace suivi client.',
    pricing_type: 'a_partir_de',
    price_ht: 2190,
    estimated_hours: 38,
    hourly_cost: 30,
    direct_cost: 60,
    other_fixed_cost: 40,
    external_costs_note: 'Frais Stripe/prestataire + hébergement adaptés au volume payés à part.',
    usage_quota_label: 'Jusqu’à 80 produits · Codes promo + SEO fiches inclus',
    conditions: 'Catalogue CSV/images fourni par le marchand.',
    cancellation_terms: 'Devis détaillé validé avant démarrage.',
    is_recommended: 1,
    validation_status: 'À VALIDER',
    ord: 21
  },
  {
    code: 'ecom-premium',
    category_slug: 'sites-ecommerce',
    name: 'E-commerce — Premium',
    tier: 'premium',
    description: 'Boutique avancée multilingue, espace compte client enrichi, facturation automatisée et optimisation complète du tunnel.',
    pricing_type: 'a_partir_de',
    price_ht: 3290,
    estimated_hours: 56,
    hourly_cost: 30,
    direct_cost: 90,
    other_fixed_cost: 60,
    external_costs_note: 'Frais de paiement prestataire et hébergement performance en sus.',
    usage_quota_label: 'Jusqu’à 250 produits · Multilingue + espace client complet',
    conditions: 'Étude logistique et TVA e-commerce confirmée au devis.',
    cancellation_terms: 'Jalons de validation contractualisés.',
    is_recommended: 0,
    validation_status: 'À VALIDER',
    ord: 22
  },

  // Sur mesure
  {
    code: 'sur-mesure-etude',
    category_slug: 'sites-sur-mesure',
    name: 'Architecture & développement sur mesure',
    tier: 'sur_devis',
    description: 'Conception dédiée, parcours métier spécifique, base de données ou intégration sur cahier des charges.',
    pricing_type: 'personnalise',
    price_ht: 1499,
    estimated_hours: 28,
    hourly_cost: 30,
    direct_cost: 30,
    other_fixed_cost: 30,
    usage_quota_label: 'Base indicative 8 pages / modules métier — chiffrage exact sur cahier des charges',
    conditions: 'Devis détaillé établi après étude humaine du cahier des charges.',
    cancellation_terms: 'Aucun engagement avant acceptation écrite du devis.',
    is_recommended: 0,
    validation_status: 'PRÊTE À PUBLIER',
    ord: 30
  },

  // Abonnements Maintenance & Suivi (mensuel + annuel 2 mois offerts = -16,67%)
  {
    code: 'maint-essentielle',
    category_slug: 'maintenance-hebergement',
    name: 'Maintenance — Essentielle',
    tier: 'abonnement',
    description: 'Veille sécurité mensuelle, vérifications de bon fonctionnement, sauvegardes régulières et 30 min d’ajustements mineurs par mois.',
    pricing_type: 'mensuel',
    price_ht: 19,
    recurring_monthly_ht: 19,
    recurring_annual_ht: 190,
    estimated_hours: 0.35,
    hourly_cost: 30,
    direct_cost: 1,
    other_fixed_cost: 1,
    external_costs_note: 'Nom de domaine et hébergement réglés séparément chez votre fournisseur (ex. OVHcloud dès ~80–130 €/an).',
    usage_quota_label: 'Quota : 30 min / mois d’interventions mineures (non cumulable)',
    conditions: 'Sans engagement de durée en mensuel. En annuel, 2 mois offerts (190 €/an soit 15,83 €/mois).',
    cancellation_terms: 'Résiliation en ligne en 3 clics à tout moment avant le renouvellement suivant (art. L. 215-1-1 C. conso).',
    is_recommended: 0,
    validation_status: 'À VALIDER',
    ord: 40
  },
  {
    code: 'maint-pro',
    category_slug: 'maintenance-hebergement',
    name: 'Maintenance — Professionnelle',
    tier: 'abonnement',
    description: 'Mises à jour techniques testées, sauvegardes hors serveur vérifiées, suivi disponibilité et jusqu’à 1h30 d’évolutions par mois.',
    pricing_type: 'mensuel',
    price_ht: 39,
    recurring_monthly_ht: 39,
    recurring_annual_ht: 390,
    estimated_hours: 0.85,
    hourly_cost: 30,
    direct_cost: 2,
    other_fixed_cost: 2,
    external_costs_note: 'Domaine et hébergement externes séparés. Au-delà du quota : 45 €/h sur accord préalable.',
    usage_quota_label: 'Quota : 1h30 / mois d’évolutions textes/images + sauvegardes vérifiées',
    conditions: 'Réponse sous 24–48 h ouvrées. Paiement en ligne non activé : facturation périodique manuelle sur accord.',
    cancellation_terms: 'Résiliation libre en 3 clics avant échéance mensuelle ou annuelle.',
    is_recommended: 1,
    validation_status: 'À VALIDER',
    ord: 41
  },
  {
    code: 'maint-premium',
    category_slug: 'maintenance-hebergement',
    name: 'Maintenance — Premium',
    tier: 'abonnement',
    description: 'Suivi prioritaire (réponse sous 24 h ouvrées), tests avant mise en prod, supervision continue et 3h30 d’évolutions mensuelles.',
    pricing_type: 'mensuel',
    price_ht: 79,
    recurring_monthly_ht: 79,
    recurring_annual_ht: 790,
    estimated_hours: 1.8,
    hourly_cost: 30,
    direct_cost: 4,
    other_fixed_cost: 3,
    external_costs_note: 'Coûts d’infrastructure cloud/hébergeur réglés au réel chez votre fournisseur.',
    usage_quota_label: 'Quota : 3h30 / mois d’évolutions + supervision prioritaire',
    conditions: 'Adapté aux sites professionnels ou boutiques générant un flux régulier.',
    cancellation_terms: 'Résiliation en ligne en 3 clics avec préavis fin de période en cours.',
    is_recommended: 0,
    validation_status: 'À VALIDER',
    ord: 42
  },

  // Abonnements Outils & Crédits (statut INDISPONIBLE à l'achat tant que paiement non branché)
  {
    code: 'plan-starter',
    category_slug: 'abonnements-outils-credits',
    name: 'Outils Atelier — Starter',
    tier: 'abonnement',
    description: 'Accès complet aux outils devis, factures, réservations, documents et 100 crédits mensuels pour les assistants rédactionnels locaux.',
    pricing_type: 'mensuel',
    price_ht: 9.90,
    recurring_monthly_ht: 9.90,
    recurring_annual_ht: 99,
    estimated_hours: 0.05,
    hourly_cost: 30,
    direct_cost: 0.50,
    other_fixed_cost: 0.50,
    usage_quota_label: 'Quota mensuel : 100 crédits locaux / mois (pas d’API payante tierce)',
    conditions: 'Souscription payante actuellement indisponible (paiement en ligne non connecté) ; 20 crédits offerts à l’inscription.',
    cancellation_terms: 'Résiliation en ligne en 3 clics sans frais.',
    is_recommended: 0,
    validation_status: 'INDISPONIBLE',
    ord: 50
  },
  {
    code: 'plan-pro',
    category_slug: 'abonnements-outils-credits',
    name: 'Outils Atelier — Pro',
    tier: 'abonnement',
    description: 'Outils de gestion + 300 crédits rédactionnels locaux par mois pour entreprises actives.',
    pricing_type: 'mensuel',
    price_ht: 19.90,
    recurring_monthly_ht: 19.90,
    recurring_annual_ht: 199,
    estimated_hours: 0.1,
    hourly_cost: 30,
    direct_cost: 1,
    other_fixed_cost: 0.50,
    usage_quota_label: 'Quota mensuel : 300 crédits locaux / mois + export complet',
    conditions: 'Souscription directe indisponible tant que le module de paiement réel n’est pas activé.',
    cancellation_terms: 'Résiliation en 3 clics sans engagement.',
    is_recommended: 1,
    validation_status: 'INDISPONIBLE',
    ord: 51
  },
  {
    code: 'plan-business',
    category_slug: 'abonnements-outils-credits',
    name: 'Outils Atelier — Business',
    tier: 'abonnement',
    description: 'Quota élevé de 1 000 crédits rédactionnels locaux/mois et suivi prioritaire.',
    pricing_type: 'mensuel',
    price_ht: 39.90,
    recurring_monthly_ht: 39.90,
    recurring_annual_ht: 399,
    estimated_hours: 0.2,
    hourly_cost: 30,
    direct_cost: 2,
    other_fixed_cost: 1,
    usage_quota_label: 'Quota mensuel : 1 000 crédits locaux / mois (plafonné pour maîtriser les coûts)',
    conditions: 'Souscription directe indisponible en ligne pour le moment.',
    cancellation_terms: 'Résiliation en 3 clics.',
    is_recommended: 0,
    validation_status: 'INDISPONIBLE',
    ord: 52
  },

  // Prestations complémentaires / Options (lien direct avec site_options)
  {
    code: 'opt-logo',
    category_slug: 'prestations-identite-seo',
    name: 'Création d’un logo simple',
    tier: 'option',
    description: 'Logotype typographique et icône sobre avec déclinaisons web PNG/SVG et cession d’usage web/print précisée au devis.',
    pricing_type: 'fixe',
    price_ht: 149,
    estimated_hours: 3.5,
    hourly_cost: 30,
    direct_cost: 5,
    other_fixed_cost: 5,
    usage_quota_label: '2 pistes créatives + 2 tours de retouches',
    conditions: 'Cession d’usage précisée sur le devis officiel (hors dépôt INPI).',
    cancellation_terms: 'Annulable avant lancement de la phase créative.',
    is_recommended: 0,
    validation_status: 'PRÊTE À PUBLIER',
    ord: 60
  },
  {
    code: 'opt-seo',
    category_slug: 'prestations-identite-seo',
    name: 'Référencement technique de base',
    tier: 'option',
    description: 'Titres Hn, balises méta, sitemap XML, données structurées locales de base et optimisation vitesse.',
    pricing_type: 'fixe',
    price_ht: 149,
    estimated_hours: 3.5,
    hourly_cost: 30,
    direct_cost: 5,
    other_fixed_cost: 5,
    usage_quota_label: 'Couvre l’ensemble des pages du projet initial',
    conditions: 'Optimisation technique conforme ; aucun positionnement Google garanti.',
    cancellation_terms: 'Inclus au devis du projet.',
    is_recommended: 1,
    validation_status: 'PRÊTE À PUBLIER',
    ord: 61
  },
  {
    code: 'opt-redaction',
    category_slug: 'prestations-identite-seo',
    name: 'Aide à la rédaction des textes (par page)',
    tier: 'option',
    description: 'Reformulation claire et structurée de vos notes brutes en textes web lisibles.',
    pricing_type: 'unitaire',
    price_ht: 39,
    estimated_hours: 0.9,
    hourly_cost: 30,
    direct_cost: 0,
    other_fixed_cost: 1,
    usage_quota_label: '1 page (jusqu’à ~500 mots structurés) · 1 révision incluse',
    conditions: 'Éléments métier de base fournis par le client.',
    cancellation_terms: 'Facturé à la page validée.',
    is_recommended: 0,
    validation_status: 'PRÊTE À PUBLIER',
    ord: 62
  }
];

const DEFAULT_PACKS = [
  {
    slug: 'pack-lancement-vitrine',
    name: 'Pack Lancement Vitrine',
    tagline: 'Tout le nécessaire technique et visuel pour démarrer sans surprise',
    included_items: [
      { label: 'Site vitrine (3 pages incluses)', separate_price: 499 },
      { label: 'Accompagnement nom de domaine', separate_price: 29 },
      { label: 'Mise en place hébergement & HTTPS', separate_price: 49 },
      { label: 'Création d’un logo simple', separate_price: 149 }
    ],
    pack_price_ht: 649,
    estimated_cost: 420,
    limits_note: 'Coût annuel du domaine (~10–20 €/an) et de l’hébergement externe payés directement chez votre fournisseur.',
    validation_status: 'PRÊTE À PUBLIER',
    active: 1,
    ord: 1
  },
  {
    slug: 'pack-pro-visibilite',
    name: 'Pack Pro & Visibilité Locale',
    tagline: 'L’offre recommandée pour convaincre vos visiteurs et structurer votre visibilité locale',
    included_items: [
      { label: 'Site professionnel (5 pages incluses)', separate_price: 899 },
      { label: 'Référencement technique de base', separate_price: 149 },
      { label: 'Suivi statistique respectueux', separate_price: 49 },
      { label: 'Aide à la rédaction (3 pages)', separate_price: 117 }
    ],
    pack_price_ht: 1069,
    estimated_cost: 685,
    limits_note: 'Rédaction limitée aux 3 pages principales ; pages additionnelles au tarif unitaire.',
    validation_status: 'PRÊTE À PUBLIER',
    active: 1,
    ord: 2
  },
  {
    slug: 'pack-boutique-demarrage',
    name: 'Pack Boutique Prête à Vendre',
    tagline: 'Lancez votre boutique en ligne sans commission mensuelle de plateforme',
    included_items: [
      { label: 'Site e-commerce (5 pages + catalogue)', separate_price: 1499 },
      { label: 'Intégration paiement en ligne', separate_price: 150 },
      { label: 'Mise en place hébergement & HTTPS', separate_price: 49 },
      { label: 'Référencement technique de base', separate_price: 149 }
    ],
    pack_price_ht: 1649,
    estimated_cost: 1020,
    limits_note: 'Nécessite votre compte prestataire de paiement (frais de carte prestataire en sus). Statut À VALIDER avant publication.',
    validation_status: 'À VALIDER',
    active: 1,
    ord: 3
  }
];

const DEFAULT_LEGAL_CHECKS = [
  {
    check_key: 'mentions_legales',
    title: 'Mentions légales obligatoires (éditeur, SIREN/RNE/RCS, hébergeur complet)',
    source_label: 'Entreprendre.Service-Public.fr (vérifié 13/10/2026)',
    source_url: 'https://entreprendre.service-public.gouv.fr/vosdroits/F37351?lang=en',
    requirement: 'Nom/raison sociale, EI ou forme/capital, adresse, email, tél., SIREN/RNE/RCS, nom/adresse/tél. hébergeur. Sanctions jusqu’à 75 000 € (EI) / 375 000 € (société).',
    status: 'À COMPLÉTER',
    notes: 'Renseigner les champs réels dans Admin → Conformité avant exploitation commerciale.'
  },
  {
    check_key: 'tva_cibs_2026',
    title: 'Régime de TVA & mention facturation (CIBS L.223 / CGI 293 B + E-facture sept. 2026)',
    source_label: 'Entreprendre.Service-Public.fr F23208 & F23566 (août/nov. 2026)',
    source_url: 'https://entreprendre.service-public.gouv.fr/vosdroits/F23208?lang=en',
    requirement: 'Seuils franchise 2026 maintenus (37 500 € services / 85 000 € ventes). Mention CIBS art. L.223 depuis sept. 2026 (293 B CGI toléré jusqu’au 31/12/2027). Réception facture électronique obligatoire sept. 2026, émission sept. 2027.',
    status: 'À VÉRIFIER',
    notes: 'Choisir votre régime exact (franchise ou TVA 20 %) dans Admin → Conformité.'
  },
  {
    check_key: 'omnibus_promos',
    title: 'Annonces de réduction de prix (Directive Omnibus — art. L. 112-1-1 C. conso)',
    source_label: 'DGCCRF — economie.gouv.fr (25/08/2026)',
    source_url: 'https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/annonces-de-reduction-de-prix-ce-que-vous-devez-savoir',
    requirement: 'Afficher obligatoirement le prix le plus bas pratiqué au cours des 30 jours précédant toute promotion. Interdiction des faux rabais.',
    status: 'CONFORME LOGICIEL',
    notes: 'Le moteur promo exige la saisie du prix antérieur 30 j. et ne crée aucune fausse urgence.'
  },
  {
    check_key: 'retractation_2026',
    title: 'Droit de rétractation 14 jours & bouton en ligne (Ord. janv. 2026 / art. L. 221-18)',
    source_label: 'DGCCRF — economie.gouv.fr (19/06/2026)',
    source_url: 'https://www.economie.gouv.fr/particuliers/mes-droits-conso/bien-consommer/vente-distance-tout-savoir-sur-votre-droit-de-retractation',
    requirement: 'Informer sur le délai de 14 jours, modalités et formulaire/bouton « renoncer au contrat ici » pour les contrats à distance avec consommateurs.',
    status: 'CONFORME LOGICIEL',
    notes: 'Disponible sur /app/abonnement pour les demandes d’abonnement + CGV à faire relire.'
  },
  {
    check_key: 'resiliation_3_clics',
    title: 'Résiliation en ligne en 3 clics & reconduction tacite (L. 215-1 & L. 215-1-1 C. conso)',
    source_label: 'DGCCRF — economie.gouv.fr (21/10/2026)',
    source_url: 'https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/le-contrat-un-accord-entre-des-parties-bien-informees-au-prealable',
    requirement: 'Information 1 à 3 mois avant fin de période sur reconduction tacite + fonctionnalité gratuite et visible de résiliation en ligne en 3 clics.',
    status: 'CONFORME LOGICIEL',
    notes: 'Parcours de résiliation 3 clics intégré dans /app/abonnement.'
  },
  {
    check_key: 'mediation_conso',
    title: 'Médiation de la consommation obligatoire en B2C (art. L. 612-1 C. conso)',
    source_label: 'DGCCRF — economie.gouv.fr/mediation-conso',
    source_url: 'https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/comment-realiser-des-achats-sur-internet-de-facon-securisee',
    requirement: 'Souscrire à un médiateur de la consommation agréé et afficher ses coordonnées complètes dans les CGV avant de vendre à des particuliers.',
    status: 'À COMPLÉTER',
    notes: 'Adhésion médiateur requise avant ouverture commerciale B2C.'
  },
  {
    check_key: 'cnil_cookies_rgpd',
    title: 'RGPD & traceurs CNIL (mentions formulaires, export/suppression, zéro cookie publicitaire)',
    source_label: 'CNIL / Bpifrance Création (Fiche 1)',
    source_url: 'https://www.cnil.fr/sites/default/files/atoms/files/bpi-cnil-rgpd_fiche-1_que-faire-quand-votre-entreprise-communique-vend-en-ligne.pdf',
    requirement: 'Finalité claire, droit d’accès/suppression, aucun cookie publicitaire ou statistique tiers sans consentement.',
    status: 'CONFORME LOGICIEL',
    notes: 'Export JSON + suppression compte + analytique strictement interne sans traceur tiers.'
  }
];

function parseJson(raw, fallback) {
  try {
    if (!raw) return fallback;
    const v = JSON.parse(raw);
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function seedCommercialDefaults() {
  runWithBusyRetry(() => db.exec('BEGIN IMMEDIATE'));
  try {
    for (const [k, v] of Object.entries(DEFAULT_STUDIO_SETTINGS)) {
      db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').run(k, v);
    }
    if (getSetting('studio_commercial_seeded_v1', '') === '1') {
      db.exec('COMMIT');
      return;
    }

    const catStmt = db.prepare(
      'INSERT OR IGNORE INTO commercial_categories (slug, name, description, target_audience, pricing_model, tax_mode, vat_rate, validation_status, is_public, differentiation_note, acquisition_note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const c of DEFAULT_CATEGORIES) {
      catStmt.run(c.slug, c.name, c.description, c.target_audience, c.pricing_model, c.tax_mode, c.vat_rate, c.validation_status, c.is_public, c.differentiation_note, c.acquisition_note);
    }

    const offStmt = db.prepare(
      'INSERT OR IGNORE INTO catalog_offers (code, category_slug, name, tier, description, pricing_type, price_ht, vat_rate, recurring_monthly_ht, recurring_annual_ht, external_costs_note, estimated_hours, hourly_cost, direct_cost, other_fixed_cost, payment_fee_pct, payment_fee_fixed, usage_quota_label, conditions, cancellation_terms, is_recommended, validation_status, deficit_override, active, ord) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, 1.5, 0.25, ?, ?, ?, ?, ?, 0, 1, ?)'
    );
    for (const o of DEFAULT_OFFERS) {
      offStmt.run(
        o.code, o.category_slug, o.name, o.tier, o.description, o.pricing_type,
        o.price_ht, o.recurring_monthly_ht || 0, o.recurring_annual_ht || 0,
        o.external_costs_note || '', o.estimated_hours || 0, o.hourly_cost || 30,
        o.direct_cost || 0, o.other_fixed_cost || 0, o.usage_quota_label || '',
        o.conditions || '', o.cancellation_terms || '', o.is_recommended || 0,
        o.validation_status || 'À VALIDER', o.ord || 0
      );
    }

    const bmStmt = db.prepare(
      'INSERT INTO market_benchmarks (category_slug, competitor_name, competitor_type, official_url, service_name, price_display, tax_basis, setup_fees, monthly_price, annual_price, extra_fees, included_features, limitations, cancellation_terms, delivery_delay, guarantees, support_level, strengths, weaknesses, source_url, checked_date, reliability) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    if (db.prepare('SELECT COUNT(*) AS c FROM market_benchmarks').get().c === 0) {
      for (const b of DEFAULT_BENCHMARKS) {
        bmStmt.run(
          b.category_slug, b.competitor_name, b.competitor_type, b.official_url, b.service_name,
          b.price_display, b.tax_basis, b.setup_fees, b.monthly_price, b.annual_price, b.extra_fees,
          b.included_features, b.limitations, b.cancellation_terms, b.delivery_delay, b.guarantees,
          b.support_level, b.strengths, b.weaknesses, b.source_url, b.checked_date, b.reliability
        );
      }
    }

    const packStmt = db.prepare(
      'INSERT OR IGNORE INTO service_packs (slug, name, tagline, included_items_json, pack_price_ht, estimated_cost, limits_note, validation_status, active, ord) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const p of DEFAULT_PACKS) {
      packStmt.run(p.slug, p.name, p.tagline, JSON.stringify(p.included_items), p.pack_price_ht, p.estimated_cost, p.limits_note, p.validation_status, p.active, p.ord);
    }

    const legalStmt = db.prepare(
      'INSERT OR IGNORE INTO legal_checks (check_key, title, source_label, source_url, requirement, status, notes, checked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const l of DEFAULT_LEGAL_CHECKS) {
      legalStmt.run(l.check_key, l.title, l.source_label, l.source_url, l.requirement, l.status, l.notes, '2026-12-01');
    }

    db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('studio_commercial_seeded_v1', '1')").run();
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (_) {}
    throw err;
  }
}

seedCommercialDefaults();

function getTaxConfig() {
  const regime = getSetting('studio_tax_regime', 'franchise') === 'normal' ? 'normal' : 'franchise';
  const vatRate = regime === 'normal' ? Number(getSetting('studio_vat_rate', '20') || 20) : 0;
  const hourlyCost = Number(getSetting('studio_hourly_cost', '30') || 30);
  const monthlyOverhead = Number(getSetting('studio_monthly_overhead', '120') || 120);
  return {
    regime,
    label: TAX_REGIMES[regime].label,
    vatRate: Number.isFinite(vatRate) && vatRate >= 0 ? vatRate : 0,
    hourlyCost: Number.isFinite(hourlyCost) && hourlyCost >= 0 ? hourlyCost : 30,
    monthlyOverhead: Number.isFinite(monthlyOverhead) && monthlyOverhead >= 0 ? monthlyOverhead : 120
  };
}

function getLegalConfig() {
  return {
    legal_company_name: getSetting('legal_company_name', ''),
    legal_form: getSetting('legal_form', ''),
    legal_siren: getSetting('legal_siren', ''),
    legal_rcs_rne: getSetting('legal_rcs_rne', ''),
    legal_address: getSetting('legal_address', ''),
    legal_host_name: getSetting('legal_host_name', ''),
    legal_host_address: getSetting('legal_host_address', ''),
    legal_host_phone: getSetting('legal_host_phone', ''),
    legal_mediator_name: getSetting('legal_mediator_name', ''),
    legal_mediator_url: getSetting('legal_mediator_url', ''),
    referral_enabled: getSetting('referral_enabled', '0') === '1',
    referral_budget_cap: Number(getSetting('referral_budget_cap', '500') || 500),
    referral_min_order: Number(getSetting('referral_min_order', '499') || 499)
  };
}

// Calcule la fiche financière complète (TVA jamais comptée comme bénéfice)
function computeFinancialSheet(offer, taxOverride = null) {
  const tax = taxOverride || getTaxConfig();
  const vatRate = tax.regime === 'normal' ? (Number(offer.vat_rate) > 0 ? Number(offer.vat_rate) : tax.vatRate) : 0;
  const priceHT = round2(Number(offer.price_ht || 0));
  const vatAmount = round2(priceHT * vatRate / 100);
  const priceTTC = round2(priceHT + vatAmount);

  const hours = Number(offer.estimated_hours || 0);
  const hourlyRate = Number(offer.hourly_cost || tax.hourlyCost || 30);
  const laborCost = round2(hours * hourlyRate);
  const directMaterialCost = round2(Number(offer.direct_cost || 0));
  const otherCost = round2(Number(offer.other_fixed_cost || 0));
  const feePct = Number(offer.payment_fee_pct ?? 1.5);
  const feeFixed = Number(offer.payment_fee_fixed ?? 0.25);
  const paymentFee = priceTTC > 0 ? round2(priceTTC * feePct / 100 + feeFixed) : 0;

  // Marge brute (CA HT - achats directs/prestataires externes) vs Bénéfice d'exploitation estimé (CA HT - tous coûts directs incl. temps & frais paiement)
  const grossMarginEur = round2(priceHT - directMaterialCost - otherCost - paymentFee);
  const totalDirectCost = round2(directMaterialCost + laborCost + otherCost + paymentFee);
  const estimatedProfitBeforeTax = round2(priceHT - totalDirectCost);
  const marginPct = priceHT > 0 ? round2((estimatedProfitBeforeTax / priceHT) * 100) : 0;

  // Vérification abonnement annuel (si applicable)
  let annualCalc = null;
  const mHT = Number(offer.recurring_monthly_ht || 0);
  const aHT = Number(offer.recurring_annual_ht || 0);
  if (mHT > 0 && aHT > 0) {
    const twelveMonths = round2(mHT * 12);
    const savingEur = round2(twelveMonths - aHT);
    const savingPct = twelveMonths > 0 ? round2((savingEur / twelveMonths) * 100) : 0;
    const annualDirectCosts = round2((directMaterialCost + laborCost + otherCost) * 12 + (aHT * (1 + vatRate / 100) * feePct / 100 + feeFixed));
    const annualNetMargin = round2(aHT - annualDirectCosts);
    annualCalc = {
      monthlyHT: mHT,
      monthlyTTC: round2(mHT * (1 + vatRate / 100)),
      annualHT: aHT,
      annualTTC: round2(aHT * (1 + vatRate / 100)),
      twelveMonthsHT: twelveMonths,
      savingEur,
      savingPct,
      annualDirectCosts,
      annualNetMargin,
      isProfitable: annualNetMargin > 0
    };
  }

  const alerts = [];
  if (priceHT <= 0 && offer.pricing_type !== 'personnalise') alerts.push('Prix nul ou manquant');
  if (estimatedProfitBeforeTax < 0) alerts.push(`Vente à perte estimée (${estimatedProfitBeforeTax.toFixed(2)} € / unité)`);
  else if (marginPct < 20 && priceHT > 0) alerts.push(`Marge nette estimée faible (${marginPct.toFixed(1)} % < 20 %)`);
  if (annualCalc && !annualCalc.isProfitable) alerts.push('Abonnement annuel déficitaire après coûts');
  if (hours > 40 && priceHT < 1200) alerts.push('Charge temps élevée (> 40 h) par rapport au tarif');

  return {
    priceHT,
    vatRate,
    vatAmount,
    priceTTC,
    hours,
    hourlyRate,
    laborCost,
    directMaterialCost,
    otherCost,
    paymentFee,
    totalDirectCost,
    grossMarginEur,
    estimatedProfitBeforeTax,
    marginPct,
    annualCalc,
    isDeficit: estimatedProfitBeforeTax < 0 || (annualCalc ? !annualCalc.isProfitable : false),
    alerts
  };
}

function simulateScenarios(offer, taxOverride = null) {
  const tax = taxOverride || getTaxConfig();
  const fin = computeFinancialSheet(offer, tax);
  const volumes = [1, 10, 50, 100, 500];
  const fixedOverhead = tax.monthlyOverhead; // coût fixe mensuel de structure réparti dans le scénario
  const unitContribution = fin.estimatedProfitBeforeTax;
  const breakEvenUnits = unitContribution > 0 ? Math.ceil(fixedOverhead / unitContribution) : null;

  const scenarios = volumes.map(qty => {
    const revenueHT = round2(fin.priceHT * qty);
    const variableCosts = round2(fin.totalDirectCost * qty);
    const marginBeforeOverhead = round2(revenueHT - variableCosts);
    const netResultBeforeTax = round2(marginBeforeOverhead - fixedOverhead);
    return {
      qty,
      revenueHT,
      variableCosts,
      fixedOverhead,
      marginBeforeOverhead,
      netResultBeforeTax,
      lossRisk: netResultBeforeTax < 0
    };
  });

  return { fin, fixedOverhead, breakEvenUnits, scenarios };
}

function getCategories(onlyPublic = false) {
  const sql = onlyPublic
    ? "SELECT * FROM commercial_categories WHERE is_public = 1 AND validation_status = 'PRÊTE À PUBLIER' ORDER BY id ASC"
    : 'SELECT * FROM commercial_categories ORDER BY id ASC';
  return db.prepare(sql).all();
}

function getAllCategories() {
  return db.prepare('SELECT * FROM commercial_categories ORDER BY id ASC').all();
}

function getOffers(categorySlug = null, onlyReady = false) {
  const clauses = [];
  const params = [];
  if (categorySlug) { clauses.push('category_slug = ?'); params.push(categorySlug); }
  if (onlyReady) clauses.push("active = 1 AND validation_status = 'PRÊTE À PUBLIER'");
  const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
  return db.prepare(`SELECT * FROM catalog_offers${where} ORDER BY ord ASC, id ASC`).all(...params);
}

function getBenchmarks(categorySlug = null) {
  if (categorySlug) return db.prepare('SELECT * FROM market_benchmarks WHERE category_slug = ? ORDER BY id ASC').all(categorySlug);
  return db.prepare('SELECT * FROM market_benchmarks ORDER BY category_slug ASC, id ASC').all();
}

function getPacks(onlyActiveAndReady = false) {
  const sql = onlyActiveAndReady
    ? "SELECT * FROM service_packs WHERE active = 1 AND validation_status = 'PRÊTE À PUBLIER' ORDER BY ord ASC, id ASC"
    : 'SELECT * FROM service_packs ORDER BY ord ASC, id ASC';
  return db.prepare(sql).all().map(p => {
    const items = parseJson(p.included_items_json, []);
    const separateTotal = round2(items.reduce((s, i) => s + Number(i.separate_price || 0), 0));
    const packPrice = round2(Number(p.pack_price_ht || 0));
    const savingsEur = round2(separateTotal - packPrice);
    const savingsPct = separateTotal > 0 ? round2((savingsEur / separateTotal) * 100) : 0;
    const estProfit = round2(packPrice - Number(p.estimated_cost || 0) - (packPrice > 0 ? round2(packPrice * 0.015 + 0.25) : 0));
    return { ...p, items, separateTotal, savingsEur, savingsPct, estProfit };
  });
}

function getPromotions(onlyActive = false) {
  const sql = onlyActive ? 'SELECT * FROM promotions WHERE active = 1 ORDER BY id DESC' : 'SELECT * FROM promotions ORDER BY id DESC';
  return db.prepare(sql).all();
}

function validatePromoCode(codeRaw, baseAmountHT) {
  const code = String(codeRaw || '').trim().toUpperCase();
  if (!code) return { valid: false, error: 'Code promotionnel vide.' };
  const promo = db.prepare('SELECT * FROM promotions WHERE upper(code) = ?').get(code);
  if (!promo || !promo.active) return { valid: false, error: 'Code promotionnel introuvable ou inactif.' };
  const today = new Date().toISOString().slice(0, 10);
  if (promo.valid_from && today < promo.valid_from) return { valid: false, error: 'Cette offre n’a pas encore démarré.' };
  if (promo.valid_until && today > promo.valid_until) return { valid: false, error: 'Cette promotion a expiré.' };
  if (promo.max_uses > 0 && promo.uses_count >= promo.max_uses) return { valid: false, error: 'Nombre maximal d’utilisations atteint.' };
  if (baseAmountHT < Number(promo.min_order_amount || 0)) {
    return { valid: false, error: `Montant minimal requis : ${Number(promo.min_order_amount).toFixed(2)} €.` };
  }
  const discount = promo.discount_type === 'percent'
    ? round2(baseAmountHT * Math.min(90, Math.max(0, Number(promo.discount_value || 0))) / 100)
    : round2(Math.min(baseAmountHT, Math.max(0, Number(promo.discount_value || 0))));
  const finalAmount = round2(Math.max(0, baseAmountHT - discount));
  // Protection DGCCRF Omnibus & marge : ne pas accorder de remise si la marge plancher (50% coût direct) était violée
  if (finalAmount < baseAmountHT * 0.4 && baseAmountHT > 0) {
    return { valid: false, error: 'Remise bloquée par la règle de sécurité marge.' };
  }
  return {
    valid: true,
    promo,
    discount,
    finalAmount,
    priorLowest30d: Number(promo.previous_lowest_price_30d || baseAmountHT)
  };
}

function recordPriceChange(entityType, entityKey, entityLabel, oldPrice, newPrice, user, reason = '') {
  if (Number(oldPrice) === Number(newPrice)) return;
  db.prepare(
    'INSERT INTO price_history (entity_type, entity_key, entity_label, old_price, new_price, admin_user_id, admin_email, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    entityType,
    String(entityKey),
    String(entityLabel || entityKey).slice(0, 160),
    round2(Number(oldPrice || 0)),
    round2(Number(newPrice || 0)),
    user?.id || null,
    user?.email || 'admin',
    String(reason || 'Mise à jour tarifaire manuelle').slice(0, 300)
  );
}

function getPriceHistory(limit = 50) {
  return db.prepare('SELECT * FROM price_history ORDER BY id DESC LIMIT ?').all(limit);
}

function createCommercialCategory({ slug, name, description, target_audience, pricing_model, estimated_base_price = 499 }) {
  const cleanSlug = String(slug || name || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || ('categorie-' + Date.now());
  const tax = getTaxConfig();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      "INSERT INTO commercial_categories (slug, name, description, target_audience, pricing_model, tax_mode, vat_rate, validation_status, is_public, differentiation_note, acquisition_note) VALUES (?, ?, ?, ?, ?, ?, ?, 'À COMPLÉTER', 0, 'À définir après étude concurrentielle', 'Page dédiée à rédiger avant publication')"
    ).run(cleanSlug, String(name).trim().slice(0, 140), String(description || '').slice(0, 500), String(target_audience || '').slice(0, 240), pricing_model || 'forfait', tax.regime, tax.vatRate);

    // Générer automatiquement 3 paliers + fiche coûts/marge en statut À VALIDER (jamais publiée automatiquement)
    const p1 = Math.max(49, round2(Number(estimated_base_price || 499)));
    const p2 = round2(p1 * 1.45);
    const p3 = round2(p1 * 2.1);
    const insOffer = db.prepare(
      "INSERT OR IGNORE INTO catalog_offers (code, category_slug, name, tier, description, pricing_type, price_ht, vat_rate, estimated_hours, hourly_cost, direct_cost, other_fixed_cost, conditions, validation_status, active, ord) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'À VALIDER', 0, ?)"
    );
    insOffer.run(`${cleanSlug}-essentielle`, cleanSlug, `${name} — Essentielle`, 'essentielle', 'Offre d’entrée de gamme à compléter avant publication.', pricing_model === 'mensuel_annuel' ? 'mensuel' : 'a_partir_de', p1, tax.vatRate, Math.max(1, round2(p1 / 60)), tax.hourlyCost, 10, 5, 'À compléter avant mise en ligne.', 1);
    insOffer.run(`${cleanSlug}-pro`, cleanSlug, `${name} — Professionnelle`, 'professionnelle', 'Offre cœur de gamme à valider après benchmark.', pricing_model === 'mensuel_annuel' ? 'mensuel' : 'a_partir_de', p2, tax.vatRate, Math.max(2, round2(p2 / 55)), tax.hourlyCost, 15, 10, 'À compléter avant mise en ligne.', 2);
    insOffer.run(`${cleanSlug}-premium`, cleanSlug, `${name} — Premium`, 'premium', 'Offre avancée complète à valider.', pricing_model === 'mensuel_annuel' ? 'mensuel' : 'a_partir_de', p3, tax.vatRate, Math.max(3, round2(p3 / 52)), tax.hourlyCost, 25, 15, 'À compléter avant mise en ligne.', 3);

    // Squelette concurrentiel initial à compléter
    db.prepare(
      "INSERT INTO market_benchmarks (category_slug, competitor_name, competitor_type, official_url, service_name, price_display, tax_basis, source_url, checked_date, reliability, strengths, weaknesses) VALUES (?, 'Concurrent à relever (minimum 5 requis)', 'direct_saas', '', ?, 'Sur devis', 'HT', 'À sourcer avant publication', ?, 'indicative', 'À analyser', 'À analyser')"
    ).run(cleanSlug, name, new Date().toISOString().slice(0, 10));

    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (_) {}
    throw err;
  }
  return cleanSlug;
}

function trackEvent(eventType, pagePath = '', step = 0, meta = {}) {
  try {
    db.prepare('INSERT INTO analytics_events (event_type, page_path, step, meta_json) VALUES (?, ?, ?, ?)').run(
      String(eventType || '').slice(0, 60),
      String(pagePath || '').slice(0, 160),
      Number.isInteger(Number(step)) ? Number(step) : 0,
      JSON.stringify(meta || {}).slice(0, 500)
    );
  } catch (_) {}
}

function getFunnelStats() {
  const byType = db.prepare('SELECT event_type, COUNT(*) AS c FROM analytics_events GROUP BY event_type').all();
  const map = Object.fromEntries(byType.map(r => [r.event_type, r.c]));
  const stepViews = db.prepare("SELECT step, COUNT(*) AS c FROM analytics_events WHERE event_type = 'wizard_step_view' AND step BETWEEN 1 AND 7 GROUP BY step ORDER BY step ASC").all();
  const topPages = db.prepare("SELECT page_path, COUNT(*) AS c FROM analytics_events WHERE event_type = 'page_view' GROUP BY page_path ORDER BY c DESC LIMIT 8").all();

  const draftsStarted = db.prepare('SELECT COUNT(*) AS c FROM projects').get().c;
  const projectsSent = db.prepare("SELECT COUNT(*) AS c FROM projects WHERE status != 'brouillon'").get().c;
  const quotesSent = db.prepare('SELECT COUNT(*) AS c FROM project_quotes').get().c;
  const quotesAccepted = db.prepare("SELECT COUNT(*) AS c FROM project_quotes WHERE status = 'accepté'").get().c;
  const quotesRefused = db.prepare("SELECT COUNT(*) AS c FROM project_quotes WHERE status = 'refusé'").get().c;

  const avgBasketRow = db.prepare("SELECT AVG(total) AS avg_val FROM project_quotes WHERE status = 'accepté'").get();
  const invoicesPaid = db.prepare("SELECT COALESCE(SUM(total), 0) AS s, COUNT(*) AS c FROM invoices WHERE status = 'payée'").get();
  const purchasesPaid = db.prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM purchases WHERE status = 'payé'").get();
  const activeSubs = db.prepare("SELECT COUNT(*) AS c, COALESCE(SUM(price_ht), 0) AS mrr FROM client_subscriptions WHERE status = 'actif'").get();
  const cancelledSubs = db.prepare("SELECT COUNT(*) AS c FROM client_subscriptions WHERE status IN ('résilié', 'rétracté', 'résiliation demandée')").get();
  const generalExpenses = db.prepare('SELECT COALESCE(SUM(amount), 0) AS s FROM expenses').get().s;
  const projectExpenses = db.prepare('SELECT COALESCE(SUM(amount), 0) AS s FROM project_expenses').get().s;
  const satisfactionAvg = db.prepare("SELECT COUNT(*) AS c, AVG(rating) AS avg_rating FROM project_satisfaction WHERE kind = 'satisfaction'").get();
  const topSiteTypes = db.prepare("SELECT site_type, COUNT(*) AS c FROM projects WHERE status != 'brouillon' AND site_type != '' GROUP BY site_type ORDER BY c DESC").all();

  return {
    events: map,
    stepViews,
    topPages,
    draftsStarted,
    projectsSent,
    quotesSent,
    quotesAccepted,
    quotesRefused,
    conversionRate: projectsSent > 0 ? round2((quotesAccepted / projectsSent) * 100) : 0,
    abandonRate: draftsStarted > 0 ? round2(((draftsStarted - projectsSent) / draftsStarted) * 100) : 0,
    avgBasket: round2(avgBasketRow?.avg_val || 0),
    revenueInvoicesPaid: round2(invoicesPaid.s || 0),
    revenuePurchasesPaid: round2(purchasesPaid.s || 0),
    activeSubsCount: activeSubs.c || 0,
    activeMrrHT: round2(activeSubs.mrr || 0),
    cancelledSubsCount: cancelledSubs.c || 0,
    generalExpenses: round2(generalExpenses || 0),
    projectExpenses: round2(projectExpenses || 0),
    satisfactionCount: satisfactionAvg.c || 0,
    satisfactionRating: satisfactionAvg.avg_rating ? round2(satisfactionAvg.avg_rating) : null,
    topSiteTypes
  };
}

function getAdminAlertsAndSuggestions() {
  const tax = getTaxConfig();
  const legal = getLegalConfig();
  const offers = getOffers(null, false);
  const categories = getAllCategories();
  const alerts = [];
  const suggestions = [];

  for (const o of offers) {
    const fin = computeFinancialSheet(o, tax);
    if (fin.isDeficit && o.active) {
      alerts.push({ level: 'danger', title: `Offre déficitaire : ${o.name}`, detail: `Bénéfice estimé ${fin.estimatedProfitBeforeTax.toFixed(2)} € HT. Ajustez le prix ou les heures estimées.` });
    } else if (fin.marginPct < 20 && o.price_ht > 0 && o.active) {
      alerts.push({ level: 'warn', title: `Marge faible (< 20 %) : ${o.name}`, detail: `Marge actuelle ${fin.marginPct.toFixed(1)} %.` });
    }
    if (o.validation_status === 'À COMPLÉTER') {
      alerts.push({ level: 'info', title: `Fiche à compléter : ${o.name}`, detail: 'Statut À COMPLÉTER — non publiée sur les pages publiques.' });
    }
    if (o.last_verified_at) {
      const days = Math.floor((Date.now() - new Date(o.last_verified_at).getTime()) / 86400000);
      if (days > 90) alerts.push({ level: 'warn', title: `Tarif ancien (> 90 j.) : ${o.name}`, detail: `Dernière vérification : ${o.last_verified_at}` });
    }
  }

  for (const cat of categories) {
    const bmCount = db.prepare('SELECT COUNT(*) AS c FROM market_benchmarks WHERE category_slug = ?').get(cat.slug).c;
    if (bmCount < 5) {
      alerts.push({ level: 'warn', title: `Étude concurrentielle incomplète (${bmCount}/5) : ${cat.name}`, detail: 'Ajoutez au moins 5 relevés concurrents sourcés dans /admin/strategie.' });
    }
  }

  const staleQuotes = db.prepare("SELECT COUNT(*) AS c FROM project_quotes WHERE status = 'envoyé' AND created_at < datetime('now', '-7 days')").get().c;
  if (staleQuotes > 0) alerts.push({ level: 'warn', title: `${staleQuotes} devis en attente depuis +7 jours`, detail: 'Consultez Demandes & projets pour relancer humainement si besoin.' });

  const today = new Date().toISOString().slice(0, 10);
  const expiringPromos = db.prepare("SELECT code, valid_until FROM promotions WHERE active = 1 AND valid_until <= date(?, '+7 days')").all(today);
  for (const pr of expiringPromos) {
    alerts.push({ level: 'info', title: `Promotion proche d’échéance : ${pr.code}`, detail: `Fin prévue le ${pr.valid_until}.` });
  }

  if (!legal.legal_siren || !legal.legal_address || !legal.legal_host_name || !legal.legal_mediator_name) {
    alerts.push({ level: 'danger', title: 'Informations légales / médiation à compléter avant mise en production', detail: 'SIREN, adresse, hébergeur ou médiateur manquants dans /admin/conformite.' });
  }

  // Suggestions basées uniquement sur les données réelles (sans aucune action automatique)
  const funnel = getFunnelStats();
  if (funnel.draftsStarted >= 3 && funnel.abandonRate > 40) {
    suggestions.push(`Taux d’abandon configurateur observé à ${funnel.abandonRate}% (${funnel.draftsStarted - funnel.projectsSent} brouillon(s) non finalisé(s)) : vérifier l’étape la plus quittée dans les indicateurs.`);
  }
  const packsReady = getPacks(true).length;
  if (packsReady > 0) {
    suggestions.push(`${packsReady} pack(s) rentable(s) prêt(s) à mettre en avant : vérifier leur visibilité depuis /tarifs et l’étape 6 du configurateur.`);
  }
  if (funnel.topSiteTypes.length > 0) {
    suggestions.push(`Format le plus demandé actuellement : « ${funnel.topSiteTypes[0].site_type} » (${funnel.topSiteTypes[0].c} demande(s)). Prioriser ses démos sur la page d’accueil.`);
  }
  if (!suggestions.length) {
    suggestions.push('Aucune anomalie critique sur vos conversions actuelles. Poursuivez la mise à jour régulière des relevés concurrentiels.');
  }

  return { alerts, suggestions };
}

function round2(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

const PRICING_TO_OFFER_CODE = {
  site_essentiel: 'vitrine-essentielle',
  site_pro: 'pro-essentielle',
  site_ecommerce: 'ecom-essentielle',
  site_premium: 'sur-mesure-etude',
  maint_essentielle: 'maint-essentielle',
  maint_pro: 'maint-pro',
  maint_premium: 'maint-premium',
  plan_starter: 'plan-starter',
  plan_pro: 'plan-pro',
  plan_business: 'plan-business',
  service_logo_simple: 'opt-logo',
  service_seo_base: 'opt-seo',
  redaction_page: 'opt-redaction'
};

const OFFER_CODE_TO_PRICING = Object.fromEntries(
  Object.entries(PRICING_TO_OFFER_CODE).map(([k, v]) => [v, k])
);

function syncPricingToCommercialCatalog(newPricing, user = null, reason = 'Mise à jour depuis Tarifs & options') {
  for (const [pkey, code] of Object.entries(PRICING_TO_OFFER_CODE)) {
    if (newPricing[pkey] === undefined) continue;
    const val = round2(Number(newPricing[pkey]));
    if (!Number.isFinite(val) || val < 0) continue;
    const existing = db.prepare('SELECT id, code, name, price_ht FROM catalog_offers WHERE code = ?').get(code);
    if (!existing) continue;
    if (round2(existing.price_ht) !== val) {
      recordPriceChange('offer', code, existing.name, existing.price_ht, val, user, reason);
      if (existing.code.startsWith('maint-') || existing.code.startsWith('plan-')) {
        db.prepare("UPDATE catalog_offers SET price_ht = ?, recurring_monthly_ht = ?, recurring_annual_ht = ?, last_verified_at = datetime('now') WHERE code = ?")
          .run(val, val, round2(val * 10), code);
      } else {
        db.prepare("UPDATE catalog_offers SET price_ht = ?, last_verified_at = datetime('now') WHERE code = ?")
          .run(val, code);
      }
    }
  }
}

function syncCommercialOfferToPricing(offerCode, newPriceHT, setPricingFn, syncSiteStudioFn) {
  const pkey = OFFER_CODE_TO_PRICING[offerCode];
  if (pkey && typeof setPricingFn === 'function') {
    setPricingFn(pkey, String(round2(newPriceHT)));
    if (typeof syncSiteStudioFn === 'function') syncSiteStudioFn();
  }
}

const CURRENCY_RATES_REF = {
  EUR: { code: 'EUR', symbol: '€', rate: 1, feePct: 0, label: 'Euro (devise de facturation)', date: '2026-12-01' },
  USD: { code: 'USD', symbol: '$', rate: 1.05, feePct: 2.0, label: 'Dollar US (indicatif — paiement traité en EUR)', date: '2026-12-01' },
  GBP: { code: 'GBP', symbol: '£', rate: 0.83, feePct: 1.0, label: 'Livre sterling (indicative — paiement traité en EUR)', date: '2026-12-01' },
  CHF: { code: 'CHF', symbol: 'CHF', rate: 0.93, feePct: 2.0, label: 'Franc suisse (indicatif — paiement traité en EUR)', date: '2026-12-01' }
};

function convertIndicativeCurrency(amountEur, currencyCode = 'EUR') {
  const cur = CURRENCY_RATES_REF[currencyCode] || CURRENCY_RATES_REF.EUR;
  const eur = round2(Number(amountEur || 0));
  const converted = round2(eur * cur.rate);
  return {
    baseCurrency: 'EUR',
    baseAmount: eur,
    paymentCurrency: 'EUR',
    displayCurrency: cur.code,
    displaySymbol: cur.symbol,
    displayAmount: converted,
    exchangeRate: cur.rate,
    indicativeBankFeePct: cur.feePct,
    rateDate: cur.date,
    note: cur.code === 'EUR'
      ? 'Facturation et règlement en euros (EUR).'
      : `Conversion indicative uniquement (1 EUR ≈ ${cur.rate} ${cur.code} au ${cur.date}) · Facturation réelle en EUR ; d’éventuels frais de change (+${cur.feePct} % env.) peuvent s’appliquer selon votre carte/banque.`
  };
}

function detectOutOfCatalogRequirements({ siteType = '', pagesCount = 0, features = [], services = [] }) {
  const reasons = [];
  if (siteType === 'Site sur mesure' || siteType === 'Autre besoin spécifique') {
    reasons.push('Format sur mesure nécessitant cadrage technique dédié');
  }
  if (pagesCount > 15) reasons.push(`Volume important (${pagesCount} pages demandées > 15 pages standard)`);
  if (features.includes('Espace client') && features.includes('Paiement en ligne') && siteType !== 'Site e-commerce') {
    reasons.push('Combinaison Espace client + Paiement hors boutique standard');
  }
  if (features.length >= 7) reasons.push(`Forte densité fonctionnelle (${features.length} options combinées)`);
  return {
    isOutOfCatalog: reasons.length > 0,
    reasons,
    recommendation: reasons.length > 0
      ? 'Votre configuration sort d’un forfait simple : elle est automatiquement orientée vers un devis personnalisé étudié avant engagement.'
      : 'Configuration compatible avec nos forfaits standards.'
  };
}

function getOrderFinancialSheet(projectId) {
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId);
  if (!project) return null;
  const acceptedQuotes = db.prepare("SELECT * FROM project_quotes WHERE project_id = ? AND status = 'accepté' ORDER BY id DESC").all(projectId);
  const allQuotes = db.prepare('SELECT * FROM project_quotes WHERE project_id = ? ORDER BY id DESC').all(projectId);
  const invoices = db.prepare('SELECT * FROM invoices WHERE user_id = ? ORDER BY id DESC').all(project.user_id)
    .filter(inv => (inv.title || '').includes(`#${project.id}`) || (inv.title || '').toLowerCase().includes((project.name || '').toLowerCase()));
  const expenses = db.prepare('SELECT * FROM project_expenses WHERE project_id = ? ORDER BY id DESC').all(projectId);

  const quotedTotal = acceptedQuotes.length
    ? round2(acceptedQuotes.reduce((s, q) => s + Number(q.total || 0), 0))
    : round2(allQuotes[0]?.total || project.price || 0);
  const invoicedTotal = round2(invoices.reduce((s, inv) => s + Number(inv.total || 0), 0));
  const paidTotal = round2(invoices.reduce((s, inv) => s + (inv.status === 'payée' ? Number(inv.total || 0) : Number(inv.paid || 0)), 0));
  const remainingDue = round2(Math.max(0, (invoicedTotal || quotedTotal) - paidTotal));
  const estPaymentFee = paidTotal > 0 ? round2(paidTotal * 0.015 + 0.25) : 0;
  const recordedExpenses = round2(expenses.reduce((s, e) => s + Number(e.amount || 0), 0));
  const netRealizedBeforeTax = round2(paidTotal - estPaymentFee - recordedExpenses);
  const netProjectedBeforeTax = round2(quotedTotal - (quotedTotal > 0 ? round2(quotedTotal * 0.015 + 0.25) : 0) - recordedExpenses);

  return {
    project,
    acceptedQuotes,
    allQuotes,
    invoices,
    expenses,
    quotedTotal,
    invoicedTotal,
    paidTotal,
    remainingDue,
    estPaymentFee,
    recordedExpenses,
    netRealizedBeforeTax,
    netProjectedBeforeTax
  };
}

module.exports = {
  VALIDATION_STATUSES,
  TAX_REGIMES,
  CURRENCY_RATES_REF,
  PRICING_TO_OFFER_CODE,
  OFFER_CODE_TO_PRICING,
  parseJson,
  seedCommercialDefaults,
  getTaxConfig,
  getLegalConfig,
  computeFinancialSheet,
  simulateScenarios,
  getCategories,
  getAllCategories,
  getOffers,
  getBenchmarks,
  getPacks,
  getPromotions,
  validatePromoCode,
  recordPriceChange,
  getPriceHistory,
  createCommercialCategory,
  syncPricingToCommercialCatalog,
  syncCommercialOfferToPricing,
  convertIndicativeCurrency,
  detectOutOfCatalogRequirements,
  getOrderFinancialSheet,
  trackEvent,
  getFunnelStats,
  getAdminAlertsAndSuggestions
};
