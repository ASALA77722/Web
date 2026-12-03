// Passeport de projet : règles transparentes, calculs déterministes, aucun service externe.
const BASES = {
  'Site vitrine': ['site_essentiel', 'Site essentiel', 1, 349],
  'Site professionnel': ['site_pro', 'Site professionnel', 5, 690],
  'Site e-commerce': ['site_ecommerce', 'Site e-commerce', 5, 1490],
  'Portfolio': ['site_pro', 'Site professionnel', 5, 690],
  'Site de réservation': ['site_pro', 'Site professionnel', 5, 690],
  'Landing page': ['site_essentiel', 'Site essentiel', 1, 349],
  'Blog / média': ['site_pro', 'Blog / média', 4, 899],
  'Refonte d’un site existant': ['site_pro', 'Refonte de site', 5, 899],
  'Site sur mesure': ['site_premium', 'Site premium indicatif', 10, 1190],
  'Autre besoin spécifique': ['site_premium', 'Projet spécifique indicatif', 5, 1499]
};
const OPTIONS = [
  ['Boutique', 'option_boutique', 300], ['Paiement en ligne', 'option_paiement', 150],
  ['Réservation', 'option_reservation', 120], ['Espace client', 'option_espace_client', 180],
  ['Multilingue', 'option_multilingue', 120], ['Chat', 'option_chat', 90]
];
const SECTOR_IDEAS = {
  'Restaurant': 'Préparez votre carte, vos horaires, votre adresse et les modalités de réservation.',
  'Artisan': 'Préparez vos services, votre zone d’intervention et des photos de réalisations que vous êtes autorisé à utiliser.',
  'Coiffeur': 'Préparez vos prestations, tarifs, horaires et modalités de rendez-vous.',
  'Garage': 'Listez vos interventions, votre zone de service et les informations nécessaires à une demande de devis.',
  'Entreprise de services': 'Décrivez vos prestations, votre zone d’intervention et les informations utiles pour qualifier une demande.',
  'Boutique': 'Préparez vos catégories de produits, prix, stocks et conditions de livraison.',
  'Immobilier': 'Préparez les types de biens, secteurs couverts et modalités de contact.',
  'Santé et bien-être': 'Présentez vos prestations avec précision et vérifiez les règles applicables à votre profession.',
  'Association': 'Rassemblez votre mission, vos activités, les modalités d’adhésion et vos coordonnées.',
  'Consultant': 'Décrivez vos expertises, votre méthode et les informations nécessaires à une première prise de contact.',
  'Photographe': 'Sélectionnez des images que vous êtes autorisé à publier et décrivez vos prestations.',
  'Autre': 'Décrivez votre activité, vos clients et les informations utiles pour vous contacter.'
};
const OBJECTIVE_IDEAS = {
  'Présenter mon entreprise': 'Préparez une présentation claire de votre activité et un moyen de vous contacter.',
  'Obtenir des demandes de devis': 'Listez les questions indispensables pour qualifier une demande de devis.',
  'Vendre des produits': 'Préparez les fiches produits, stocks, livraison et conditions de vente ; le paiement nécessite un prestataire configuré.',
  'Prendre des réservations': 'Définissez vos services, durées, disponibilités et modalités de confirmation.',
  'Présenter mes réalisations': 'Sélectionnez vos réalisations et vérifiez vos autorisations de publication.',
  'Développer ma visibilité': 'Identifiez les services et localités à présenter ; aucun résultat de référencement n’est garanti.',
  'Créer une plateforme particulière': 'Décrivez les parcours utilisateurs et les besoins spécifiques à discuter lors du devis.'
};
function parse(value, fallback) { try { const v = JSON.parse(value || ''); return v && typeof v === 'object' ? v : fallback; } catch { return fallback; } }
function amount(value, fallback) { const n = Number(value ?? fallback); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : fallback; }
function estimate(project, prices) {
  const base = BASES[project.site_type] || BASES['Site professionnel'];
  const pages = parse(project.pages, []), features = parse(project.features, []);
  const selectedPages = Array.isArray(pages) ? pages : [], selectedFeatures = Array.isArray(features) ? features : [];
  const basePrice = amount(prices[base[0]], base[3]);
  const items = [{label: base[1] + (project.site_type ? '' : ' (hypothèse par défaut)') + ' — calcul avec ' + base[2] + ' page(s)', quantity: 1, unit: basePrice, total: basePrice}];
  const extra = Math.max(0, selectedPages.length - base[2]);
  if (extra) { const unit = amount(prices.page_supplementaire, 59); items.push({label: 'Pages supplémentaires au-delà des ' + base[2] + ' incluses', quantity: extra, unit, total: Math.round(extra * unit * 100) / 100}); }
  for (const [feature, key, defaultPrice] of OPTIONS) if (selectedFeatures.includes(feature)) { const unit = amount(prices[key], defaultPrice); items.push({label: 'Option : ' + feature, quantity: 1, unit, total: unit}); }
  const total = Math.round(items.reduce((sum, line) => sum + line.total, 0) * 100) / 100;
  return {version: 1, items, total};
}
function plan(project) {
  const pages = parse(project.pages, []), content = parse(project.content, {}), seo = parse(project.seo, {}), domain = parse(project.domain, {});
  const checklist = [
    {label:'Activité renseignée', done:!!project.sector, tip:'Choisir votre activité.'},
    {label:'Objectif renseigné', done:!!project.objective, tip:'Choisir votre objectif principal.'},
    {label:'Type de site renseigné', done:!!project.site_type, tip:'Choisir un type de site.'},
    {label:'Pages sélectionnées', done:Array.isArray(pages) && pages.length > 0, tip:'Sélectionner au moins une page souhaitée.'},
    {label:'Direction graphique choisie', done:!!project.template, tip:'Choisir une direction graphique indicative.'},
    {label:'Coordonnées déclarées disponibles', done:!!content['coordonnées'], tip:'Préparer vos coordonnées professionnelles si vous ne les avez pas encore.'},
    {label:'Domaine ou hébergement envisagé', done:!!domain.hosting, tip:'Indiquer si le domaine ou l’hébergement est à prévoir.'}
  ];
  const sector = SECTOR_IDEAS[project.sector] || 'Décrivez votre activité, vos clients et les informations utiles pour vous contacter.';
  const objective = OBJECTIVE_IDEAS[project.objective] || 'Choisissez un objectif principal afin de hiérarchiser votre projet.';
  const actions = [
    {phase:'1 · Préparer', text:sector},
    {phase:'2 · Définir le parcours', text:objective},
    {phase:'3 · Vérifier avant lancement', text:seo.local ? `Vérifiez vos coordonnées et votre zone locale indiquée : ${String(seo.local).slice(0, 500)}. Vérifiez également les mentions légales avec un professionnel.` : 'Préparez vos coordonnées et, si pertinent, votre zone locale. Vérifiez les mentions légales avec un professionnel.'}
  ];
  return {checklist, actions};
}
function estimateForProject(project, pricing) {
  if (project.status === 'brouillon') {
    const hasWebV2 = !!(project.services_json && project.services_json !== '[]') ||
      !!(project.design_json && project.design_json !== '{}') ||
      !!project.pack_slug ||
      Number(project.wizard_step || 0) > 1;
    if (hasWebV2) {
      const { estimateWebProject } = require('./site-studio-data');
      const est = estimateWebProject(project, pricing);
      if (project.pack_slug && Number.isFinite(Number(project.price)) && Number(project.price) > 0) {
        return { estimate: { ...est, total: Number(project.price) }, source: 'Estimation actuelle du brouillon (pack appliqué)' };
      }
      return { estimate: est, source: 'Estimation actuelle du brouillon' };
    }
    return { estimate: estimate(project, pricing), source: 'Estimation actuelle du brouillon' };
  }
  const saved = parse(project.price_snapshot, null);
  if (saved && (saved.version === 1 || saved.version === 2) && Array.isArray(saved.items) && Number.isFinite(saved.total)) {
    const finalEst = Number.isFinite(saved.final_total) ? { ...saved, total: saved.final_total } : saved;
    return { estimate: finalEst, source: 'Estimation enregistrée lors de la demande' };
  }
  return { estimate: { items: [], total: Number(project.price) || 0 }, source: 'Estimation enregistrée ; détail non disponible pour cette ancienne demande' };
}
module.exports = {estimate, estimateForProject, plan, BASES, OPTIONS};
