// Pages publiques commerciales : Comparateur complet d'offres (/comparer), packs transparents & comparatif marché 2026 daté
const L = require('./lib');
const CS = require('./commercial-strategy');
const { getPricing } = require('./db');

function formatMoneyTax(amountHT, tax) {
  const ht = Number(amountHT || 0);
  if (tax.regime === 'normal' && tax.vatRate > 0) {
    const ttc = Math.round(ht * (1 + tax.vatRate / 100) * 100) / 100;
    return `${L.money(ht)} HT <small class="muted">(${L.money(ttc)} TTC)</small>`;
  }
  return `${L.money(ht)} <small class="muted">(TVA non appl.)</small>`;
}

function renderPacksBlock(packs, tax) {
  if (!packs.length) return '';
  return `<section class="pricing-section" id="packs">
    <div class="pricing-section-heading">
      <div><span class="section-index">04 / PACKS TRANSPARENTS</span><h2>Packs groupés (économie réelle vérifiée)</h2></div>
      <p>Chaque pack regroupe des prestations complémentaires avec un avantage tarifaire calculé ligne par ligne par rapport à l’achat séparé.</p>
    </div>
    <div class="grid-3">
      ${packs.map(p => `<article class="card pricing-home-card">
        <div class="type-card-top"><span class="badge">Pack avantageux</span><span class="badge">Économie : ${L.money(p.savingsEur)} (-${p.savingsPct.toFixed(0)} %)</span></div>
        <h3>${L.esc(p.name)}</h3>
        <p class="muted">${L.esc(p.tagline)}</p>
        <ul class="clean-list">
          ${p.items.map(it => `<li>✓ ${L.esc(it.label)} <span class="muted">(${L.money(it.separate_price)} séparément)</span></li>`).join('')}
        </ul>
        <p class="muted">Total séparé : ${L.money(p.separateTotal)} → <strong>Pack : ${formatMoneyTax(p.pack_price_ht, tax)}</strong></p>
        ${p.limits_note ? `<p class="muted"><small>${L.esc(p.limits_note)}</small></p>` : ''}
        <a class="btn btn-primary" href="/configurateur?pack=${encodeURIComponent(p.slug)}">Choisir ce pack →</a>
      </article>`).join('')}
    </div>
  </section>`;
}

function renderPromotionsBlock(promos) {
  const today = new Date().toISOString().slice(0, 10);
  const visible = promos.filter(p => p.active && (!p.valid_until || today <= p.valid_until) && (!p.valid_from || today >= p.valid_from) && (p.max_uses === 0 || p.uses_count < p.max_uses));
  if (!visible.length) return '';
  return `<section class="pricing-section" id="promotions">
    <div class="pricing-section-heading">
      <div><span class="section-index">OFFRES EN COURS</span><h2>Promotions conformes (prix antérieur 30 j. affiché)</h2></div>
      <p>Conformément à la réglementation (art. L. 112-1-1 C. conso), toute réduction indique le prix le plus bas pratiqué les 30 jours précédents et ses conditions exactes.</p>
    </div>
    <div class="grid-3">
      ${visible.map(pr => `<article class="card">
        <span class="badge">Code : ${L.esc(pr.code)}</span>
        <h3>${L.esc(pr.label)}</h3>
        <p><strong>Réduction :</strong> ${pr.discount_type === 'percent' ? `-${Number(pr.discount_value).toFixed(0)} %` : `-${L.money(pr.discount_value)}`}</p>
        <p class="muted">Prix de référence 30 jours antérieurs : <strong>${L.money(pr.previous_lowest_price_30d)}</strong><br>
        Valable du ${L.esc(pr.valid_from)} au ${L.esc(pr.valid_until)} · Utilisations restantes : ${Math.max(0, pr.max_uses - pr.uses_count)}</p>
        ${pr.eligibility_note ? `<p class="muted"><small>${L.esc(pr.eligibility_note)}</small></p>` : ''}
      </article>`).join('')}
    </div>
  </section>`;
}

function renderSubscriptionsOverview(tax) {
  const maintOffers = CS.getOffers('maintenance-hebergement', false).filter(o => o.active && o.validation_status !== 'DÉSACTIVÉE');
  if (!maintOffers.length) return '';
  return `<section class="pricing-section" id="abonnements">
    <div class="pricing-section-heading">
      <div><span class="section-index">05 / SUIVI &amp; MAINTENANCE FACULTATIVE</span><h2>Formules mensuelles &amp; annuelles</h2></div>
      <p>Strictement optionnelles : votre site reste le vôtre sans abonnement. En formule annuelle, 2 mois sont offerts (-16,7 %) avec quotas d’heures transparents.</p>
    </div>
    <div class="grid-3">
      ${maintOffers.map(m => {
        const fin = CS.computeFinancialSheet(m, tax);
        const annual = fin.annualCalc;
        const badgeTxt = m.validation_status === 'PRÊTE À PUBLIER' ? 'Disponible sur demande' : 'Sur demande après livraison';
        return `<article class="card">
          <span class="badge">${badgeTxt}</span>
          <h3>${L.esc(m.name)}</h3>
          <div class="price-display">${formatMoneyTax(m.recurring_monthly_ht, tax)} <small>/ mois</small></div>
          ${annual ? `<p class="muted">Ou <strong>${formatMoneyTax(annual.annualHT, tax)} / an</strong> (économie de ${L.money(annual.savingEur)}, soit -${annual.savingPct.toFixed(1)} %)</p>` : ''}
          <p>${L.esc(m.description)}</p>
          <p class="muted"><strong>${L.esc(m.usage_quota_label)}</strong></p>
          <p class="muted"><small>${L.esc(m.cancellation_terms)}</small></p>
          <a class="btn btn-outline" href="/contact">Demander des précisions</a>
        </article>`;
      }).join('')}
    </div>
  </section>`;
}

function registerCommercialPages(app, { page }) {
  app.get('/comparer', (req, res) => {
    CS.trackEvent('page_view', '/comparer');
    const tax = CS.getTaxConfig();
    const categories = CS.getAllCategories().filter(c => c.validation_status !== 'DÉSACTIVÉE');
    const selectedCat = typeof req.query.categorie === 'string' && categories.some(c => c.slug === req.query.categorie)
      ? req.query.categorie
      : '';
    const offers = CS.getOffers(selectedCat || null, true);
    const benchmarks = CS.getBenchmarks(selectedCat || null);
    const packs = CS.getPacks(true);
    const curParam = ['EUR', 'USD', 'GBP', 'CHF'].includes(req.query.devise) ? req.query.devise : 'EUR';

    const body = `<section class="wrap studio-section">
      <span class="section-index">COMPARATEUR TRANSPARENT &amp; ÉTUDE MARCHÉ 2026</span>
      <h1>Comparer nos offres et le marché réel</h1>
      <p class="lead">Comparez nos paliers côte à côte, estimez le coût réel sur 3 ans face aux créateurs SaaS ou agences, et consultez nos relevés concurrentiels datés.</p>

      <div class="pricing-notice" role="note">
        <span>◆</span>
        <p><strong>Régime fiscal affiché :</strong> ${L.esc(tax.label)}. ${curParam !== 'EUR' ? L.esc(CS.convertIndicativeCurrency(100, curParam).note) : 'Tous les règlements contractuels sont libellés en euros (EUR).'}</p>
      </div>

      <form method="GET" action="/comparer" class="card quote-search">
        <div class="search-two">
          <label>Filtrer par catégorie
            <select name="categorie">
              <option value="">Toutes les catégories (${categories.length})</option>
              ${categories.map(c => `<option value="${L.esc(c.slug)}" ${selectedCat === c.slug ? 'selected' : ''}>${L.esc(c.name)} (${L.esc(c.validation_status)})</option>`).join('')}
            </select>
          </label>
          <label>Devise d’affichage indicative
            <select name="devise">
              ${Object.values(CS.CURRENCY_RATES_REF).map(c => `<option value="${c.code}" ${curParam === c.code ? 'selected' : ''}>${L.esc(c.code)} — ${L.esc(c.label)}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="cta-row">
          <button class="btn btn-primary" type="submit">Actualiser la comparaison</button>
          <a class="btn btn-ghost" href="/comparer">Réinitialiser</a>
        </div>
      </form>

      <h2>1. Comparateur de nos offres prêtes à publier</h2>
      <div class="table-scroll card">
        <table class="compare-table">
          <thead>
            <tr>
              <th>Offre</th>
              <th>Catégorie</th>
              <th>Prix (${tax.regime === 'normal' ? 'HT / TTC' : 'Net TVA non appl.'})</th>
              ${curParam !== 'EUR' ? `<th>Repère ${L.esc(curParam)}</th>` : ''}
              <th>Inclus / Quota</th>
              <th>Conditions &amp; Résiliation</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${offers.map(o => {
              const conv = CS.convertIndicativeCurrency(o.price_ht, curParam);
              const targetHref = o.category_slug === 'sites-vitrines' ? '/configurateur?type=Site+vitrine'
                : o.category_slug === 'sites-professionnels' ? '/configurateur?type=Site+professionnel'
                : o.category_slug === 'sites-ecommerce' ? '/configurateur?type=Site+e-commerce'
                : '/configurateur?type=Site+sur+mesure';
              return `<tr>
                <td><strong>${L.esc(o.name)}</strong>${o.is_recommended ? '<br><span class="badge">Recommandée</span>' : ''}</td>
                <td>${L.esc(o.category_slug)}</td>
                <td><strong>${formatMoneyTax(o.price_ht, tax)}</strong>${o.pricing_type === 'mensuel' ? '/mois' : ''}</td>
                ${curParam !== 'EUR' ? `<td>~ ${conv.displayAmount.toFixed(2)} ${L.esc(conv.displaySymbol)}<br><small class="muted">taux ${conv.rateDate}</small></td>` : ''}
                <td>${L.esc(o.usage_quota_label || o.description)}</td>
                <td><small>${L.esc(o.conditions)} ${L.esc(o.cancellation_terms)}</small></td>
                <td><a class="btn btn-outline" href="${targetHref}">Configurer →</a></td>
              </tr>`;
            }).join('') || '<tr><td colspan="6">Aucune offre publiée dans cette catégorie pour le moment (en cours de validation).</td></tr>'}
          </tbody>
        </table>
      </div>

      <h2>2. Comparatif indicatif du coût total sur 3 ans (Site vitrine 3–5 pages)</h2>
      <div class="grid-3">
        <article class="card">
          <span class="badge">Notre modèle propriétaire</span>
          <h3>AtelierWeb (Vitrine Essentielle)</h3>
          <p class="price-display">~770 € à 950 € sur 3 ans</p>
          <ul class="clean-list">
            <li>✓ Conception clé en main dès 499 € (paiement unique)</li>
            <li>✓ Domaine .fr + hébergement externe ~80–120 €/an dès l’an 1 (~240–360 € / 3 ans)</li>
            <li>✓ Aucun abonnement imposé &amp; code récupérable</li>
          </ul>
        </article>
        <article class="card">
          <span class="badge">DIY SaaS (relevé oct. 2026)</span>
          <h3>Wix Light / Squarespace</h3>
          <p class="price-display">~635 € à 1 150 € sur 3 ans</p>
          <ul class="clean-list">
            <li>• Abonnement 16,80 € à 30 € TTC/mois (201–360 €/an)</li>
            <li>• Domaine ~15–25 €/an dès l’an 2 + temps passé par vous</li>
            <li>✕ Site non exportable hors plateforme si vous partez</li>
          </ul>
        </article>
        <article class="card">
          <span class="badge">Agence locale FR (relevé août–sept. 2026)</span>
          <h3>Agence web traditionnelle</h3>
          <p class="price-display">~5 800 € à 13 000 €+ sur 3 ans</p>
          <ul class="clean-list">
            <li>✓ Accompagnement complet clé en main (3 000–8 000 € HT)</li>
            <li>• Maintenance fréquente 80–150 €/mois (2 880–5 400 € / 3 ans)</li>
            <li>✕ Budget élevé pour une petite structure ou artisan</li>
          </ul>
        </article>
      </div>

      ${renderPacksBlock(packs, tax)}

      <h2>3. Relevés concurrentiels datés (marché France 2026)</h2>
      <p class="muted">Chaque tarif concurrent est issu d’une source publique vérifiée et datée (jamais de prix inventé). Les formules « Sur devis » sont explicitement indiquées comme telles.</p>
      <div class="table-scroll card">
        <table class="compare-table">
          <thead>
            <tr>
              <th>Catégorie</th>
              <th>Concurrent / Acteur</th>
              <th>Tarif relevé</th>
              <th>Mensuel / Annuel</th>
              <th>Frais annexes / Limites</th>
              <th>Délai &amp; Résiliation</th>
              <th>Source &amp; Date</th>
            </tr>
          </thead>
          <tbody>
            ${benchmarks.map(b => `<tr>
              <td><small>${L.esc(b.category_slug)}</small></td>
              <td><strong>${L.esc(b.competitor_name)}</strong><br><small class="muted">${L.esc(b.service_name)}</small></td>
              <td><strong>${L.esc(b.price_display)}</strong><br><small class="muted">${L.esc(b.tax_basis)}</small></td>
              <td><small>${L.esc(b.monthly_price)}<br>${L.esc(b.annual_price)}</small></td>
              <td><small>${L.esc(b.extra_fees)}<br><em>${L.esc(b.limitations)}</em></small></td>
              <td><small>${L.esc(b.delivery_delay)}<br>${L.esc(b.cancellation_terms)}</small></td>
              <td><small>${b.source_url && b.source_url.startsWith('https://') ? `<a href="${L.esc(b.source_url)}" target="_blank" rel="noopener">Source</a>` : L.esc(b.source_url)}<br>${L.esc(b.checked_date)}</small></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </section>`;

    page(req, res, 'Comparateur offres & marché', body, { active: 'comparer' });
  });
}

function renderTarifsCommercialAddons() {
  const tax = CS.getTaxConfig();
  const packs = CS.getPacks(true);
  const promos = CS.getPromotions(true);
  return `${renderPromotionsBlock(promos)}${renderPacksBlock(packs, tax)}${renderSubscriptionsOverview(tax)}
    <div class="card">
      <div class="type-card-top">
        <div>
          <h3>Comparer nos formules, les packs et les tarifs du marché 2026</h3>
          <p class="muted">Consultez notre tableau comparatif complet (inclus, quotas, coût sur 3 ans et relevés concurrentiels datés).</p>
        </div>
        <a class="btn btn-outline" href="/comparer">Ouvrir le comparateur →</a>
      </div>
    </div>`;
}

module.exports = { registerCommercialPages, renderTarifsCommercialAddons, formatMoneyTax };
