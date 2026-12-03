// Configurateur guidé en 7 étapes pour la création de sites internet sur mesure
const crypto = require('node:crypto');
const { db, getPricing } = require('./db');
const L = require('./lib');
const V = require('./views');
const Studio = require('./site-studio-data');
const CS = require('./commercial-strategy');

const CFG_STEPS = [
  'Type de projet',
  'Activité & infos',
  'Design & aperçu',
  'Pages du site',
  'Fonctionnalités',
  'Services & options',
  'Récapitulatif & envoi'
];

const PACKAGE_TO_TYPE = {
  'site-vitrine': 'Site vitrine',
  'site-professionnel': 'Site professionnel',
  'site-ecommerce': 'Site e-commerce',
  'site-sur-mesure': 'Site sur mesure'
};

const PACK_DEFAULTS = {
  'pack-lancement-vitrine': {
    site_type: 'Site vitrine',
    services: ['Accompagnement nom de domaine', 'Mise en place hébergement', 'Création d’un logo simple'],
    features: ['Formulaire de contact']
  },
  'pack-pro-visibilite': {
    site_type: 'Site professionnel',
    services: ['Référencement technique de base', 'Suivi statistique respectueux', 'Aide à la rédaction des textes (par page)'],
    features: ['Formulaire de contact', 'Demande de devis']
  },
  'pack-boutique-demarrage': {
    site_type: 'Site e-commerce',
    services: ['Mise en place hébergement', 'Référencement technique de base'],
    features: ['Formulaire de contact', 'Paiement en ligne']
  }
};

function computeEffectiveProjectTotal(proj, est, activePack) {
  if (!activePack || !est) return { totalHT: est ? est.total : 0, extraAmount: 0, packApplied: false };
  const pkDef = PACK_DEFAULTS[activePack.slug];
  if (!pkDef || (proj?.site_type && pkDef.site_type !== proj.site_type)) {
    return { totalHT: est.total, extraAmount: 0, packApplied: false };
  }
  const bundledFeats = new Set(pkDef.features || []);
  const bundledSrvs = new Set(pkDef.services || []);
  let extraAmount = 0;
  for (const item of est.items || []) {
    if (item.label.startsWith('Pages supplémentaires')) {
      extraAmount += Number(item.total || 0);
    } else if (item.label.startsWith('Option : ')) {
      const name = item.label.slice('Option : '.length);
      if (!bundledFeats.has(name)) extraAmount += Number(item.total || 0);
    } else if (item.label.startsWith('Service : ')) {
      const name = item.label.slice('Service : '.length);
      if (!bundledSrvs.has(name)) extraAmount += Number(item.total || 0);
    }
  }
  const totalHT = Math.round((Number(activePack.pack_price_ht) + extraAmount) * 100) / 100;
  return { totalHT, extraAmount: Math.round(extraAmount * 100) / 100, packApplied: true };
}

function draftSecret() {
  return process.env.SESSION_SECRET || 'dev-only-change-me';
}

function readGuestDraft(req) {
  const raw = L.parseCookies(req).cfg_draft;
  if (!raw || !raw.includes('.')) return null;
  const idx = raw.lastIndexOf('.');
  const payload = raw.slice(0, idx);
  const sig = raw.slice(idx + 1);
  const expect = crypto.createHmac('sha256', draftSecret()).update(payload).digest('hex').slice(0, 24);
  if (sig !== expect) return null;
  try {
    const obj = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return obj && typeof obj === 'object' ? obj : null;
  } catch {
    return null;
  }
}

function writeGuestDraft(res, draft) {
  const clean = {
    name: String(draft.name || '').slice(0, 200),
    sector: L.SECTORS.includes(draft.sector) ? draft.sector : '',
    objective: L.OBJECTIVES.includes(draft.objective) ? draft.objective : '',
    site_type: L.SITE_TYPES.includes(draft.site_type) ? draft.site_type : '',
    template: String(draft.template || '').slice(0, 60),
    pages: String(draft.pages || '[]'),
    features: String(draft.features || '[]'),
    services_json: String(draft.services_json || '[]'),
    design_json: String(draft.design_json || '{}'),
    contact_json: String(draft.contact_json || '{}'),
    seo: String(draft.seo || '{}'),
    domain: String(draft.domain || '{}'),
    pack_slug: String(draft.pack_slug || '').slice(0, 80),
    promo_code: String(draft.promo_code || '').slice(0, 40),
    wizard_step: Number(draft.wizard_step || 1)
  };
  const payload = Buffer.from(JSON.stringify(clean), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', draftSecret()).update(payload).digest('hex').slice(0, 24);
  const secure = process.env.BASE_URL?.startsWith('https://') ? 'Secure; ' : '';
  res.append('Set-Cookie', `cfg_draft=${encodeURIComponent(payload + '.' + sig)}; HttpOnly; Path=/; SameSite=Lax; ${secure}Max-Age=86400`);
}

function clearGuestDraft(res) {
  res.append('Set-Cookie', 'cfg_draft=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
}

function isValidHex(v) {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
}

function registerConfigurator(app, { currentUser, page, msg, audit }) {
  // Calcul dynamique sans écriture en base (connecté avec projet, ou brouillon visiteur)
  app.post('/configurateur/estimation', (req, res) => {
    const u = currentUser(req);
    const b = req.body;
    const isGuestDraft = b.project === 'draft' || (!b.project && !u);
    let proj;

    if (!isGuestDraft) {
      if (!u) return res.status(401).json({ error: 'Connexion requise' });
      if (typeof b.project !== 'string' || !/^[1-9]\d{0,14}$/.test(b.project)) {
        return res.status(400).json({ error: 'Projet invalide' });
      }
      proj = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(b.project, u.id);
      if (!proj) return res.status(404).json({ error: 'Projet introuvable' });
      if (proj.status !== 'brouillon') return res.status(409).json({ error: 'Demande déjà transmise' });
    } else {
      proj = readGuestDraft(req) || {
        site_type: '',
        pages: '[]',
        features: '[]',
        services_json: '[]'
      };
    }

    const step = Number(b.step);
    const list = v => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
    if (!Number.isInteger(step) || step < 1 || step > 7) return res.status(400).json({ error: 'Étape invalide' });

    if (step === 1) {
      if (b.site_type && !L.SITE_TYPES.includes(b.site_type)) return res.status(400).json({ error: 'Type invalide' });
      proj.site_type = b.site_type || '';
    }
    if (step === 4) {
      const pages = list(b.pages);
      const custom = b.custom_page || '';
      if (
        pages.length > L.PAGE_CHOICES.length ||
        pages.some(x => typeof x !== 'string' || !L.PAGE_CHOICES.includes(x)) ||
        typeof custom !== 'string' ||
        custom.length > 1000 ||
        custom.split('\n').filter(x => x.trim()).length > 10 ||
        custom.split('\n').some(x => x.trim().length > 100)
      ) {
        return res.status(400).json({ error: 'Pages invalides' });
      }
      proj.pages = JSON.stringify([...new Set([...pages, ...custom.split('\n').map(x => x.trim()).filter(Boolean)])]);
    }
    if (step === 5) {
      const features = list(b.features);
      const validNames = new Set(Studio.getOptions(false, 'feature').map(o => o.name));
      if (features.length > 30 || features.some(x => typeof x !== 'string' || !validNames.has(x))) {
        return res.status(400).json({ error: 'Options invalides' });
      }
      proj.features = JSON.stringify([...new Set(features)]);
    }
    if (step === 6) {
      const services = list(b.services);
      const validNames = new Set(Studio.getOptions(false, 'service').map(o => o.name));
      if (services.length > 30 || services.some(x => typeof x !== 'string' || !validNames.has(x))) {
        return res.status(400).json({ error: 'Services invalides' });
      }
      proj.services_json = JSON.stringify([...new Set(services)]);
      if (b.pack_slug !== undefined) proj.pack_slug = String(b.pack_slug || '').trim();
    }

    if (!proj.site_type) return res.json({ ready: false });

    const pricing = getPricing();
    const estimate = Studio.estimateWebProject(proj, pricing);
    const activePack = proj.pack_slug ? CS.getPacks(true).find(pk => pk.slug === proj.pack_slug) : null;
    const eff = computeEffectiveProjectTotal(proj, estimate, activePack);
    const tax = CS.getTaxConfig();
    const ttcVal = tax.regime === 'normal' ? Math.round(eff.totalHT * (1 + tax.vatRate / 100) * 100) / 100 : eff.totalHT;
    const features = Studio.parseJson(proj.features, []);
    const services = Studio.parseJson(proj.services_json, []);
    const compatFeats = Studio.getCompatibleOptions(proj.site_type, 'feature', true);
    const typePrices = Object.fromEntries(
      Studio.PROJECT_TYPES.map(t => {
        const e = Studio.estimateWebProject({ site_type: t.id }, pricing);
        return [
          t.id,
          `${t.quoteOnly ? 'Sur devis · base indicative ' : 'Dès '}${L.money(e.total)} · ${e.includedPages} page(s) incluse(s) · ${t.minDays}–${t.maxDays} j.`
        ];
      })
    );
    const featurePrices = Object.fromEntries(
      compatFeats.map(o => {
        const p = Studio.getEffectiveOptionPrice(o, pricing);
        return [o.name, p > 0 ? '+ ' + L.money(p) : 'Inclus dans la base'];
      })
    );

    const itemsText = estimate.items.map(i => `${i.label} · ${i.quantity} × ${L.money(i.unit)} = ${L.money(i.total)}`);
    if (eff.packApplied) {
      itemsText.push(`Pack ${activePack.name} : ${L.money(activePack.pack_price_ht)}${eff.extraAmount > 0 ? ` + options/pages hors pack ${L.money(eff.extraAmount)}` : ''} = ${L.money(eff.totalHT)} HT`);
    }

    res.json({
      ready: true,
      total: tax.regime === 'normal' ? `${L.money(eff.totalHT)} HT (${L.money(ttcVal)} TTC)` : L.money(eff.totalHT),
      quoteOnly: estimate.quoteOnly,
      delayLabel: estimate.delayLabel,
      count: (Array.isArray(features) ? features.length : 0) + (Array.isArray(services) ? services.length : 0),
      items: itemsText,
      typePrices,
      featurePrices,
      pagePrice: L.money(pricing.page_supplementaire)
    });
  });

  function renderStepForm(step, proj, pricing, query, u) {
    const P = proj || {};
    const templates = Studio.getTemplates(true);
    const pages = Studio.parseJson(P.pages, []);
    const feats = Studio.parseJson(P.features, []);
    const services = Studio.parseJson(P.services_json, []);
    const design = Studio.parseJson(P.design_json, {});
    const contact = Studio.parseJson(P.contact_json, {});
    const seo = Studio.parseJson(P.seo, {});

    if (step === 1) {
      const packInfo = PACK_DEFAULTS[query.pack] || PACK_DEFAULTS[P.pack_slug];
      const preType = P.site_type || packInfo?.site_type || PACKAGE_TO_TYPE[query.formule] || (L.SITE_TYPES.includes(query.type) ? query.type : '');
      return `<h2>Étape 1 — Type de projet</h2>
        <p class="muted">Sélectionnez la nature de votre site. Le prix indicatif et le délai estimatif s’ajustent aussitôt, et vous pourrez modifier votre choix plus tard sans rien perdre.</p>
        ${query.pack && packInfo ? `<div class="alert ok">Pack sélectionné : <strong>${L.esc(query.pack)}</strong> — le format et les options de ce pack sont pré-remplis.<input type="hidden" name="pack_slug" value="${L.esc(query.pack)}"></div>` : ''}
        <div class="choice-grid">
          ${Studio.PROJECT_TYPES.map(t => {
            const est = Studio.estimateWebProject({ site_type: t.id }, pricing);
            return `<label class="choice-card">
              <input type="radio" name="site_type" value="${L.esc(t.id)}" ${preType === t.id ? 'checked' : ''} required>
              <span class="choice-body">
                <span class="choice-label">${L.esc(t.label)}</span>
                <small data-type-price="${L.esc(t.id)}">${t.quoteOnly ? 'Sur devis · base indicative ' : 'Dès '}${L.money(est.total)} · ${est.includedPages} page(s) incluse(s) · ${t.minDays}–${t.maxDays} j.</small>
                <small>${L.esc(t.desc)}</small>
              </span>
            </label>`;
          }).join('')}
        </div>`;
    }

    if (step === 2) {
      const preSector = P.sector || (L.SECTORS.includes(query.secteur) ? query.secteur : '');
      return `<h2>Étape 2 — Votre activité et vos coordonnées</h2>
        <p class="muted">Ces éléments permettent d’adapter la structure, le ton et la prise de contact de votre site.</p>
        <div class="grid-2">
          <label>Nom du projet ou de l’entreprise
            <input name="name" maxlength="200" value="${L.esc(P.name && P.name !== 'Projet de site' ? P.name : '')}" placeholder="Ex : Atelier Nord, Cabinet Valen..." required>
          </label>
          <label>Secteur d’activité
            <select name="sector" required>
              <option value="">Choisir votre secteur…</option>
              ${L.SECTORS.map(s => `<option value="${L.esc(s)}" ${preSector === s ? 'selected' : ''}>${L.esc(s)}</option>`).join('')}
            </select>
          </label>
          <label>Objectif principal du site
            <select name="objective" required>
              <option value="">Choisir un objectif…</option>
              ${L.OBJECTIVES.map(o => `<option value="${L.esc(o)}" ${P.objective === o ? 'selected' : ''}>${L.esc(o)}</option>`).join('')}
            </select>
          </label>
          <label>Ville ou zone desservie
            <input name="local_zone" maxlength="200" value="${L.esc(seo.local || contact.local_zone || '')}" placeholder="Ex : Lyon et Rhône, toute la France...">
          </label>
        </div>
        <label>Présentation rapide de votre activité
          <textarea name="activity_desc" rows="3" maxlength="1500" placeholder="Ce que vous proposez, votre clientèle, vos points forts...">${L.esc(contact.activity_desc || '')}</textarea>
        </label>
        <div class="grid-3">
          <label>Nom et prénom du contact
            <input name="contact_name" maxlength="160" value="${L.esc(contact.contact_name || u?.name || '')}" placeholder="Votre nom" required>
          </label>
          <label>Email de contact
            <input name="contact_email" type="email" maxlength="254" value="${L.esc(contact.contact_email || (u && !u.is_guest ? u.email : '') || '')}" placeholder="vous@entreprise.fr" required>
          </label>
          <label>Téléphone (optionnel)
            <input name="contact_phone" maxlength="40" value="${L.esc(contact.contact_phone || '')}" placeholder="06 00 00 00 00">
          </label>
        </div>
        <div class="grid-2">
          <label>Site web actuel (si refonte ou existant)
            <input name="existing_site" maxlength="300" value="${L.esc(contact.existing_site || '')}" placeholder="https://...">
          </label>
          <label>Réseaux sociaux à relier (Instagram, LinkedIn...)
            <input name="social_links" maxlength="500" value="${L.esc(contact.social_links || '')}" placeholder="Liens ou identifiants de vos réseaux">
          </label>
        </div>
        <label>Précisions ou attentes particulières (optionnel)
          <textarea name="notes" rows="2" maxlength="1500" placeholder="Contraintes, inspirations, échéance souhaitée...">${L.esc(contact.notes || '')}</textarea>
        </label>`;
    }

    if (step === 3) {
      const selectedTpl = templates.find(t => t.slug === P.template) || templates.find(t => t.slug === query.style) || templates[0];
      const currentPal = design.palette || 'obsidian';
      const currentFont = design.font || selectedTpl?.font_style || Studio.DESIGN_FONTS[0].id;
      const currentLayout = design.layout || selectedTpl?.layout_style || Studio.DESIGN_LAYOUTS[0].id;
      const currentBtn = design.btn_shape || selectedTpl?.button_style || Studio.DESIGN_BUTTONS[0].id;
      const currentBg = isValidHex(design.color_main) ? design.color_main : (selectedTpl?.bg_hex || '#09090b');
      const currentAccent = isValidHex(design.color_accent) ? design.color_accent : (selectedTpl?.accent_hex || '#e4e4e7');

      return `<h2>Étape 3 — Choix du design &amp; aperçu en direct</h2>
        <p class="muted">Comparez les styles graphiques et ajustez palette, typographie, mise en page et boutons : l’aperçu ci-dessous s’actualise instantanément.</p>

        <div class="card" id="designLivePreview">
          <span class="badge">Prévisualisation en direct de votre identité</span>
          ${Studio.renderStylePreview(selectedTpl, {
            bg_hex: currentBg,
            accent_hex: currentAccent,
            font_style: currentFont,
            layout_style: currentLayout,
            button_style: currentBtn,
            headline: (P.name && P.name !== 'Projet de site') ? P.name : (selectedTpl?.name || 'Votre site'),
            subheadline: selectedTpl?.tagline || 'Votre futur site internet',
            cta: 'Prendre contact'
          })}
        </div>

        <h3>1. Style graphique</h3>
        <div class="design-styles-grid">
          ${templates.map(t => `<label class="design-style-option">
            <div class="design-style-head">
              <strong><input type="radio" name="template" value="${L.esc(t.slug)}" data-bg="${L.esc(t.bg_hex)}" data-accent="${L.esc(t.accent_hex)}" data-name="${L.esc(t.name)}" data-tagline="${L.esc(t.tagline)}" ${selectedTpl?.slug === t.slug ? 'checked' : ''}> ${L.esc(t.name)}</strong>
              <span class="badge">${L.esc(t.font_style)}</span>
            </div>
            ${Studio.renderStylePreview(t, { headline: t.name, subheadline: t.tagline, cta: 'Aperçu' })}
            <small>${L.esc(t.description)}</small>
          </label>`).join('')}
        </div>

        <h3>2. Palette de couleurs</h3>
        <div class="design-palette-grid">
          ${Studio.DESIGN_PALETTES.map(pal => `<label class="palette-chip">
            <input type="radio" name="palette" value="${L.esc(pal.id)}" data-bg="${L.esc(pal.main)}" data-accent="${L.esc(pal.accent)}" ${currentPal === pal.id ? 'checked' : ''}>
            <span class="palette-swatches"><i style="background:${L.esc(pal.main)}"></i><i style="background:${L.esc(pal.accent)}"></i></span>
            <span>${L.esc(pal.name)}</span>
          </label>`).join('')}
        </div>

        <div class="grid-2">
          <label>Couleur de fond personnalisée
            <input type="color" name="color_main" value="${L.esc(currentBg)}">
          </label>
          <label>Couleur d’accent discrète
            <input type="color" name="color_accent" value="${L.esc(currentAccent)}">
          </label>
        </div>

        <h3>3. Typographie, mise en page &amp; boutons</h3>
        <div class="grid-3">
          <label>Typographie
            <select name="font">
              ${Studio.DESIGN_FONTS.map(f => `<option value="${L.esc(f.id)}" ${currentFont === f.id ? 'selected' : ''}>${L.esc(f.label)}</option>`).join('')}
            </select>
          </label>
          <label>Mise en page
            <select name="layout">
              ${Studio.DESIGN_LAYOUTS.map(l => `<option value="${L.esc(l.id)}" ${currentLayout === l.id ? 'selected' : ''}>${L.esc(l.label)}</option>`).join('')}
            </select>
          </label>
          <label>Style des boutons
            <select name="btn_shape">
              ${Studio.DESIGN_BUTTONS.map(b => `<option value="${L.esc(b.id)}" ${currentBtn === b.id ? 'selected' : ''}>${L.esc(b.label)}</option>`).join('')}
            </select>
          </label>
        </div>`;
    }

    if (step === 4) {
      const est = Studio.estimateWebProject(P, pricing);
      const customPages = pages.filter(x => !L.PAGE_CHOICES.includes(x));
      const checkedPages = pages.length ? pages : ['Accueil', 'Services', 'Contact'];
      return `<h2>Étape 4 — Pages de votre site</h2>
        <p class="muted">${P.site_type ? `${est.includedPages} page(s) incluse(s) dans votre base ${L.esc(P.site_type)}.` : 'Choisissez vos pages.'} Au-delà : <strong data-page-price>${L.money(pricing.page_supplementaire)}</strong> par page supplémentaire.</p>
        <div class="choice-grid">
          ${L.PAGE_CHOICES.map(x => `<label class="choice-card">
            <input type="checkbox" name="pages" value="${L.esc(x)}" ${checkedPages.includes(x) ? 'checked' : ''}>
            <span class="choice-body"><span class="choice-label">${L.esc(x)}</span></span>
          </label>`).join('')}
        </div>
        <div class="card">
          <h3>Pages personnalisées (optionnel, max 10)</h3>
          <div class="cta-row">
            <input type="text" id="customPageInput" maxlength="80" placeholder="Ex : Nos engagements, Espace presse...">
            <button type="button" class="btn btn-outline" id="addCustomPageBtn">+ Ajouter cette page</button>
          </div>
          <div class="custom-pages-list" id="customPagesTags"></div>
          <label>Liste enregistrée (une par ligne)
            <textarea name="custom_page" rows="3" maxlength="1000" placeholder="Une page personnalisée par ligne">${L.esc(customPages.join('\n'))}</textarea>
          </label>
        </div>`;
    }

    if (step === 5) {
      const compat = Studio.getCompatibleOptions(P.site_type, 'feature', true);
      return `<h2>Étape 5 — Fonctionnalités compatibles</h2>
        <p class="muted">Seules les fonctionnalités compatibles avec <strong>${L.esc(P.site_type || 'votre projet')}</strong> sont affichées. Les options payantes s’ajoutent clairement au chiffrage.</p>
        <div class="choice-grid">
          ${compat.map(opt => {
            const price = Studio.getEffectiveOptionPrice(opt, pricing);
            return `<label class="choice-card">
              <input type="checkbox" name="features" value="${L.esc(opt.name)}" ${feats.includes(opt.name) ? 'checked' : ''}>
              <span class="choice-body">
                <span class="choice-label">${L.esc(opt.name)}</span>
                <small data-feature-price="${L.esc(opt.name)}">${price > 0 ? '+ ' + L.money(price) : 'Inclus dans la base'}${opt.delay_days ? ` · +${opt.delay_days} j.` : ''}</small>
                <small>${L.esc(opt.description)}${opt.external_note ? ' — ' + L.esc(opt.external_note) : ''}</small>
              </span>
            </label>`;
          }).join('')}
        </div>`;
    }

    if (step === 6) {
      const srvs = Studio.getCompatibleOptions(P.site_type, 'service', true);
      const packs = CS.getPacks(true).filter(pk => !PACK_DEFAULTS[pk.slug] || !P.site_type || PACK_DEFAULTS[pk.slug].site_type === P.site_type);
      return `<h2>Étape 6 — Services complémentaires &amp; packs</h2>
        <p class="muted">Cochez uniquement les services utiles ou sélectionnez un pack groupé économique. Les pages ou options ajoutées hors du pack restent comptées en supplément au tarif affiché.</p>
        ${packs.length ? `<div class="card">
          <h3>Packs groupés (optionnel)</h3>
          <div class="choice-grid">
            <label class="choice-card"><input type="radio" name="pack_slug" value="" ${!P.pack_slug ? 'checked' : ''}><span class="choice-body"><span class="choice-label">Sélection à la carte (sans pack)</span><small>Uniquement les options cochées ci-dessous.</small></span></label>
            ${packs.map(pk => `<label class="choice-card"><input type="radio" name="pack_slug" value="${L.esc(pk.slug)}" ${P.pack_slug === pk.slug ? 'checked' : ''}><span class="choice-body"><span class="choice-label">${L.esc(pk.name)} — ${L.money(pk.pack_price_ht)}</span><small>Économie de ${L.money(pk.savingsEur)} (-${pk.savingsPct.toFixed(0)} %) vs ${L.money(pk.separateTotal)} séparément</small></span></label>`).join('')}
          </div>
        </div>` : ''}
        <div class="choice-grid">
          ${srvs.map(srv => {
            const price = Studio.getEffectiveOptionPrice(srv, pricing);
            return `<label class="choice-card">
              <input type="checkbox" name="services" value="${L.esc(srv.name)}" ${services.includes(srv.name) ? 'checked' : ''}>
              <span class="choice-body">
                <span class="choice-label">${L.esc(srv.name)}</span>
                <small>${price > 0 ? '+ ' + L.money(price) : 'Inclus'}${srv.delay_days ? ` · +${srv.delay_days} j.` : ''}</small>
                <small>${L.esc(srv.description)}</small>
                ${srv.external_note ? `<small class="note">ℹ ${L.esc(srv.external_note)}</small>` : ''}
              </span>
            </label>`;
          }).join('')}
        </div>`;
    }

    if (step === 7) {
      const est = Studio.estimateWebProject(P, pricing);
      const tax = CS.getTaxConfig();
      const tplObj = templates.find(t => t.slug === P.template);
      const editLink = s => P.id ? `/configurateur?projet=${P.id}&etape=${s}` : `/configurateur?etape=${s}`;
      const missingCore = !P.site_type || !P.sector || !P.objective;
      const customDetect = CS.detectOutOfCatalogRequirements({ siteType: P.site_type, pagesCount: pages.length, features: feats, services });
      const activePack = P.pack_slug ? CS.getPacks(true).find(pk => pk.slug === P.pack_slug) : null;
      const eff = computeEffectiveProjectTotal(P, est, activePack);
      const baseHT = eff.totalHT;
      const vatAmt = tax.regime === 'normal' ? Math.round(baseHT * tax.vatRate / 100 * 100) / 100 : 0;
      const totalTTC = Math.round((baseHT + vatAmt) * 100) / 100;
      const deposit30 = Math.round(totalTTC * 0.3 * 100) / 100;
      const balance70 = Math.round((totalTTC - deposit30) * 100) / 100;
      const hasMaint = services.some(s => s.toLowerCase().includes('maintenance'));
      const maintVal = hasMaint ? Number(pricing.maint_pro || 39) : 0;

      return `<h2>Étape 7 — Récapitulatif de votre projet</h2>
        ${missingCore ? `<div class="alert err">Certaines informations de base manquent encore (type de projet, secteur ou objectif). Utilisez les liens « Modifier » ci-dessous avant l’envoi.</div>` : ''}
        ${customDetect.isOutOfCatalog ? `<div class="alert ok"><strong>Étude personnalisée recommandée :</strong> ${L.esc(customDetect.recommendation)} (${customDetect.reasons.map(L.esc).join(' · ')})</div>` : ''}
        <div class="grid-2">
          <div class="card">
            <div class="type-card-top"><h3>1. Projet &amp; format</h3><a class="btn btn-ghost" href="${editLink(1)}">Modifier</a></div>
            <p><strong>${L.esc(P.site_type || 'À préciser')}</strong><br>${L.esc(P.name || 'Mon site')}${activePack ? `<br><span class="badge">Pack : ${L.esc(activePack.name)}</span>` : ''}</p>
          </div>
          <div class="card">
            <div class="type-card-top"><h3>2. Activité &amp; contact</h3><a class="btn btn-ghost" href="${editLink(2)}">Modifier</a></div>
            <p>${L.esc(P.sector || '—')} · ${L.esc(P.objective || '—')}<br>${L.esc(contact.contact_name || '—')} (${L.esc(contact.contact_email || '—')})</p>
          </div>
          <div class="card">
            <div class="type-card-top"><h3>3. Design</h3><a class="btn btn-ghost" href="${editLink(3)}">Modifier</a></div>
            <p>Style : <strong>${L.esc(tplObj?.name || P.template || 'À choisir')}</strong><br>Typo : ${L.esc(design.font || '—')} · Boutons : ${L.esc(design.btn_shape || '—')}${design.color_main ? `<br>Couleurs : ${L.esc(design.color_main)} / ${L.esc(design.color_accent || '')}` : ''}</p>
          </div>
          <div class="card">
            <div class="type-card-top"><h3>4. Pages (${pages.length})</h3><a class="btn btn-ghost" href="${editLink(4)}">Modifier</a></div>
            <p>${pages.map(L.esc).join(', ') || 'Aucune page sélectionnée'}</p>
          </div>
          <div class="card">
            <div class="type-card-top"><h3>5. Fonctionnalités (${feats.length})</h3><a class="btn btn-ghost" href="${editLink(5)}">Modifier</a></div>
            <p>${feats.map(L.esc).join(', ') || 'Aucune option ajoutée'}</p>
          </div>
          <div class="card">
            <div class="type-card-top"><h3>6. Services (${services.length})</h3><a class="btn btn-ghost" href="${editLink(6)}">Modifier</a></div>
            <p>${services.map(L.esc).join(', ') || 'Aucun service complémentaire'}</p>
          </div>
        </div>

        <div class="card">
          <h3>Détail transparent du chiffrage indicatif</h3>
          <ul class="passport-list">
            ${est.items.map(i => `<li>${L.esc(i.label)} · ${i.quantity} × ${L.money(i.unit)} = <strong>${L.money(i.total)}</strong></li>`).join('')}
          </ul>
          ${eff.packApplied ? `<p class="alert ok">Pack <strong>${L.esc(activePack.name)}</strong> appliqué : base pack ${L.money(activePack.pack_price_ht)} au lieu de ${L.money(activePack.separateTotal)} séparément (économie ${L.money(activePack.savingsEur)})${eff.extraAmount > 0 ? ` + <strong>${L.money(eff.extraAmount)}</strong> d’options/pages hors pack` : ''}.</p>` : ''}
          <p class="price">${(est.quoteOnly || customDetect.isOutOfCatalog) ? 'Base sur devis : ' : 'Estimation indicative : '}${L.money(baseHT)}${tax.regime === 'normal' ? ` HT (${L.money(totalTTC)} TTC)` : ' (TVA non applicable)'}</p>
          <p class="estimate-delay">Délai estimatif : <strong>${L.esc(est.delayLabel)}</strong></p>
          <div class="grid-3">
            <div><small class="muted">À la commande (après acceptation devis)</small><br><strong>0 € maintenant</strong><br><small>Puis acompte indicatif 30 % : ${L.money(deposit30)}</small></div>
            <div><small class="muted">Solde à la livraison validée (70 %)</small><br><strong>${L.money(balance70)}</strong></div>
            <div><small class="muted">Récurrent facultatif</small><br><strong>${maintVal > 0 ? `${L.money(maintVal)} / mois (sur accord)` : '0 € / mois (aucun abonnement)'}</strong></div>
          </div>
          <label style="margin-top:14px;">Code promotionnel éventuel (vérifié à l’envoi selon conditions en vigueur)
            <input name="promo_code" maxlength="40" value="${L.esc(P.promo_code || '')}" placeholder="Ex : code communiqué dans Offres en cours">
          </label>
          <p class="muted">Cette estimation sert de base de discussion transparente. Aucun paiement n’est demandé lors de l’envoi ; un devis officiel est établi après étude humaine de votre demande. Les frais externes éventuels (nom de domaine, hébergement tiers) restent réglés auprès de vos fournisseurs.</p>
          <p class="muted"><small>Données personnelles (RGPD) : vos informations servent uniquement à établir votre devis et suivre votre projet. Aucun cookie publicitaire ni revente de données.</small></p>
        </div>

        ${!u ? `
        <div class="card">
          <h3>Finaliser avec votre espace client</h3>
          <p class="muted">Créez votre mot de passe en 10 secondes pour retrouver votre demande, consulter votre devis et suivre les 8 étapes de création (ou utilisez un compte déjà existant).</p>
          <div class="grid-2">
            <label>Nom complet<input name="signup_name" maxlength="160" value="${L.esc(contact.contact_name || '')}" required></label>
            <label>Email de connexion<input name="signup_email" type="email" maxlength="254" value="${L.esc(contact.contact_email || '')}" required></label>
          </div>
          <label>Choisissez un mot de passe (8 caractères minimum)<input name="signup_password" type="password" minlength="8" maxlength="1024" required></label>
          <p class="muted">Déjà inscrit ? <a href="/connexion?next=%2Fconfigurateur%3Fetape%3D7">Connectez-vous ici</a> — vos choix en cours restent conservés.</p>
        </div>` : `
        <div class="card">
          <label>Confirmez le nom du projet avant envoi
            <input name="name" maxlength="200" value="${L.esc(P.name && P.name !== 'Projet de site' ? P.name : (contact.contact_name ? 'Site ' + contact.contact_name : 'Mon site internet'))}" required>
          </label>
          <p class="muted">Votre projet sera transmis directement à l’administrateur et suivi en 8 étapes depuis votre espace client. Aucun email automatique n’est envoyé sans messagerie configurée.</p>
        </div>`}`;
    }

    return '';
  }

  app.get('/configurateur', (req, res) => {
    const u = currentUser(req);
    let proj = null;
    if (req.query.projet !== undefined && (typeof req.query.projet !== 'string' || !/^[1-9]\d{0,14}$/.test(req.query.projet))) {
      return res.status(400).send('Identifiant de projet invalide.');
    }
    if (req.query.projet && !u) {
      return res.redirect('/connexion?next=' + encodeURIComponent(req.originalUrl));
    }
    if (req.query.projet && u) {
      proj = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(req.query.projet, u.id);
      if (!proj) return res.status(404).send('Projet introuvable.');
    }

    // Si l'utilisateur vient de se connecter avec un brouillon visiteur, l'importer automatiquement en base !
    if (u && !proj) {
      const guestDraft = readGuestDraft(req);
      if (guestDraft && (guestDraft.site_type || guestDraft.sector || guestDraft.name)) {
        const info = db.prepare(
          "INSERT INTO projects (user_id, name, sector, objective, site_type, pages, template, features, services_json, design_json, contact_json, seo, domain, pack_slug, wizard_step, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'brouillon')"
        ).run(
          u.id,
          guestDraft.name || 'Mon site internet',
          guestDraft.sector || '',
          guestDraft.objective || '',
          guestDraft.site_type || '',
          guestDraft.pages || '[]',
          guestDraft.template || '',
          guestDraft.features || '[]',
          guestDraft.services_json || '[]',
          guestDraft.design_json || '{}',
          guestDraft.contact_json || '{}',
          guestDraft.seo || '{}',
          guestDraft.domain || '{}',
          guestDraft.pack_slug || '',
          guestDraft.wizard_step || 1
        );
        clearGuestDraft(res);
        const stepRedirect = Number(req.query.etape || guestDraft.wizard_step || 1);
        return res.redirect(`/configurateur?projet=${info.lastInsertRowid}&etape=${Math.min(7, Math.max(1, stepRedirect))}`);
      }
    }

    if (!u) {
      proj = readGuestDraft(req) || {
        name: '',
        sector: '',
        objective: '',
        site_type: '',
        template: '',
        pages: '[]',
        features: '[]',
        services_json: '[]',
        design_json: '{}',
        contact_json: '{}',
        seo: '{}',
        wizard_step: 1
      };
    }

    const step = Number(req.query.etape || 1);
    if (!Number.isInteger(step) || step < 1 || step > 7) return res.status(400).send('Étape invalide.');
    CS.trackEvent('wizard_step_view', '/configurateur', step);

    // Pré-remplissage si ?pack=... fourni sur le configurateur
    if (req.query.pack && PACK_DEFAULTS[req.query.pack] && !proj?.site_type) {
      const pkDef = PACK_DEFAULTS[req.query.pack];
      proj = {
        ...(proj || {}),
        pack_slug: req.query.pack,
        site_type: pkDef.site_type,
        features: JSON.stringify(pkDef.features || []),
        services_json: JSON.stringify(pkDef.services || [])
      };
    }

    if (proj && proj.id && proj.status !== 'brouillon') {
      return page(req, res, 'Projet déjà envoyé', `<section class="wrap narrow studio-section">
        <h1>Projet déjà envoyé</h1>
        <p>Votre demande est enregistrée et suivie depuis votre espace client.</p>
        <div class="cta-row">
          <a class="btn btn-primary" href="/app/projets/${proj.id}">Ouvrir mon suivi de projet</a>
          <a class="btn btn-outline" href="/configurateur">Créer un autre projet</a>
        </div>
      </section>`);
    }

    const pricing = getPricing();
    const hasBase = !!(proj?.site_type || PACKAGE_TO_TYPE[req.query.formule] || L.SITE_TYPES.includes(req.query.type));
    const effectiveProj = {
      ...proj,
      site_type: proj?.site_type || PACKAGE_TO_TYPE[req.query.formule] || (L.SITE_TYPES.includes(req.query.type) ? req.query.type : '')
    };
    const est = effectiveProj.site_type ? Studio.estimateWebProject(effectiveProj, pricing) : null;
    const panelPack = effectiveProj.pack_slug ? CS.getPacks(true).find(pk => pk.slug === effectiveProj.pack_slug) : null;
    const panelEff = est ? computeEffectiveProjectTotal(effectiveProj, est, panelPack) : null;
    const panelTax = CS.getTaxConfig();
    const panelTTC = panelEff && panelTax.regime === 'normal' ? Math.round(panelEff.totalHT * (1 + panelTax.vatRate / 100) * 100) / 100 : (panelEff ? panelEff.totalHT : 0);
    const panelDisplayTotal = panelEff
      ? (panelTax.regime === 'normal' ? `${L.money(panelEff.totalHT)} HT (${L.money(panelTTC)} TTC)` : L.money(panelEff.totalHT))
      : '';
    const selectedOpts = Studio.parseJson(proj?.features, []).length + Studio.parseJson(proj?.services_json, []).length;
    const maxStepReached = Number(proj?.wizard_step || 1);

    const stepsNav = CFG_STEPS.map((label, i) => {
      const n = i + 1;
      const cls = n === step ? 'on' : (n < step || n <= maxStepReached ? 'done' : '');
      const href = proj?.id
        ? `/configurateur?projet=${proj.id}&etape=${n}`
        : (n <= maxStepReached || n <= step ? `/configurateur?etape=${n}` : null);
      return href ? `<a href="${href}" class="${cls}">${n}. ${L.esc(label)}</a>` : `<span class="${cls}">${n}. ${L.esc(label)}</span>`;
    }).join('');

    const panel = `<aside class="estimate-panel" id="estimatePanel" data-project="${proj?.id || 'draft'}" data-step="${step}">
      <div class="estimate-heading"><span>ESTIMATION EN DIRECT</span><span>${V.brandStar()}</span></div>
      <p class="estimate-label">Estimation indicative ${V.budgetToken()}</p>
      <strong class="estimate-total" id="estimateTotal" aria-live="polite">${est ? (est.quoteOnly ? panelDisplayTotal + ' (sur devis)' : panelDisplayTotal) : 'Choisissez un type'}</strong>
      <p class="estimate-delay" id="estimateDelay">${est ? 'Délai estimatif : ' + L.esc(est.delayLabel) : 'Délai estimatif : calculé dès l’étape 1'}</p>
      <p class="estimate-count" id="estimateCount">${selectedOpts} option(s) / service(s) sélectionné(s)</p>
      <details class="estimate-details">
        <summary>Détail indicatif <span>↗</span></summary>
        <ul id="estimateItems">${est ? est.items.map(i => `<li>${L.esc(i.label)} · ${i.quantity} × ${L.money(i.unit)} = ${L.money(i.total)}</li>`).join('') + (panelEff?.packApplied ? `<li>Pack ${L.esc(panelPack.name)} : ${L.money(panelPack.pack_price_ht)}${panelEff.extraAmount > 0 ? ` + extras ${L.money(panelEff.extraAmount)}` : ''} = <strong>${L.money(panelEff.totalHT)} HT</strong></li>` : '') : '<li>Sélectionnez un type de projet à l’étape 1.</li>'}</ul>
        <p>Montants indicatifs modifiables. Coûts externes (domaine, hébergement) non inclus sauf précision.</p>
      </details>
      <p class="estimate-status" id="estimateStatus" aria-live="polite">${hasBase ? 'Calcul actualisé en direct.' : 'Commencez par choisir un format.'}</p>
    </aside>`;

    const queryKeep = !proj?.id && (req.query.type || req.query.style || req.query.secteur || req.query.formule)
      ? '&' + new URLSearchParams(Object.fromEntries(['type', 'style', 'secteur', 'formule'].filter(k => req.query[k]).map(k => [k, req.query[k]]))).toString()
      : '';

    const body = `<section class="wrap wizard studio-section">
      <div class="wizard-heading">
        <div class="wizard-heading-row">
          <div>
            <span class="section-index">CONFIGURATEUR SUR MESURE · 7 ÉTAPES</span>
            <h1>Configurez votre site pas à pas.</h1>
            <p class="muted">Étape ${step} sur 7 · ${L.esc(CFG_STEPS[step - 1])}</p>
          </div>
          ${V.wizardMotion(step)}
        </div>
        <progress class="wizard-progress" max="7" value="${step}" aria-label="Progression : étape ${step} sur 7"></progress>
        <nav class="wizard-steps-7" aria-label="Étapes du configurateur">${stepsNav}</nav>
      </div>
      ${req.query.ok ? msg('Étape enregistrée.') : ''}
      ${req.query.err ? msg('Vérifiez les champs obligatoires de cette étape.', false) : ''}
      <div class="wizard-layout">
        <div class="wizard-content">
          <form id="wizardForm" method="POST" action="/configurateur?etape=${step}${proj?.id ? '&projet=' + proj.id : ''}${queryKeep}">
            ${renderStepForm(step, effectiveProj, pricing, req.query, u)}
            <div class="cta-row wizard-actions">
              ${step > 1 ? `<a class="btn btn-ghost" href="/configurateur?etape=${step - 1}${proj?.id ? '&projet=' + proj.id : ''}">← Étape précédente</a>` : ''}
              <button class="btn btn-primary btn-lg" type="submit">${step === 7 ? 'Envoyer mon projet →' : 'Enregistrer et continuer →'}</button>
            </div>
          </form>
        </div>
        ${panel}
      </div>
    </section>`;

    page(req, res, 'Configurateur de site', body, { active: 'configurateur' });
  });

  app.post('/configurateur', (req, res) => {
    let u = currentUser(req);
    const step = Number(req.query.etape || 1);
    if (!Number.isInteger(step) || step < 1 || step > 7) return res.status(400).send('Étape invalide.');
    if (req.query.projet !== undefined && (typeof req.query.projet !== 'string' || !/^[1-9]\d{0,14}$/.test(req.query.projet))) {
      return res.status(400).send('Identifiant de projet invalide.');
    }

    let proj = null;
    if (req.query.projet) {
      if (!u) return res.status(401).send('Connexion requise.');
      proj = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(req.query.projet, u.id);
      if (!proj) return res.status(404).send('Projet introuvable.');
      if (proj.status !== 'brouillon') return res.status(409).send('Demande déjà envoyée : consultez votre espace client.');
    } else if (!u) {
      proj = readGuestDraft(req) || {
        name: '',
        sector: '',
        objective: '',
        site_type: '',
        template: '',
        pages: '[]',
        features: '[]',
        services_json: '[]',
        design_json: '{}',
        contact_json: '{}',
        seo: '{}',
        wizard_step: 1
      };
    }

    const b = req.body;
    const list = v => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
    const upd = {};

    if (step === 1) {
      if (!L.SITE_TYPES.includes(b.site_type)) {
        return res.redirect(`/configurateur?etape=1${proj?.id ? '&projet=' + proj.id : ''}&err=1`);
      }
      upd.site_type = b.site_type;
      const compatNames = new Set(Studio.getCompatibleOptions(b.site_type, 'feature', true).map(o => o.name));
      const curFeats = Studio.parseJson(proj?.features, []);
      if (typeof b.pack_slug === 'string' && PACK_DEFAULTS[b.pack_slug] && PACK_DEFAULTS[b.pack_slug].site_type === b.site_type) {
        upd.pack_slug = b.pack_slug;
        upd.services_json = JSON.stringify(PACK_DEFAULTS[b.pack_slug].services || []);
        const mergedFeats = [...new Set([...curFeats, ...(PACK_DEFAULTS[b.pack_slug].features || [])])];
        upd.features = JSON.stringify(mergedFeats.filter(f => compatNames.has(f)));
      } else {
        const prevPack = proj?.pack_slug || '';
        if (prevPack && PACK_DEFAULTS[prevPack]?.site_type !== b.site_type) {
          upd.pack_slug = '';
        }
        upd.features = JSON.stringify(curFeats.filter(f => compatNames.has(f)));
      }
    }

    if (step === 2) {
      const name = typeof b.name === 'string' ? b.name.trim() : '';
      const contactName = typeof b.contact_name === 'string' ? b.contact_name.trim() : '';
      const contactEmail = typeof b.contact_email === 'string' ? b.contact_email.trim() : '';
      if (
        !name || name.length > 200 ||
        !L.SECTORS.includes(b.sector) ||
        !L.OBJECTIVES.includes(b.objective) ||
        !contactName || contactName.length > 160 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail) || contactEmail.length > 254
      ) {
        return res.redirect(`/configurateur?etape=2${proj?.id ? '&projet=' + proj.id : ''}&err=1`);
      }
      upd.name = name;
      upd.sector = b.sector;
      upd.objective = b.objective;
      const localZone = String(b.local_zone || '').slice(0, 200).trim();
      upd.contact_json = JSON.stringify({
        contact_name: contactName,
        contact_email: contactEmail,
        contact_phone: String(b.contact_phone || '').slice(0, 40).trim(),
        local_zone: localZone,
        existing_site: String(b.existing_site || '').slice(0, 300).trim(),
        social_links: String(b.social_links || '').slice(0, 500).trim(),
        activity_desc: String(b.activity_desc || '').slice(0, 1500).trim(),
        notes: String(b.notes || '').slice(0, 1500).trim()
      });
      const prevSeo = Studio.parseJson(proj?.seo, {});
      upd.seo = JSON.stringify({ ...prevSeo, local: localZone });
    }

    if (step === 3) {
      const validTemplates = new Set(Studio.getTemplates(true).map(t => t.slug));
      if (!validTemplates.has(b.template)) {
        return res.redirect(`/configurateur?etape=3${proj?.id ? '&projet=' + proj.id : ''}&err=1`);
      }
      if ((b.color_main && !isValidHex(b.color_main)) || (b.color_accent && !isValidHex(b.color_accent))) {
        return res.status(400).send('Couleur invalide.');
      }
      upd.template = b.template;
      upd.design_json = JSON.stringify({
        template: b.template,
        palette: String(b.palette || 'obsidian').slice(0, 40),
        color_main: b.color_main || '#09090b',
        color_accent: b.color_accent || '#e4e4e7',
        font: String(b.font || Studio.DESIGN_FONTS[0].id).slice(0, 80),
        layout: String(b.layout || Studio.DESIGN_LAYOUTS[0].id).slice(0, 80),
        btn_shape: String(b.btn_shape || Studio.DESIGN_BUTTONS[0].id).slice(0, 60)
      });
      upd.identity = upd.design_json;
    }

    if (step === 4) {
      const pages = list(b.pages);
      const custom = b.custom_page || '';
      if (
        pages.length > L.PAGE_CHOICES.length ||
        pages.some(x => typeof x !== 'string' || !L.PAGE_CHOICES.includes(x)) ||
        typeof custom !== 'string' ||
        custom.length > 1000 ||
        custom.split('\n').filter(x => x.trim()).length > 10 ||
        custom.split('\n').some(x => x.trim().length > 100)
      ) {
        return res.status(400).send('Pages invalides.');
      }
      const customList = custom.split('\n').map(x => x.trim()).filter(Boolean);
      upd.pages = JSON.stringify([...new Set([...pages, ...customList])]);
    }

    if (step === 5) {
      const features = list(b.features);
      const validFeatNames = new Set(Studio.getCompatibleOptions(proj?.site_type, 'feature', true).map(o => o.name));
      if (features.length > 30 || features.some(x => typeof x !== 'string' || !validFeatNames.has(x))) {
        return res.status(400).send('Fonctionnalités incompatibles ou invalides.');
      }
      upd.features = JSON.stringify([...new Set(features)]);
    }

    if (step === 6) {
      const services = list(b.services);
      const validSrvNames = new Set(Studio.getCompatibleOptions(proj?.site_type, 'service', true).map(o => o.name));
      if (services.length > 30 || services.some(x => typeof x !== 'string' || !validSrvNames.has(x))) {
        return res.status(400).send('Services invalides.');
      }
      upd.services_json = JSON.stringify([...new Set(services)]);
      if (b.pack_slug !== undefined) {
        const cleanPack = String(b.pack_slug || '').trim();
        const validPacks = new Set(CS.getPacks(true).map(pk => pk.slug));
        if (cleanPack && !validPacks.has(cleanPack)) return res.status(400).send('Pack invalide.');
        if (cleanPack && PACK_DEFAULTS[cleanPack]?.site_type && proj?.site_type && PACK_DEFAULTS[cleanPack].site_type !== proj.site_type) {
          return res.status(400).send('Ce pack ne correspond pas au type de site choisi.');
        }
        upd.pack_slug = cleanPack;
      }
    }

    // Visiteur non connecté entre les étapes 1 et 6 : sauvegarde dans le cookie signé HMAC
    if (!u && step < 7) {
      const nextDraft = {
        ...proj,
        ...upd,
        wizard_step: Math.max(Number(proj?.wizard_step || 1), step + 1)
      };
      writeGuestDraft(res, nextDraft);
      return res.redirect(`/configurateur?etape=${step + 1}&ok=1`);
    }

    // Si visiteur à l'étape 7 : création de compte client intégrée puis soumission du projet
    if (!u && step === 7) {
      const sName = String(b.signup_name || '').trim();
      const sEmail = String(b.signup_email || '').trim().toLowerCase();
      const sPass = String(b.signup_password || '');
      if (!sName || sName.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sEmail) || sEmail.length > 254 || sPass.length < 8 || sPass.length > 1024) {
        return res.redirect('/configurateur?etape=7&err=1');
      }
      let createdUserId = null;
      let started = false;
      try {
        db.exec('BEGIN IMMEDIATE');
        started = true;
        const info = db.prepare('INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)').run(sEmail, L.hashPassword(sPass), sName);
        createdUserId = info.lastInsertRowid;
        db.prepare("INSERT INTO credit_tx (user_id, amount, reason) VALUES (?, 20, 'Crédits de bienvenue')").run(createdUserId);
        db.exec('COMMIT');
        started = false;
      } catch {
        if (started) try { db.exec('ROLLBACK'); } catch (_) {}
        return res.redirect('/connexion?next=' + encodeURIComponent('/configurateur?etape=7'));
      }
      const cookie = L.createSession(createdUserId);
      const secure = process.env.BASE_URL?.startsWith('https://') ? 'Secure; ' : '';
      res.append('Set-Cookie', `sid=${encodeURIComponent(cookie)}; HttpOnly; Path=/; SameSite=Lax; ${secure}Max-Age=${30 * 24 * 3600}`);
      u = db.prepare('SELECT * FROM users WHERE id = ?').get(createdUserId);
      // Créer le projet brouillon en base depuis le brouillon cookie pour poursuivre l'envoi
      const infoProj = db.prepare(
        "INSERT INTO projects (user_id, name, sector, objective, site_type, pages, template, features, services_json, design_json, contact_json, seo, pack_slug, wizard_step, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 7, 'brouillon')"
      ).run(
        u.id,
        proj.name || ('Site ' + sName),
        proj.sector || '',
        proj.objective || '',
        proj.site_type || '',
        proj.pages || '[]',
        proj.template || '',
        proj.features || '[]',
        proj.services_json || '[]',
        proj.design_json || '{}',
        proj.contact_json || '{}',
        proj.seo || '{}',
        proj.pack_slug || ''
      );
      proj = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(infoProj.lastInsertRowid, u.id);
      clearGuestDraft(res);
    }

    // Utilisateur connecté : persistance atomique SQLite
    let finalProjectId;
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!proj) {
        const info = db.prepare("INSERT INTO projects (user_id, name, site_type, status) VALUES (?, 'Projet de site', ?, 'brouillon')").run(u.id, upd.site_type || '');
        proj = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(info.lastInsertRowid, u.id);
      } else {
        proj = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(proj.id, u.id);
        if (!proj) { db.exec('ROLLBACK'); return res.status(404).send('Projet introuvable.'); }
        if (proj.status !== 'brouillon') { db.exec('ROLLBACK'); return res.status(409).send('Demande déjà envoyée : consultez votre espace client.'); }
      }
      finalProjectId = proj.id;

      if (step === 7) {
        const projectName = typeof b.name === 'string' && b.name.trim() ? b.name.trim() : proj.name;
        if (!projectName || projectName.length > 200 || !L.SITE_TYPES.includes(proj.site_type) || !L.SECTORS.includes(proj.sector) || !L.OBJECTIVES.includes(proj.objective)) {
          db.exec('ROLLBACK');
          return res.status(400).send('Complétez les étapes 1 et 2 (type de site, activité et objectif) avant d’envoyer votre projet.');
        }
        const estimate = Studio.estimateWebProject(proj, getPricing());
        const activePack = proj.pack_slug ? CS.getPacks(true).find(pk => pk.slug === proj.pack_slug) : null;
        const eff = computeEffectiveProjectTotal(proj, estimate, activePack);
        let finalPrice = eff.totalHT;
        let appliedPromo = '';
        let discountAmt = 0;

        if (typeof b.promo_code === 'string' && b.promo_code.trim()) {
          const check = CS.validatePromoCode(b.promo_code, finalPrice);
          if (!check.valid) {
            db.exec('ROLLBACK');
            return res.status(400).send(check.error);
          }
          appliedPromo = check.promo.code;
          discountAmt = check.discount;
          finalPrice = check.finalAmount;
          db.prepare('UPDATE promotions SET uses_count = uses_count + 1 WHERE id = ?').run(check.promo.id);
        }

        const snapshotObj = {
          ...estimate,
          pack_slug: proj.pack_slug || '',
          promo_code: appliedPromo,
          discount_amount: discountAmt,
          final_total: finalPrice
        };
        db.prepare(
          "UPDATE projects SET name = ?, status = 'devis demandé', workflow_stage = 'Demande reçue', price = ?, price_snapshot = ?, estimated_delay = ?, promo_code = ?, discount_amount = ?, wizard_step = 7, updated_at = datetime('now') WHERE id = ? AND user_id = ? AND status = 'brouillon'"
        ).run(projectName, finalPrice, JSON.stringify(snapshotObj), estimate.delayLabel, appliedPromo, discountAmt, proj.id, u.id);
        db.prepare(
          "INSERT INTO project_messages (project_id, sender_role, sender_name, message) VALUES (?, 'system', 'Système', ?)"
        ).run(proj.id, `Projet envoyé (${proj.site_type}${activePack ? ' · ' + activePack.name : ''}). Estimation indicative : ${L.money(finalPrice)}${appliedPromo ? ` (code ${appliedPromo} : -${L.money(discountAmt)})` : ''} · Délai estimatif : ${estimate.delayLabel}.`);
        CS.trackEvent('wizard_submitted', '/configurateur', 7, { site_type: proj.site_type, pack: proj.pack_slug || '', promo: appliedPromo });
        audit(u.id, 'demande de site envoyée');
        db.exec('COMMIT');
        return res.redirect(`/app/projets/${proj.id}?ok=sent`);
      }

      const entries = Object.entries(upd).filter(([, v]) => v !== undefined);
      if (entries.length) {
        db.prepare(`UPDATE projects SET ${entries.map(([k]) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ? AND user_id = ? AND status = 'brouillon'`)
          .run(...entries.map(([, v]) => v), proj.id, u.id);
      }
      const fresh = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(proj.id, u.id);
      if (fresh.site_type) {
        const est = Studio.estimateWebProject(fresh, getPricing());
        const activePack = fresh.pack_slug ? CS.getPacks(true).find(pk => pk.slug === fresh.pack_slug) : null;
        const eff = computeEffectiveProjectTotal(fresh, est, activePack);
        db.prepare('UPDATE projects SET price = ?, estimated_delay = ? WHERE id = ? AND user_id = ?').run(eff.totalHT, est.delayLabel, proj.id, u.id);
      }
      db.prepare("UPDATE projects SET wizard_step = MAX(wizard_step, ?), updated_at = datetime('now') WHERE id = ? AND user_id = ?")
        .run(Math.min(7, step + 1), proj.id, u.id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.redirect(`/configurateur?etape=${step + 1}&projet=${finalProjectId}&ok=1`);
  });
}

module.exports = { registerConfigurator, CFG_STEPS };
