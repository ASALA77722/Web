// Administration stratégique, financière, concurrentielle, catalogue, promotions, indicateurs & conformité France 2026
const { db, getPricing, setPricing, setSetting } = require('./db');
const L = require('./lib');
const Studio = require('./site-studio-data');
const CS = require('./commercial-strategy');

function statusBadgeClass(st) {
  if (st === 'PRÊTE À PUBLIER' || st === 'CONFORME LOGICIEL') return 'badge badge-ok';
  if (st === 'INDISPONIBLE' || st === 'DÉSACTIVÉE' || st === 'À COMPLÉTER') return 'badge badge-warn';
  return 'badge';
}

function registerAdminStrategy(app, { requireAdmin, appPage, msg, audit, adminSubNav }) {
  // 1. CATALOGUE CENTRALISÉ, CATÉGORIES FUTURES, PACKS & PROMOTIONS
  app.get('/admin/catalogue', requireAdmin, (req, res) => {
    const categories = CS.getAllCategories();
    const offers = CS.getOffers(null, false);
    const packs = CS.getPacks(false);
    const promos = CS.getPromotions(false);
    const tax = CS.getTaxConfig();

    const body = `
      ${adminSubNav('/admin/catalogue')}
      <h1>Catalogue centralisé, Packs &amp; Promotions</h1>
      <p class="muted">Régime actif : <strong>${L.esc(tax.label)}</strong> · Coût horaire de référence : <strong>${L.money(tax.hourlyCost)}/h</strong>. Aucune offre déficitaire ou incomplète ne peut être publiée sans correction ou validation explicite.</p>
      ${req.query.ok ? msg('Enregistrement effectué.') : ''}
      ${req.query.err ? msg(String(req.query.err), false) : ''}

      <section class="card">
        <h2>1. Catégories commerciales &amp; création de nouvelles catégories futures</h2>
        <div class="table-scroll">
          <table class="compare-table">
            <thead><tr><th>Catégorie</th><th>Modèle</th><th>Concurrents relevés</th><th>Statut</th><th>Public</th><th>Action</th></tr></thead>
            <tbody>
              ${categories.map(c => {
                const bmCount = db.prepare('SELECT COUNT(*) AS c FROM market_benchmarks WHERE category_slug = ?').get(c.slug).c;
                return `<tr>
                  <td><strong>${L.esc(c.name)}</strong><br><small class="muted">${L.esc(c.slug)}</small></td>
                  <td>${L.esc(c.pricing_model)}</td>
                  <td>${bmCount} / 5 min.</td>
                  <td><span class="${statusBadgeClass(c.validation_status)}">${L.esc(c.validation_status)}</span></td>
                  <td>${c.is_public ? 'Oui' : 'Masquée'}</td>
                  <td>
                    <form method="POST" action="/admin/catalogue/categorie/${L.esc(c.slug)}" class="inline-form">
                      <select name="validation_status">
                        ${CS.VALIDATION_STATUSES.map(st => `<option value="${L.esc(st)}" ${c.validation_status === st ? 'selected' : ''}>${L.esc(st)}</option>`).join('')}
                      </select>
                      <select name="is_public">
                        <option value="1" ${c.is_public ? 'selected' : ''}>Publique</option>
                        <option value="0" ${!c.is_public ? 'selected' : ''}>Non publique</option>
                      </select>
                      <button class="btn btn-outline" type="submit">Appliquer</button>
                    </form>
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>

        <details style="margin-top:16px;">
          <summary><strong>+ Préparer une nouvelle catégorie de service ou produit (gabarit sécurisé)</strong></summary>
          <form method="POST" action="/admin/catalogue/categorie" style="margin-top:12px;">
            <p class="muted">Crée automatiquement la catégorie en statut « À COMPLÉTER », 3 paliers en « À VALIDER » et un squelette d’étude concurrentielle (publication bloquée tant que 5 relevés concurrents et la rentabilité ne sont pas validés).</p>
            <div class="grid-3">
              <label>Nom de la catégorie<input name="name" maxlength="140" placeholder="Ex : Refonte graphique & UX" required></label>
              <label>Modèle tarifaire<select name="pricing_model"><option value="forfait">Forfait</option><option value="mensuel_annuel">Mensuel / Annuel</option><option value="sur_devis">Sur devis</option><option value="a_la_carte">À la carte</option></select></label>
              <label>Prix d’entrée indicatif HT (€)<input name="estimated_base_price" type="number" min="10" step="1" value="499" required></label>
            </div>
            <label>Cible client<input name="target_audience" maxlength="240" placeholder="Artisans, PME, indépendants..."></label>
            <label>Description courte<input name="description" maxlength="500" placeholder="Ce que couvre cette future catégorie..."></label>
            <button class="btn btn-primary" type="submit">Créer le squelette complet (non publié)</button>
          </form>
        </details>
      </section>

      <section class="card">
        <h2>2. Offres tarifaires &amp; protection contre la vente à perte</h2>
        <p class="muted">Chaque modification de tarif met à jour le catalogue unifié, journalise l’historique et protège les devis déjà acceptés (non rétroactif).</p>
        ${offers.map(o => {
          const fin = CS.computeFinancialSheet(o, tax);
          return `<form method="POST" action="/admin/catalogue/offre/${o.id}" class="card">
            <div class="type-card-top">
              <div><strong>${L.esc(o.name)}</strong> <small class="muted">(${L.esc(o.code)} · ${L.esc(o.category_slug)})</small></div>
              <span class="${statusBadgeClass(o.validation_status)}">${L.esc(o.validation_status)}</span>
            </div>
            <p class="muted">
              TTC affiché : <strong>${L.money(fin.priceTTC)}</strong> · Coûts directs totaux (incl. ${fin.hours}h × ${L.money(fin.hourlyRate)} + Stripe ${L.money(fin.paymentFee)}) : <strong>${L.money(fin.totalDirectCost)}</strong> ·
              Résultat unitaire estimé : <strong style="color:${fin.isDeficit ? '#fca5a5' : '#86efac'}">${L.money(fin.estimatedProfitBeforeTax)} (${fin.marginPct.toFixed(1)} %)</strong>
            </p>
            ${fin.alerts.length ? `<div class="alert err">${fin.alerts.map(L.esc).join(' · ')}</div>` : ''}
            <div class="grid-4">
              <label>Prix HT (€)<input name="price_ht" type="number" min="0" step="0.01" value="${o.price_ht}" required></label>
              <label>Heures estimées<input name="estimated_hours" type="number" min="0" step="0.05" value="${o.estimated_hours}" required></label>
              <label>Coût direct matériel (€)<input name="direct_cost" type="number" min="0" step="0.01" value="${o.direct_cost}" required></label>
              <label>Autres frais fixes (€)<input name="other_fixed_cost" type="number" min="0" step="0.01" value="${o.other_fixed_cost}" required></label>
            </div>
            <div class="grid-3">
              <label>Mensuel récurrent HT (€)<input name="recurring_monthly_ht" type="number" min="0" step="0.01" value="${o.recurring_monthly_ht}"></label>
              <label>Annuel récurrent HT (€)<input name="recurring_annual_ht" type="number" min="0" step="0.01" value="${o.recurring_annual_ht}"></label>
              <label>Statut de publication
                <select name="validation_status">
                  ${CS.VALIDATION_STATUSES.map(st => `<option value="${L.esc(st)}" ${o.validation_status === st ? 'selected' : ''}>${L.esc(st)}</option>`).join('')}
                </select>
              </label>
            </div>
            <div class="grid-2">
              <label>Quota / inclus<input name="usage_quota_label" maxlength="300" value="${L.esc(o.usage_quota_label)}"></label>
              <label>Motif de modification (historique)<input name="reason" maxlength="200" placeholder="Ex : Ajustement suite étude coûts"></label>
            </div>
            ${fin.isDeficit ? `<label><input type="checkbox" name="deficit_override" value="1" ${o.deficit_override ? 'checked' : ''}> Autoriser exceptionnellement malgré marge négative (non recommandé)</label>` : ''}
            <button class="btn btn-outline" type="submit">Enregistrer &amp; recalculer la rentabilité</button>
          </form>`;
        }).join('')}
      </section>

      <section class="card">
        <h2>3. Packs groupés transparents</h2>
        ${packs.map(p => `<form method="POST" action="/admin/catalogue/pack/${p.id}" class="card">
          <div class="type-card-top"><strong>${L.esc(p.name)}</strong><span class="${statusBadgeClass(p.validation_status)}">${L.esc(p.validation_status)}</span></div>
          <p class="muted">Somme séparée : <strong>${L.money(p.separateTotal)}</strong> → Prix pack : <strong>${L.money(p.pack_price_ht)}</strong> (économie client ${L.money(p.savingsEur)} / -${p.savingsPct.toFixed(1)} %) · Profit estimé : <strong>${L.money(p.estProfit)}</strong></p>
          <div class="grid-4">
            <label>Nom<input name="name" maxlength="120" value="${L.esc(p.name)}" required></label>
            <label>Prix pack HT (€)<input name="pack_price_ht" type="number" min="0" step="0.01" value="${p.pack_price_ht}" required></label>
            <label>Coût estimé (€)<input name="estimated_cost" type="number" min="0" step="0.01" value="${p.estimated_cost}" required></label>
            <label>Statut<select name="validation_status">${CS.VALIDATION_STATUSES.map(st => `<option value="${L.esc(st)}" ${p.validation_status === st ? 'selected' : ''}>${L.esc(st)}</option>`).join('')}</select></label>
          </div>
          <button class="btn btn-outline" type="submit">Mettre à jour le pack</button>
        </form>`).join('')}
      </section>

      <section class="card">
        <h2>4. Promotions &amp; coupons (conformes DGCCRF Omnibus — art. L. 112-1-1)</h2>
        <p class="muted">Toute promotion active exige la mention exacte du prix le plus bas pratiqué les 30 jours précédents, une date de fin claire et un plafond d’utilisations.</p>
        <form method="POST" action="/admin/catalogue/promo" class="card">
          <h3>Créer une promotion transparente</h3>
          <div class="grid-4">
            <label>Code promo<input name="code" maxlength="32" placeholder="BIENVENUE50" required></label>
            <label>Libellé public<input name="label" maxlength="160" placeholder="Offre lancement printemps" required></label>
            <label>Type<select name="discount_type"><option value="percent">Pourcentage (%)</option><option value="fixed">Montant fixe (€)</option></select></label>
            <label>Valeur<input name="discount_value" type="number" min="1" max="50" step="0.5" value="10" required></label>
          </div>
          <div class="grid-4">
            <label>Prix min. 30 jours antérieurs (€)<input name="previous_lowest_price_30d" type="number" min="1" step="0.01" value="499" required></label>
            <label>Montant min. commande (€)<input name="min_order_amount" type="number" min="0" step="0.01" value="499" required></label>
            <label>Début<input name="valid_from" type="date" value="2026-12-01" required></label>
            <label>Fin<input name="valid_until" type="date" value="2027-01-31" required></label>
          </div>
          <div class="grid-2">
            <label>Plafond d’utilisations<input name="max_uses" type="number" min="1" max="10000" value="25" required></label>
            <label>Conditions d’éligibilité<input name="eligibility_note" maxlength="300" value="Valable sur 1er projet, non cumulable, dans la limite des places disponibles."></label>
          </div>
          <button class="btn btn-primary" type="submit">Créer la promotion (inactive par défaut)</button>
        </form>
        ${promos.map(pr => `<form method="POST" action="/admin/catalogue/promo/${pr.id}" class="card">
          <div class="type-card-top"><strong>${L.esc(pr.code)} — ${L.esc(pr.label)}</strong><span class="${pr.active ? 'badge badge-ok' : 'badge'}">${pr.active ? 'Active' : 'Inactive'}</span></div>
          <p class="muted">Réduction : ${pr.discount_type === 'percent' ? `${pr.discount_value} %` : L.money(pr.discount_value)} · Prix réf. 30 j. : ${L.money(pr.previous_lowest_price_30d)} · ${pr.uses_count}/${pr.max_uses} utilisations · Du ${L.esc(pr.valid_from)} au ${L.esc(pr.valid_until)}</p>
          <button class="btn btn-outline" type="submit" name="active" value="${pr.active ? '0' : '1'}">${pr.active ? 'Désactiver cette promotion' : 'Activer cette promotion'}</button>
        </form>`).join('')}
      </section>
    `;
    appPage(req, res, 'Admin — Catalogue unifié', body, { active: 'admin' });
  });

  app.post('/admin/catalogue/categorie', requireAdmin, (req, res) => {
    const { name, pricing_model, estimated_base_price, target_audience, description } = req.body;
    if (!name || String(name).trim().length < 2) return res.redirect('/admin/catalogue?err=Nom+de+cat%C3%A9gorie+requis');
    CS.createCommercialCategory({ name, pricing_model, estimated_base_price, target_audience, description });
    audit(req.user.id, 'nouvelle catégorie commerciale préparée');
    res.redirect('/admin/catalogue?ok=1');
  });

  app.post('/admin/catalogue/categorie/:slug', requireAdmin, (req, res) => {
    const slug = req.params.slug;
    const status = CS.VALIDATION_STATUSES.includes(req.body.validation_status) ? req.body.validation_status : 'À VALIDER';
    const isPublic = req.body.is_public === '1' ? 1 : 0;
    if (status === 'PRÊTE À PUBLIER') {
      const bmCount = db.prepare('SELECT COUNT(*) AS c FROM market_benchmarks WHERE category_slug = ?').get(slug).c;
      if (bmCount < 5) {
        return res.redirect('/admin/catalogue?err=' + encodeURIComponent(`Impossible de publier « ${slug} » : ${bmCount}/5 concurrents sourcés.`));
      }
      const tax = CS.getTaxConfig();
      const catOffers = CS.getOffers(slug, false);
      if (catOffers.some(o => CS.computeFinancialSheet(o, tax).isDeficit && !o.deficit_override)) {
        return res.redirect('/admin/catalogue?err=' + encodeURIComponent(`Impossible de publier « ${slug} » : au moins une offre est déficitaire.`));
      }
    }
    db.prepare("UPDATE commercial_categories SET validation_status = ?, is_public = ?, updated_at = datetime('now') WHERE slug = ?").run(status, isPublic, slug);
    audit(req.user.id, `catégorie ${slug} mise à jour (${status})`);
    res.redirect('/admin/catalogue?ok=1');
  });

  app.post('/admin/catalogue/offre/:id', requireAdmin, (req, res) => {
    const offer = db.prepare('SELECT * FROM catalog_offers WHERE id = ?').get(req.params.id);
    if (!offer) return res.status(404).send('Offre introuvable.');
    const priceHT = Number(req.body.price_ht);
    const hours = Number(req.body.estimated_hours);
    const directCost = Number(req.body.direct_cost);
    const otherCost = Number(req.body.other_fixed_cost);
    const mHT = Number(req.body.recurring_monthly_ht || 0);
    const aHT = Number(req.body.recurring_annual_ht || 0);
    const status = CS.VALIDATION_STATUSES.includes(req.body.validation_status) ? req.body.validation_status : offer.validation_status;
    const deficitOverride = req.body.deficit_override === '1' ? 1 : 0;
    if ([priceHT, hours, directCost, otherCost, mHT, aHT].some(v => !Number.isFinite(v) || v < 0 || v > 1000000)) {
      return res.status(400).send('Valeurs numériques invalides.');
    }

    const simulated = CS.computeFinancialSheet({ ...offer, price_ht: priceHT, estimated_hours: hours, direct_cost: directCost, other_fixed_cost: otherCost, recurring_monthly_ht: mHT, recurring_annual_ht: aHT });
    if (simulated.isDeficit && status === 'PRÊTE À PUBLIER' && !deficitOverride) {
      return res.redirect('/admin/catalogue?err=' + encodeURIComponent(`Publication bloquée pour « ${offer.name} » : marge négative estimée (${simulated.estimatedProfitBeforeTax.toFixed(2)} €).`));
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      CS.recordPriceChange('offer', offer.code, offer.name, offer.price_ht, priceHT, req.user, req.body.reason || 'Mise à jour depuis Catalogue');
      db.prepare(
        "UPDATE catalog_offers SET price_ht = ?, estimated_hours = ?, direct_cost = ?, other_fixed_cost = ?, recurring_monthly_ht = ?, recurring_annual_ht = ?, usage_quota_label = ?, validation_status = ?, deficit_override = ?, last_verified_at = datetime('now') WHERE id = ?"
      ).run(priceHT, hours, directCost, otherCost, mHT, aHT, String(req.body.usage_quota_label || offer.usage_quota_label).slice(0, 300), status, deficitOverride, offer.id);
      CS.syncCommercialOfferToPricing(offer.code, priceHT, setPricing, () => Studio.syncPricingToCatalog(getPricing()));
      db.exec('COMMIT');
    } catch (err) { db.exec('ROLLBACK'); throw err; }
    audit(req.user.id, `offre ${offer.code} modifiée`);
    res.redirect('/admin/catalogue?ok=1');
  });

  app.post('/admin/catalogue/pack/:id', requireAdmin, (req, res) => {
    const pack = db.prepare('SELECT * FROM service_packs WHERE id = ?').get(req.params.id);
    if (!pack) return res.status(404).send('Pack introuvable.');
    const price = Number(req.body.pack_price_ht);
    const estCost = Number(req.body.estimated_cost);
    const status = CS.VALIDATION_STATUSES.includes(req.body.validation_status) ? req.body.validation_status : pack.validation_status;
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(estCost) || estCost < 0) return res.status(400).send('Valeurs invalides.');
    if (status === 'PRÊTE À PUBLIER' && price <= estCost) {
      return res.redirect('/admin/catalogue?err=' + encodeURIComponent(`Pack « ${pack.name} » bloqué : prix (${price} €) <= coût estimé (${estCost} €).`));
    }
    CS.recordPriceChange('pack', pack.slug, pack.name, pack.pack_price_ht, price, req.user, 'Mise à jour pack');
    db.prepare('UPDATE service_packs SET name = ?, pack_price_ht = ?, estimated_cost = ?, validation_status = ? WHERE id = ?')
      .run(String(req.body.name || pack.name).trim().slice(0, 120), price, estCost, status, pack.id);
    res.redirect('/admin/catalogue?ok=1');
  });

  app.post('/admin/catalogue/promo', requireAdmin, (req, res) => {
    const code = String(req.body.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const label = String(req.body.label || '').trim().slice(0, 160);
    const type = req.body.discount_type === 'fixed' ? 'fixed' : 'percent';
    const val = Number(req.body.discount_value);
    const prev30d = Number(req.body.previous_lowest_price_30d);
    const minOrder = Number(req.body.min_order_amount || 0);
    const maxUses = Number(req.body.max_uses || 100);
    if (!code || !label || !Number.isFinite(val) || val <= 0 || !Number.isFinite(prev30d) || prev30d <= 0) {
      return res.redirect('/admin/catalogue?err=Param%C3%A8tres+promo+invalides+(prix+30j+obligatoire)');
    }
    try {
      db.prepare('INSERT INTO promotions (code, label, discount_type, discount_value, previous_lowest_price_30d, min_order_amount, valid_from, valid_until, max_uses, eligibility_note, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)')
        .run(code, label, type, val, prev30d, minOrder, String(req.body.valid_from || ''), String(req.body.valid_until || ''), maxUses, String(req.body.eligibility_note || '').slice(0, 300));
    } catch {
      return res.redirect('/admin/catalogue?err=Code+promo+d%C3%A9j%C3%A0+existant');
    }
    audit(req.user.id, `promo ${code} créée`);
    res.redirect('/admin/catalogue?ok=1');
  });

  app.post('/admin/catalogue/promo/:id', requireAdmin, (req, res) => {
    const active = req.body.active === '1' ? 1 : 0;
    db.prepare('UPDATE promotions SET active = ? WHERE id = ?').run(active, req.params.id);
    res.redirect('/admin/catalogue?ok=1');
  });

  // 2. ÉTUDE DE MARCHÉ 2026, RENTABILITÉ & SIMULATIONS MULTI-VOLUMES
  app.get('/admin/strategie', requireAdmin, (req, res) => {
    const categories = CS.getAllCategories();
    const selectedCat = typeof req.query.categorie === 'string' && categories.some(c => c.slug === req.query.categorie)
      ? req.query.categorie
      : '';
    const offers = CS.getOffers(selectedCat || null, false);
    const benchmarks = CS.getBenchmarks(selectedCat || null);
    const tax = CS.getTaxConfig();

    const body = `
      ${adminSubNav('/admin/strategie')}
      <h1>Étude concurrentielle 2026 &amp; Simulations de rentabilité</h1>
      <p class="muted">Base de calcul : régime <strong>${L.esc(tax.label)}</strong> · Frais de structure mensuels : <strong>${L.money(tax.monthlyOverhead)}</strong> · Frais Stripe EEE référence : 1,5 % + 0,25 €. La TVA éventuelle n’est jamais comptée comme bénéfice.</p>
      ${req.query.ok ? msg('Relevé concurrentiel enregistré.') : ''}

      <form method="GET" action="/admin/strategie" class="card quote-search">
        <div class="search-two">
          <label>Filtrer par catégorie
            <select name="categorie">
              <option value="">Toutes les catégories (${categories.length})</option>
              ${categories.map(c => `<option value="${L.esc(c.slug)}" ${selectedCat === c.slug ? 'selected' : ''}>${L.esc(c.name)}</option>`).join('')}
            </select>
          </label>
          <div style="display:flex;align-items:flex-end;gap:10px;">
            <button class="btn btn-primary" type="submit">Filtrer</button>
            <a class="btn btn-ghost" href="/admin/strategie">Tout voir</a>
          </div>
        </div>
      </form>

      <section class="card">
        <h2>1. Fiches financières &amp; scénarios à 1, 10, 50, 100 et 500 ventes</h2>
        ${offers.map(o => {
          const sim = CS.simulateScenarios(o, tax);
          const f = sim.fin;
          return `<details class="card" ${offers.length <= 4 ? 'open' : ''}>
            <summary><strong>${L.esc(o.name)}</strong> — HT : ${L.money(f.priceHT)} · TTC : ${L.money(f.priceTTC)} · Résultat unitaire estimé : <strong>${L.money(f.estimatedProfitBeforeTax)} (${f.marginPct.toFixed(1)} %)</strong> · Seuil mensuel : ${sim.breakEvenUnits ? `${sim.breakEvenUnits} vente(s)` : 'Non atteint'}</summary>
            <div style="margin-top:12px;">
              <p class="muted">Main d’œuvre : ${f.hours} h × ${L.money(f.hourlyRate)} = ${L.money(f.laborCost)} · Direct : ${L.money(f.directMaterialCost)} · Autres : ${L.money(f.otherCost)} · Frais paiement : ${L.money(f.paymentFee)} · Marge brute hors main-d’œuvre : ${L.money(f.grossMarginEur)}</p>
              ${f.annualCalc ? `<p class="muted"><strong>Projection annuelle :</strong> Mensuel × 12 = ${L.money(f.annualCalc.twelveMonthsHT)} vs Annuel = ${L.money(f.annualCalc.annualHT)} (remise ${f.annualCalc.savingPct.toFixed(1)} %) · Résultat annuel net estimé : <strong>${L.money(f.annualCalc.annualNetMargin)}</strong></p>` : ''}
              <div class="table-scroll">
                <table class="compare-table">
                  <thead><tr><th>Volume</th><th>CA HT</th><th>Coûts directs</th><th>Charges fixes</th><th>Résultat avant impôt</th></tr></thead>
                  <tbody>
                    ${sim.scenarios.map(s => `<tr>
                      <td>${s.qty} vente(s)</td>
                      <td>${L.money(s.revenueHT)}</td>
                      <td>${L.money(s.variableCosts)}</td>
                      <td>${L.money(s.fixedOverhead)}</td>
                      <td><strong style="color:${s.lossRisk ? '#fca5a5' : '#86efac'}">${L.money(s.netResultBeforeTax)}</strong></td>
                    </tr>`).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          </details>`;
        }).join('')}
      </section>

      <section class="card">
        <h2>2. Relevés concurrentiels datés (${benchmarks.length})</h2>
        <div class="table-scroll">
          <table class="compare-table">
            <thead><tr><th>Catégorie</th><th>Concurrent</th><th>Prix relevé</th><th>Mensuel / Annuel</th><th>Forces / Faiblesses</th><th>Date &amp; Source</th></tr></thead>
            <tbody>
              ${benchmarks.map(b => `<tr>
                <td><small>${L.esc(b.category_slug)}</small></td>
                <td><strong>${L.esc(b.competitor_name)}</strong><br><small class="muted">${L.esc(b.competitor_type)} · ${L.esc(b.service_name)}</small></td>
                <td><strong>${L.esc(b.price_display)}</strong> (${L.esc(b.tax_basis)})</td>
                <td><small>${L.esc(b.monthly_price)} / ${L.esc(b.annual_price)}</small></td>
                <td><small>+ ${L.esc(b.strengths)}<br>− ${L.esc(b.weaknesses)}</small></td>
                <td><small>${L.esc(b.checked_date)}<br>${L.esc(b.source_url)}</small></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>

        <details style="margin-top:16px;">
          <summary><strong>+ Ajouter un relevé concurrent sourcé et daté</strong></summary>
          <form method="POST" action="/admin/strategie/concurrent" style="margin-top:12px;">
            <div class="grid-3">
              <label>Catégorie<select name="category_slug">${categories.map(c => `<option value="${L.esc(c.slug)}">${L.esc(c.name)}</option>`).join('')}</select></label>
              <label>Concurrent<input name="competitor_name" maxlength="160" required></label>
              <label>Type<select name="competitor_type"><option value="direct_saas">Plateforme SaaS</option><option value="freelance">Freelance</option><option value="agence">Agence</option><option value="hebergeur">Hébergeur</option><option value="outil_gestion">Logiciel gestion</option></select></label>
            </div>
            <div class="grid-3">
              <label>Prix affiché exact<input name="price_display" maxlength="160" placeholder="Ex : 29 € HT / mois ou Sur devis" required></label>
              <label>Base fiscale<select name="tax_basis"><option>HT</option><option>TTC</option><option>Non précisé</option></select></label>
              <label>Date de relevé<input name="checked_date" type="date" value="2026-12-01" required></label>
            </div>
            <div class="grid-2">
              <label>URL source vérifiée (HTTPS)<input name="source_url" maxlength="400" placeholder="https://..." required></label>
              <label>Service / offre relevée<input name="service_name" maxlength="160" required></label>
            </div>
            <div class="grid-2">
              <label>Points forts<input name="strengths" maxlength="300"></label>
              <label>Limites / faiblesses<input name="weaknesses" maxlength="300"></label>
            </div>
            <button class="btn btn-primary" type="submit">Enregistrer ce relevé</button>
          </form>
        </details>
      </section>
    `;
    appPage(req, res, 'Admin — Marché & rentabilité', body, { active: 'admin' });
  });

  app.post('/admin/strategie/concurrent', requireAdmin, (req, res) => {
    const { category_slug, competitor_name, competitor_type, price_display, tax_basis, checked_date, source_url, service_name, strengths, weaknesses } = req.body;
    if (!competitor_name || !price_display || !source_url) return res.status(400).send('Données concurrentielles incomplètes.');
    db.prepare(
      'INSERT INTO market_benchmarks (category_slug, competitor_name, competitor_type, service_name, price_display, tax_basis, source_url, official_url, checked_date, strengths, weaknesses) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      String(category_slug || 'sites-vitrines'),
      String(competitor_name).trim().slice(0, 160),
      String(competitor_type || 'direct_saas').slice(0, 40),
      String(service_name || '').trim().slice(0, 160),
      String(price_display).trim().slice(0, 160),
      String(tax_basis || 'HT').slice(0, 30),
      String(source_url).trim().slice(0, 400),
      String(source_url).trim().slice(0, 400),
      String(checked_date || '2026-12-01').slice(0, 20),
      String(strengths || '').slice(0, 300),
      String(weaknesses || '').slice(0, 300)
    );
    res.redirect('/admin/strategie?ok=1');
  });

  // 3. INDICATEURS RÉELS, ALERTES, SUGGESTIONS, ABONNEMENTS CLIENTS & HISTORIQUE DES PRIX
  app.get('/admin/indicateurs', requireAdmin, (req, res) => {
    const stats = CS.getFunnelStats();
    const { alerts, suggestions } = CS.getAdminAlertsAndSuggestions();
    const history = CS.getPriceHistory(40);
    const subs = db.prepare('SELECT cs.*, u.email, u.name AS client_name FROM client_subscriptions cs LEFT JOIN users u ON u.id = cs.user_id ORDER BY cs.id DESC').all();

    const body = `
      ${adminSubNav('/admin/indicateurs')}
      <h1>Indicateurs réels, Alertes &amp; Historique tarifaire</h1>
      <p class="muted">Données mesurées uniquement sur votre base réelle. Les suggestions ci-dessous ne modifient jamais vos prix ou conditions sans votre décision.</p>
      ${req.query.ok ? msg('Statut abonnement mis à jour.') : ''}

      <div class="grid-4">
        <div class="card"><div class="price">${stats.draftsStarted} / ${stats.projectsSent}</div><p>Brouillons / Envoyés (abandon ${stats.abandonRate} %)</p></div>
        <div class="card"><div class="price">${stats.conversionRate} %</div><p>Conversion demandes → devis acceptés (${stats.quotesAccepted}/${stats.projectsSent})</p></div>
        <div class="card"><div class="price">${L.money(stats.avgBasket)}</div><p>Panier moyen devis acceptés</p></div>
        <div class="card"><div class="price">${L.money(stats.revenueInvoicesPaid + stats.revenuePurchasesPaid)}</div><p>CA encaissé réel (dépenses : ${L.money(stats.generalExpenses + stats.projectExpenses)})</p></div>
      </div>

      <div class="grid-4">
        <div class="card"><div class="price">${stats.activeSubsCount}</div><p>Abonnements actifs (MRR : ${L.money(stats.activeMrrHT)}/mois)</p></div>
        <div class="card"><div class="price">${stats.cancelledSubsCount}</div><p>Résiliations / rétractations</p></div>
        <div class="card"><div class="price">${stats.satisfactionRating ? `${stats.satisfactionRating} / 5` : '—'}</div><p>Satisfaction moyenne (${stats.satisfactionCount} avis réel(s))</p></div>
        <div class="card"><div class="price">${alerts.length}</div><p>Alerte(s) de gestion détectée(s)</p></div>
      </div>

      <div class="grid-2">
        <section class="card">
          <h2>Alertes automatiques (${alerts.length})</h2>
          ${alerts.map(a => `<div class="alert ${a.level === 'danger' ? 'err' : 'ok'}"><strong>${L.esc(a.title)}</strong><br><small>${L.esc(a.detail)}</small></div>`).join('') || '<p class="muted">Aucune alerte active.</p>'}
        </section>
        <section class="card">
          <h2>Suggestions décisionnelles (non automatiques)</h2>
          <ul class="clean-list">
            ${suggestions.map(s => `<li>◆ ${L.esc(s)}</li>`).join('')}
          </ul>
          <h3>Entonnoir configurateur (vues par étape)</h3>
          ${stats.stepViews.length ? stats.stepViews.map(sv => `<p>Étape ${sv.step} : <strong>${sv.c}</strong> visite(s)</p>`).join('') : '<p class="muted">Pas encore de visites enregistrées.</p>'}
        </section>
      </div>

      <section class="card">
        <h2>Gestion des abonnements &amp; demandes clients (${subs.length})</h2>
        ${subs.map(s => `<div class="card">
          <div class="type-card-top"><strong>${L.esc(s.plan_name)} — ${L.esc(s.client_name || s.email)}</strong><span class="badge">${L.esc(s.status)}</span></div>
          <p class="muted">${L.esc(s.billing_cycle)} · ${L.money(s.price_ttc)} · Quota : ${s.quota_used}/${s.quota_limit} · Prochaine échéance : ${L.esc(s.next_billing_date || '—')} · ${L.esc(s.payment_status)}</p>
          ${s.cancel_reason ? `<p><small>Motif client : ${L.esc(s.cancel_reason)}</small></p>` : ''}
          <form method="POST" action="/admin/indicateurs/abonnement/${s.id}" class="inline-form">
            <select name="status">
              ${['demande en attente', 'actif', 'impayé', 'résilié', 'rétracté', 'remboursé'].map(st => `<option ${s.status === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
            <input name="payment_status" maxlength="120" value="${L.esc(s.payment_status)}" placeholder="Statut paiement réel">
            <input name="quota_used" type="number" min="0" max="10000" step="1" value="${Number(s.quota_used || 0)}" title="Quota consommé" style="max-width:110px;">
            <button class="btn btn-outline" type="submit">Mettre à jour</button>
          </form>
        </div>`).join('') || '<p class="muted">Aucune demande d’abonnement enregistrée.</p>'}
      </section>

      <section class="card">
        <h2>Historique des modifications de prix (${history.length})</h2>
        <div class="table-scroll">
          <table class="compare-table">
            <thead><tr><th>Date</th><th>Élément</th><th>Ancien prix</th><th>Nouveau prix</th><th>Admin</th><th>Motif</th></tr></thead>
            <tbody>
              ${history.map(h => `<tr>
                <td><small>${L.esc(h.changed_at)}</small></td>
                <td>${L.esc(h.entity_label)} <small class="muted">(${L.esc(h.entity_key)})</small></td>
                <td>${L.money(h.old_price)}</td>
                <td><strong>${L.money(h.new_price)}</strong></td>
                <td><small>${L.esc(h.admin_email)}</small></td>
                <td><small>${L.esc(h.reason)}</small></td>
              </tr>`).join('') || '<tr><td colspan="6">Aucune modification de prix journalisée.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;
    appPage(req, res, 'Admin — Indicateurs & alertes', body, { active: 'admin' });
  });

  app.post('/admin/indicateurs/abonnement/:id', requireAdmin, (req, res) => {
    const allowed = ['demande en attente', 'actif', 'impayé', 'résilié', 'rétracté', 'remboursé'];
    const st = allowed.includes(req.body.status) ? req.body.status : 'demande en attente';
    const paySt = String(req.body.payment_status || 'traitement manuel').slice(0, 120);
    const quotaUsed = Number(req.body.quota_used);
    if (req.body.quota_used !== undefined && (!Number.isInteger(quotaUsed) || quotaUsed < 0 || quotaUsed > 100000)) {
      return res.status(400).send('Quota invalide.');
    }
    if (req.body.quota_used !== undefined) {
      db.prepare('UPDATE client_subscriptions SET status = ?, payment_status = ?, quota_used = ? WHERE id = ?').run(st, paySt, quotaUsed, req.params.id);
    } else {
      db.prepare('UPDATE client_subscriptions SET status = ?, payment_status = ? WHERE id = ?').run(st, paySt, req.params.id);
    }
    audit(req.user.id, `abonnement #${req.params.id} -> ${st}`);
    res.redirect('/admin/indicateurs?ok=1');
  });

  // 4. CONFORMITÉ LÉGALE FRANCE 2026, TVA, MENTIONS LÉGALES & PARRAINAGE
  app.get('/admin/conformite', requireAdmin, (req, res) => {
    const tax = CS.getTaxConfig();
    const legal = CS.getLegalConfig();
    const checks = db.prepare('SELECT * FROM legal_checks ORDER BY rowid ASC').all();

    const body = `
      ${adminSubNav('/admin/conformite')}
      <h1>TVA, Conformité France 2026 &amp; Mentions légales</h1>
      <p class="muted">Configurez votre régime fiscal exact et vos mentions obligatoires (Service-Public / DGCCRF / CNIL). Aucune information légale n’est inventée ni pré-remplie avec de faux numéros.</p>
      ${req.query.ok ? msg('Paramètres de conformité enregistrés.') : ''}

      <form method="POST" action="/admin/conformite/parametres" class="card">
        <h2>1. Régime de TVA &amp; coûts de référence du studio</h2>
        <div class="grid-3">
          <label>Régime TVA applicable
            <select name="studio_tax_regime">
              <option value="franchise" ${tax.regime === 'franchise' ? 'selected' : ''}>Franchise en base (0 % — art. L. 223 CIBS / 293 B CGI)</option>
              <option value="normal" ${tax.regime === 'normal' ? 'selected' : ''}>TVA normale applicable (20 %)</option>
            </select>
          </label>
          <label>Coût horaire de référence (€/h)<input name="studio_hourly_cost" type="number" min="5" max="500" step="0.5" value="${tax.hourlyCost}" required></label>
          <label>Charges fixes mensuelles estimées (€/mois)<input name="studio_monthly_overhead" type="number" min="0" max="50000" step="1" value="${tax.monthlyOverhead}" required></label>
        </div>

        <h2>2. Identité légale &amp; hébergeur (alimente /mentions-legales et /cgv)</h2>
        <div class="grid-3">
          <label>Nom / Raison sociale<input name="legal_company_name" maxlength="160" value="${L.esc(legal.legal_company_name)}" placeholder="À compléter avant exploitation"></label>
          <label>Forme juridique<input name="legal_form" maxlength="160" value="${L.esc(legal.legal_form)}"></label>
          <label>N° SIREN / SIRET<input name="legal_siren" maxlength="60" value="${L.esc(legal.legal_siren)}" placeholder="À compléter (9 ou 14 chiffres)"></label>
        </div>
        <div class="grid-2">
          <label>RCS / RNE / Répertoire des métiers<input name="legal_rcs_rne" maxlength="160" value="${L.esc(legal.legal_rcs_rne)}" placeholder="Ex : RNE / RCS Ville..."></label>
          <label>Adresse professionnelle complète<input name="legal_address" maxlength="240" value="${L.esc(legal.legal_address)}" placeholder="Adresse du siège / EI"></label>
        </div>
        <div class="grid-3">
          <label>Hébergeur du site (nom)<input name="legal_host_name" maxlength="160" value="${L.esc(legal.legal_host_name)}" placeholder="Ex : OVHcloud, Render..."></label>
          <label>Adresse de l’hébergeur<input name="legal_host_address" maxlength="240" value="${L.esc(legal.legal_host_address)}"></label>
          <label>Téléphone hébergeur<input name="legal_host_phone" maxlength="60" value="${L.esc(legal.legal_host_phone)}"></label>
        </div>
        <div class="grid-2">
          <label>Médiateur de la consommation B2C (obligatoire avant vente particuliers)<input name="legal_mediator_name" maxlength="200" value="${L.esc(legal.legal_mediator_name)}" placeholder="Nom de l’organisme médiateur agréé"></label>
          <label>Site web du médiateur<input name="legal_mediator_url" maxlength="300" value="${L.esc(legal.legal_mediator_url)}" placeholder="https://..."></label>
        </div>

        <h2>3. Programme de parrainage plafonné</h2>
        <div class="grid-3">
          <label>Statut parrainage
            <select name="referral_enabled">
              <option value="0" ${!legal.referral_enabled ? 'selected' : ''}>Désactivé (par défaut)</option>
              <option value="1" ${legal.referral_enabled ? 'selected' : ''}>Activé sous plafond mensuel</option>
            </select>
          </label>
          <label>Plafond mensuel global (€)<input name="referral_budget_cap" type="number" min="0" max="10000" value="${legal.referral_budget_cap}"></label>
          <label>Commande min. pour récompense (€)<input name="referral_min_order" type="number" min="100" max="50000" value="${legal.referral_min_order}"></label>
        </div>
        <button class="btn btn-primary" type="submit">Enregistrer tous les paramètres</button>
      </form>

      <section class="card">
        <h2>4. Checklist réglementaire France 2026 (sources officielles)</h2>
        ${checks.map(ch => `<form method="POST" action="/admin/conformite/check/${L.esc(ch.check_key)}" class="card">
          <div class="type-card-top"><strong>${L.esc(ch.title)}</strong><span class="${statusBadgeClass(ch.status)}">${L.esc(ch.status)}</span></div>
          <p>${L.esc(ch.requirement)}</p>
          <p class="muted"><small>Source : <a href="${L.esc(ch.source_url)}" target="_blank" rel="noopener">${L.esc(ch.source_label)}</a></small></p>
          <div class="inline-form">
            <select name="status">
              ${['À COMPLÉTER', 'À VÉRIFIER', 'CONFORME LOGICIEL', 'VALIDÉ PAR PRO'].map(st => `<option ${ch.status === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
            <input name="notes" maxlength="300" value="${L.esc(ch.notes)}">
            <button class="btn btn-outline" type="submit">Mettre à jour</button>
          </div>
        </form>`).join('')}
      </section>
    `;
    appPage(req, res, 'Admin — Conformité & TVA', body, { active: 'admin' });
  });

  app.post('/admin/conformite/parametres', requireAdmin, (req, res) => {
    const b = req.body;
    const regime = b.studio_tax_regime === 'normal' ? 'normal' : 'franchise';
    setSetting('studio_tax_regime', regime);
    setSetting('studio_vat_rate', regime === 'normal' ? '20' : '0');
    const hourly = Number(b.studio_hourly_cost || 30);
    const overhead = Number(b.studio_monthly_overhead || 120);
    if (Number.isFinite(hourly) && hourly >= 0) setSetting('studio_hourly_cost', String(hourly));
    if (Number.isFinite(overhead) && overhead >= 0) setSetting('studio_monthly_overhead', String(overhead));

    for (const k of ['legal_company_name', 'legal_form', 'legal_siren', 'legal_rcs_rne', 'legal_address', 'legal_host_name', 'legal_host_address', 'legal_host_phone', 'legal_mediator_name', 'legal_mediator_url']) {
      setSetting(k, String(b[k] || '').trim().slice(0, 300));
    }
    setSetting('referral_enabled', b.referral_enabled === '1' ? '1' : '0');
    setSetting('referral_budget_cap', String(Math.max(0, Number(b.referral_budget_cap || 500))));
    setSetting('referral_min_order', String(Math.max(0, Number(b.referral_min_order || 499))));
    audit(req.user.id, 'paramètres légaux & TVA mis à jour');
    res.redirect('/admin/conformite?ok=1');
  });

  app.post('/admin/conformite/check/:key', requireAdmin, (req, res) => {
    db.prepare("UPDATE legal_checks SET status = ?, notes = ?, checked_at = date('now') WHERE check_key = ?")
      .run(String(req.body.status || 'À VÉRIFIER').slice(0, 40), String(req.body.notes || '').slice(0, 300), req.params.key);
    res.redirect('/admin/conformite?ok=1');
  });
}

module.exports = { registerAdminStrategy };
