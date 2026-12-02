// Recherche locale sur les devis du compte ; aucun appel extérieur ni modification des documents.
const STATUSES = ['brouillon', 'envoyé', 'accepté', 'payé'];
const VALIDITIES = ['en-cours', 'expire', 'inconnue'];
const PAGE_SIZE = 20;
function normalize(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr'); }
function validity(row, today) {
  if (!row.details_json) return { type:'inconnue', date:'' };
  try {
    const date=JSON.parse(row.details_json).valid_until;
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { type:'inconnue', date:'' };
    const parsed=new Date(date+'T00:00:00.000Z');
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10)!==date) return { type:'inconnue', date:'' };
    return {type:date < today?'expire':'en-cours',date};
  } catch { return { type:'inconnue', date:'' }; }
}
function parse(query) {
  const q=query.q ?? '', status=query.status ?? '', valid=query.valid ?? '', page=query.page ?? '1';
  if (typeof q!=='string' || q.length>160 || typeof status!=='string' || (status && !STATUSES.includes(status)) || typeof valid!=='string' || (valid && !VALIDITIES.includes(valid)) || typeof page!=='string' || !/^[1-9]\d{0,5}$/.test(page)) throw new Error('Filtres de devis invalides.');
  return {q:q.trim(),status,valid,page:Number(page)};
}
function filter(rows, filters, today) {
  const query=normalize(filters.q);
  const found=rows.filter(row=>(!filters.status || row.status===filters.status) && (!filters.valid || validity(row,today).type===filters.valid) && (!query || [row.number,row.title,row.client_name].some(x=>normalize(x).includes(query))));
  const pages=Math.max(1,Math.ceil(found.length/PAGE_SIZE));
  const page=Math.min(filters.page,pages);
  return { rows:found.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE), count:found.length, total:rows.length, page, pages };
}
module.exports={STATUSES,VALIDITIES,PAGE_SIZE,validity,parse,filter};
