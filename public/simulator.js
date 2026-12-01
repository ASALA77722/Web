// Le simulateur est une hypothèse locale : aucun chiffre n'est enregistré comme transaction.
function calculateScenario(v) {
  const keys = ['sites','sitePrice','starter','starterPrice','pro','proPrice','business','businessPrice','packs','packPrice','partners','partnerPrice','commission','direct','overhead','refunds'];
  for (const key of keys) if (!Number.isFinite(v[key]) || v[key] < 0) throw new Error('Saisissez des nombres positifs ou nuls.');
  if (v.commission > 100) throw new Error('La commission ne peut pas dépasser 100 %.');
  const revenue = v.sites*v.sitePrice + v.starter*v.starterPrice + v.pro*v.proPrice + v.business*v.businessPrice + v.packs*v.packPrice + v.partners*v.partnerPrice*v.commission/100;
  const expenses = v.direct + v.overhead;
  const margin = revenue - v.refunds - v.direct;
  const result = margin - v.overhead;
  return { revenue, expenses, margin, result };
}
if (typeof module !== 'undefined') module.exports = {calculateScenario};
if (typeof document !== 'undefined') {
  const form = document.getElementById('scenarioForm');
  form?.addEventListener('submit', e => {
    e.preventDefault();
    const out = document.getElementById('scenarioResult');
    try {
      const fields = Object.fromEntries(Array.from(new FormData(form), ([key,value]) => [key, value === '' ? NaN : Number(value)]));
      const r = calculateScenario(fields), money = n => new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(n);
      out.textContent = `Revenus bruts estimés : ${money(r.revenue)} · Dépenses estimées hors remboursements : ${money(r.expenses)} · Marge estimée : ${money(r.margin)} · Résultat estimé avant impôts : ${money(r.result)}.`;
    } catch (error) { out.textContent = error.message; }
  });
}
