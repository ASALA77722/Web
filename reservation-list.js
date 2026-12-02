// Recherche et filtres des réservations du compte ; aucun appel extérieur ni modification des données.
const STATUSES = ['en attente', 'confirmée', 'refusée', 'annulée'];
const PERIODS = ['a-venir', 'passees', 'inconnue'];
const PAGE_SIZE = 20;
function normalize(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr'); }
function isRealDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
function periodOf(row, today) {
  if (!isRealDate(row.date)) return 'inconnue';
  return row.date < today ? 'passees' : 'a-venir';
}
function parse(query) {
  const q = query.q ?? '', status = query.status ?? '', period = query.period ?? '', page = query.page ?? '1';
  if (typeof q !== 'string' || q.length > 160 || typeof status !== 'string' || (status && !STATUSES.includes(status)) || typeof period !== 'string' || (period && !PERIODS.includes(period)) || typeof page !== 'string' || !/^[1-9]\d{0,5}$/.test(page)) throw new Error('Filtres de réservation invalides.');
  return { q: q.trim(), status, period, page: Number(page) };
}
function filter(rows, filters, today) {
  const query = normalize(filters.q);
  const found = rows.filter(row => (!filters.status || row.status === filters.status) && (!filters.period || periodOf(row, today) === filters.period) && (!query || [row.service, row.client_name, row.email, row.phone].some(x => normalize(x).includes(query))));
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const page = Math.min(filters.page, pages);
  return { rows: found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), count: found.length, total: rows.length, page, pages };
}
module.exports = { STATUSES, PERIODS, PAGE_SIZE, normalize, isRealDate, periodOf, parse, filter };
