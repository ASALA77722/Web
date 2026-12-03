// Administration complète de l'activité création de sites web (tarifs, formules, options, modèles, demandes, devis, portfolio, contenus)
const { db, getPricing, setPricing } = require('./db');
const L = require('./lib');
const Payments = require('./payments');
const Passport = require('./project-passport');
const Studio = require('./site-studio-data');
const W = require('./workspace-list');
const CS = require('./commercial-strategy');
const { renderTimeline8 } = require('./web-client-portal');
const { registerAdminStrategy } = require('./web-admin-strategy');

const PROJECT_STATUSES = ['devis demandé', 'à étudier', 'devis transmis', 'en cours', 'terminé', 'refusé'];

function isHex(v) {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim());
}

function adminSubNav(current) {
  const items = [
    ['/admin', 'Vue d’ensemble'],
    ['/admin/projets', 'Demandes & projets'],
    ['/admin/catalogue', 'Catalogue & promos'],
    ['/admin/strategie', 'Marché & rentabilité'],
    ['/admin/indicateurs', 'Alertes & KPIs'],
    ['/admin/conformite', 'TVA & légal'],
    ['/admin/finances', 'Finances'],
    ['/admin/commandes', 'Commandes'],
    ['/admin/tarifs', 'Tarifs & options'],
    ['/admin/modeles', 'Modèles & styles'],
    ['/admin/realisations', 'Portfolio démo'],
    ['/admin/contenus', 'Contenus & FAQ'],
    ['/admin/utilisateurs', 'Clients & comptes'],
    ['/admin/support', 'Messages & contact'],
    ['/admin/parametres', 'Intégrations']
  ];
  return `<nav class="pricing-nav" aria-label="Menu administration">${items.map(([u, l]) => `<a href="${u}" ${current === u ? 'aria-current="page" class="on"' : ''}>${l}</a>`).join('')}</nav>`;
}

function registerAdminStudio(app, { requireAdmin, appPage, msg, audit }) {
  registerAdminStrategy(app, { requireAdmin, appPage, msg, audit, adminSubNav });

  // Tableau de bord admin spécialisé
  app.get('/admin', requireAdmin, (req, res) => {
    const requests = db.prepare("SELECT COUNT(*) c FROM projects WHERE status != 'brouillon'").get().c;
    const pendingQuotes = db.prepare("SELECT COUNT(*) c FROM project_quotes WHERE status = 'envoyé'").get().c;
    const openRevs = db.prepare("SELECT COUNT(*) c FROM project_revisions WHERE status != 'appliquée'").get().c;
    const tickets = db.prepare("SELECT COUNT(*) c FROM support_tickets WHERE status = 'ouvert'").get().c;
    const users = db.prepare('SELECT COUNT(*) c FROM users').get().c;
    const recent = db.prepare("SELECT p.*, u.email, u.name AS client_name FROM projects p JOIN users u ON u.id = p.user_id WHERE p.status != 'brouillon' ORDER BY p.updated_at DESC, p.id DESC LIMIT 5").all();
    const { alerts } = CS.getAdminAlertsAndSuggestions();

    appPage(req, res, 'Administration', `
      ${adminSubNav('/admin')}
      <h1>Administration · Studio Création de Sites</h1>
      <p class="muted">Gérez sans toucher au code vos demandes clients, devis, suivis en 8 étapes, catalogue unifié, rentabilité, étude de marché, promotions conformes, tarifs, options et mentions légales.</p>
      ${alerts.length ? `<div class="alert err"><strong>${alerts.length} alerte(s) commerciale(s) ou légale(s) :</strong> ${L.esc(alerts[0].title)} — <a href="/admin/indicateurs">Voir toutes les alertes &amp; KPIs →</a></div>` : ''}
      <div class="grid-4">
        <div class="card"><div class="price">${requests}</div><p>Projets envoyés</p></div>
        <div class="card"><div class="price">${pendingQuotes}</div><p>Devis en attente</p></div>
        <div class="card"><div class="price">${openRevs}</div><p>Modifs ouvertes</p></div>
        <div class="card"><div class="price">${tickets}</div><p>Messages contact</p></div>
      </div>
      <div class="cta-row" style="margin-bottom:18px;">
        <a class="btn btn-primary" href="/admin/catalogue">Catalogue, packs &amp; promos</a>
        <a class="btn btn-outline" href="/admin/strategie">Étude marché &amp; rentabilité</a>
        <a class="btn btn-outline" href="/admin/indicateurs">Indicateurs &amp; historique prix</a>
        <a class="btn btn-outline" href="/admin/conformite">TVA &amp; mentions légales</a>
      </div>
      <div class="card">
        <h2>Dernières demandes reçues (${users} compte(s) inscrits)</h2>
        ${recent.map(p => `<p><strong>${L.esc(p.name)}</strong> · ${L.esc(p.client_name || p.email)} · <span class="badge">${L.esc(p.workflow_stage || 'Demande reçue')}</span> · ${L.money(p.price)} — <a href="/admin/projets/${p.id}">Gérer →</a></p>`).join('') || '<p class="muted">Aucune demande reçue pour le moment.</p>'}
      </div>`, { active: 'admin' });
  });

  // Liste des demandes & projets
  app.get('/admin/projets', requireAdmin, (req, res) => {
    let filters;
    try {
      filters = W.parseFilters(req.query, { status: PROJECT_STATUSES, stage: Studio.WORKFLOW_STAGES });
    } catch {
      return res.status(400).send('Filtres invalides.');
    }
    const all = db.prepare("SELECT p.*, u.email, u.name AS client_name FROM projects p JOIN users u ON u.id = p.user_id WHERE p.status != 'brouillon' ORDER BY p.updated_at DESC, p.id DESC").all();
    const qNorm = W.normalize(filters.q);
    const found = all.filter(p =>
      (!filters.status || p.status === filters.status) &&
      (!filters.stage || (p.workflow_stage || 'Demande reçue') === filters.stage) &&
      (!qNorm || [p.name, p.client_name, p.email, p.sector, p.site_type].some(x => W.normalize(x).includes(qNorm)))
    );
    const result = W.paginate(found, filters.page, all.length);
    const option = (v, l, s) => `<option value="${L.esc(v)}" ${s === v ? 'selected' : ''}>${L.esc(l)}</option>`;
    const pageLink = n => '/admin/projets?' + new URLSearchParams({ q: filters.q, status: filters.status, stage: filters.stage || '', page: String(n) }).toString();
    const pagination = result.pages > 1 ? `<nav class="quote-pagination">${result.page > 1 ? `<a class="btn" href="${L.esc(pageLink(result.page - 1))}">← Précédente</a>` : ''}<span>Page ${result.page} / ${result.pages}</span>${result.page < result.pages ? `<a class="btn" href="${L.esc(pageLink(result.page + 1))}">Suivante →</a>` : ''}</nav>` : '';

    appPage(req, res, 'Admin — Demandes & projets', `
      ${adminSubNav('/admin/projets')}
      <h1>Demandes &amp; suivi des projets</h1>
      <form method="GET" action="/admin/projets" class="card quote-search">
        <div class="quote-search-fields">
          <label>Rechercher<input name="q" type="search" maxlength="160" value="${L.esc(filters.q)}" placeholder="Projet, client, email ou secteur"></label>
          <label>Étape client (8 étapes)<select name="stage">${option('', 'Toutes', filters.stage || '')}${Studio.WORKFLOW_STAGES.map(s => option(s, s, filters.stage || '')).join('')}</select></label>
          <label>Statut interne<select name="status">${option('', 'Tous', filters.status)}${PROJECT_STATUSES.map(s => option(s, s, filters.status)).join('')}</select></label>
        </div>
        <div class="cta-row"><button class="btn btn-primary" type="submit">Filtrer</button><a class="btn" href="/admin/projets">Réinitialiser</a></div>
        <p role="status">${result.count} demande(s) sur ${result.total}</p>
      </form>
      ${result.rows.map(p => `<article class="card">
        <div class="type-card-top">
          <h2>${L.esc(p.name)}</h2>
          <span class="badge">${L.esc(p.workflow_stage || 'Demande reçue')}</span>
        </div>
        <p>Client : ${L.esc(p.client_name)} (${L.esc(p.email)}) · Type : ${L.esc(p.site_type)} · Statut : ${L.esc(p.status)} · Estimation : <strong>${L.money(p.price)}</strong></p>
        <a class="btn btn-primary" href="/admin/projets/${p.id}">Ouvrir la fiche projet →</a>
      </article>`).join('') || '<p>Aucune demande trouvée.</p>'}${pagination}`, { active: 'admin' });
  });

  // Fiche détaillée projet admin : 8 étapes, devis officiel, facture, versions, contenus client, modifications, messagerie
  app.get('/admin/projets/:id', requireAdmin, (req, res) => {
    const p = db.prepare("SELECT p.*, u.email, u.name AS client_name FROM projects p JOIN users u ON u.id = p.user_id WHERE p.id = ? AND p.status != 'brouillon'").get(req.params.id);
    if (!p) return res.status(404).send('Demande introuvable.');

    const contact = Studio.parseJson(p.contact_json, {});
    const design = Studio.parseJson(p.design_json, {});
    const pages = Studio.parseJson(p.pages, []);
    const feats = Studio.parseJson(p.features, []);
    const services = Studio.parseJson(p.services_json, []);
    const { estimate } = Passport.estimateForProject(p, getPricing());
    const quotes = db.prepare('SELECT * FROM project_quotes WHERE project_id = ? ORDER BY id DESC').all(p.id);
    const assets = db.prepare('SELECT * FROM project_assets WHERE project_id = ? ORDER BY id DESC').all(p.id);
    const revisions = db.prepare('SELECT * FROM project_revisions WHERE project_id = ? ORDER BY id DESC').all(p.id);
    const versions = db.prepare('SELECT * FROM project_versions WHERE project_id = ? ORDER BY id DESC').all(p.id);
    const messages = db.prepare('SELECT * FROM project_messages WHERE project_id = ? ORDER BY id ASC').all(p.id);
    const testOffer = db.prepare('SELECT * FROM test_payment_offers WHERE project_id = ?').get(p.id);
    const orderFin = CS.getOrderFinancialSheet(p.id);

    appPage(req, res, 'Admin — ' + p.name, `
      ${adminSubNav('/admin/projets')}
      <p><a href="/admin/projets">← Toutes les demandes</a></p>
      <div class="type-card-top">
        <div>
          <span class="badge">${L.esc(p.workflow_stage || 'Demande reçue')}</span>
          <h1>${L.esc(p.name)}</h1>
        </div>
        <span class="price">${L.money(p.price)}</span>
      </div>
      ${req.query.ok ? msg('Mise à jour enregistrée.') : ''}

      <section class="card">
        <h2>Progression client (8 étapes) &amp; statut</h2>
        ${renderTimeline8(p.workflow_stage || 'Demande reçue', false)}
        <form method="POST" action="/admin/projets/${p.id}/statut">
          <div class="grid-3">
            <label>Étape visible par le client
              <select name="workflow_stage">${Studio.WORKFLOW_STAGES.map(s => `<option value="${L.esc(s)}" ${(p.workflow_stage || 'Demande reçue') === s ? 'selected' : ''}>${L.esc(s)}</option>`).join('')}</select>
            </label>
            <label>Statut interne
              <select name="status">${PROJECT_STATUSES.map(s => `<option value="${L.esc(s)}" ${p.status === s ? 'selected' : ''}>${L.esc(s)}</option>`).join('')}</select>
            </label>
            <label>Délai annoncé au client
              <input name="estimated_delay" maxlength="160" value="${L.esc(p.estimated_delay || estimate.delayLabel || '')}">
            </label>
          </div>
          <label>Note du créateur (visible par le client sur son espace projet)
            <textarea name="creator_notes" rows="2" maxlength="1500">${L.esc(p.creator_notes || '')}</textarea>
          </label>
          <button class="btn btn-primary" type="submit">Enregistrer l’avancement</button>
        </form>
      </section>

      <section class="card">
        <h2>Cahier configuré par le client</h2>
        <div class="grid-2">
          <div>
            <p><strong>Client :</strong> ${L.esc(p.client_name)} (${L.esc(p.email)})</p>
            <p><strong>Contact déclaré :</strong> ${L.esc(contact.contact_name || '—')} · ${L.esc(contact.contact_email || '—')} · ${L.esc(contact.contact_phone || '—')}</p>
            <p><strong>Activité :</strong> ${L.esc(p.sector)} · <strong>Objectif :</strong> ${L.esc(p.objective)}</p>
            <p><strong>Type :</strong> ${L.esc(p.site_type)} · <strong>Zone :</strong> ${L.esc(contact.local_zone || '—')}</p>
            <p><strong>Site existant :</strong> ${L.esc(contact.existing_site || '—')}</p>
            <p><strong>Réseaux :</strong> ${L.esc(contact.social_links || '—')}</p>
          </div>
          <div>
            <p><strong>Style graphique :</strong> ${L.esc(p.template || '—')} (${L.esc(design.font || '—')} / ${L.esc(design.layout || '—')})</p>
            <p><strong>Couleurs :</strong> ${L.esc(design.color_main || '—')} / ${L.esc(design.color_accent || '—')}</p>
            <p><strong>Pages (${pages.length}) :</strong> ${pages.map(L.esc).join(', ') || '—'}</p>
            <p><strong>Fonctionnalités :</strong> ${feats.map(L.esc).join(', ') || '—'}</p>
            <p><strong>Services :</strong> ${services.map(L.esc).join(', ') || '—'}</p>
            <p><strong>Description / notes :</strong> ${L.esc(contact.activity_desc || '')} ${L.esc(contact.notes || '')}</p>
          </div>
        </div>
      </section>

      <div class="grid-2">
        <section class="card">
          <h2>Envoyer un devis officiel au client</h2>
          <form method="POST" action="/admin/projets/${p.id}/devis">
            <label>Titre du devis<input name="title" maxlength="160" value="${L.esc('Devis — ' + p.name)}" required></label>
            <div class="grid-2">
              <label>Référence<input name="reference" maxlength="60" value="${L.esc('DEV-' + String(p.id).padStart(4, '0'))}"></label>
              <label>Montant total (€)<input name="total" type="number" min="0" step="0.01" value="${Number(estimate.total || p.price || 0).toFixed(2)}" required></label>
            </div>
            <label>Délai estimatif<input name="delay_label" maxlength="160" value="${L.esc(p.estimated_delay || estimate.delayLabel || '7 à 12 jours ouvrés')}"></label>
            <label>Conditions / précisions<textarea name="notes" rows="2" maxlength="2000" placeholder="Validité 30 jours, modalités de règlement, coûts externes séparés..."></textarea></label>
            <button class="btn btn-primary" type="submit">Envoyer ce devis au client</button>
          </form>
          ${quotes.map(q => `<div class="card"><strong>${L.esc(q.title)}</strong> · ${L.money(q.total)} · <span class="badge">${L.esc(q.status)}</span>${q.client_comment ? '<br><small>Commentaire client : ' + L.esc(q.client_comment) + '</small>' : ''}</div>`).join('')}
        </section>

        <section class="card">
          <h2>Publier une version / un aperçu</h2>
          <form method="POST" action="/admin/projets/${p.id}/versions">
            <div class="grid-2">
              <label>Version<input name="version_label" maxlength="30" value="v${versions.length + 1}.0" required></label>
              <label>Titre<input name="title" maxlength="160" placeholder="Première maquette complète" required></label>
            </div>
            <label>Lien d’aperçu (HTTPS ou chemin interne, optionnel)<input name="preview_url" maxlength="400" placeholder="/app/projets/${p.id}/apercu ou https://..."></label>
            <label>Notes de présentation<textarea name="notes" rows="2" maxlength="1500" required placeholder="Ce qui a été intégré dans cette version..."></textarea></label>
            <button class="btn btn-primary" type="submit">Publier cette version (passe à « Aperçu envoyé »)</button>
          </form>
          ${versions.map(v => `<div class="card"><strong>${L.esc(v.version_label)} — ${L.esc(v.title)}</strong><p>${L.esc(v.notes)}</p></div>`).join('')}
        </section>
      </div>

      <section class="card">
        <h2>Contenus envoyés par le client (${assets.length})</h2>
        ${assets.length ? assets.map(a => `<div class="card">
          <strong>${L.esc(a.title)} (${L.esc(a.page_target)})</strong> · <span class="badge">${L.esc(a.kind)}</span>
          ${a.kind === 'texte' ? `<p>${L.esc(a.content_text)}</p>` : `<p><a class="btn btn-ghost" href="/app/projets/${p.id}/contenus/fichier/${a.id}">Télécharger ${L.esc(a.original_name)}</a></p>`}
        </div>`).join('') : '<p class="muted">Aucun texte ou fichier reçu pour le moment.</p>'}
      </section>

      <section class="card">
        <h2>Demandes de modifications du client (${revisions.length})</h2>
        ${revisions.length ? revisions.map(rv => `<div class="card">
          <p><strong>${L.esc(rv.page_target)} · ${L.esc(rv.priority)}</strong> · <span class="badge">${L.esc(rv.status)}</span></p>
          <p>${L.esc(rv.request_text)}</p>
          <form method="POST" action="/admin/projets/${p.id}/modifications/${rv.id}">
            <div class="grid-2">
              <label>Statut<select name="status">${['en attente', 'prise en compte', 'appliquée'].map(st => `<option ${rv.status === st ? 'selected' : ''}>${st}</option>`).join('')}</select></label>
              <label>Réponse au client<input name="admin_reply" maxlength="1000" value="${L.esc(rv.admin_reply || '')}" placeholder="Ex : Modification appliquée dans la v2"></label>
            </div>
            <button class="btn btn-outline" type="submit">Mettre à jour</button>
          </form>
        </div>`).join('') : '<p class="muted">Aucune demande de modification.</p>'}
      </section>

      <div class="grid-2">
        <section class="card">
          <h2>Émettre une facture client liée</h2>
          <form method="POST" action="/admin/projets/${p.id}/facture">
            <label>Libellé facture<input name="title" maxlength="160" value="${L.esc('Facture Projet #' + p.id + ' — ' + p.name)}" required></label>
            <div class="grid-2">
              <label>Montant (€)<input name="total" type="number" min="0" step="0.01" value="${Number(p.price || 0).toFixed(2)}" required></label>
              <label>Statut<select name="status"><option>émise</option><option>payée</option></select></label>
            </div>
            <button class="btn btn-primary" type="submit">Créer la facture sur l’espace client</button>
          </form>
        </section>

        <section class="card">
          <h2>Messagerie projet</h2>
          ${messages.map(m => `<p><strong>${L.esc(m.sender_name || m.sender_role)} :</strong> ${L.esc(m.message)}</p>`).join('') || '<p class="muted">Aucun message.</p>'}
          <form method="POST" action="/admin/projets/${p.id}/messages">
            <label>Réponse au client<textarea name="message" rows="2" maxlength="4000" required></textarea></label>
            <button class="btn btn-primary" type="submit">Envoyer la réponse</button>
          </form>
        </section>
      </div>

      <section class="card">
        <h2>Suivi financier &amp; marge réelle du dossier</h2>
        <div class="grid-4">
          <div><small class="muted">Montant devis / commande</small><br><strong>${L.money(orderFin.quotedTotal)}</strong></div>
          <div><small class="muted">Encaissé réel</small><br><strong>${L.money(orderFin.paidTotal)}</strong> (reste : ${L.money(orderFin.remainingDue)})</div>
          <div><small class="muted">Dépenses &amp; frais enregistrés</small><br><strong>${L.money(orderFin.recordedExpenses)}</strong> (+ Stripe ~${L.money(orderFin.estPaymentFee)})</div>
          <div><small class="muted">Résultat réel / projeté</small><br><strong>${L.money(orderFin.netRealizedBeforeTax)}</strong> <small>(projeté : ${L.money(orderFin.netProjectedBeforeTax)})</small></div>
        </div>
        ${p.promo_code || p.pack_slug ? `<p class="muted" style="margin-top:8px;">Avantage appliqué : ${p.pack_slug ? `Pack ${L.esc(p.pack_slug)} ` : ''}${p.promo_code ? `Promo ${L.esc(p.promo_code)} (-${L.money(p.discount_amount)})` : ''}</p>` : ''}
        <form method="POST" action="/admin/projets/${p.id}/depense" class="inline-form" style="margin-top:12px;">
          <input name="label" maxlength="160" placeholder="Coût réel (ex : 4h temps créa, domaine, plugin)" required>
          <select name="category"><option value="temps">Temps / main d’œuvre</option><option value="prestataire">Prestataire externe</option><option value="outil">Outil / licence</option><option value="autre">Autre coût</option></select>
          <input name="amount" type="number" min="0" step="0.01" placeholder="Montant €" required>
          <button class="btn btn-outline" type="submit">Ajouter un coût au dossier</button>
        </form>
        ${orderFin.expenses.length ? `<ul class="clean-list" style="margin-top:10px;">${orderFin.expenses.map(ex => `<li>${L.esc(ex.label)} (${L.esc(ex.category)}) : <strong>${L.money(ex.amount)}</strong> — ${L.esc(ex.created_at)}</li>`).join('')}</ul>` : ''}
      </section>

      ${Payments.isConfigured() ? `
      <section class="card">
        <h2>Paiement expérimental Stripe test</h2>
        ${testOffer ? `<p>${L.esc(testOffer.description)} · ${L.money(testOffer.amount_cents / 100)} · ${L.esc(testOffer.status)}</p>` : `
        <form method="POST" action="/admin/projets/${p.id}/offre-test">
          <label>Périmètre test<input name="description" maxlength="1000" required></label>
          <label>Montant fictif (€)<input name="amount" type="number" min="0.01" step="0.01" required></label>
          <button class="btn" type="submit">Créer l’offre test</button>
        </form>`}
      </section>` : ''}`, { active: 'admin' });
  });

  app.post('/admin/projets/:id/statut', requireAdmin, (req, res) => {
    const { status, workflow_stage, estimated_delay, creator_notes } = req.body;
    if (status && !PROJECT_STATUSES.includes(status)) return res.status(400).send('Statut invalide.');
    const stage = Studio.WORKFLOW_STAGES.includes(workflow_stage) ? workflow_stage : undefined;
    const p = db.prepare("SELECT * FROM projects WHERE id = ? AND status != 'brouillon'").get(req.params.id);
    if (!p) return res.status(404).send('Demande introuvable.');
    db.prepare(
      "UPDATE projects SET status = COALESCE(?, status), workflow_stage = COALESCE(?, workflow_stage), estimated_delay = ?, creator_notes = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(
      status || p.status,
      stage || p.workflow_stage,
      String(estimated_delay ?? p.estimated_delay).slice(0, 160),
      String(creator_notes ?? p.creator_notes).slice(0, 1500),
      p.id
    );
    audit(req.user.id, 'avancement projet mis à jour');
    res.redirect(`/admin/projets/${p.id}?ok=1`);
  });

  app.post('/admin/projets/:id/devis', requireAdmin, (req, res) => {
    const p = db.prepare("SELECT * FROM projects WHERE id = ? AND status != 'brouillon'").get(req.params.id);
    if (!p) return res.status(404).send('Projet introuvable.');
    const title = String(req.body.title || '').trim().slice(0, 160);
    const total = Number(req.body.total);
    if (!title || !Number.isFinite(total) || total < 0 || total > 1000000) return res.status(400).send('Devis invalide.');
    const estimate = Passport.estimateForProject(p, getPricing()).estimate;
    const items = estimate.items?.length ? estimate.items : [{ label: title, quantity: 1, unit: total, total }];
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        "INSERT INTO project_quotes (project_id, user_id, title, reference, items_json, total, delay_label, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'envoyé')"
      ).run(
        p.id,
        p.user_id,
        title,
        String(req.body.reference || '').slice(0, 60),
        JSON.stringify(items),
        Math.round(total * 100) / 100,
        String(req.body.delay_label || '').slice(0, 160),
        String(req.body.notes || '').slice(0, 2000)
      );
      db.prepare("UPDATE projects SET workflow_stage = 'Devis envoyé', status = 'devis transmis', updated_at = datetime('now') WHERE id = ?").run(p.id);
      db.prepare("INSERT INTO project_messages (project_id, sender_role, sender_name, message) VALUES (?, 'admin', 'Créateur', ?)").run(p.id, `Nouveau devis envoyé : ${title} (${L.money(total)}).`);
      db.exec('COMMIT');
    } catch (err) { db.exec('ROLLBACK'); throw err; }
    res.redirect(`/admin/projets/${p.id}?ok=1`);
  });

  app.post('/admin/projets/:id/versions', requireAdmin, (req, res) => {
    const p = db.prepare("SELECT * FROM projects WHERE id = ? AND status != 'brouillon'").get(req.params.id);
    if (!p) return res.status(404).send('Projet introuvable.');
    const versionLabel = String(req.body.version_label || 'v1.0').trim().slice(0, 30);
    const title = String(req.body.title || '').trim().slice(0, 160);
    const notes = String(req.body.notes || '').trim().slice(0, 1500);
    const previewUrl = String(req.body.preview_url || '').trim().slice(0, 400);
    if (!title || !notes) return res.status(400).send('Titre et notes requis.');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('INSERT INTO project_versions (project_id, version_label, title, notes, preview_url) VALUES (?, ?, ?, ?, ?)').run(p.id, versionLabel, title, notes, previewUrl);
      db.prepare("UPDATE projects SET workflow_stage = 'Aperçu envoyé', updated_at = datetime('now') WHERE id = ?").run(p.id);
      db.prepare("INSERT INTO project_messages (project_id, sender_role, sender_name, message) VALUES (?, 'admin', 'Créateur', ?)").run(p.id, `Aperçu ${versionLabel} publié : ${title}.`);
      db.exec('COMMIT');
    } catch (err) { db.exec('ROLLBACK'); throw err; }
    res.redirect(`/admin/projets/${p.id}?ok=1`);
  });

  app.post('/admin/projets/:id/modifications/:rid', requireAdmin, (req, res) => {
    const status = ['en attente', 'prise en compte', 'appliquée'].includes(req.body.status) ? req.body.status : 'prise en compte';
    const reply = String(req.body.admin_reply || '').trim().slice(0, 1000);
    const result = db.prepare("UPDATE project_revisions SET status = ?, admin_reply = ?, updated_at = datetime('now') WHERE id = ? AND project_id = ?").run(status, reply, req.params.rid, req.params.id);
    if (!result.changes) return res.status(404).send('Demande introuvable.');
    res.redirect(`/admin/projets/${req.params.id}?ok=1`);
  });

  app.post('/admin/projets/:id/facture', requireAdmin, (req, res) => {
    const p = db.prepare("SELECT * FROM projects WHERE id = ? AND status != 'brouillon'").get(req.params.id);
    if (!p) return res.status(404).send('Projet introuvable.');
    const title = String(req.body.title || '').trim().slice(0, 160);
    const total = Number(req.body.total);
    const status = ['émise', 'payée'].includes(req.body.status) ? req.body.status : 'émise';
    if (!title || !Number.isFinite(total) || total < 0) return res.status(400).send('Facture invalide.');
    const roundedTotal = Math.round(total * 100) / 100;
    const totalCents = Math.round(roundedTotal * 100);
    const tax = CS.getTaxConfig();
    const legal = CS.getLegalConfig();
    const contact = Studio.parseJson(p.contact_json, {});
    const clientUser = db.prepare('SELECT name, email, company FROM users WHERE id = ?').get(p.user_id);
    const latestQuote = db.prepare("SELECT reference FROM project_quotes WHERE project_id = ? ORDER BY CASE WHEN status='accepté' THEN 0 ELSE 1 END, id DESC LIMIT 1").get(p.id);
    const today = new Date();
    const issueDate = today.toISOString().slice(0, 10);
    const dueDate = new Date(today.getTime() + 30 * 86400000).toISOString().slice(0, 10);
    const isNormalVat = tax.regime === 'normal' && tax.vatRate > 0;
    const vatRateStr = isNormalVat ? String(tax.vatRate) : '0';
    const htCents = isNormalVat ? Math.round(totalCents / (1 + tax.vatRate / 100)) : totalCents;
    const taxCents = totalCents - htCents;
    const clientName = contact.contact_name || clientUser?.company || clientUser?.name || clientUser?.email || 'Client';
    const details = {
      version: 1,
      title,
      issue_date: issueDate,
      due_date: dueDate,
      service_date: '',
      quote_reference: latestQuote?.reference || '',
      issuer_name: legal.legal_company_name || 'AtelierWeb (à compléter dans /admin/conformite)',
      issuer_address: legal.legal_address || 'Adresse à compléter dans /admin/conformite',
      issuer_siren: legal.legal_siren || 'À compléter',
      issuer_vat: legal.legal_vat_number || '',
      client_name: clientName,
      client_address: [contact.local_zone, clientUser?.email].filter(Boolean).join(' · ') || 'Client plateforme',
      tax_mode: isNormalVat ? 'normal' : 'franchise',
      lines: [{
        description: title,
        quantity: '1',
        unit_price_cents: htCents,
        vat_rate: vatRateStr,
        ht_cents: htCents
      }],
      tax_groups: isNormalVat ? [{ rate: vatRateStr, base_cents: htCents, tax_cents: taxCents }] : [],
      total_ht_cents: htCents,
      total_tax_cents: taxCents,
      total_ttc_cents: totalCents,
      payment_terms: 'Règlement selon modalités convenues au devis accepté.',
      notes: status === 'payée' ? 'Document rattaché au dossier projet — statut : payée.' : 'Document rattaché au dossier projet.'
    };
    const number = 'FAC-' + String(p.id).padStart(4, '0') + '-' + Date.now().toString().slice(-4);
    db.prepare('INSERT INTO invoices (user_id, number, title, client_name, items, details_json, total, paid, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      p.user_id,
      number,
      title,
      clientName,
      JSON.stringify([{ d: title, q: 1, p: roundedTotal }]),
      JSON.stringify(details),
      roundedTotal,
      status === 'payée' ? roundedTotal : 0,
      status
    );
    res.redirect(`/admin/projets/${p.id}?ok=1`);
  });

  app.post('/admin/projets/:id/messages', requireAdmin, (req, res) => {
    const p = db.prepare("SELECT id FROM projects WHERE id = ? AND status != 'brouillon'").get(req.params.id);
    if (!p) return res.status(404).send('Projet introuvable.');
    const message = String(req.body.message || '').trim().slice(0, 4000);
    if (!message) return res.status(400).send('Message vide.');
    db.prepare("INSERT INTO project_messages (project_id, sender_role, sender_name, message) VALUES (?, 'admin', 'Créateur', ?)").run(p.id, message);
    res.redirect(`/admin/projets/${p.id}?ok=1`);
  });

  app.post('/admin/projets/:id/depense', requireAdmin, (req, res) => {
    const p = db.prepare("SELECT id FROM projects WHERE id = ? AND status != 'brouillon'").get(req.params.id);
    if (!p) return res.status(404).send('Projet introuvable.');
    const label = String(req.body.label || '').trim().slice(0, 160);
    const category = ['temps', 'prestataire', 'outil', 'autre'].includes(req.body.category) ? req.body.category : 'autre';
    const amount = Number(req.body.amount);
    if (!label || !Number.isFinite(amount) || amount < 0 || amount > 1000000) return res.status(400).send('Coût invalide.');
    db.prepare('INSERT INTO project_expenses (project_id, label, category, amount) VALUES (?, ?, ?, ?)').run(p.id, label, category, Math.round(amount * 100) / 100);
    audit(req.user.id, `coût dossier #${p.id} enregistré`);
    res.redirect(`/admin/projets/${p.id}?ok=1`);
  });

  // Tarifs, formules, options et délais administrables
  app.get('/admin/tarifs', requireAdmin, (req, res) => {
    const pricing = getPricing();
    const packages = Studio.getPackages(false);
    const options = Studio.getOptions(false);
    appPage(req, res, 'Admin — Tarifs, formules & options', `
      ${adminSubNav('/admin/tarifs')}
      <h1>Tarifs, formules, options &amp; délais</h1>
      <p class="muted">Modifiez librement les prix de départ, pages incluses, options, services complémentaires et délais estimatifs sans toucher au code. Les demandes déjà envoyées gardent leur estimation enregistrée.</p>
      ${req.query.ok ? msg('Tarifs mis à jour avec succès.') : ''}
      <p><a class="btn btn-outline" href="/admin/prix-juste">Outil d’aide au calcul de tarif</a></p>

      <h2>1. Formules de la page Tarifs</h2>
      ${packages.map(pkg => `<form method="POST" action="/admin/tarifs/formule/${pkg.id}" class="card">
        <div class="type-card-top"><h3>${L.esc(pkg.name)}</h3><span class="badge">${pkg.active ? 'Visible' : 'Masquée'}</span></div>
        <div class="grid-3">
          <label>Nom<input name="name" maxlength="80" value="${L.esc(pkg.name)}" required></label>
          <label>Libellé tarif (ex : Dès 499 € ou Sur devis)<input name="price_label" maxlength="60" value="${L.esc(pkg.price_label)}" required></label>
          <label>Prix de base chiffré (€)<input name="base_price" type="number" min="0" step="0.01" value="${pkg.base_price}" required></label>
          <label>Pages incluses<input name="included_pages" type="number" min="1" max="100" value="${pkg.included_pages}" required></label>
          <label>Délai affiché<input name="delay_label" maxlength="80" value="${L.esc(pkg.delay_label)}" required></label>
          <label>Statut<select name="active"><option value="1" ${pkg.active ? 'selected' : ''}>Visible</option><option value="0" ${!pkg.active ? 'selected' : ''}>Masquée</option></select></label>
        </div>
        <label>Accroche<input name="tagline" maxlength="200" value="${L.esc(pkg.tagline)}"></label>
        <label>Points inclus (1 par ligne)<textarea name="highlights" rows="3" maxlength="1500">${L.esc((pkg.highlights || []).join('\n'))}</textarea></label>
        <button class="btn btn-primary" type="submit">Enregistrer cette formule</button>
      </form>`).join('')}

      <h2>2. Options &amp; services du configurateur</h2>
      ${options.map(opt => `<form method="POST" action="/admin/tarifs/option/${opt.id}" class="card">
        <div class="type-card-top"><h3>${L.esc(opt.name)}</h3><span class="badge">${opt.category === 'service' ? 'Service' : 'Fonctionnalité'} · ${opt.active ? 'Actif' : 'Masqué'}</span></div>
        <div class="grid-4">
          <label>Libellé<input name="name" maxlength="120" value="${L.esc(opt.name)}" required></label>
          <label>Prix (€)<input name="price" type="number" min="0" step="0.01" value="${opt.price}" required></label>
          <label>Délai ajouté (jours)<input name="delay_days" type="number" min="0" max="60" value="${opt.delay_days}" required></label>
          <label>Statut<select name="active"><option value="1" ${opt.active ? 'selected' : ''}>Actif</option><option value="0" ${!opt.active ? 'selected' : ''}>Masqué</option></select></label>
        </div>
        <label>Description<input name="description" maxlength="400" value="${L.esc(opt.description)}"></label>
        <label>Précision sur coûts externes / inclusion<input name="external_note" maxlength="400" value="${L.esc(opt.external_note)}"></label>
        <button class="btn btn-outline" type="submit">Mettre à jour</button>
      </form>`).join('')}

      <form method="POST" action="/admin/tarifs/option/ajouter" class="card">
        <h3>Ajouter une nouvelle option ou un service</h3>
        <div class="grid-4">
          <label>Libellé<input name="name" maxlength="120" required></label>
          <label>Catégorie<select name="category"><option value="feature">Fonctionnalité (étape 5)</option><option value="service">Service (étape 6)</option></select></label>
          <label>Prix (€)<input name="price" type="number" min="0" step="0.01" value="0" required></label>
          <label>Jours ajoutés<input name="delay_days" type="number" min="0" max="60" value="1" required></label>
        </div>
        <label>Description<input name="description" maxlength="400" required></label>
        <label>Note sur coûts externes (optionnel)<input name="external_note" maxlength="400"></label>
        <button class="btn btn-primary" type="submit">Ajouter au configurateur</button>
      </form>

      <h2>3. Grille technique des prix de référence</h2>
      <form method="POST" action="/admin/tarifs" class="card">
        <div class="grid-3">
          ${Object.entries(pricing).map(([k, v]) => `<label>${L.esc(k)}<input name="${L.esc(k)}" value="${L.esc(v)}"></label>`).join('')}
        </div>
        <button class="btn btn-primary" type="submit">Enregistrer les tarifs techniques</button>
      </form>`, { active: 'admin' });
  });

  app.post('/admin/tarifs/formule/:id', requireAdmin, (req, res) => {
    const basePrice = Number(req.body.base_price);
    const pages = Number(req.body.included_pages);
    if (!Number.isFinite(basePrice) || basePrice < 0 || !Number.isInteger(pages) || pages < 1) return res.status(400).send('Formule invalide.');
    const oldPkg = db.prepare('SELECT slug, name, base_price, is_quote_only FROM site_packages WHERE id = ?').get(req.params.id);
    const highlights = String(req.body.highlights || '').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 12);
    db.prepare('UPDATE site_packages SET name = ?, price_label = ?, base_price = ?, included_pages = ?, delay_label = ?, tagline = ?, highlights_json = ?, active = ? WHERE id = ?')
      .run(String(req.body.name || '').trim().slice(0, 80), String(req.body.price_label || '').trim().slice(0, 60), basePrice, pages, String(req.body.delay_label || '').trim().slice(0, 80), String(req.body.tagline || '').trim().slice(0, 200), JSON.stringify(highlights), req.body.active === '0' ? 0 : 1, req.params.id);
    // Synchroniser aussi le tarif de base associé + catalogue commercial unifié
    const keyMap = { 'site-vitrine': 'site_essentiel', 'site-professionnel': 'site_pro', 'site-ecommerce': 'site_ecommerce', 'site-sur-mesure': 'site_premium' };
    if (oldPkg) {
      CS.recordPriceChange('package', oldPkg.slug, oldPkg.name, oldPkg.base_price, basePrice, req.user, 'Modification formule page Tarifs');
      if (keyMap[oldPkg.slug] && !oldPkg.is_quote_only) {
        setPricing(keyMap[oldPkg.slug], String(basePrice));
        CS.syncPricingToCommercialCatalog(getPricing(), req.user, 'Synchronisation depuis Formule');
      }
    }
    res.redirect('/admin/tarifs?ok=1');
  });

  app.post('/admin/tarifs/option/ajouter', requireAdmin, (req, res) => {
    const name = String(req.body.name || '').trim().slice(0, 120);
    const category = ['feature', 'service'].includes(req.body.category) ? req.body.category : 'feature';
    const price = Number(req.body.price);
    const days = Number(req.body.delay_days || 0);
    if (!name || !Number.isFinite(price) || price < 0 || !Number.isInteger(days) || days < 0) return res.status(400).send('Option invalide.');
    const optKey = 'custom_' + Date.now();
    const allTypes = JSON.stringify(Studio.PROJECT_TYPES.map(t => t.id));
    db.prepare('INSERT INTO site_options (opt_key, name, category, description, price, delay_days, compatible_types, external_note, active, ord) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 99)')
      .run(optKey, name, category, String(req.body.description || '').slice(0, 400), Math.round(price * 100) / 100, days, allTypes, String(req.body.external_note || '').slice(0, 400));
    res.redirect('/admin/tarifs?ok=1');
  });

  app.post('/admin/tarifs/option/:id', requireAdmin, (req, res) => {
    const price = Number(req.body.price);
    const days = Number(req.body.delay_days);
    if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isFinite(price) || price < 0 || !Number.isInteger(days) || days < 0) return res.status(400).send('Option invalide.');
    const oldOpt = db.prepare('SELECT opt_key, name, price FROM site_options WHERE id = ?').get(req.params.id);
    db.prepare('UPDATE site_options SET name = ?, price = ?, delay_days = ?, description = ?, external_note = ?, active = ? WHERE id = ?')
      .run(String(req.body.name || '').trim().slice(0, 120), Math.round(price * 100) / 100, days, String(req.body.description || '').slice(0, 400), String(req.body.external_note || '').slice(0, 400), req.body.active === '0' ? 0 : 1, req.params.id);
    if (oldOpt) {
      CS.recordPriceChange('option', oldOpt.opt_key, oldOpt.name, oldOpt.price, price, req.user, 'Modification option configurateur');
      if (Studio.OPT_PRICING_MAP[oldOpt.opt_key]) {
        setPricing(Studio.OPT_PRICING_MAP[oldOpt.opt_key], String(price));
        CS.syncPricingToCommercialCatalog(getPricing(), req.user, 'Synchronisation depuis Option');
      }
    }
    res.redirect('/admin/tarifs?ok=1');
  });

  // Modèles & styles graphiques administrables
  app.get('/admin/modeles', requireAdmin, (req, res) => {
    const templates = Studio.getTemplates(false);
    appPage(req, res, 'Admin — Modèles & styles', `
      ${adminSubNav('/admin/modeles')}
      <h1>Modèles &amp; styles graphiques</h1>
      <p class="muted">Personnalisez les styles présentés sur l’accueil et dans le configurateur (étape 3).</p>
      ${req.query.ok ? msg('Modèle mis à jour.') : ''}
      ${templates.map(t => `<form method="POST" action="/admin/modeles/${t.id}" class="card">
        <div class="type-card-top"><h3>${L.esc(t.name)}</h3><span class="badge">${t.active ? 'Actif' : 'Masqué'}</span></div>
        <div class="grid-4">
          <label>Nom<input name="name" maxlength="80" value="${L.esc(t.name)}" required></label>
          <label>Fond hex<input name="bg_hex" type="color" value="${L.esc(t.bg_hex)}"></label>
          <label>Accent hex<input name="accent_hex" type="color" value="${L.esc(t.accent_hex)}"></label>
          <label>Statut<select name="active"><option value="1" ${t.active ? 'selected' : ''}>Actif</option><option value="0" ${!t.active ? 'selected' : ''}>Masqué</option></select></label>
        </div>
        <div class="grid-3">
          <label>Slogan court<input name="tagline" maxlength="160" value="${L.esc(t.tagline)}"></label>
          <label>Typographie<select name="font_style">${Studio.DESIGN_FONTS.map(f => `<option value="${L.esc(f.id)}" ${t.font_style === f.id ? 'selected' : ''}>${L.esc(f.id)}</option>`).join('')}</select></label>
          <label>Boutons<select name="button_style">${Studio.DESIGN_BUTTONS.map(b => `<option value="${L.esc(b.id)}" ${t.button_style === b.id ? 'selected' : ''}>${L.esc(b.id)}</option>`).join('')}</select></label>
        </div>
        <label>Description<input name="description" maxlength="400" value="${L.esc(t.description)}"></label>
        <button class="btn btn-primary" type="submit">Enregistrer ce style</button>
      </form>`).join('')}

      <form method="POST" action="/admin/modeles/ajouter" class="card">
        <h3>Ajouter un style graphique</h3>
        <div class="grid-3">
          <label>Nom du style<input name="name" maxlength="80" required></label>
          <label>Fond hex<input name="bg_hex" type="color" value="#09090b"></label>
          <label>Accent hex<input name="accent_hex" type="color" value="#e4e4e7"></label>
        </div>
        <label>Slogan court<input name="tagline" maxlength="160" required></label>
        <label>Description<input name="description" maxlength="400" required></label>
        <button class="btn btn-primary" type="submit">Ajouter le modèle</button>
      </form>`, { active: 'admin' });
  });

  app.post('/admin/modeles/ajouter', requireAdmin, (req, res) => {
    const name = String(req.body.name || '').trim().slice(0, 80);
    if (!name) return res.status(400).send('Nom requis.');
    const slug = (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'style') + '-' + Date.now().toString().slice(-4);
    db.prepare('INSERT INTO site_templates (slug, name, tagline, description, bg_hex, accent_hex, active, ord) VALUES (?, ?, ?, ?, ?, ?, 1, 99)')
      .run(slug, name, String(req.body.tagline || '').slice(0, 160), String(req.body.description || '').slice(0, 400), isHex(req.body.bg_hex) ? req.body.bg_hex : '#09090b', isHex(req.body.accent_hex) ? req.body.accent_hex : '#e4e4e7');
    res.redirect('/admin/modeles?ok=1');
  });

  app.post('/admin/modeles/:id', requireAdmin, (req, res) => {
    if (!/^[1-9]\d*$/.test(req.params.id)) return res.status(400).send('Identifiant invalide.');
    const bg = isHex(req.body.bg_hex) ? req.body.bg_hex : '#09090b';
    const accent = isHex(req.body.accent_hex) ? req.body.accent_hex : '#e4e4e7';
    db.prepare('UPDATE site_templates SET name = ?, tagline = ?, description = ?, bg_hex = ?, accent_hex = ?, font_style = ?, button_style = ?, active = ? WHERE id = ?')
      .run(String(req.body.name || '').trim().slice(0, 80), String(req.body.tagline || '').trim().slice(0, 160), String(req.body.description || '').trim().slice(0, 400), bg, accent, String(req.body.font_style || 'Moderne géométrique'), String(req.body.button_style || 'Arrondis subtils'), req.body.active === '0' ? 0 : 1, req.params.id);
    res.redirect('/admin/modeles?ok=1');
  });

  // Portfolio démo administrable
  app.get('/admin/realisations', requireAdmin, (req, res) => {
    const items = Studio.getPortfolio(false);
    appPage(req, res, 'Admin — Portfolio démo', `
      ${adminSubNav('/admin/realisations')}
      <h1>Réalisations du portfolio (démos fictives)</h1>
      <p class="muted">Ajoutez, modifiez ou masquez les réalisations de démonstration affichées sur l’accueil et la page Nos créations. Chaque élément reste identifié comme démonstration fictive.</p>
      ${req.query.ok ? msg('Portfolio mis à jour.') : ''}

      <form method="POST" action="/admin/realisations/ajouter" class="card">
        <h3>Ajouter une réalisation démo</h3>
        <div class="grid-3">
          <label>Titre<input name="title" maxlength="160" required placeholder="Ex : Studio Echo — Design sonore"></label>
          <label>Secteur<input name="sector" maxlength="80" required placeholder="Ex : Musique / Studio"></label>
          <label>Style graphique<input name="style_name" maxlength="80" required placeholder="Ex : Moderne / Tech"></label>
        </div>
        <div class="grid-3">
          <label>Type de site<select name="site_type">${L.SITE_TYPES.map(t => `<option>${L.esc(t)}</option>`).join('')}</select></label>
          <label>Fond hex<input name="bg_hex" type="color" value="#09090b"></label>
          <label>Accent hex<input name="accent_hex" type="color" value="#e4e4e7"></label>
        </div>
        <label>Résumé<textarea name="summary" rows="2" maxlength="600" required></textarea></label>
        <label>Titre affiché dans la démo<input name="demo_headline" maxlength="180" required></label>
        <label>Fonctionnalités illustrées (1 par ligne)<textarea name="features" rows="2" maxlength="600"></textarea></label>
        <button class="btn btn-primary" type="submit">Ajouter au portfolio démo</button>
      </form>

      ${items.map(it => `<form method="POST" action="/admin/realisations/${it.id}" class="card">
        <div class="type-card-top"><h3>${L.esc(it.title)}</h3><span class="badge">${it.active ? 'Visible' : 'Masquée'} · ${it.is_featured ? 'À la une' : 'Catalogue'}</span></div>
        <div class="grid-4">
          <label>Titre<input name="title" maxlength="160" value="${L.esc(it.title)}" required></label>
          <label>Secteur<input name="sector" maxlength="80" value="${L.esc(it.sector)}" required></label>
          <label>Style<input name="style_name" maxlength="80" value="${L.esc(it.style_name)}" required></label>
          <label>Accueil<select name="is_featured"><option value="1" ${it.is_featured ? 'selected' : ''}>Mis en avant</option><option value="0" ${!it.is_featured ? 'selected' : ''}>Portfolio seul</option></select></label>
        </div>
        <div class="grid-3">
          <label>Fond hex<input name="bg_hex" type="color" value="${L.esc(it.bg_hex)}"></label>
          <label>Accent hex<input name="accent_hex" type="color" value="${L.esc(it.accent_hex)}"></label>
          <label>Statut<select name="active"><option value="1" ${it.active ? 'selected' : ''}>Visible</option><option value="0" ${!it.active ? 'selected' : ''}>Masquée</option></select></label>
        </div>
        <label>Titre démo<input name="demo_headline" maxlength="180" value="${L.esc(it.demo_headline)}"></label>
        <label>Résumé<textarea name="summary" rows="2" maxlength="600">${L.esc(it.summary)}</textarea></label>
        <div class="cta-row">
          <button class="btn btn-primary" type="submit">Enregistrer</button>
          <a class="btn btn-ghost" href="/realisations/${L.esc(it.slug)}" target="_blank">Voir la démo ↗</a>
        </div>
      </form>`).join('')}`, { active: 'admin' });
  });

  app.post('/admin/realisations/ajouter', requireAdmin, (req, res) => {
    const title = String(req.body.title || '').trim().slice(0, 160);
    if (!title) return res.status(400).send('Titre requis.');
    const slug = (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'demo') + '-' + Date.now().toString().slice(-4);
    const features = String(req.body.features || '').split('\n').map(s => s.trim()).filter(Boolean);
    db.prepare(
      'INSERT INTO portfolio_items (slug, title, sector, style_name, template_slug, site_type, summary, features_json, pages_json, demo_headline, demo_subheadline, demo_cta, demo_blocks_json, bg_hex, accent_hex, is_featured, active, ord) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 99)'
    ).run(
      slug,
      title,
      String(req.body.sector || 'Services').slice(0, 80),
      String(req.body.style_name || 'Moderne / Tech').slice(0, 80),
      'moderne',
      L.SITE_TYPES.includes(req.body.site_type) ? req.body.site_type : 'Site vitrine',
      String(req.body.summary || '').slice(0, 600),
      JSON.stringify(features.length ? features : ['Présentation structurée', 'Contact direct']),
      JSON.stringify(['Accueil', 'Services', 'Contact']),
      String(req.body.demo_headline || title).slice(0, 180),
      'Démonstration fictive configurable depuis l’administration.',
      'Demander un devis',
      JSON.stringify([{ label: '01 · Structure claire', text: 'Présentation concise adaptée au secteur.' }, { label: '02 · Prise de contact', text: 'Formulaire et coordonnées accessibles.' }]),
      isHex(req.body.bg_hex) ? req.body.bg_hex : '#09090b',
      isHex(req.body.accent_hex) ? req.body.accent_hex : '#e4e4e7'
    );
    res.redirect('/admin/realisations?ok=1');
  });

  app.post('/admin/realisations/:id', requireAdmin, (req, res) => {
    db.prepare('UPDATE portfolio_items SET title = ?, sector = ?, style_name = ?, demo_headline = ?, summary = ?, bg_hex = ?, accent_hex = ?, is_featured = ?, active = ? WHERE id = ?')
      .run(String(req.body.title || '').trim().slice(0, 160), String(req.body.sector || '').trim().slice(0, 80), String(req.body.style_name || '').trim().slice(0, 80), String(req.body.demo_headline || '').trim().slice(0, 180), String(req.body.summary || '').trim().slice(0, 600), isHex(req.body.bg_hex) ? req.body.bg_hex : '#09090b', isHex(req.body.accent_hex) ? req.body.accent_hex : '#e4e4e7', req.body.is_featured === '0' ? 0 : 1, req.body.active === '0' ? 0 : 1, req.params.id);
    res.redirect('/admin/realisations?ok=1');
  });

  // Contenus éditables des pages & accent couleur sans toucher au code
  app.get('/admin/contenus', requireAdmin, (req, res) => {
    const content = Studio.getSiteContent();
    appPage(req, res, 'Admin — Contenus des pages', `
      ${adminSubNav('/admin/contenus')}
      <h1>Contenus des pages &amp; identité</h1>
      <p class="muted">Modifiez les textes principaux de l’accueil, des tarifs, du contact, l’accent visuel du site et les questions/réponses de la FAQ.</p>
      ${req.query.ok ? msg('Contenus enregistrés et publiés.') : ''}
      <form method="POST" action="/admin/contenus" class="card">
        <div class="grid-3">
          <label>Nom principal (logo)<input name="brand_name" maxlength="40" value="${L.esc(content.brand_name)}" required></label>
          <label>Complément du nom<input name="brand_suffix" maxlength="30" value="${L.esc(content.brand_suffix)}"></label>
          <label>Couleur d’accent discrète
            <select name="accent_preset">${Studio.ACCENT_PRESETS.map(a => `<option value="${L.esc(a.id)}" ${content.accent_preset === a.id ? 'selected' : ''}>${L.esc(a.name)}</option>`).join('')}</select>
          </label>
        </div>
        <label>Mention au-dessus du titre (Hero)<input name="hero_eyebrow" maxlength="80" value="${L.esc(content.hero_eyebrow)}"></label>
        <label>Grand titre de la page d’accueil<input name="hero_title" maxlength="160" value="${L.esc(content.hero_title)}" required></label>
        <label>Sous-titre de la page d’accueil<textarea name="hero_subtitle" rows="2" maxlength="300" required>${L.esc(content.hero_subtitle)}</textarea></label>
        <label>Introduction de la section Tarifs<textarea name="pricing_intro" rows="2" maxlength="500">${L.esc(content.pricing_intro)}</textarea></label>
        <div class="grid-3">
          <label>Email affiché<input name="contact_email" maxlength="160" value="${L.esc(content.contact_email)}"></label>
          <label>Téléphone / disponibilité<input name="contact_phone" maxlength="160" value="${L.esc(content.contact_phone)}"></label>
          <label>Horaires<input name="contact_hours" maxlength="160" value="${L.esc(content.contact_hours)}"></label>
        </div>
        <label>Présentation pied de page<textarea name="creator_bio" rows="2" maxlength="300">${L.esc(content.creator_bio)}</textarea></label>
        <h3>Questions / Réponses FAQ (format : Question | Réponse, une par ligne)</h3>
        <textarea name="faq_lines" rows="8" maxlength="6000">${L.esc(content.faq.map(f => `${f.q} | ${f.a}`).join('\n'))}</textarea>
        <button class="btn btn-primary btn-lg" type="submit">Enregistrer les contenus</button>
      </form>`, { active: 'admin' });
  });

  app.post('/admin/contenus', requireAdmin, (req, res) => {
    const keys = ['brand_name', 'brand_suffix', 'accent_preset', 'hero_eyebrow', 'hero_title', 'hero_subtitle', 'pricing_intro', 'contact_email', 'contact_phone', 'contact_hours', 'creator_bio'];
    for (const k of keys) {
      if (typeof req.body[k] === 'string') {
        Studio.setSiteContent(k, req.body[k].trim().slice(0, 500));
      }
    }
    if (typeof req.body.faq_lines === 'string') {
      const faq = req.body.faq_lines.split('\n').map(l => l.trim()).filter(Boolean).map(line => {
        const idx = line.indexOf('|');
        return idx > 0 ? { q: line.slice(0, idx).trim(), a: line.slice(idx + 1).trim() } : null;
      }).filter(Boolean).slice(0, 20);
      if (faq.length) Studio.setSiteContent('faq_json', JSON.stringify(faq));
    }
    audit(req.user.id, 'contenus du site modifiés');
    res.redirect('/admin/contenus?ok=1');
  });
}

module.exports = { registerAdminStudio, adminSubNav, PROJECT_STATUSES };
