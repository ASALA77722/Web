// Préférences d'accessibilité, thèmes, lecture confortable et bilinguisme FR / EN.
const { parseCookies } = require('./lib');

function getPrefs(req) {
  const cookies = parseCookies(req);
  const qLang = req.query && typeof req.query.lang === 'string' ? req.query.lang : '';
  const lang = (qLang === 'en' || qLang === 'fr') ? qLang : (cookies.lang === 'en' ? 'en' : 'fr');
  const theme = cookies.theme === 'dark' ? 'dark' : 'light';
  const reading = cookies.read === 'large' ? 'large' : 'normal';
  const motion = cookies.motion === 'off' ? 'off' : 'on';
  return { lang, theme, reading, motion };
}

function generateLocalText(type, sujet, benefice, lang = 'fr') {
  const s = sujet.trim();
  const b = (benefice || '').trim();
  if (lang === 'en') {
    const ben = b || 'clear quality and dependable support';
    if (type === 'description') {
      return `${s} — Crafted for people looking for ${ben}.\n\n` +
        `• Key advantage: ${ben}\n` +
        `• Built for: everyday simplicity and lasting reliability\n` +
        `• Recommended call to action: Discover ${s} and request a personal quotation today.`;
    }
    if (type === 'seo') {
      const seoTitle = `${s} | ${b ? b + ' — ' : ''}Quality & Clarity`.slice(0, 65);
      const seoDesc = `Discover ${s}: ${ben}. Clear guidance, attentive service and quick contact.`;
      return `Suggested SEO title (${seoTitle.length} chars):\n${seoTitle}\n\n` +
        `Meta description (${seoDesc.length} chars):\n${seoDesc}\n\n` +
        `Suggested keywords: ${s}, ${b || 'service'}, quote, booking, quality`;
    }
    if (type === 'idees') {
      return `5 content ideas for ${s} (${b || 'local clients'}):\n` +
        `1. Behind the scenes: how we prepare ${s} step by step.\n` +
        `2. Frequently asked question: what clients ask before choosing ${s}.\n` +
        `3. Real benefit: why ${b || 'trusted craftsmanship'} makes a real difference.\n` +
        `4. Client story: a concrete problem solved cleanly.\n` +
        `5. Simple invitation: how to book or ask a question in two minutes.`;
    }
    if (type === 'reponse') {
      const tone = b || 'warm and reassuring';
      return `Suggested reply (${tone} tone):\n\n` +
        `Hello,\n\nThank you very much for reaching out regarding « ${s} ».\n` +
        `We would be delighted to look at your request carefully and guide you clearly through the next step, at your own pace.\n` +
        `Please let us know what time or contact method suits you best.\n\nWarm regards,`;
    }
    return '';
  }

  const ben = b || 'simplicité, fiabilité et gain de temps';
  if (type === 'description') {
    return `${s} — Pensé pour vous offrir ${ben}.\n\n` +
      `• Point fort : ${ben}\n` +
      `• Idéal pour : votre activité au quotidien\n` +
      `• Appel à l’action conseillé : Découvrez ${s} dès maintenant et demandez votre devis personnalisé.`;
  }
  if (type === 'seo') {
    const seoTitle = `${s} | ${b ? b + ' - ' : ''}Solution professionnelle`.slice(0, 65);
    const seoDesc = `Découvrez ${s} : ${ben}. Accompagnement clair, devis détaillé et mise en œuvre rapide.`;
    return `Titre SEO conseillé (${seoTitle.length} car.) :\n${seoTitle}\n\n` +
      `Méta-description (${seoDesc.length} car.) :\n${seoDesc}\n\n` +
      `Mots-clés suggérés : ${s}, ${b || 'service'}, devis, accompagnement`;
  }
  if (type === 'idees') {
    return `5 idées de publications pour ${s} (${b || 'clients'}):\n` +
      `1. Les coulisses de ${s} : comment nous travaillons concrètement.\n` +
      `2. Avant / Après : le problème résolu pour un client.\n` +
      `3. Réponse à la question la plus posée sur ${s}.\n` +
      `4. Ce qui fait la différence avec ${b || 'un accompagnement humain'}.\n` +
      `5. Offre découverte ou prise de rendez-vous en 2 minutes.`;
  }
  if (type === 'reponse') {
    const tone = b || 'professionnel et chaleureux';
    return `Proposition de réponse (${tone}) :\n\n` +
      `Bonjour,\n\nMerci beaucoup pour votre message concernant « ${s} ».\n` +
      `Nous prenons bien en compte votre demande et restons disponibles pour vous proposer la solution la plus adaptée.\n` +
      `N’hésitez pas à nous indiquer le créneau qui vous convient pour en échanger.\n\nBien cordialement,`;
  }
  return '';
}

// Dictionnaire exact FR -> EN pour les pages publiques, le configurateur, l'espace client et l'administration.
const RAW_PHRASES = [
  // En-tête, navigation, accessibilité et pied de page
  ['Aller au contenu', 'Skip to main content'],
  ['Navigation principale', 'Main navigation'],
  ['Navigation de l’espace', 'Workspace navigation'],
  ['Mon espace invité', 'Guest workspace'],
  ['Accéder à la démo', 'Open demo'],
  ['Commencer gratuitement', 'Start for free'],
  ['Démo temporaire sans connexion : session invitée, données non récupérables et susceptibles d’être effacées. Ne saisissez aucune donnée réelle de client.', 'Temporary demo without login: guest session, data is temporary and may be cleared. Do not enter real customer data.'],
  ['Mode jour', 'Day mode'],
  ['Mode nuit', 'Night mode'],
  ['Texte agrandi', 'Large text'],
  ['Texte normal', 'Normal text'],
  ['A+ Texte agrandi', 'A+ Large text'],
  ['Basculer entre mode jour clair et mode nuit', 'Switch between Day light mode and Night dark mode'],
  ['Agrandir ou réduire la taille du texte', 'Increase or decrease text size'],
  ['Animations en pause', 'Animations paused'],
  ['Mettre les animations en pause', 'Pause animations'],
  ['Activer les animations', 'Resume animations'],
  ['Animations réduites par les préférences de votre appareil', 'Animations reduced by your device settings'],
  ['Ouvrir le menu', 'Open menu'],
  ['Accueil', 'Home'],
  ['Fonctionnalités', 'Features'],
  ['Création de site', 'Website Builder'],
  ['Solutions', 'Solutions'],
  ['Outils de texte', 'Text Tools'],
  ['Outils', 'Tools'],
  ['Tarifs', 'Pricing'],
  ['Partenaires', 'Partners'],
  ['Mon espace', 'My Workspace'],
  ['Abonnement', 'Subscription'],
  ['Connexion', 'Sign in'],
  ['Déconnexion', 'Sign out'],
  ['Inscription', 'Sign up'],
  ['Tous les outils essentiels pour créer, développer et gérer votre activité au même endroit.', 'All the essential tools to build, organise and run your business in one calm place.'],
  ['Conditions générales', 'Terms of Service'],
  ['Politique de confidentialité', 'Privacy Policy'],
  ['Confidentialité', 'Privacy'],
  ['Mentions légales', 'Legal Notice'],
  ['Gestion des cookies', 'Cookie Settings'],
  ['Les liens partenaires sont signalés « lien affilié » lorsqu’ils le sont.', 'Partner links are clearly labelled “affiliate link” when applicable.'],
  ['Produit', 'Product'],
  ['Aide', 'Help'],
  ['Légal', 'Legal'],
  ['Assistance', 'Support'],
  ['Questions fréquentes', 'Frequently Asked Questions'],
  ['Configurateur de site', 'Website Builder'],

  // Accueil & sections éditoriales
  ['L’ESPACE DE VOTRE ACTIVITÉ', 'YOUR BUSINESS WORKSPACE'],
  ['Les grandes idées méritent', 'Great ideas deserve'],
  ['un espace.', 'a calm home.'],
  ['Les grandes idées méritent un espace.', 'Great ideas deserve a calm home.'],
  ['Clients, devis, réservations, projets et création de site. Choisissez les outils adaptés à votre activité.', 'Clients, quotes, bookings, documents and website creation. Use only the tools you need, at your own pace.'],
  ['Découvrir la plateforme', 'Explore the workspace'],
  ['Choisir un service', 'Choose a service'],
  ['UN POINT DE DÉPART, DES POSSIBILITÉS À EXPLORER', 'ONE CLEAR STARTING POINT, EASY TO READ AND USE'],
  ['VOTRE ESPACE DE TRAVAIL', 'YOUR WORKSPACE'],
  ['VOTRE ESPACE', 'YOUR WORKSPACE'],
  ['VUE D’ENSEMBLE', 'OVERVIEW'],
  ['Bonjour, créateur.', 'Welcome to your studio.'],
  ['Votre activité prend forme.', 'Everything stays neatly organised.'],
  ['PROJETS DE SITE', 'SITE PROJECTS'],
  ['Mon projet de site', 'My website project'],
  ['En préparation', 'In preparation'],
  ['UN SEUL ESPACE. TOUTE VOTRE VISION.', 'ONE PLACE. CLEAR VISIBILITY.'],
  ['APERÇU ILLUSTRATIF', 'ILLUSTRATIVE PREVIEW'],
  ['CONÇU POUR LES IDÉES QUI AVANCENT', 'DESIGNED FOR CLARITY & PEACE OF MIND'],
  ['CRÉER', 'BUILD'],
  ['ORGANISER', 'ORGANISE'],
  ['ÉVOLUER', 'GROW'],
  ['FAIRE DÉFILER', 'SCROLL DOWN'],
  ['01 / L’ESSENTIEL', '01 / CLARITY FIRST'],
  ['Moins de dispersion.', 'Less clutter.'],
  ['Plus de possibilités.', 'More peace of mind.'],
  ['Un espace pour donner forme à vos idées et garder l’essentiel à portée de main.', 'A calm space built to be readable, reassuring and easy to use every day.'],
  ['PENSÉ POUR LE CONFORT DE LECTURE', 'BUILT FOR EFFORTLESS READING'],
  ['Simple, lisible et rassurant à tout âge.', 'Clear, calm and comfortable for every generation.'],
  ['Nous avons soigné chaque contraste, agrandi les textes par défaut et supprimé le jargon inutile afin que chacun puisse travailler sereinement, en français comme en anglais.', 'High contrast, generous default font sizes, plain words and bilingual French/English controls ensure everyone feels comfortable from the very first click.'],
  ['Lecture confortable A+', 'Comfortable A+ reading'],
  ['Polices généreuses, boutons larges et passage instantané en mode Jour clair ou Texte agrandi.', 'Generous typography, large buttons, instant Day/Night contrast and a Large Text mode.'],
  ['Un parcours guidé pas à pas', 'Step-by-step guidance'],
  ['Chaque rubrique vous explique clairement où vous êtes et comment revenir en arrière.', 'Clear breadcrumbs, plain instructions and preview pages without complicated downloads.'],
  ['Maîtrise totale de vos données', 'You stay in control'],
  ['Exportez toutes vos informations en un clic ou supprimez votre compte quand vous le souhaitez.', 'Download your entire workspace as JSON anytime, or delete your account when you decide.'],
  ['Un environnement serein pour préparer vos projets et documents sans distraction.', 'A calm environment to prepare your projects and documents without distraction.'],
  ['COMMENT COMMENCER', 'HOW IT WORKS'],
  ['Trois étapes simples pour démarrer sereinement.', 'Three simple steps to get started smoothly.'],
  ['1. Choisissez un outil ou configurez votre site', '1. Pick an everyday tool or start your website'],
  ['Commencez par un client, un devis ou les 12 étapes simples de votre projet web.', 'Start with a contact, a quote draft, a booking link or the 12-step site guide.'],
  ['2. Préparez et vérifiez à votre rythme', '2. Prepare and review at your own pace'],
  ['Enregistrez vos brouillons, prévisualisez votre site directement à l’écran et gardez tout sous la main.', 'Save drafts safely, preview pages directly in your browser and keep everything organised.'],
  ['3. Partagez et exportez quand vous êtes prêt', '3. Share and export whenever you are ready'],
  ['Envoyez un lien de réservation ou de proposition, ou exportez vos documents et données à tout moment.', 'Share a booking calendar or proposal link, or export your documents and HTML anytime.'],
  ['VOS BESOINS / VOS OUTILS', 'YOUR NEEDS / YOUR TOOLS'],
  ['Par quoi voulez-vous', 'Where would you like'],
  ['commencer ?', 'to begin?'],
  ['Choisissez librement : chaque service ouvre l’outil correspondant. Les fonctions encore incomplètes sont indiquées.', 'Pick any module below to get started. Areas still without external payment or legal certification are clearly marked.'],
  ['Clients et prospects', 'Clients & contacts'],
  ['Contacts, notes et suivi manuel', 'Contacts, notes and manual follow-ups'],
  ['Brouillons à vérifier avant émission', 'Structured drafts with live totals'],
  ['Brouillons non conformes à vérifier', 'Unissued invoice drafts for preparation'],
  ['Demandes et disponibilités en UTC, sans paiement', 'Public booking requests & UTC hours'],
  ['Projets et tâches', 'Projects & tasks'],
  ['Suivi de vos actions et échéances', 'Actions, progress tracking and deadlines'],
  ['Catalogue de produits', 'Product catalogue'],
  ['Catalogue interne, sans vente en ligne', 'Internal inventory & orders (no online checkout)'],
  ['Modèles locaux, sans IA externe', 'Local structured templates (no external AI)'],
  ['Notes et documents texte dans votre espace', 'Categorised notes, contracts & procedures'],
  ['Studio graphique', 'Visual Studio'],
  ['Outils de création disponibles dans l’espace', 'Design cards & banners and export PNG visuals'],
  ['Projet en 12 étapes, publication non intégrée', '12-step planner & visual section editor'],
  ['Le site est en cours de développement : les paiements réels et les abonnements ne sont pas disponibles.', 'Notice: online payments, live hosting publication and paid subscriptions are not enabled.'],
  ['Voir toutes les fonctionnalités et leurs limites', 'See all features and honest scope'],
  ['02 / CRÉATION DE SITE', '02 / WEBSITE BUILDER'],
  ['Votre vision.', 'Your vision.'],
  ['Votre point de départ.', 'Made simple.'],
  ['Du premier choix à la demande de devis, construisez votre projet à votre rythme.', 'From your first idea to a structured project plan and visual sections, build at your own rhythm.'],
  ['Explorer le configurateur', 'Open the website builder'],
  ['12 ÉTAPES GUIDÉES', '12 GUIDED STEPS'],
  ['ESTIMATION DÉTAILLÉE', 'DETAILED ESTIMATE'],
  ['CAPTURE DU CONFIGURATEUR · EXEMPLE DE PROJET', 'WEBSITE BUILDER PREVIEW · SAMPLE PROJECT'],
  ['VOTRE PROJET / CONFIGURATEUR', 'YOUR PROJECT / BUILDER'],
  ['VOTRE PASSEPORT', 'YOUR PROJECT PASSPORT'],
  ['Une idée plus claire de votre projet.', 'A clearer picture of your project.'],
  ['03 / OUTILS DE TEXTE', '03 / WRITING TOOLS'],
  ['Des mots pour', 'Clear words'],
  ['aller plus loin.', 'to go further.'],
  ['Descriptions, idées et réponses : des modèles de texte locaux pour vous aider à démarrer.', 'Product descriptions, SEO titles, content ideas and polite client replies generated locally.'],
  ['Découvrir les outils', 'Explore writing tools'],
  ['Sans IA externe : les textes sont générés à partir de modèles.', 'Local deterministic templates only — no external AI service.'],
  ['UN PREMIER BROUILLON', 'A HELPFUL FIRST DRAFT'],
  ['« Présentez votre activité avec des mots qui vous ressemblent. »', '“Present your business in clear words that feel genuinely yours.”'],
  ['MODÈLES LOCAUX', 'LOCAL TEMPLATES'],
  ['04 / AU QUOTIDIEN', '04 / EVERYDAY MANAGEMENT'],
  ['Tout ce qui compte,', 'Everything essential,'],
  ['au même endroit.', 'in one calm place.'],
  ['Clients, projets, documents : retrouvez les outils essentiels dans votre espace.', 'Clients, quotes, bookings, documents and tasks: your everyday desk, clearly organised.'],
  ['Visiter mon espace', 'Open my workspace'],
  ['VOTRE ACTIVITÉ', 'YOUR ACTIVITY'],
  ['Projets & tâches', 'Projects & tasks'],
  ['Clients & suivi', 'Clients & follow-ups'],
  ['Documents & devis', 'Documents & quotes'],
  ['APERÇU ILLUSTRATIF · FONCTIONS EN COURS DE DÉVELOPPEMENT', 'ILLUSTRATIVE PREVIEW · INTERNAL WORKSPACE TOOLS'],
  ['VOTRE PROCHAINE ÉTAPE', 'YOUR NEXT STEP'],
  ['À vous de', 'Ready for'],
  ['créer la suite.', 'your next step.'],
  ['Une idée suffit pour commencer.', 'One idea is enough to get started.'],
  ['Créer mon projet', 'Start my project'],
  ['Votre passeport de projet rassemble vos réponses et une estimation indicative. Paiements réels, publication de sites et abonnements payants ne sont pas disponibles.', 'Your project passport summarises your answers and an indicative estimate. Real online payments, automated site hosting and paid subscriptions are not active.'],
  ['Voir les tarifs et disponibilités', 'View indicative pricing'],

  // Pages publiques : Fonctionnalités, Tarifs, Choisir, Solutions, Outils, Partenaires, FAQ, Contact, Légal
  ['Les outils sont en cours de développement ; les fonctions et intégrations indisponibles sont signalées.', 'Tools are actively developed; unavailable external payment or publishing integrations are clearly noted.'],
  ['Création web', 'Website creation'],
  ['Définissez votre site en 12 étapes guidées.', 'Define your website in 12 simple guided steps.'],
  ['Estimation détaillée, points à préparer et plan d’action adapté à vos réponses.', 'Detailed estimate, checklist and action plan tailored to your answers.'],
  ['Modifiez les sections de votre projet, utilisez des blocs prêts et prévisualisez le résultat.', 'Edit project sections, add 1-click template blocks and preview directly in your browser.'],
  ['Bibliothèque de modèles', 'Design direction library'],
  ['Six directions graphiques indicatives, non des modèles prêts à publier.', 'Six indicative visual directions to guide your project style.'],
  ['Gestion des pages', 'Page planning'],
  ['Sélectionnez les pages de votre site (accueil, services, contact…).', 'Select the pages for your website (home, services, contact…).'],
  ['Prévisualisation responsive', 'Responsive preview'],
  ['Aperçu ordinateur, mobile et plein écran directement dans votre navigateur.', 'Desktop, mobile and full-screen preview directly in your browser.'],
  ['Publication', 'Publishing'],
  ['Non disponible : export HTML manuel disponible, publication automatique à développer.', 'Live hosting is not integrated: manual HTML export and browser preview are included.'],
  ['Outils de texte sans IA', 'Writing tools (local templates)'],
  ['Assistant rédactionnel', 'Copywriting assistant'],
  ['Génération locale de descriptions et de textes.', 'Local generation of clear descriptions and presentations.'],
  ['Descriptions commerciales et présentations.', 'Clear commercial descriptions and business introductions.'],
  ['Aide au référencement', 'SEO review helper'],
  ['Vérification de vos titres et descriptions SEO.', 'Check the length and clarity of your SEO titles and descriptions.'],
  ['Vérification de vos titres et descriptions.', 'Check title and meta description length cleanly.'],
  ['Aide commerciale', 'Client reply helper'],
  ['Modèles de réponses et de relances clients.', 'Polite templates for client replies and follow-ups.'],
  ['Génération d’idées', 'Idea generator'],
  ['Générateur d’idées', 'Idea generator'],
  ['Idées de contenu pour vos réseaux sociaux.', 'Content ideas for newsletters and social posts.'],
  ['Gestion d’entreprise', 'Business administration'],
  ['Clients, notes et suivi des prospects.', 'Client records, notes and manual prospect follow-ups.'],
  ['Préparez un brouillon détaillé ; suivi manuel et vérification nécessaires.', 'Prepare detailed quote drafts with VAT calculation and printable preview.'],
  ['Crédits pour des modèles déterministes locaux, sans IA externe. Les packs ne sont pas achetables.', 'Credits for local deterministic templates (no external AI). Packs cannot be purchased.'],
  ['Créez des brouillons à faire vérifier avant émission.', 'Prepare unissued invoice drafts to review before formal billing.'],
  ['Suivez vos projets internes, tâches et échéances.', 'Track internal projects, task checklists and UTC deadlines.'],
  ['Centralisez vos documents.', 'Organise notes, procedures and contracts in one place.'],
  ['Pages sectorielles et métadonnées optimisées.', 'Industry pages and clear metadata.'],
  ['Analyses', 'Analytics'],
  ['Tableau de bord financier réservé à l’administration.', 'Financial overview reserved for administrators.'],
  ['Commerce', 'Commerce & Bookings'],
  ['Produits, stocks et commandes.', 'Internal catalogue, stock tracking and manual orders.'],
  ['Demandes publiques, disponibilités hebdomadaires UTC et suivi des rendez-vous.', 'Public booking requests, weekly UTC availability and appointment tracking.'],
  ['Catalogue indicatif de partenaires, sans achat intégré.', 'Curated partner directory (no integrated checkout).'],
  ['Ouvrir', 'Open'],
  ['Utiliser', 'Use tool'],

  ['UNE VISION CLAIRE / TARIFS', 'TRANSPARENT OVERVIEW / PRICING'],
  ['À chaque idée,', 'For every idea,'],
  ['son point de départ.', 'a clear starting point.'],
  ['Des repères pour imaginer votre projet. Chaque estimation reste à confirmer.', 'Clear benchmarks to help you plan your project. Every estimate remains indicative.'],
  ['Comparer selon mon budget', 'Compare by budget'],
  ['Les prix sont indicatifs et administrables, pas des offres achetables. Abonnements, maintenance et achat de crédits sont indisponibles ; une demande de site n’engage aucun paiement.', 'All figures shown are indicative estimates, not purchasable checkouts. Subscriptions, maintenance plans and credit packs are disabled; submitting a project inquiry entails no payment.'],
  ['Création de sites', 'Website creation'],
  ['Abonnements', 'Plans'],
  ['Crédits de texte', 'Text credits'],
  ['Services complémentaires', 'Additional services'],
  ['Options de site & services complémentaires', 'Website options & additional services'],
  ['Une base qui évolue avec vos choix.', 'A base estimate that adapts as you select options.'],
  ['Des offres envisagées, sans souscription actuellement.', 'Planned tiers — online subscription is currently disabled.'],
  ['Prestations mensuelles envisagées, non disponibles.', 'Planned monthly maintenance — currently unavailable.'],
  ['Modèles de texte locaux, sans intelligence artificielle externe ; achat indisponible.', 'Local writing templates without external AI; credit purchases are disabled.'],
  ['Des repères pour composer votre projet.', 'Helpful guide figures when planning your website.'],
  ['Une idée en tête ?', 'Have an idea in mind?'],
  ['Commençons par la définir ensemble.', 'Let us outline it clearly step by step.'],
  ['ESTIMATION INDICATIVE', 'INDICATIVE ESTIMATE'],
  ['Découvrir les détails', 'View details'],
  ['En savoir plus', 'Learn more'],
  ['Essentiel', 'Essential'],
  ['Professionnel', 'Professional'],
  ['Gratuit', 'Free'],
  ['Sur devis', 'Custom quote'],
  ['Pour une présence simple.', 'For a clear, focused web presence.'],
  ['Pour présenter votre activité.', 'To showcase your business clearly.'],
  ['Pour un projet sur mesure.', 'For a bespoke multi-page website.'],
  ['Pour préparer une boutique.', 'To prepare an online catalogue or shop.'],
  ['Pour découvrir l’espace.', 'To explore the workspace freely.'],
  ['Une offre envisagée.', 'Planned tier.'],
  ['Pour les besoins spécifiques.', 'For bespoke requirements.'],
  ['Une maintenance envisagée.', 'Planned care plan.'],
  ['Pour les modèles de texte.', 'For local text generation templates.'],
  ['Base de 1 page', '1-page base'],
  ['Base de 5 pages', '5-page base'],
  ['Base indicative de 10 pages', 'Indicative 10-page base'],
  ['Estimation personnalisable', 'Customisable estimate'],
  ['Périmètre à définir', 'Scope to be confirmed'],
  ['Fonctionnalités à définir', 'Features to be defined'],
  ['20 crédits de texte initiaux', '20 starter text credits'],
  ['Prix indicatif', 'Indicative price'],
  ['Souscription indisponible', 'Subscription unavailable'],
  ['Service indisponible', 'Service unavailable'],
  ['Achat indisponible', 'Purchase unavailable'],
  ['Montant indicatif', 'Indicative amount'],
  ['Périmètre à confirmer', 'Scope to be confirmed'],
  ['Page supplémentaire', 'Additional page'],
  ['Rédaction d’une page', 'Copywriting per page'],
  ['Refonte graphique', 'Visual redesign'],
  ['Paiement en ligne', 'Online payment'],
  ['Espace client', 'Client portal'],
  ['Multilingue', 'Multilingual'],
  ['Supplément au prix de base.', 'Added to the base estimate.'],
  ['Au-delà des pages incluses dans la base.', 'Beyond the pages included in the base.'],
  ['Prestation à confirmer.', 'Service scope to be confirmed.'],
  ['Pages et options tarifées s’ajoutent au prix de base. TVA, frais de domaine et d’hébergement externes à confirmer.', 'Extra pages and paid options add to the base figure. VAT, domain and hosting fees are separate and to be confirmed.'],
  ['Pages et options tarifées ajoutées à la base. TVA, domaine, hébergement et périmètre à confirmer.', 'Extra pages and options add to the base price. VAT, domain, hosting and final scope to be confirmed.'],
  ['Portfolio et site de réservation utilisent aussi cette base. Les options sont ajoutées ; leur inclusion est à confirmer.', 'Portfolio and booking sites also use this base. Selected options are added separately.'],
  ['Le montant affiché est une base indicative, pas un devis final pour un projet sur mesure.', 'Displayed amount is an indicative baseline, not a binding bespoke quotation.'],
  ['Boutique et paiement en ligne sont des options tarifées ajoutées à la base. Publication et paiement réels non intégrés.', 'Shop and online checkout are optional items added to the base. Live payment/publishing are not active.'],
  ['Fonctions en cours de développement. Aucune carte bancaire demandée.', 'Features under active development. No payment card required.'],
  ['Les quotas et conditions restent à définir. Aucun abonnement payant ne peut être souscrit actuellement.', 'Quotas and terms are to be confirmed. Paid plans cannot be subscribed right now.'],
  ['Offre non disponible actuellement ; les conditions restent à définir.', 'Not currently available; terms to be confirmed.'],
  ['Le périmètre, les délais et les conditions restent à définir. Aucun achat possible actuellement.', 'Scope and response times to be confirmed. Not currently purchasable.'],
  ['Les options tarifées du configurateur s’ajoutent à la base ; rédaction et refonte ne sont pas calculées automatiquement.', 'Priced configurator options add to the base; copywriting and redesign are quoted separately.'],
  ['/ mois', '/ month'],

  // Secteurs & pages solutions
  ['Restaurant', 'Restaurant'],
  ['Artisan', 'Craftsperson / Trades'],
  ['Coiffeur', 'Hair Salon'],
  ['Garage', 'Auto Garage'],
  ['Entreprise de services', 'Service Business'],
  ['Immobilier', 'Real Estate'],
  ['Santé et bien-être', 'Health & Wellness'],
  ['santé et bien-être', 'health & wellness'],
  ['entreprise de services', 'service businesses'],
  ['coiffeur', 'hair salons'],
  ['artisan', 'trades & craftspeople'],
  ['garage', 'auto garages'],
  ['boutique', 'shops & retail'],
  ['immobilier', 'real estate'],
  ['association', 'associations'],
  ['consultant', 'consultants'],
  ['photographe', 'photographers'],
  ['restaurant', 'restaurants'],
  ['Création de site internet pour autre', 'Website creation for any other industry'],
  ['Association', 'Non-profit / Association'],
  ['Consultant', 'Consultant'],
  ['Photographe', 'Photographer'],
  ['Autre', 'Other'],
  ['Solutions par secteur', 'Solutions by industry'],
  ['← Solutions', '← Solutions'],
  ['Un site clair, lisible et adapté à votre activité, configuré en quelques minutes puis personnalisable dans votre espace.', 'A clear, readable website tailored to your field, configured in minutes and easy to edit in your workspace.'],
  ['Chaque bloc est modulable ensuite dans l’éditeur.', 'Every section remains editable later inside the visual editor.'],
  ['Le périmètre exact et les intégrations sont à confirmer dans le devis.', 'Final scope and third-party integrations are confirmed in the written quote.'],
  ['Accéder à mon espace', 'Open my workspace'],
  ['Création de site internet pour', 'Website creation for'],
  ['pages essentielles, formulaire de contact et structure SEO.', 'essential pages, contact form and clear SEO structure.'],

  // Outils publics, Partenaires, FAQ, Contact, Auth
  ['Nos assistants fonctionnent en', 'Our writing tools work in'],
  ['mode local', 'local template mode'],
  ['(sans modèle IA externe) : ils génèrent des textes structurés à partir de vos informations. Aucun coût d’API surprise, chaque génération consomme 1 crédit.', '(no external AI): they build structured drafts straight from your details. No surprise API fees; each generation uses 1 credit.'],
  ['Ces outils utilisent des modèles de texte simples, pas une intelligence artificielle. Aucun fournisseur IA n’est intégré.', 'These tools use straightforward deterministic templates, not external AI services.'],
  ['Partenaires & marketplace', 'Partners & Directory'],
  ['Services de partenaires sélectionnés. Les liens marqués « lien affilié » peuvent générer une commission pour la plateforme, uniquement lorsque le programme le prévoit.', 'Selected partner services. Links labelled “affiliate link” may earn a referral fee only when confirmed by the provider.'],
  ['Aucun partenaire publié pour le moment. Les offres partenaires apparaîtront ici dès leur validation.', 'No partner listings published yet. Verified partner offerings will appear here.'],
  ['Comment créer mon site ?', 'How do I create my website?'],
  ['Utilisez le configurateur en 12 étapes, puis envoyez votre demande de devis depuis votre espace.', 'Follow the 12-step website builder or create a quick site project directly in the visual editor.'],
  ['Comment payer ?', 'How does payment work?'],
  ['Le paiement en ligne et les abonnements ne sont pas intégrés.', 'Online payments and paid subscriptions are not enabled on this platform.'],
  ['Comment annuler ?', 'How can I cancel?'],
  ['La gestion des abonnements n’est pas encore disponible.', 'Paid subscriptions are currently disabled so no recurring charges occur.'],
  ['Mes données sont-elles en sécurité ?', 'Is my data kept safe?'],
  ['Mots de passe hachés, sessions signées, accès administrateur séparé. Voir la politique de confidentialité.', 'Passwords are salted and hashed with scrypt, sessions are HMAC-signed, and you can export or delete your data anytime.'],
  ['Pour toute question, créez une demande d’assistance depuis votre espace (gratuit), ou écrivez-nous via le formulaire ci-dessous.', 'For any question, open a free support request inside your workspace or send us a message below.'],
  ['Message enregistré. Aucune notification email automatique n’est envoyée.', 'Message saved. Note: no automatic email notification is sent.'],

  // Auth / Inscription / Connexion
  ['Créer mon compte gratuitement', 'Create my free account'],
  ['Se connecter', 'Sign in'],
  ['S’inscrire gratuitement', 'Sign up for free'],
  ['S’inscrire', 'Create account'],
  ['Pas encore de compte ?', 'Don’t have an account yet?'],
  ['Mot de passe oublié ?', 'Forgot your password?'],
  ['Mot de passe (8 caractères min.)', 'Password (8 characters minimum)'],
  ['Nouveau mot de passe (8 caractères minimum)', 'New password (8 characters minimum)'],
  ['Mot de passe actuel', 'Current password'],
  ['Mot de passe', 'Password'],
  ['Adresse email', 'Email address'],
  ['20 crédits de texte offerts à l’inscription. Aucune carte bancaire demandée.', '20 free text credits included on sign-up. No payment card required.'],
  ['Email ou mot de passe incorrect.', 'Incorrect email address or password.'],
  ['Compte créé, vous pouvez vous connecter.', 'Account created — you can now sign in.'],

  // Configurateur 12 étapes
  ['Une idée prend forme.', 'Bring your website idea to life.'],
  ['VOTRE BUDGET', 'YOUR ESTIMATE'],
  ['Estimation actuelle', 'Current estimate'],
  ['Choisissez un type de site', 'Choose a site type'],
  ['Voir le récapitulatif', 'View breakdown'],
  ['Prix selon les choix enregistrés.', 'Calculated from your saved choices.'],
  ['Montant partiel indicatif. Fonctionnalités non chiffrées, rédaction, TVA et frais externes : sur devis ou à confirmer, non inclus.', 'Partial indicative total. Unpriced options, copywriting, VAT and third-party fees are quoted separately.'],
  ['Vos réponses sont enregistrées en cliquant sur Continuer. Les modifications non enregistrées sont perdues si vous quittez la page.', 'Your answers are saved each time you click Continue. Unsaved changes on the current screen are lost if you leave.'],
  ['Mode invité : réponses temporaires, elles peuvent être effacées après une mise en veille.', 'Guest mode: temporary session — data may be cleared after server idle sleep.'],
  ['Continuer →', 'Continue →'],
  ['← Retour', '← Back'],
  ['Envoyer ma demande', 'Submit project request'],
  ['Activité', 'Industry'],
  ['Objectif', 'Objective'],
  ['Type de site', 'Website type'],
  ['Identité visuelle', 'Visual identity'],
  ['Modèle graphique', 'Visual style'],
  ['Contenu', 'Content readiness'],
  ['Référencement', 'SEO & Location'],
  ['Domaine & hébergement', 'Domain & hosting'],
  ['Récapitulatif', 'Summary'],
  ['Demande de devis', 'Submit request'],
  ['Votre activité', 'Your industry'],
  ['Objectif du site', 'Website goal'],
  ['Pages souhaitées', 'Desired pages'],
  ['Direction graphique', 'Visual direction'],
  ['Nom du projet', 'Project name'],
  ['Site vitrine', 'Brochure site'],
  ['Site professionnel', 'Business website'],
  ['Site e-commerce', 'E-commerce website'],
  ['Site de réservation', 'Booking website'],
  ['Site sur mesure', 'Bespoke website'],
  ['Connectez-vous ou créez un compte gratuit avant de commencer : vos réponses seront enregistrées et vous pourrez reprendre votre projet.', 'Sign in or create a free account before starting so your answers are saved and you can resume anytime.'],

  // Espace utilisateur (/app) & Navigation latérale
  ['Tableau de bord', 'Dashboard'],
  ['Mes projets de site', 'Website projects'],
  ['Mes projets', 'My projects'],
  ['Clients', 'Clients'],
  ['Devis', 'Quotes'],
  ['Factures', 'Invoices'],
  ['Réservations', 'Bookings'],
  ['Boutique', 'Shop & Stock'],
  ['Documents', 'Documents'],
  ['Commandes', 'Orders'],
  ['Paramètres', 'Settings'],
  ['Administration', 'Administration'],
  ['Crédits de texte :', 'Text credits:'],
  ['Espace invité temporaire', 'Temporary guest space'],
  ['Retour au tableau de bord', 'Back to dashboard'],
  ['Vous êtes ici :', 'You are here:'],
  ['VOTRE ACTIVITÉ / EN UN COUP D’ŒIL', 'YOUR ACTIVITY / AT A GLANCE'],
  ['L’essentiel, en un regard.', 'The essentials at a glance.'],
  ['DONNÉES DE VOTRE COMPTE', 'YOUR ACCOUNT DATA'],
  ['DÉMARRAGE RAPIDE', 'QUICK START'],
  ['Que souhaitez-vous faire aujourd’hui ?', 'What would you like to do today?'],
  ['Que souhaitez-vous faire aujourd’hui&nbsp;?', 'What would you like to do today?'],
  ['Accès directs simples pour démarrer sans chercher', 'Simple shortcuts to get straight to work'],
  ['Créer ou modifier mon site', 'Build or edit my site'],
  ['Éditeur visuel simple, aperçu plein écran ou guide en 12 étapes.', 'Easy section editor, full-screen preview or 12-step guide.'],
  ['Préparer un devis ou une facture', 'Prepare a quote or invoice'],
  ['Calcul automatique des montants et aperçu prêt à imprimer.', 'Automatic totals and clean print-ready preview.'],
  ['Suivre mes clients & rendez-vous', 'Manage clients & bookings'],
  ['Fiches clients, rappels visuels et page publique de réservation.', 'Client notes, follow-up dates and public booking page.'],
  ['Rédiger un texte ou créer un visuel', 'Write text or design a visual'],
  ['Modèles de textes prêts et Studio graphique avec export PNG.', 'Ready text templates and Visual Studio with PNG export.'],
  ['Voir projets de site', 'View website projects'],
  ['Voir clients', 'View clients'],
  ['Voir devis', 'View quotes'],
  ['Voir factures', 'View invoices'],
  ['Voir réservations', 'View bookings'],
  ['Voir produits', 'View products'],
  ['À SUIVRE', 'FOLLOW-UPS'],
  ['Prochains suivis clients', 'Upcoming client follow-ups'],
  ['Dates en UTC. Rappels visibles ici uniquement : aucun message automatique.', 'Dates in UTC. Visual reminders only — no automatic emails sent.'],
  ['Organiser mes clients', 'Manage my clients'],
  ['VOS OUTILS', 'ALL TOOLS'],
  ['Aucun suivi planifié.', 'No follow-ups scheduled yet.'],
  ['offre gratuit', 'free plan'],
  ['offre starter', 'starter plan'],
  ['offre pro', 'pro plan'],
  ['offre business', 'business plan'],
  ['crédits de texte', 'text credits'],

  // Projets de site & Éditeur
  ['+ Nouveau projet de site', '+ New site project (12 steps)'],
  ['Créer un site rapidement (accès direct à l’éditeur)', 'Quick start: create site & open editor'],
  ['Passeport de projet', 'Project passport'],
  ['Éditeur de site', 'Site editor'],
  ['Éditeur', 'Editor'],
  ['Aperçu plein écran', 'Full-screen preview'],
  ['Télécharger le HTML', 'Download HTML'],
  ['Aperçu ordinateur', 'Desktop preview'],
  ['Aperçu mobile', 'Mobile preview'],
  ['Annuler la dernière modification', 'Undo last change'],
  ['Rétablir', 'Redo'],
  ['Modèles prêts à ajouter en 1 clic', '1-click ready-made sections'],
  ['Ajouter une section Accueil', 'Add Welcome Hero section'],
  ['Ajouter une section Services', 'Add Services section'],
  ['Ajouter une section À propos', 'Add About & Trust section'],
  ['Ajouter une section Contact', 'Add Contact section'],
  ['Retour à l’éditeur', 'Back to editor'],
  ['Aperçu de votre site :', 'Website preview:'],
  ['Aperçu de votre site', 'Website preview'],
  ['Enregistrez chaque section avant de changer de page. Vous pouvez voir votre site directement dans le navigateur avec « Aperçu plein écran » ou télécharger le HTML.', 'Save each section before switching pages. Click “Full-screen preview” to view your site right here or download the HTML.'],
  ['Ajoutez votre première section ci-dessous ou cliquez sur un modèle ci-dessus.', 'Add your first section below or click a 1-click template above.'],
  ['Aucun projet pour le moment.', 'No projects yet.'],
  ['Sections', 'Sections'],
  ['Ajouter une section', 'Add a section'],
  ['Image (URL HTTPS)', 'Image (HTTPS URL)'],
  ['Texte alternatif de l’image', 'Image alt text'],
  ['Texte du bouton (facultatif)', 'Button text (optional)'],
  ['Lien du bouton (HTTPS, chemin interne ou ancre)', 'Button link (HTTPS, internal path or #anchor)'],
  ['Espacement intérieur (0 à 100 px)', 'Inner padding (0 to 100 px)'],
  ['↑ Monter', '↑ Move up'],
  ['↓ Descendre', '↓ Move down'],

  // Projets internes & Tâches
  ['Suivi interne manuel. Dates en UTC ; aucun rappel automatique.', 'Manual internal tracking. Dates in UTC; no automatic reminders.'],
  ['Nouveau projet', 'New project'],
  ['Échéance (UTC, facultatif)', 'Deadline (UTC, optional)'],
  ['Échéance (UTC)', 'Deadline (UTC)'],
  ['Retrouver un projet ou une tâche', 'Find a project or task'],
  ['Nom du projet ou d’une tâche', 'Project or task name'],
  ['Modifier le projet', 'Edit project'],
  ['Modifier la tâche', 'Edit task'],
  ['Enregistrer le statut', 'Save status'],
  ['Tâches', 'Tasks'],
  ['Nouvelle tâche', 'New task'],
  ['Ajouter la tâche', 'Add task'],
  ['Marquer terminée', 'Mark done'],
  ['Marquer à faire', 'Mark to do'],
  ['Supprimer la tâche', 'Delete task'],
  ['Supprimer le projet', 'Delete project'],
  ['Aucun projet.', 'No internal projects yet.'],
  ['Aucune tâche.', 'No tasks yet.'],
  ['Aucun projet ne correspond à ces filtres.', 'No projects match these filters.'],

  // Clients
  ['Retrouvez vos contacts et gardez une prochaine action en vue.', 'Keep all contacts and next actions neatly organised.'],
  ['Suivi manuel, dates en UTC : aucun email ni rappel automatique n’est envoyé.', 'Manual follow-up, dates in UTC: no automatic emails are sent.'],
  ['Nom, entreprise, email ou téléphone', 'Name, company, email or phone'],
  ['Suivi (UTC)', 'Follow-up (UTC)'],
  ['En retard', 'Overdue'],
  ['Aujourd’hui', 'Today'],
  ['À venir', 'Upcoming'],
  ['Sans suivi', 'No follow-up'],
  ['Ajouter un client ou prospect', 'Add a client or prospect'],
  ['Préparer un devis pour ce contact', 'Prepare a quote for this contact'],
  ['Préparer un projet de facture', 'Prepare an invoice draft'],
  ['Prochaine action :', 'Next action:'],
  ['Action à réaliser', 'Action to take'],
  ['Date de suivi (UTC)', 'Follow-up date (UTC)'],
  ['Enregistrer le suivi', 'Save follow-up'],
  ['Effacez les deux champs pour retirer le suivi.', 'Clear both fields to remove the follow-up.'],
  ['Modifier le contact', 'Edit contact'],
  ['Aucun contact.', 'No contacts yet.'],
  ['Aucun contact ne correspond à cette recherche.', 'No contacts match this search.'],

  // Devis & Factures
  ['DEVIS / FRANCE', 'QUOTES / DRAFTING'],
  ['FACTURES / FRANCE', 'INVOICES / DRAFTING'],
  ['Brouillons uniquement : documents à vérifier et adapter aux obligations applicables avant toute utilisation. Aucun envoi automatique, service de signature certifiée ou facturation électronique n’est intégré.', 'Drafts only: verify legal and tax details before formal use. No automatic sending, certified signature or e-invoicing is included.'],
  ['Préparez un devis détaillé avec client, prestations, TVA et aperçu imprimable.', 'Prepare a detailed quote with client info, items, VAT totals and print-ready preview.'],
  ['Préparez un projet détaillé avec TVA et aperçu imprimable, sans émission.', 'Prepare a detailed invoice draft with VAT totals and print preview (not officially issued).'],
  ['Recherche par numéro, objet ou client. Dates de validité en UTC ; aucun rappel automatique.', 'Search by number, title or client. Validity dates in UTC; no automatic reminders.'],
  ['Date de validité', 'Validity date'],
  ['Date non dépassée', 'Still valid'],
  ['Préparer un devis', 'Prepare a quote draft'],
  ['Modifier le brouillon', 'Edit quote draft'],
  ['Modifier le projet de facture', 'Edit invoice draft'],
  ['← Retour aux devis', '← Back to quotes'],
  ['← Retour aux factures', '← Back to invoices'],
  ['Brouillon non certifié : les mentions obligatoires varient selon l’activité, le client et le régime fiscal. Pas d’envoi, de signature ni de paiement intégrés. Ne pas utiliser les données de clients réels dans la démo temporaire.', 'Uncertified draft: mandatory legal notices depend on your activity and tax status. No sending, signing or payment included. Do not enter real client details in guest demo mode.'],
  ['Projet non émis et non conforme pour facturer : numérotation légale, mentions adaptées, facturation électronique et obligations comptables ne sont pas intégrées. Ne pas utiliser les données de clients réels dans la démo temporaire.', 'Unissued draft — not valid for legal invoicing: statutory numbering and e-invoicing are not included. Do not enter real client details in guest demo mode.'],
  ['Un aperçu détaillé calculé à partir de vos informations. Il reste à vérifier avant toute utilisation commerciale.', 'A structured breakdown calculated from your details. Verify all items before business use.'],
  ['Un projet de travail à vérifier : aucun numéro légal, aucune émission ni transmission n’est effectué.', 'Working draft for review: no statutory invoice number or filing is issued.'],
  ['Le devis', 'Quote details'],
  ['Le projet', 'Draft details'],
  ['Objet du devis', 'Quote subject'],
  ['Objet', 'Subject'],
  ['Date du devis', 'Issue date'],
  ['Date envisagée', 'Planned issue date'],
  ['Échéance envisagée', 'Planned due date'],
  ['Date de prestation ou livraison (si applicable)', 'Service or delivery date (if applicable)'],
  ['Référence du devis (facultatif)', 'Quote reference (optional)'],
  ['Offre valable jusqu’au', 'Valid until'],
  ['Votre entreprise', 'Your business'],
  ['Indiquez votre identité complète ; ajoutez votre forme juridique ou la mention EI si elle s’applique.', 'Enter your full business name and legal registration details.'],
  ['Nom ou raison sociale', 'Business or full name'],
  ['SIREN (9 chiffres)', 'Registration / SIREN (9 digits)'],
  ['Numéro de TVA intracommunautaire (si applicable)', 'VAT number (if applicable)'],
  ['Numéro de TVA intracommunautaire', 'VAT number'],
  ['Adresse complète', 'Full address'],
  ['Votre client', 'Your client'],
  ['Prestations et produits', 'Items & services'],
  ['Régime de TVA', 'VAT regime'],
  ['TVA applicable : choisir le taux de chaque ligne', 'Standard VAT: select rate per line'],
  ['TVA applicable', 'Standard VAT'],
  ['Franchise en base de TVA : lignes à 0 %', 'VAT exempt (franchise): 0% lines'],
  ['Franchise en base de TVA', 'VAT exempt (franchise)'],
  ['Prix unitaire HT (€)', 'Unit price excl. VAT (€)'],
  ['Quantité', 'Quantity'],
  ['Description', 'Description'],
  ['Supprimer cette ligne', 'Remove this line'],
  ['Ajouter une ligne', 'Add a line'],
  ['Calcul indicatif en direct', 'Live indicative calculation'],
  ['Ajoutez une ligne complète pour voir les totaux.', 'Complete at least one line to see live totals.'],
  ['Total HT', 'Subtotal excl. VAT'],
  ['Total TTC', 'Total incl. VAT'],
  ['Ce calcul ne sauvegarde pas le devis. Vérifiez les taux et enregistrez pour obtenir l’aperçu.', 'Live calculation does not save the draft. Check VAT rates and save to preview.'],
  ['Le calcul ne sauvegarde pas le projet.', 'Live calculation does not save the draft.'],
  ['Le total est calculé au serveur : HT arrondi par ligne, TVA arrondie par taux.', 'Totals are computed on the server: rounded per line and per VAT rate.'],
  ['Conditions à vérifier', 'Terms to verify'],
  ['Conditions', 'Terms & conditions'],
  ['Modalités de paiement et d’exécution', 'Payment and delivery terms'],
  ['Précisions et mentions supplémentaires selon votre activité', 'Additional notes and disclosures'],
  ['Autres mentions et précisions', 'Other notes and disclosures'],
  ['Enregistrer le brouillon', 'Save quote draft'],
  ['Enregistrer le projet', 'Save invoice draft'],
  ['Enregistrer les modifications', 'Save changes'],
  ['Imprimer ou enregistrer en PDF', 'Print or save as PDF'],
  ['Imprimer le projet ou enregistrer en PDF', 'Print draft or save as PDF'],
  ['Aucun document.', 'No documents yet.'],
  ['Votre profil de devis', 'Your quote defaults'],

  // Réservations
  ['Les horaires sont en UTC.', 'All times are in UTC.'],
  ['Configurer les services et la réservation publique', 'Configure services & public booking'],
  ['Configurez d’abord un service dans Disponibilités pour créer une réservation structurée.', 'Add at least one service under Availability to create a structured booking.'],
  ['Disponibilités', 'Availability'],
  ['Ancien formulaire de réservation libre', 'Legacy free-text booking form'],
  ['Retrouver une réservation', 'Find a booking'],
  ['Recherche par service, client, email ou téléphone. Dates en UTC ; aucun rappel automatique.', 'Search by service, client, email or phone. Times are in UTC; no automatic reminders.'],
  ['Période', 'Period'],
  ['Passées', 'Past'],
  ['Date inconnue', 'Unknown date'],
  ['Aucune réservation.', 'No bookings yet.'],
  ['Réservation publique', 'Public booking'],
  ['Horaires hebdomadaires UTC', 'Weekly UTC opening hours'],
  ['Ajouter un service', 'Add a service'],
  ['Ouvrir mon lien public', 'Open my public booking link'],
  ['Activer les demandes', 'Enable public requests'],
  ['Désactiver les demandes', 'Disable public requests'],
  ['← Retour aux réservations', '← Back to bookings'],

  // Boutique, Outils de texte, Studio, Documents, Abonnement, Commandes, Support, Paramètres
  ['Boutique & catalogue interne', 'Shop & internal catalogue'],
  ['Ajouter un produit', 'Add a product'],
  ['Nom du produit', 'Product name'],
  ['Prix (€)', 'Price (€)'],
  ['Stock', 'Stock'],
  ['Enregistrer la commande interne', 'Record internal order'],
  ['Aucun produit.', 'No products yet.'],
  ['Aucune commande.', 'No orders yet.'],
  ['Mode local (sans fournisseur externe). Solde :', 'Local mode (no external AI provider). Balance:'],
  ['· 1 crédit par génération. Achat de crédits indisponible.', '· 1 credit per generation. Credit purchases are disabled.'],
  ['Description commerciale', 'Commercial description'],
  ['Produit / service', 'Product or service'],
  ['Bénéfice principal', 'Key benefit'],
  ['Idées de contenu', 'Content ideas'],
  ['Thème', 'Topic'],
  ['Nombre d’idées', 'Number of ideas'],
  ['Assistant SEO', 'SEO Assistant'],
  ['Titre à vérifier', 'Title to check'],
  ['Description à vérifier', 'Description to check'],
  ['Réponse à un client', 'Reply to a client'],
  ['Sujet du message', 'Message subject'],
  ['Ton', 'Tone'],
  ['professionnel', 'professional'],
  ['chaleureux', 'warm'],
  ['concis', 'concise'],
  ['Analyser', 'Analyse'],
  ['Générer', 'Generate'],
  ['Remplir un exemple', 'Fill an example'],
  ['Historique de mes générations', 'Generation history'],
  ['Rechercher dans l’historique', 'Search history'],
  ['Outil', 'Tool'],
  ['Aucune génération enregistrée.', 'No generations saved yet.'],
  ['Mouvements de crédits', 'Credit ledger'],
  ['Copier', 'Copy'],
  ['Copié !', 'Copied!'],
  ['Créez un visuel soigné et exportez-le en PNG. Aucun service externe requis.', 'Design clean visuals and export them directly as PNG. No external service needed.'],
  ['Palettes harmonieuses en 1 clic :', '1-click curated colour palettes:'],
  ['Nuit & Ivoire', 'Midnight & Ivory'],
  ['Ivoire & Encre', 'Ivory & Ink'],
  ['Bronze & Champagne', 'Bronze & Champagne'],
  ['Forêt & Lin', 'Forest & Linen'],
  ['Sous-titre', 'Subtitle'],
  ['Couleur de fond', 'Background colour'],
  ['Couleur du texte', 'Text colour'],
  ['Format', 'Format'],
  ['Bannière 1200×628', 'Banner 1200×628'],
  ['Carte présentation 1200×750', 'Presentation card 1200×750'],
  ['Carré 1080×1080', 'Square 1080×1080'],
  ['Portrait 1080×1350', 'Portrait 1080×1350'],
  ['En-tête large 1400×600', 'Wide header 1400×600'],
  ['Mettre à jour', 'Refresh preview'],
  ['Télécharger en PNG', 'Download PNG'],
  ['Notes et documents texte privés. Export en texte brut uniquement.', 'Private notes and text documents. Plain-text export included.'],
  ['Nouveau document', 'New document'],
  ['Ajouter un document', 'Add document'],
  ['Ouvrir et modifier', 'Open & edit'],
  ['Télécharger (.txt)', 'Download (.txt)'],
  ['← Retour aux documents', '← Back to documents'],
  ['procédure', 'procedure'],
  ['modèle', 'template'],
  ['contrat', 'contract'],
  ['Abonnement & crédits', 'Subscription & credits'],
  ['Offre actuelle :', 'Current plan:'],
  ['· Crédits :', '· Credits:'],
  ['Paiement en ligne : non intégré ; souscriptions et achats indisponibles.', 'Online checkout: not integrated; paid upgrades and purchases are disabled.'],
  ['Mes achats', 'My purchases'],
  ['Aucun achat.', 'No purchases yet.'],
  ['Parrainage', 'Referral'],
  ['Aucun paiement réel n’est traité ici. Cette page récapitule vos commandes enregistrées dans la plateforme.', 'No real payments are processed here. This page summarises your internal platform orders.'],
  ['Achats et offres plateforme', 'Platform plans & packs'],
  ['Aucun achat plateforme.', 'No platform purchases yet.'],
  ['Voir les offres indicatives', 'View indicative plans'],
  ['Commandes internes du catalogue', 'Internal catalogue orders'],
  ['Aucune commande catalogue.', 'No catalogue orders yet.'],
  ['Gérer le catalogue et les commandes internes', 'Manage catalogue and internal orders'],
  ['Les échanges sont disponibles ici ; aucun email automatique n’est envoyé. Demandes ouvertes :', 'All replies appear here; no automatic emails are sent. Open requests:'],
  ['Nouvelle demande', 'New support request'],
  ['facturation', 'billing'],
  ['abonnement', 'subscription'],
  ['création de site', 'website creation'],
  ['problème technique', 'technical issue'],
  ['compte', 'account'],
  ['partenaires', 'partners'],
  ['autre', 'other'],
  ['Rechercher une demande', 'Search requests'],
  ['Aucune demande.', 'No support requests yet.'],
  ['Marquer comme résolu', 'Mark as resolved'],
  ['Répondre', 'Reply'],
  ['Votre réponse', 'Your reply'],
  ['Activité récente du compte', 'Recent account activity'],
  ['Télécharger mes données (JSON)', 'Download my data (JSON)'],
  ['Changer mon mot de passe', 'Change my password'],
  ['Toutes vos sessions seront déconnectées après modification.', 'All active sessions will be signed out after saving.'],
  ['Supprimer mon compte', 'Delete my account'],
  ['Cette action est irréversible. Les obligations de conservation doivent être vérifiées avant exploitation commerciale.', 'This action cannot be undone. Verify statutory record retention rules before business use.'],
  ['Confirmez votre mot de passe', 'Confirm your password'],

  // Palette studio / entités HTML / liens courts
  ['Nuit &amp; Ivoire', 'Midnight &amp; Ivory'],
  ['Ivoire &amp; Encre', 'Ivory &amp; Ink'],
  ['Bronze &amp; Champagne', 'Bronze &amp; Champagne'],
  ['Forêt &amp; Lin', 'Forest &amp; Linen'],
  ['Projets &amp; tâches', 'Projects &amp; tasks'],
  ['Clients &amp; suivi', 'Clients &amp; follow-ups'],
  ['Documents &amp; devis', 'Documents &amp; quotes'],
  ['Boutique &amp; catalogue interne', 'Shop &amp; internal catalogue'],
  ['Abonnement &amp; crédits', 'Subscription &amp; credits'],
  ['Partenaires &amp; marketplace', 'Partners &amp; Directory'],
  ['Découvrir', 'Explore'],
  ['Réservation', 'Booking system'],
  ['Date dépassée', 'Expired'],
  ['Saisissez jusqu’à 20 lignes. Quantité : 3 décimales maximum ; prix unitaire HT : 2 décimales maximum. Pour la franchise, sélectionnez 0 % sur chaque ligne.', 'Enter up to 20 lines. Quantity: max 3 decimal places; unit price excl. VAT: max 2 decimal places. For VAT-exempt franchise, select 0% on each line.'],
  ['20 lignes maximum ; quantité à 3 décimales et prix HT à 2 décimales. En franchise, choisissez 0 % sur chaque ligne.', 'Up to 20 lines; quantity up to 3 decimals and unit price excl. VAT up to 2 decimals. For VAT-exempt franchise, pick 0% on each line.'],
  ['Projet de facture', 'Invoice draft'],
  ['Retour aux factures', 'Back to invoices'],
  ['Retour aux devis', 'Back to quotes'],
  ['Configurez d’abord un service dans', 'First set up a service under'],
  ['pour créer une réservation structurée.', 'to create a structured booking.'],
  ['en attente :', 'pending:'],
  ['confirmées :', 'confirmed:'],
  ['Votre lien :', 'Your referral link:'],
  ['— programme non opérationnel ; aucune récompense automatique.', '— programme not yet active; no automatic rewards are credited.'],
  ['Crédits de bienvenue', 'Welcome credits'],

  // Actions et libellés généraux
  ['Votre titre', 'Your headline'],
  ['Votre accroche', 'Your subtitle'],
  ['Projets internes et tâches', 'Internal projects & tasks'],
  ['Dupliquer', 'Duplicate'],
  ['Créer', 'Create'],
  ['Enregistrer', 'Save'],
  ['Modifier', 'Edit'],
  ['Supprimer', 'Delete'],
  ['Ajouter', 'Add'],
  ['Filtrer', 'Filter'],
  ['Effacer les filtres', 'Clear filters'],
  ['← Page précédente', '← Previous page'],
  ['Page suivante →', 'Next page →'],
  ['Rechercher', 'Search'],
  ['Catégorie', 'Category'],
  ['Statut', 'Status'],
  ['Tous', 'All'],
  ['Toutes', 'All'],
  ['Envoyer', 'Send'],
  ['Nom', 'Name'],
  ['Entreprise', 'Company'],
  ['Téléphone', 'Phone'],
  ['Message', 'Message'],
  ['Sujet', 'Subject'],
  ['Titre', 'Title'],
  ['Texte', 'Text'],
  ['Couleur', 'Colour'],
  ['Police', 'Font'],
  ['Annuler', 'Cancel'],

  // Statuts
  ['en attente', 'pending'],
  ['confirmée', 'confirmed'],
  ['annulée', 'cancelled'],
  ['livrée', 'delivered'],
  ['refusée', 'declined'],
  ['brouillon', 'draft'],
  ['envoyé', 'sent'],
  ['accepté', 'accepted'],
  ['en cours', 'in progress'],
  ['terminé', 'completed'],
  ['ouvert', 'open'],
  ['résolu', 'resolved'],
  ['prospect', 'prospect'],
  ['client', 'client'],
  ['inactif', 'inactive'],
  ['non confirmé', 'unconfirmed'],
  ['confirmé', 'confirmed'],
  ['payé', 'paid'],
  ['gratuit', 'free']
];

const SORTED_PHRASES = [...RAW_PHRASES]
  .sort((a, b) => b[0].length - a[0].length)
  .map(([fr, en]) => ({ fr, en, esc: fr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }));

const EXACT_REGEX = new RegExp(
  SORTED_PHRASES.map(p => (p.fr.length <= 16 && /^[a-zàâäéèêëîïôöùûüç\s-]+$/i.test(p.fr) ? `(?<![A-Za-zÀ-ÿ0-9_-])${p.esc}(?![A-Za-zÀ-ÿ0-9_-])` : p.esc)).join('|'),
  'g'
);
const MAP_FR_TO_EN = new Map(SORTED_PHRASES.map(p => [p.fr, p.en]));

function translateFragment(str) {
  if (!str || !/[A-Za-zÀ-ÿ]/.test(str)) return str;
  let out = str.replace(EXACT_REGEX, m => MAP_FR_TO_EN.get(m) || m);
  out = out
    .replace(/Étape (\d+) sur (\d+)/g, 'Step $1 of $2')
    .replace(/Étape (\d+) — /g, 'Step $1 — ')
    .replace(/Reprendre à l’étape (\d+)/g, 'Resume at step $1')
    .replace(/(\d+) crédit\(s\)/g, '$1 credit(s)')
    .replace(/(\d+) crédits/g, '$1 credits')
    .replace(/(\d+) fonctionnalité\(s\) sélectionnée\(s\)/g, '$1 feature(s) selected')
    .replace(/(\d+) document\(s\) sur (\d+) · page (\d+) \/ (\d+)/g, '$1 document(s) of $2 · page $3 / $4')
    .replace(/(\d+) génération\(s\) sur (\d+) · page (\d+) \/ (\d+)/g, '$1 generation(s) of $2 · page $3 / $4')
    .replace(/(\d+) produit\(s\) sur (\d+) · page (\d+) \/ (\d+)/g, '$1 product(s) of $2 · page $3 / $4')
    .replace(/(\d+) résultat\(s\) sur (\d+) contact\(s\) · page (\d+) \/ (\d+)/g, '$1 result(s) of $2 contact(s) · page $3 / $4')
    .replace(/(\d+) résultat\(s\) sur (\d+) devis · page (\d+) \/ (\d+)/g, '$1 result(s) of $2 quote(s) · page $3 / $4')
    .replace(/(\d+) résultat\(s\) sur (\d+) projet\(s\) de facture · page (\d+) \/ (\d+)/g, '$1 result(s) of $2 invoice draft(s) · page $3 / $4')
    .replace(/(\d+) résultat\(s\) sur (\d+) réservation\(s\) · page (\d+) \/ (\d+)/g, '$1 result(s) of $2 booking(s) · page $3 / $4')
    .replace(/(\d+) client\(s\) sur (\d+) · page (\d+) \/ (\d+)/g, '$1 client(s) of $2 · page $3 / $4')
    .replace(/(\d+) projet\(s\) sur (\d+) · page (\d+) \/ (\d+)/g, '$1 project(s) of $2 · page $3 / $4')
    .replace(/(\d+) demande\(s\) sur (\d+) · page (\d+) \/ (\d+)/g, '$1 request(s) of $2 · page $3 / $4')
    .replace(/(\d+) utilisateur\(s\) sur (\d+) · page (\d+) \/ (\d+)/g, '$1 user(s) of $2 · page $3 / $4')
    .replace(/Avancement : (\d+) \/ (\d+) tâche\(s\)/g, 'Progress: $1 / $2 task(s)')
    .replace(/Page (\d+) \/ (\d+)/g, 'Page $1 / $2');
  return out;
}

function localizeAttrValue(val) {
  return translateFragment(val);
}

// Traduction HTML sûre : ne modifie jamais <script>, <style>, <textarea>, <pre>, ni les attributs techniques (name, value, action, href...).
function localizeHtml(html, lang) {
  if (lang !== 'en' || typeof html !== 'string') return html;
  const out = html.replace(/<html lang="fr"/, '<html lang="en"');
  const parts = out.split(/(<(?:script|style|textarea|pre)\b[\s\S]*?<\/(?:script|style|textarea|pre)>|<[^>]+>)/gi);
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    if (part[0] === '<') {
      if (!/^<(?:script|style|textarea|pre)\b/i.test(part)) {
        parts[i] = part.replace(/\b(placeholder|aria-label|title|alt)="([^"]*)"/gi, (_, attr, val) => `${attr}="${localizeAttrValue(val)}"`);
      }
    } else {
      parts[i] = translateFragment(part);
    }
  }
  return parts.join('');
}

module.exports = { getPrefs, generateLocalText, localizeHtml, translateFragment };
