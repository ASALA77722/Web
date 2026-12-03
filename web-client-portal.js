// Espace Client spécialisé création de sites web : suivi 8 étapes, devis, contenus/uploads, aperçus, modifications, factures et messagerie
const fs = require('node:fs');
const { db, getPricing } = require('./db');
const L = require('./lib');
const V = require('./views');
const E = require('./editor');
const Payments = require('./payments');
const Passport = require('./project-passport');
const Studio = require('./site-studio-data');
const SafeUpload = require('./safe-upload');
const CS = require('./commercial-strategy');

function safeExternalUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  try {
    const u = new URL(raw);
    return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password ? u.href : null;
  } catch {
    return null;
  }
}

function renderTimeline8(currentStage, isDraft = false) {
  const idx = isDraft ? -1 : Math.max(0, Studio.WORKFLOW_STAGES.indexOf(currentStage));
  return `<div class="timeline-8" role="list" aria-label="Progression du projet en 8 étapes">
    ${Studio.WORKFLOW_STAGES.map((stage, i) => {
      const done = !isDraft && i < idx;
      const cur = !isDraft && i === idx;
      const cls = cur ? 'is-current' : done ? 'is-done' : '';
      return `<div class="timeline-step ${cls}" role="listitem">
        <small>${done ? '✓ Terminé' : cur ? '● En cours' : 'Étape ' + (i + 1)}</small>
        <strong>${L.esc(stage)}</strong>
      </div>`;
    }).join('')}
  </div>`;
}

function registerClientPortal(app, { requireAuth, appPage, msg, audit }) {
  // Vue d'ensemble client centrée uniquement sur la création de sites
  app.get('/app', requireAuth, (req, res) => {
    const u = req.user;
    const projects = db.prepare('SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC, id DESC').all(u.id);
    const pendingQuotes = db.prepare("SELECT pq.*, p.name AS project_name FROM project_quotes pq JOIN projects p ON p.id = pq.project_id WHERE pq.user_id = ? AND pq.status = 'envoyé' ORDER BY pq.id DESC").all(u.id);
    const openRevisions = db.prepare("SELECT COUNT(*) AS c FROM project_revisions WHERE user_id = ? AND status != 'appliquée'").get(u.id).c;
    const activeProject = projects.find(p => p.status !== 'brouillon') || projects[0] || null;
    const pricing = getPricing();

    const html = `
      <section class="overview-hero">
        <div>
          <span class="section-index">ESPACE CLIENT · CRÉATION DE SITES</span>
          <h1>Bonjour ${L.esc(u.name || 'client')}.</h1>
          <p class="muted">Suivez vos projets de sites internet en 8 étapes, consultez vos devis, transmettez vos textes et images et demandez vos ajustements.</p>
          <div class="cta-row">
            <a class="btn btn-primary" href="/configurateur">+ Nouveau projet de site</a>
            <a class="btn btn-outline" href="/app/projets">Mes projets (${projects.length})</a>
            <a class="btn btn-ghost" href="/app/support">Contacter le créateur</a>
          </div>
        </div>
        <div class="overview-orbit" aria-hidden="true"><span>${V.brandStar()}</span><i></i><i></i></div>
      </section>

      ${pendingQuotes.length ? `
      <section class="card" aria-label="Action requise">
        <span class="badge">Devis en attente de votre réponse</span>
        <h2>${pendingQuotes.length} devis à consulter</h2>
        ${pendingQuotes.map(q => `<p><strong>${L.esc(q.project_name)}</strong> · ${L.esc(q.title)} (${L.money(q.total)}) — <a href="/app/projets/${q.project_id}#devis">Consulter et répondre →</a></p>`).join('')}
      </section>` : ''}

      <div class="grid-3">
        <div class="card"><span class="section-index">01 / PROJETS</span><div class="price">${projects.length}</div><p>Projet(s) de site web</p></div>
        <div class="card"><span class="section-index">02 / DEVIS</span><div class="price">${pendingQuotes.length}</div><p>Devis en attente</p></div>
        <div class="card"><span class="section-index">03 / MODIFICATIONS</span><div class="price">${openRevisions}</div><p>Modification(s) suivie(s)</p></div>
      </div>

      ${activeProject ? `
      <section class="card">
        <div class="type-card-top">
          <div>
            <span class="badge">${activeProject.status === 'brouillon' ? 'Brouillon en configuration' : L.esc(activeProject.workflow_stage || 'Demande reçue')}</span>
            <h2>${L.esc(activeProject.name)}</h2>
          </div>
          <a class="btn btn-primary" href="/app/projets/${activeProject.id}">Ouvrir le suivi détaillé →</a>
        </div>
        <p class="muted">${L.esc(activeProject.site_type || 'Type à préciser')} · Estimation : ${L.money(Passport.estimateForProject(activeProject, pricing).estimate.total)}${activeProject.estimated_delay ? ' · Délai indicatif : ' + L.esc(activeProject.estimated_delay) : ''}</p>
        ${renderTimeline8(activeProject.workflow_stage || 'Demande reçue', activeProject.status === 'brouillon')}
      </section>` : `
      <section class="card">
        <h2>Démarrez votre premier site internet</h2>
        <p>Vous n’avez pas encore configuré de projet. Lancez le configurateur guidé en 7 étapes pour définir votre besoin et obtenir votre estimation transparente.</p>
        <a class="btn btn-primary" href="/configurateur">Créer mon site →</a>
      </section>`}

      <section class="card">
        <span class="section-index">ACCÈS RAPIDES</span>
        <h2>Votre suivi au même endroit</h2>
        <div class="quick-guide-grid">
          <a class="quick-guide-card" href="/app/projets"><strong>Mes projets de sites</strong><span>Suivi en 8 étapes, devis, envoi de textes/images et aperçus.</span></a>
          <a class="quick-guide-card" href="/app/abonnement"><strong>Abonnements, quotas &amp; résiliation</strong><span>Gérer vos formules de maintenance, quotas, changement d’offre ou résiliation en 3 clics.</span></a>
          <a class="quick-guide-card" href="/configurateur"><strong>Configurer un nouveau site</strong><span>Parcours en 7 étapes modifiables avec chiffrage indicatif.</span></a>
          <a class="quick-guide-card" href="/app/support"><strong>Assistance &amp; réclamations</strong><span>Échanger avec le créateur, suivre un ticket ou exercer une demande commerciale.</span></a>
          <a class="quick-guide-card" href="/app/parametres"><strong>Mon compte &amp; données</strong><span>Informations personnelles, export JSON et confidentialité.</span></a>
        </div>
      </section>`;

    appPage(req, res, 'Tableau de bord', html, { active: 'app' });
  });

  // Liste des projets web du client
  app.get('/app/projets', requireAuth, (req, res) => {
    const rows = db.prepare('SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC, id DESC').all(req.user.id);
    const pricing = getPricing();
    const body = `
      <h1>Mes projets de site internet</h1>
      ${req.query.ok ? msg('Votre demande a bien été enregistrée.') : ''}
      <div class="cta-row">
        <a class="btn btn-primary" href="/configurateur">+ Configurer un nouveau site</a>
      </div>
      ${rows.map(p => {
        const est = Passport.estimateForProject(p, pricing).estimate;
        const stage = p.status === 'brouillon' ? `Brouillon (étape ${p.wizard_step}/7)` : (p.workflow_stage || 'Demande reçue');
        return `<article class="card">
          <div class="type-card-top">
            <h3>${L.esc(p.name)}</h3>
            <span class="badge">${L.esc(stage)}</span>
          </div>
          <p class="muted">${L.esc(p.sector || 'Secteur à préciser')} · ${L.esc(p.site_type || 'Format à choisir')} · Estimation indicative : <strong>${L.money(est.total)}</strong></p>
          ${renderTimeline8(p.workflow_stage || 'Demande reçue', p.status === 'brouillon')}
          <div class="cta-row">
            <a class="btn btn-primary" href="/app/projets/${p.id}">Ouvrir mon espace projet →</a>
            ${p.status === 'brouillon' ? `<a class="btn btn-outline" href="/configurateur?projet=${p.id}&etape=${Math.min(7, p.wizard_step || 1)}">Reprendre la configuration</a>` : ''}
            <a class="btn btn-ghost" href="/app/projets/${p.id}/passeport">Passeport</a>
            ${p.status === 'brouillon' ? `<form method="POST" action="/app/projets/${p.id}/supprimer" onsubmit="return confirm('Supprimer ce brouillon ?')"><button class="btn btn-danger" type="submit">Supprimer</button></form>` : ''}
          </div>
        </article>`;
      }).join('') || '<div class="card"><p>Aucun projet de site pour le moment.</p><a class="btn btn-primary" href="/configurateur">Configurer mon premier site</a></div>'}`;
    appPage(req, res, 'Mes projets', body, { active: 'app' });
  });

  // Fiche projet client complète (8 étapes + devis + contenus + versions + modifications + factures + messages)
  app.get('/app/projets/:id', requireAuth, (req, res) => {
    const p = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!p) return res.status(404).send('Projet introuvable.');
    res.set('Cache-Control', 'no-store');

    const pricing = getPricing();
    const { estimate, source } = Passport.estimateForProject(p, pricing);
    const quotes = db.prepare('SELECT * FROM project_quotes WHERE project_id = ? AND user_id = ? ORDER BY id DESC').all(p.id, req.user.id);
    const assets = db.prepare('SELECT * FROM project_assets WHERE project_id = ? AND user_id = ? ORDER BY id DESC').all(p.id, req.user.id);
    const revisions = db.prepare('SELECT * FROM project_revisions WHERE project_id = ? AND user_id = ? ORDER BY id DESC').all(p.id, req.user.id);
    const versions = db.prepare('SELECT * FROM project_versions WHERE project_id = ? ORDER BY id DESC').all(p.id);
    const messages = db.prepare('SELECT * FROM project_messages WHERE project_id = ? ORDER BY id ASC').all(p.id);
    const sections = E.sections(p.id);
    const projectInvoices = db.prepare('SELECT * FROM invoices WHERE user_id = ? ORDER BY id DESC').all(req.user.id)
      .filter(inv => (inv.title || '').includes(`#${p.id}`) || (inv.title || '').toLowerCase().includes((p.name || '').toLowerCase()));
    const testOffer = Payments.isConfigured() ? db.prepare('SELECT * FROM test_payment_offers WHERE project_id = ? AND user_id = ?').get(p.id, req.user.id) : null;

    const pages = Studio.parseJson(p.pages, []);
    const feats = Studio.parseJson(p.features, []);
    const services = Studio.parseJson(p.services_json, []);
    const orderFin = CS.getOrderFinancialSheet(p.id);
    const curParam = ['EUR', 'USD', 'GBP', 'CHF'].includes(req.query.devise) ? req.query.devise : 'EUR';
    const curConv = CS.convertIndicativeCurrency(orderFin?.quotedTotal || p.price || 0, curParam);
    const reviews = db.prepare('SELECT * FROM project_satisfaction WHERE project_id = ? AND user_id = ? ORDER BY id DESC').all(p.id, req.user.id);

    const notices = {
      sent: 'Votre projet a été envoyé avec succès ! Vous pouvez suivre ici chaque étape jusqu’à la livraison.',
      quote_accepted: 'Devis accepté. Votre projet passe à l’étape « Devis accepté ».',
      quote_refused: 'Réponse enregistrée. Vous pouvez préciser vos remarques dans les messages ci-dessous.',
      asset_saved: 'Contenu enregistré et transmis au créateur.',
      revision_saved: 'Demande de modification enregistrée.',
      message_sent: 'Message envoyé au créateur.',
      review_saved: 'Merci ! Votre retour / demande a bien été enregistré.'
    };
    const noticeHtml = notices[req.query.ok] ? msg(notices[req.query.ok]) : (req.query.err ? msg(String(req.query.err), false) : '');

    const html = `
      <p><a href="/app/projets">← Retour à mes projets</a></p>
      <div class="type-card-top">
        <div>
          <span class="badge">${p.status === 'brouillon' ? 'Brouillon en préparation' : L.esc(p.workflow_stage || 'Demande reçue')}</span>
          <h1>${L.esc(p.name)}</h1>
        </div>
        <div class="cta-row">
          ${p.status === 'brouillon' ? `<a class="btn btn-primary" href="/configurateur?projet=${p.id}&etape=${Math.min(7, p.wizard_step || 1)}">Poursuivre la configuration</a>` : ''}
          <a class="btn btn-ghost" href="/app/projets/${p.id}/passeport">Passeport détaillé</a>
        </div>
      </div>
      ${noticeHtml}

      <section class="card">
        <span class="section-index">AVANCEMENT EN 8 ÉTAPES</span>
        <h2>Où en est votre site ?</h2>
        <p class="muted">${L.esc(p.site_type || 'Type à préciser')} · ${L.esc(p.sector || 'Secteur à préciser')}${p.estimated_delay ? ' · Délai estimatif : ' + L.esc(p.estimated_delay) : ''}</p>
        ${renderTimeline8(p.workflow_stage || 'Demande reçue', p.status === 'brouillon')}
        ${p.creator_notes ? `<div class="demo-honesty-note"><strong>Note du créateur :</strong> ${L.esc(p.creator_notes)}</div>` : ''}
      </section>

      <section class="card" id="devis">
        <span class="section-index">01 / DEVIS OFFICIEL &amp; ESTIMATION</span>
        <h2>Votre devis</h2>
        ${quotes.length ? quotes.map(q => {
          const items = Studio.parseJson(q.items_json, []);
          return `<article class="card">
            <div class="type-card-top">
              <h3>${L.esc(q.title)} ${q.reference ? '(' + L.esc(q.reference) + ')' : ''}</h3>
              <span class="badge">${L.esc(q.status)}</span>
            </div>
            ${items.length ? `<ul class="passport-list">${items.map(it => `<li>${L.esc(it.label)} · ${it.quantity} × ${L.money(it.unit)} = <strong>${L.money(it.total)}</strong></li>`).join('')}</ul>` : ''}
            <p class="price">Total proposé : ${L.money(q.total)}</p>
            ${q.delay_label ? `<p class="muted">Délai annoncé : ${L.esc(q.delay_label)}</p>` : ''}
            ${q.notes ? `<p>${L.esc(q.notes)}</p>` : ''}
            ${q.status === 'envoyé' ? `
              <form method="POST" action="/app/projets/${p.id}/devis/${q.id}/repondre">
                <label>Commentaire ou précision (optionnel)<input name="client_comment" maxlength="1000" placeholder="Ex : OK pour lancer sur cette base"></label>
                <div class="cta-row">
                  <button class="btn btn-primary" type="submit" name="decision" value="accepté">Accepter ce devis</button>
                  <button class="btn btn-danger" type="submit" name="decision" value="refusé">Refuser ce devis</button>
                </div>
              </form>` : `<p class="muted">Réponse enregistrée${q.responded_at ? ' le ' + L.esc(q.responded_at) : ''}${q.client_comment ? ' · « ' + L.esc(q.client_comment) + ' »' : ''}.</p>`}
          </article>`;
        }).join('') : `
          <p class="muted">${p.status === 'brouillon' ? 'Finalisez et envoyez votre projet dans le configurateur pour recevoir un devis.' : 'Votre demande est en cours d’étude par le créateur. Votre devis officiel apparaîtra ici dès sa publication.'}</p>
          <p><strong>${L.esc(source)} :</strong> ${L.money(estimate.total)}</p>
          ${estimate.items.length ? `<ul class="passport-list">${estimate.items.map(i => `<li>${L.esc(i.label)} : ${L.money(i.total)}</li>`).join('')}</ul>` : ''}`}
      </section>

      <section class="card" id="apercus">
        <span class="section-index">02 / APERÇUS &amp; VERSIONS DU SITE</span>
        <h2>Versions présentées</h2>
        ${versions.length ? versions.map(v => {
          const safeUrl = safeExternalUrl(v.preview_url);
          return `<article class="card">
            <div class="type-card-top"><h3>${L.esc(v.version_label)} — ${L.esc(v.title)}</h3><span class="muted">${L.esc(v.created_at)}</span></div>
            <p>${L.esc(v.notes)}</p>
            ${safeUrl ? `<a class="btn btn-primary" href="${L.esc(safeUrl)}" target="_blank" rel="noopener">Ouvrir l’aperçu externe ↗</a>` : ''}
          </article>`;
        }).join('') : '<p class="muted">Aucune version publiée par le créateur pour l’instant.</p>'}
        ${sections.length ? `
          <div class="cta-row">
            <a class="btn btn-outline" href="/app/projets/${p.id}/apercu">Ouvrir la maquette interactive</a>
            <a class="btn btn-ghost" href="/app/projets/${p.id}/telecharger-html">Télécharger le HTML</a>
          </div>` : ''}
      </section>

      <section class="card" id="contenus">
        <span class="section-index">03 / VOS TEXTES, IMAGES &amp; LOGOS</span>
        <h2>Transmettre vos contenus</h2>
        <p class="muted">Envoyez directement vos textes de pages ainsi que vos images, logos ou cahiers des charges (PNG, JPG, WEBP ou PDF jusqu’à 3 Mo).</p>
        <div class="grid-2">
          <form method="POST" action="/app/projets/${p.id}/contenus/texte" class="card">
            <h3>Envoyer un texte de page</h3>
            <label>Page concernée
              <select name="page_target">
                <option value="Général">Informations générales</option>
                ${pages.map(pg => `<option value="${L.esc(pg)}">${L.esc(pg)}</option>`).join('')}
              </select>
            </label>
            <label>Titre du contenu<input name="title" maxlength="160" placeholder="Ex : Présentation de l’équipe" required></label>
            <label>Texte à intégrer<textarea name="content_text" rows="4" maxlength="10000" required placeholder="Collez ou rédigez votre texte ici..."></textarea></label>
            <button class="btn btn-primary" type="submit">Envoyer ce texte</button>
          </form>

          <form method="POST" action="/app/projets/${p.id}/contenus/fichier" enctype="multipart/form-data" class="card">
            <h3>Envoyer une image, un logo ou un PDF</h3>
            <label>Page ou emplacement concerné
              <select name="page_target">
                <option value="Identité / Logo">Logo &amp; identité</option>
                ${pages.map(pg => `<option value="${L.esc(pg)}">${L.esc(pg)}</option>`).join('')}
              </select>
            </label>
            <label>Description courte<input name="title" maxlength="160" placeholder="Ex : Logo principal fond transparent" required></label>
            <label>Fichier (PNG, JPG, WEBP, PDF · max 3 Mo)<input name="file" type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" required></label>
            <button class="btn btn-primary" type="submit">Téléverser le fichier</button>
          </form>
        </div>

        <h3>Contenus déjà envoyés (${assets.length})</h3>
        ${assets.length ? assets.map(a => `<div class="card">
          <div class="type-card-top">
            <strong>${L.esc(a.title)} (${L.esc(a.page_target || 'Général')})</strong>
            <span class="badge">${L.esc(a.kind)}</span>
          </div>
          ${a.kind === 'texte' ? `<p>${L.esc(a.content_text)}</p>` : `
            <p class="muted">${L.esc(a.original_name)} · ${Math.round((a.file_size || 0) / 1024)} Ko</p>
            ${a.mime_type && a.mime_type.startsWith('image/') ? `<img class="asset-thumb" src="/app/projets/${p.id}/contenus/fichier/${a.id}" alt="${L.esc(a.title)}">` : ''}
            <div class="cta-row"><a class="btn btn-ghost" href="/app/projets/${p.id}/contenus/fichier/${a.id}">Télécharger / voir</a></div>
          `}
          <form method="POST" action="/app/projets/${p.id}/contenus/${a.id}/supprimer"><button class="btn btn-danger" type="submit">Retirer</button></form>
        </div>`).join('') : '<p class="muted">Aucun contenu transmis pour le moment.</p>'}
      </section>

      <section class="card" id="modifications">
        <span class="section-index">04 / DEMANDES DE MODIFICATIONS</span>
        <h2>Demander un ajustement</h2>
        <form method="POST" action="/app/projets/${p.id}/modifications">
          <div class="grid-2">
            <label>Élément ou page concerné
              <select name="page_target">
                <option value="Ensemble du site">Ensemble du site</option>
                ${pages.map(pg => `<option value="${L.esc(pg)}">${L.esc(pg)}</option>`).join('')}
              </select>
            </label>
            <label>Priorité
              <select name="priority">
                <option value="normale">Normale</option>
                <option value="importante">Importante avant mise en ligne</option>
              </select>
            </label>
          </div>
          <label>Décrivez précisément la modification souhaitée<textarea name="request_text" rows="3" maxlength="3000" required placeholder="Ex : Agrandir le bouton de prise de contact et modifier le texte d’accueil..."></textarea></label>
          <button class="btn btn-primary" type="submit">Envoyer la demande de modification</button>
        </form>
        <h3>Historique des demandes (${revisions.length})</h3>
        ${revisions.length ? revisions.map(rv => `<div class="card">
          <div class="type-card-top"><strong>${L.esc(rv.page_target)} · Priorité ${L.esc(rv.priority)}</strong><span class="badge">${L.esc(rv.status)}</span></div>
          <p>${L.esc(rv.request_text)}</p>
          ${rv.admin_reply ? `<p class="demo-honesty-note"><strong>Réponse du créateur :</strong> ${L.esc(rv.admin_reply)}</p>` : ''}
        </div>`).join('') : '<p class="muted">Aucune demande de modification pour le moment.</p>'}
      </section>

      <section class="card" id="factures">
        <span class="section-index">05 / FACTURES &amp; RÈGLEMENT</span>
        <h2>Factures &amp; situation financière du projet</h2>
        <div class="grid-3">
          <div><small class="muted">Total devis / référence (EUR)</small><br><strong>${L.money(orderFin?.quotedTotal || 0)}</strong></div>
          <div><small class="muted">Déjà réglé</small><br><strong>${L.money(orderFin?.paidTotal || 0)}</strong></div>
          <div><small class="muted">Reste à régler</small><br><strong>${L.money(orderFin?.remainingDue || 0)}</strong></div>
        </div>
        <p class="muted"><small>Affichage devise : ${curParam === 'EUR' ? L.esc(curConv.note) : `${curConv.displayAmount.toFixed(2)} ${L.esc(curConv.displaySymbol)} — ${L.esc(curConv.note)}`}</small>
          ${curParam === 'EUR' ? `<a href="?devise=USD#factures">Voir repère USD</a> · <a href="?devise=GBP#factures">GBP</a> · <a href="?devise=CHF#factures">CHF</a>` : `<a href="?devise=EUR#factures">Revenir en EUR</a>`}</p>
        ${projectInvoices.length ? projectInvoices.map(inv => `<div class="card">
          <div class="type-card-top"><strong>${L.esc(inv.title || inv.number || 'Facture #' + inv.id)}</strong><span class="badge">${L.esc(inv.status)}</span></div>
          <p>Montant : <strong>${L.money(inv.total)}</strong> · Réglé : ${L.money(inv.paid || 0)}</p>
          <a class="btn btn-ghost" href="/app/factures/${inv.id}/apercu">Consulter le document</a>
        </div>`).join('') : '<p class="muted">Aucune facture émise pour ce projet pour l’instant. Les modalités de règlement (virement bancaire ou lien configuré) sont précisées lors de la validation du devis.</p>'}
        ${testOffer ? `<p class="note">Offre Stripe mode test disponible : <a href="/app/projets/${p.id}/offre-test">Accéder à la démo Stripe test</a></p>` : ''}
      </section>

      <section class="card" id="messages">
        <span class="section-index">06 / MESSAGERIE DIRECTE AVEC LE CRÉATEUR</span>
        <h2>Échanges sur ce projet</h2>
        ${messages.length ? messages.map(m => `<div class="card">
          <p><strong>${L.esc(m.sender_name || (m.sender_role === 'admin' ? 'Créateur' : 'Vous'))}</strong> · <small>${L.esc(m.created_at)}</small></p>
          <p>${L.esc(m.message)}</p>
        </div>`).join('') : '<p class="muted">Aucun message pour le moment.</p>'}
        <form method="POST" action="/app/projets/${p.id}/messages">
          <label>Votre message au créateur<textarea name="message" rows="3" maxlength="4000" required placeholder="Posez une question ou ajoutez une précision..."></textarea></label>
          <button class="btn btn-primary" type="submit">Envoyer le message</button>
        </form>
      </section>

      <section class="card" id="avis">
        <span class="section-index">07 / SATISFACTION, RÉCLAMATION &amp; REMBOURSEMENT</span>
        <h2>Votre retour d’expérience ou réclamation</h2>
        <p class="muted">Donnez une note réelle sur le suivi ou ouvrez une réclamation / demande de remboursement examinée directement par l’administrateur.</p>
        <form method="POST" action="/app/projets/${p.id}/avis">
          <div class="grid-2">
            <label>Nature du retour
              <select name="kind">
                <option value="satisfaction">Avis de satisfaction sur le suivi</option>
                <option value="reclamation">Réclamation commerciale / qualité</option>
                <option value="remboursement">Demande d’avoir ou remboursement</option>
              </select>
            </label>
            <label>Note globale (1 à 5)
              <select name="rating">
                <option value="5">5 / 5 — Très satisfait</option>
                <option value="4">4 / 5 — Satisfait</option>
                <option value="3">3 / 5 — Correct</option>
                <option value="2">2 / 5 — Déçu</option>
                <option value="1">1 / 5 — Insatisfait</option>
              </select>
            </label>
          </div>
          <label>Commentaire ou détail de votre demande<textarea name="comment" rows="3" maxlength="2000" required placeholder="Votre retour honnête ou motif précis de réclamation..."></textarea></label>
          <button class="btn btn-outline" type="submit">Enregistrer mon retour</button>
        </form>
        ${reviews.length ? reviews.map(rv => `<div class="card"><span class="badge">${L.esc(rv.kind)} · ${rv.rating}/5</span><p>${L.esc(rv.comment)}</p><small class="muted">${L.esc(rv.created_at)}</small></div>`).join('') : ''}
      </section>

      <section class="card">
        <span class="section-index">SYNTHÈSE CONFIGURATION</span>
        <p><strong>Pages :</strong> ${pages.map(L.esc).join(', ') || '—'}</p>
        <p><strong>Fonctionnalités :</strong> ${feats.map(L.esc).join(', ') || '—'}</p>
        <p><strong>Services complémentaires :</strong> ${services.map(L.esc).join(', ') || '—'}</p>
        ${p.promo_code ? `<p><strong>Code promotionnel appliqué :</strong> ${L.esc(p.promo_code)} (-${L.money(p.discount_amount)})</p>` : ''}
      </section>`;

    appPage(req, res, p.name, html, { active: 'app' });
  });

  // Accepter ou refuser un devis envoyé sur le projet
  app.post('/app/projets/:id/devis/:qid/repondre', requireAuth, (req, res) => {
    const decision = req.body.decision;
    if (!['accepté', 'refusé'].includes(decision)) return res.status(400).send('Décision invalide.');
    const comment = typeof req.body.client_comment === 'string' ? req.body.client_comment.trim().slice(0, 1000) : '';
    db.exec('BEGIN IMMEDIATE');
    try {
      const q = db.prepare("SELECT * FROM project_quotes WHERE id = ? AND project_id = ? AND user_id = ? AND status = 'envoyé'").get(req.params.qid, req.params.id, req.user.id);
      if (!q) { db.exec('ROLLBACK'); return res.status(404).send('Devis introuvable ou déjà traité.'); }
      db.prepare("UPDATE project_quotes SET status = ?, client_comment = ?, responded_at = datetime('now') WHERE id = ?").run(decision, comment, q.id);
      if (decision === 'accepté') {
        db.prepare("UPDATE projects SET workflow_stage = 'Devis accepté', status = 'en cours', price = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?").run(q.total, req.params.id, req.user.id);
      }
      db.prepare("INSERT INTO project_messages (project_id, sender_role, sender_name, message) VALUES (?, 'client', ?, ?)").run(
        req.params.id,
        req.user.name || req.user.email,
        `Devis « ${q.title} » (${L.money(q.total)}) ${decision} par le client.${comment ? ' Commentaire : ' + comment : ''}`
      );
      audit(req.user.id, `devis ${decision}`);
      db.exec('COMMIT');
    } catch (err) { db.exec('ROLLBACK'); throw err; }
    res.redirect(`/app/projets/${req.params.id}?ok=${decision === 'accepté' ? 'quote_accepted' : 'quote_refused'}#devis`);
  });

  // Envoi d'un texte par le client
  app.post('/app/projets/:id/contenus/texte', requireAuth, (req, res) => {
    const p = db.prepare('SELECT id FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!p) return res.status(404).send('Projet introuvable.');
    const title = typeof req.body.title === 'string' ? req.body.title.trim().slice(0, 160) : '';
    const pageTarget = typeof req.body.page_target === 'string' ? req.body.page_target.trim().slice(0, 80) : 'Général';
    const contentText = typeof req.body.content_text === 'string' ? req.body.content_text.trim().slice(0, 10000) : '';
    if (!title || !contentText) return res.status(400).send('Titre et texte requis.');
    db.prepare("INSERT INTO project_assets (project_id, user_id, kind, title, page_target, content_text) VALUES (?, ?, 'texte', ?, ?, ?)").run(p.id, req.user.id, title, pageTarget, contentText);
    res.redirect(`/app/projets/${p.id}?ok=asset_saved#contenus`);
  });

  // Téléversement sécurisé d'image, logo ou PDF
  app.post('/app/projets/:id/contenus/fichier', requireAuth, async (req, res) => {
    const p = db.prepare('SELECT id FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!p) return res.status(404).send('Projet introuvable.');
    let parsed;
    try {
      parsed = await SafeUpload.parseMultipart(req);
    } catch (err) {
      return res.status(err.status || 400).send(err.message || 'Envoi de fichier invalide.');
    }
    const saved = SafeUpload.saveUploadedFile(parsed.file);
    if (!saved) return res.status(400).send('Format de fichier non autorisé (PNG, JPG, WEBP ou PDF uniquement, max 3 Mo).');
    const title = String(parsed.fields.title || saved.originalName || 'Fichier').trim().slice(0, 160);
    const pageTarget = String(parsed.fields.page_target || 'Général').trim().slice(0, 80);
    db.prepare(
      "INSERT INTO project_assets (project_id, user_id, kind, title, page_target, file_path, original_name, mime_type, file_size) VALUES (?, ?, 'fichier', ?, ?, ?, ?, ?, ?)"
    ).run(p.id, req.user.id, title, pageTarget, saved.storedName, saved.originalName, saved.mimeType, saved.size);
    res.redirect(`/app/projets/${p.id}?ok=asset_saved#contenus`);
  });

  // Téléchargement / affichage protégé d'un fichier téléversé (propriétaire ou admin uniquement)
  app.get('/app/projets/:id/contenus/fichier/:aid', requireAuth, (req, res) => {
    const asset = db.prepare("SELECT * FROM project_assets WHERE id = ? AND project_id = ? AND kind = 'fichier'").get(req.params.aid, req.params.id);
    if (!asset) return res.status(404).send('Fichier introuvable.');
    if (asset.user_id !== req.user.id && req.user.role !== 'admin') return res.status(403).send('Accès interdit.');
    const full = SafeUpload.resolveUploadedFile(asset.file_path);
    if (!full) return res.status(404).send('Fichier absent sur le stockage.');
    res.setHeader('Content-Type', asset.mime_type || 'application/octet-stream');
    const disposition = asset.mime_type && asset.mime_type.startsWith('image/') ? 'inline' : 'attachment';
    res.setHeader('Content-Disposition', `${disposition}; filename="${(asset.original_name || 'fichier').replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
    res.send(fs.readFileSync(full));
  });

  app.post('/app/projets/:id/contenus/:aid/supprimer', requireAuth, (req, res) => {
    const asset = db.prepare('SELECT * FROM project_assets WHERE id = ? AND project_id = ? AND user_id = ?').get(req.params.aid, req.params.id, req.user.id);
    if (!asset) return res.status(404).send('Contenu introuvable.');
    if (asset.file_path) SafeUpload.removeUploadedFile(asset.file_path);
    db.prepare('DELETE FROM project_assets WHERE id = ? AND user_id = ?').run(asset.id, req.user.id);
    res.redirect(`/app/projets/${req.params.id}#contenus`);
  });

  // Demande de modification client
  app.post('/app/projets/:id/modifications', requireAuth, (req, res) => {
    const p = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!p) return res.status(404).send('Projet introuvable.');
    const pageTarget = typeof req.body.page_target === 'string' ? req.body.page_target.trim().slice(0, 80) : 'Ensemble du site';
    const priority = ['normale', 'importante'].includes(req.body.priority) ? req.body.priority : 'normale';
    const requestText = typeof req.body.request_text === 'string' ? req.body.request_text.trim().slice(0, 3000) : '';
    if (!requestText) return res.status(400).send('Décrivez votre demande de modification.');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('INSERT INTO project_revisions (project_id, user_id, page_target, request_text, priority) VALUES (?, ?, ?, ?, ?)').run(p.id, req.user.id, pageTarget, requestText, priority);
      if (p.workflow_stage === 'Aperçu envoyé') {
        db.prepare("UPDATE projects SET workflow_stage = 'Modifications', updated_at = datetime('now') WHERE id = ?").run(p.id);
      }
      db.exec('COMMIT');
    } catch (err) { db.exec('ROLLBACK'); throw err; }
    res.redirect(`/app/projets/${p.id}?ok=revision_saved#modifications`);
  });

  // Message direct sur le projet
  app.post('/app/projets/:id/messages', requireAuth, (req, res) => {
    const p = db.prepare('SELECT id FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!p) return res.status(404).send('Projet introuvable.');
    const message = typeof req.body.message === 'string' ? req.body.message.trim().slice(0, 4000) : '';
    if (!message) return res.status(400).send('Message vide.');
    db.prepare("INSERT INTO project_messages (project_id, sender_role, sender_name, message) VALUES (?, 'client', ?, ?)").run(p.id, req.user.name || req.user.email, message);
    res.redirect(`/app/projets/${p.id}?ok=message_sent#messages`);
  });

  // Satisfaction, réclamation ou demande de remboursement
  app.post('/app/projets/:id/avis', requireAuth, (req, res) => {
    const p = db.prepare('SELECT id, name FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!p) return res.status(404).send('Projet introuvable.');
    const kind = ['satisfaction', 'reclamation', 'remboursement'].includes(req.body.kind) ? req.body.kind : 'satisfaction';
    const rating = Number(req.body.rating);
    const comment = typeof req.body.comment === 'string' ? req.body.comment.trim().slice(0, 2000) : '';
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !comment) {
      return res.status(400).send('Saisissez une note de 1 à 5 et votre commentaire.');
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('INSERT INTO project_satisfaction (project_id, user_id, rating, comment, kind) VALUES (?, ?, ?, ?, ?)').run(p.id, req.user.id, rating, comment, kind);
      if (kind !== 'satisfaction') {
        db.prepare("INSERT INTO support_tickets (user_id, category, subject, message) VALUES (?, 'facturation', ?, ?)").run(
          req.user.id,
          `${kind === 'remboursement' ? 'Demande remboursement' : 'Réclamation'} — Projet #${p.id} (${p.name})`,
          `Note : ${rating}/5 · ${comment}`
        );
      }
      audit(req.user.id, `retour client (${kind})`);
      db.exec('COMMIT');
    } catch (err) { db.exec('ROLLBACK'); throw err; }
    res.redirect(`/app/projets/${p.id}?ok=review_saved#avis`);
  });
}

module.exports = { registerClientPortal, renderTimeline8 };
