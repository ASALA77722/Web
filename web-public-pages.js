// Pages publiques spécialisées : Portfolio démo (/realisations), Démo interactive, Tarifs administrables, Fonctionnement, FAQ et Contact
const { getPricing } = require('./db');
const L = require('./lib');
const V = require('./views');
const Mail = require('./mail');
const Studio = require('./site-studio-data');
const CS = require('./commercial-strategy');
const CommercialPages = require('./web-commercial-pages');

function registerPublicPages(app, { page, msg }) {
  // 1. Portfolio démo (/realisations)
  app.get('/realisations', (req, res) => {
    const all = Studio.getPortfolio(true);
    const sectorFilter = typeof req.query.secteur === 'string' ? req.query.secteur.trim() : '';
    const styleFilter = typeof req.query.style === 'string' ? req.query.style.trim() : '';
    const sectors = [...new Set(all.map(x => x.sector).filter(Boolean))];
    const styles = [...new Set(all.map(x => x.style_name).filter(Boolean))];

    const filtered = all.filter(item =>
      (!sectorFilter || item.sector === sectorFilter) &&
      (!styleFilter || item.style_name === styleFilter)
    );

    const body = `<section class="wrap studio-section">
      <span class="section-index">PORTFOLIO DÉMO</span>
      <h1>Nos créations &amp; styles de démonstration</h1>
      <p class="lead">Explorez plusieurs univers visuels, structures de pages et fonctionnalités pour trouver l’inspiration adaptée à votre activité.</p>
      <div class="demo-honesty-note" role="note">
        <strong>Transparence totale :</strong> les exemples ci-dessous sont des <strong>démonstrations fictives</strong> créées pour illustrer la qualité visuelle et l’ergonomie possibles. Aucun faux client ni faux témoignage n’est présenté.
      </div>

      <form method="GET" action="/realisations" class="card quote-search">
        <div class="search-two">
          <label>Filtrer par secteur
            <select name="secteur">
              <option value="">Tous les secteurs</option>
              ${sectors.map(s => `<option value="${L.esc(s)}" ${sectorFilter === s ? 'selected' : ''}>${L.esc(s)}</option>`).join('')}
            </select>
          </label>
          <label>Filtrer par style graphique
            <select name="style">
              <option value="">Tous les styles</option>
              ${styles.map(st => `<option value="${L.esc(st)}" ${styleFilter === st ? 'selected' : ''}>${L.esc(st)}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="cta-row">
          <button class="btn btn-primary" type="submit">Filtrer</button>
          <a class="btn btn-ghost" href="/realisations">Tout afficher</a>
        </div>
      </form>

      <div class="grid-3 portfolio-grid">
        ${filtered.map(item => `
        <article class="card portfolio-card">
          <div class="portfolio-thumb">
            ${Studio.renderStylePreview({
              slug: item.template_slug,
              name: item.style_name,
              bg_hex: item.bg_hex,
              accent_hex: item.accent_hex,
              layout_style: item.site_type,
              font_style: item.style_name.includes('Luxe') || item.style_name.includes('Épuré') ? 'Éditoriale raffinée' : 'Moderne géométrique'
            }, {
              headline: item.title.split('—')[0].trim(),
              subheadline: item.demo_headline,
              cta: item.demo_cta
            })}
          </div>
          <div class="portfolio-body">
            <div class="portfolio-badges"><span class="badge">Démonstration fictive</span><span class="badge">${L.esc(item.sector)}</span></div>
            <h2>${L.esc(item.title)}</h2>
            <p>${L.esc(item.summary)}</p>
            <p class="muted"><strong>Style :</strong> ${L.esc(item.style_name)} · <strong>Format :</strong> ${L.esc(item.site_type)}</p>
            <ul class="clean-list">${item.features.slice(0, 4).map(f => `<li>✓ ${L.esc(f)}</li>`).join('')}</ul>
            <div class="cta-row">
              <a class="btn btn-primary" href="/realisations/${L.esc(item.slug)}">Voir la démonstration</a>
              <a class="btn btn-outline" href="/configurateur?style=${encodeURIComponent(item.template_slug)}&type=${encodeURIComponent(item.site_type)}">Choisir ce style →</a>
            </div>
          </div>
        </article>`).join('') || '<p>Aucune réalisation ne correspond à ces filtres.</p>'}
      </div>
    </section>`;

    page(req, res, 'Nos créations', body, { active: 'realisations' });
  });

  // 2. Vue démo interactive d'une réalisation (/realisations/:slug)
  app.get('/realisations/:slug', (req, res) => {
    const items = Studio.getPortfolio(true);
    const item = items.find(i => i.slug === req.params.slug);
    if (!item) return res.status(404).send('Démonstration introuvable.');

    const isLight = /^#[def]/i.test(item.bg_hex || '');
    const textInk = isLight ? '#09090b' : '#f8fafc';
    const surfaceBg = isLight ? '#ffffff' : '#131318';
    const btnInk = /^#[def]/i.test(item.accent_hex || '') ? '#09090b' : '#ffffff';

    const body = `<section class="wrap studio-section">
      <p><a href="/realisations">← Retour à toutes nos créations</a></p>
      <div class="demo-toolbar">
        <div>
          <span class="badge">Démonstration fictive · ${L.esc(item.sector)} · ${L.esc(item.style_name)}</span>
          <h1 style="font-size:1.55rem;margin:6px 0 0">${L.esc(item.title)}</h1>
        </div>
        <div class="device-switch" role="group" aria-label="Taille d’écran de l’aperçu">
          <button type="button" class="btn btn-outline device-btn is-active" data-device-btn="desktop">Ordinateur</button>
          <button type="button" class="btn btn-outline device-btn" data-device-btn="tablet">Tablette</button>
          <button type="button" class="btn btn-outline device-btn" data-device-btn="mobile">Mobile</button>
        </div>
        <a class="btn btn-primary" href="/configurateur?style=${encodeURIComponent(item.template_slug)}&type=${encodeURIComponent(item.site_type)}">Créer mon site dans ce style →</a>
      </div>

      <div class="demo-viewport" id="demoViewport" data-device="desktop" style="background:${L.esc(item.bg_hex)};color:${textInk};padding:32px;">
        <header style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding-bottom:18px;border-bottom:1px solid rgba(255,255,255,.14);">
          <strong style="font-size:1.15rem;color:${textInk}">${L.esc(item.title.split('—')[0].trim())}</strong>
          <nav style="display:flex;gap:16px;flex-wrap:wrap;font-size:.92rem;opacity:.85;">
            ${item.pages.map(pg => `<span>${L.esc(pg)}</span>`).join('')}
          </nav>
          <span style="padding:8px 16px;border-radius:8px;background:${L.esc(item.accent_hex)};color:${btnInk};font-weight:700;font-size:.88rem;">${L.esc(item.demo_cta)}</span>
        </header>

        <div style="padding:44px 0 36px;max-width:720px;">
          <span style="display:inline-block;padding:4px 12px;border-radius:999px;border:1px solid ${L.esc(item.accent_hex)};color:${L.esc(item.accent_hex)};font-size:.78rem;text-transform:uppercase;letter-spacing:.08em;margin-bottom:14px;">DÉMONSTRATION FICTIVE · ${L.esc(item.style_name)}</span>
          <h2 style="font-size:clamp(1.7rem,3.4vw,2.65rem);line-height:1.14;margin:0 0 14px;color:${textInk}">${L.esc(item.demo_headline)}</h2>
          <p style="font-size:1.05rem;opacity:.82;margin:0 0 22px;color:${textInk}">${L.esc(item.demo_subheadline)}</p>
          <div style="display:flex;gap:12px;flex-wrap:wrap;">
            <a href="/configurateur?style=${encodeURIComponent(item.template_slug)}&type=${encodeURIComponent(item.site_type)}" style="padding:12px 22px;border-radius:9px;background:${L.esc(item.accent_hex)};color:${btnInk};font-weight:700;text-decoration:none;">${L.esc(item.demo_cta)}</a>
            <a href="/realisations" style="padding:12px 20px;border-radius:9px;border:1px solid rgba(255,255,255,.28);color:${textInk};text-decoration:none;">Explorer d’autres démos</a>
          </div>
        </div>

        <div class="grid-3" style="margin-top:12px;">
          ${item.demo_blocks.map(blk => `<div style="background:${surfaceBg};border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:18px;">
            <strong style="display:block;color:${L.esc(item.accent_hex)};margin-bottom:6px;">${L.esc(blk.label)}</strong>
            <p style="margin:0;opacity:.88;color:${textInk};font-size:.94rem;">${L.esc(blk.text)}</p>
          </div>`).join('')}
        </div>

        <div style="margin-top:24px;padding-top:18px;border-top:1px solid rgba(255,255,255,.12);display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;font-size:.86rem;opacity:.75;">
          <span>Fonctionnalités illustrées : ${item.features.map(L.esc).join(' · ')}</span>
          <span>Exemple visuel fictif — AtelierWeb</span>
        </div>
      </div>
    </section>`;

    page(req, res, item.title + ' — Démo', body, { active: 'realisations' });
  });

  // 3. Tarifs transparents & administrables (/tarifs)
  app.get('/tarifs', (req, res) => {
    const content = Studio.getSiteContent();
    const pricing = getPricing();
    const tax = CS.getTaxConfig();
    const packages = Studio.getPackages(true);
    const featOptions = Studio.getOptions(true, 'feature');
    const srvOptions = Studio.getOptions(true, 'service');

    const body = `<div class="pricing-page wrap studio-section">
      <div class="pricing-hero">
        <div class="pricing-hero-content">
          <span class="section-index">TARIFS TRANSPARENTS &amp; MODIFIABLES</span>
          <h1>Des prix de départ clairs,<br><em>sans frais cachés.</em></h1>
          <p>${L.esc(content.pricing_intro)}</p>
          <div class="cta-row">
            <a class="btn btn-primary btn-lg" href="/configurateur">Estimer mon projet en 7 étapes →</a>
            <a class="btn btn-outline btn-lg" href="/comparer">Comparateur &amp; étude marché</a>
            <a class="btn btn-ghost btn-lg" href="/choisir">Par budget</a>
          </div>
        </div>
        ${V.moneyMotion()}
      </div>

      <div class="pricing-notice">
        <span>${V.brandStar()}</span>
        <p><strong>Transparence tarifaire :</strong> les prix affichés ci-dessous sont des <strong>exemples de prix de départ indicatifs et non définitifs</strong>. Le tarif réel dépend du nombre de pages, des options choisies et du travail nécessaire. Aucun faux prix barré, aucune fausse promotion, et aucun coût externe (domaine, hébergement, prestataire de paiement) n’est inclus sans explication préalable.</p>
      </div>

      <section class="pricing-section" id="formules">
        <div class="pricing-section-heading">
          <div><span class="section-index">01 / FORMULES DE DÉPART</span><h2>Bases par type de site</h2></div>
          <p>Toutes les formules sont modifiables depuis votre configurateur et validées par devis officiel avant démarrage.</p>
        </div>
        <div class="grid-4">
          ${packages.map(pkg => {
            const baseTTC = tax.regime === 'normal' ? Math.round(Number(pkg.base_price || 0) * (1 + tax.vatRate / 100) * 100) / 100 : null;
            return `
          <article class="card pricing-home-card">
            <span class="badge">Exemple indicatif</span>
            <h3>${L.esc(pkg.name)}</h3>
            <div class="price-display">${L.esc(pkg.price_label)}${tax.regime === 'normal' && !pkg.is_quote_only ? ` <small class="muted">HT (${L.money(baseTTC)} TTC)</small>` : ''}</div>
            <p>${L.esc(pkg.tagline)}</p>
            <ul class="clean-list">${pkg.highlights.map(h => `<li>✓ ${L.esc(h)}</li>`).join('')}</ul>
            <p class="muted">${L.esc(pkg.description)}<br>Délai estimatif : <strong>${L.esc(pkg.delay_label)}</strong></p>
            <a class="btn btn-primary" href="/configurateur?formule=${encodeURIComponent(pkg.slug)}">${pkg.is_quote_only ? 'Demander une étude' : 'Configurer ce format →'}</a>
          </article>`;
          }).join('')}
        </div>
        <p class="pricing-footnote">Page supplémentaire au-delà des pages incluses : <strong>${L.money(pricing.page_supplementaire)}</strong> / page (tarif indicatif administrable).</p>
      </section>

      <section class="pricing-section" id="options">
        <div class="pricing-section-heading">
          <div><span class="section-index">02 / OPTIONS &amp; FONCTIONNALITÉS</span><h2>Options de site</h2></div>
          <p>Seules les options compatibles avec votre type de site sont proposées dans le configurateur.</p>
        </div>
        <div class="offer-grid">
          ${featOptions.map(o => {
            const p = Studio.getEffectiveOptionPrice(o, pricing);
            return `<article class="offer-card">
              <div class="offer-top"><span class="offer-dot">${V.brandStar()}</span><span>${p > 0 ? 'OPTION TARIFÉE' : 'BASE INCLUSE'}</span></div>
              <h3>${L.esc(o.name)}</h3>
              <p class="offer-desc">${L.esc(o.description)}</p>
              <div class="offer-price">${p > 0 ? '+ ' + L.money(p) : 'Inclus'}</div>
              ${o.external_note ? `<p class="muted">${L.esc(o.external_note)}</p>` : ''}
            </article>`;
          }).join('')}
        </div>
      </section>

      <section class="pricing-section" id="services">
        <div class="pricing-section-heading">
          <div><span class="section-index">03 / ACCOMPAGNEMENT &amp; SERVICES</span><h2>Services complémentaires</h2></div>
          <p>Services facultatifs en toute transparence. Domaine et hébergement restent payés directement auprès de vos prestataires tiers.</p>
        </div>
        <div class="offer-grid">
          ${srvOptions.map(s => {
            const p = Studio.getEffectiveOptionPrice(s, pricing);
            return `<article class="offer-card">
              <div class="offer-top"><span class="offer-dot">${V.brandStar()}</span><span>SERVICE OPTIONNEL</span></div>
              <h3>${L.esc(s.name)}</h3>
              <p class="offer-desc">${L.esc(s.description)}</p>
              <div class="offer-price">${p > 0 ? L.money(p) : 'Inclus'}</div>
              ${s.external_note ? `<p class="muted">${L.esc(s.external_note)}</p>` : ''}
            </article>`;
          }).join('')}
        </div>
      </section>

      ${CommercialPages.renderTarifsCommercialAddons()}

      <div class="pricing-ending">
        <h2>Prêt à chiffrer votre site ?</h2>
        <p>Sélectionnez exactement ce dont vous avez besoin sans engagement.</p>
        <a class="btn btn-primary btn-lg" href="/configurateur">Lancer le configurateur →</a>
      </div>
    </div>`;

    page(req, res, 'Tarifs', body, { active: 'tarifs' });
  });

  // 4. Page Fonctionnement dédiée (/fonctionnement)
  app.get('/fonctionnement', (req, res) => {
    const body = `<section class="wrap studio-section">
      <span class="section-index">MÉTHODE DE CRÉATION</span>
      <h1>Comment se déroule la création de votre site ?</h1>
      <p class="lead">Un processus clair en 4 phases publiques et 8 étapes suivies en temps réel dans votre espace client.</p>
      <div class="grid-4 process-grid">
        <article class="card process-step"><span class="step-index">01 · Configurer</span><h3>Votre besoin en 7 étapes</h3><p>Vous définissez votre format, activité, style graphique, pages, options compatibles et services sans jargon technique.</p></article>
        <article class="card process-step"><span class="step-index">02 · Chiffrer</span><h3>Étude &amp; devis officiel</h3><p>Votre projet est étudié humainement et vous recevez un devis clair que vous pouvez accepter ou refuser en un clic.</p></article>
        <article class="card process-step"><span class="step-index">03 · Construire</span><h3>Contenus &amp; conception</h3><p>Vous déposez vos textes, logos et images dans votre espace client ; nous réalisons l’interface adaptée mobile et ordinateur.</p></article>
        <article class="card process-step"><span class="step-index">04 · Ajuster &amp; livrer</span><h3>Aperçu, retours &amp; livraison</h3><p>Vous consultez l’aperçu réel, envoyez vos demandes de modifications puis validez la livraison finale.</p></article>
      </div>
      <h2>Les 8 étapes visibles dans votre espace client</h2>
      <div class="timeline-8">
        ${Studio.WORKFLOW_STAGES.map((st, idx) => `<div class="timeline-step is-done"><small>Étape ${idx + 1}</small><strong>${L.esc(st)}</strong></div>`).join('')}
      </div>
      <div class="cta-row"><a class="btn btn-primary btn-lg" href="/configurateur">Démarrer mon projet →</a><a class="btn btn-outline" href="/tarifs">Consulter les tarifs</a></div>
    </section>`;
    page(req, res, 'Fonctionnement', body, { active: 'fonctionnement' });
  });

  // 5. FAQ administrable (/faq)
  app.get('/faq', (req, res) => {
    const content = Studio.getSiteContent();
    const body = `<section class="wrap narrow studio-section">
      <span class="section-index">QUESTIONS FRÉQUENTES</span>
      <h1>Tout savoir avant de lancer votre site</h1>
      <p class="lead">Des réponses directes et transparentes sur notre fonctionnement, les prix et les prestations.</p>
      <div class="faq-list">
        ${content.faq.map(item => `<details class="faq-item"><summary>${L.esc(item.q)}</summary><p>${L.esc(item.a)}</p></details>`).join('')}
      </div>
      <div class="cta-row"><a class="btn btn-primary" href="/configurateur">Configurer mon site</a><a class="btn btn-outline" href="/contact">Poser une autre question</a></div>
    </section>`;
    page(req, res, 'FAQ', body, { active: 'faq' });
  });

  // 6. Contact transparent (/contact)
  app.get('/contact', (req, res) => {
    const content = Studio.getSiteContent();
    const mailNotice = Mail.isConfigured()
      ? 'Une confirmation de réception pourra être transmise si votre adresse est valide.'
      : 'Votre message est enregistré directement dans l’espace de suivi de l’administrateur (aucune notification email automatique n’est configurée actuellement).';

    const body = `<section class="wrap studio-section">
      <span class="section-index">CONTACT</span>
      <h1>Parlons de votre projet de site</h1>
      <p class="lead">Une question avant de configurer votre site ou un besoin particulier ? Écrivez-nous ci-dessous.</p>
      ${req.query.ok ? msg('Message enregistré avec succès. ' + mailNotice) : ''}
      <div class="grid-2">
        <form method="POST" action="/contact" class="card">
          <h2>Envoyer un message</h2>
          <label>Nom ou entreprise<input name="name" maxlength="160" required></label>
          <label>Email de réponse<input name="email" type="email" maxlength="254" required></label>
          <label>Votre message<textarea name="message" rows="5" maxlength="5000" required placeholder="Décrivez brièvement votre activité, vos questions ou votre besoin..."></textarea></label>
          <button class="btn btn-primary btn-lg" type="submit">Envoyer le message</button>
          <p class="muted">${mailNotice}</p>
        </form>
        <div class="card">
          <h2>Coordonnées &amp; accès rapide</h2>
          <p><strong>Email :</strong> ${L.esc(content.contact_email)}</p>
          <p><strong>Échanges téléphoniques :</strong> ${L.esc(content.contact_phone)}</p>
          <p><strong>Disponibilités :</strong> ${L.esc(content.contact_hours)}</p>
          <hr style="border:0;border-top:1px solid var(--line);margin:18px 0;">
          <h3>Vous souhaitez déjà estimer votre projet ?</h3>
          <p>Le configurateur en 7 étapes vous permet de définir votre site et d’envoyer une demande structurée directement.</p>
          <a class="btn btn-outline" href="/configurateur">Lancer le configurateur →</a>
        </div>
      </div>
    </section>`;

    page(req, res, 'Contact', body, { active: 'contact' });
  });
}

module.exports = { registerPublicPages };
