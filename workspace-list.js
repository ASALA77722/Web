// Validation et filtres locaux des rubriques de l'espace de travail et de l'administration.
const PAGE_SIZE = 20;
const DOC_TYPES = ['note', 'contrat', 'procédure', 'modèle', 'autre'];
const ORDER_STATUSES = ['en attente', 'confirmée', 'livrée', 'annulée'];
const ORDER_TRANSITIONS = { 'en attente': ['confirmée', 'annulée'], 'confirmée': ['livrée', 'annulée'], 'livrée': [], 'annulée': [] };
const STOCK_FILTERS = ['en-stock', 'faible', 'rupture'];
const MGMT_STATUSES = ['en cours', 'en attente', 'terminé'];
const SUPPORT_STATUSES = ['ouvert', 'résolu'];
const CLIENT_STATUSES = ['prospect', 'client', 'inactif'];
const CLIENT_FOLLOWUPS = ['en-retard', 'aujourdhui', 'a-venir', 'aucun'];
const TEXT_TOOL_TYPES = ['description', 'idees', 'seo', 'reponse'];

function normalize(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr');
}

function isRealDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function parseFilters(query, allowed = {}) {
  const q = query.q ?? '';
  const page = query.page ?? '1';
  if (typeof q !== 'string' || q.length > 160 || typeof page !== 'string' || !/^[1-9]\d{0,5}$/.test(page)) {
    throw new Error('Filtres invalides.');
  }
  const out = { q: q.trim(), page: Number(page) };
  for (const [key, list] of Object.entries(allowed)) {
    const val = query[key] ?? '';
    if (typeof val !== 'string' || (val && list && !list.includes(val))) {
      throw new Error('Filtres invalides.');
    }
    out[key] = val;
  }
  return out;
}

function paginate(found, requestedPage, totalCount, pageSize = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(found.length / pageSize));
  const page = Math.min(requestedPage, pages);
  return {
    rows: found.slice((page - 1) * pageSize, page * pageSize),
    count: found.length,
    total: totalCount,
    page,
    pages
  };
}

function followupBucket(row, today) {
  if (!row.followup_date || !isRealDate(row.followup_date)) return 'aucun';
  if (row.followup_date < today) return 'en-retard';
  if (row.followup_date === today) return 'aujourdhui';
  return 'a-venir';
}

module.exports = {
  PAGE_SIZE,
  DOC_TYPES,
  ORDER_STATUSES,
  ORDER_TRANSITIONS,
  STOCK_FILTERS,
  MGMT_STATUSES,
  SUPPORT_STATUSES,
  CLIENT_STATUSES,
  CLIENT_FOLLOWUPS,
  TEXT_TOOL_TYPES,
  normalize,
  isRealDate,
  parseFilters,
  paginate,
  followupBucket
};
