// Base de données SQLite (node:sqlite intégré, aucun service externe requis)
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data.db');
// Créer une nouvelle base privée, sans modifier les permissions d'une base existante.
if (DB_PATH !== ':memory:') {
  try { const fd = fs.openSync(DB_PATH, 'wx', 0o600); fs.closeSync(fd); }
  catch (err) { if (err.code !== 'EEXIST') throw err; }
}
const db = new DatabaseSync(DB_PATH, { timeout: 5000 });
function runWithBusyRetry(fn) {
  const sab = new Int32Array(new SharedArrayBuffer(4));
  for (let i = 0; i < 40; i++) {
    try { return fn(); }
    catch (err) {
      if (err && err.errcode === 5 && i < 39) Atomics.wait(sab, 0, 0, 50);
      else throw err;
    }
  }
}
runWithBusyRetry(() => db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;'));

runWithBusyRetry(() => db.exec('BEGIN IMMEDIATE'));
try {
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT DEFAULT '',
  company TEXT DEFAULT '',
  role TEXT DEFAULT 'user',
  plan TEXT DEFAULT 'gratuit',
  credits INTEGER DEFAULT 20,
  created_at TEXT DEFAULT (datetime('now')),
  reset_token TEXT DEFAULT '',
  reset_expires TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pricing (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  name TEXT DEFAULT 'Mon projet',
  sector TEXT DEFAULT '',
  objective TEXT DEFAULT '',
  site_type TEXT DEFAULT '',
  pages TEXT DEFAULT '[]',
  identity TEXT DEFAULT '{}',
  template TEXT DEFAULT '',
  features TEXT DEFAULT '[]',
  content TEXT DEFAULT '{}',
  seo TEXT DEFAULT '{}',
  domain TEXT DEFAULT '{}',
  status TEXT DEFAULT 'brouillon',
  price REAL DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS site_sections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  type TEXT DEFAULT 'texte',
  title TEXT DEFAULT '',
  text TEXT DEFAULT '',
  color TEXT DEFAULT '#2563eb',
  ord INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  company TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  status TEXT DEFAULT 'prospect',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS quotes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  client_id INTEGER,
  number TEXT DEFAULT '',
  title TEXT DEFAULT '',
  items TEXT DEFAULT '[]',
  total REAL DEFAULT 0,
  status TEXT DEFAULT 'brouillon',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  client_id INTEGER,
  number TEXT DEFAULT '',
  title TEXT DEFAULT '',
  items TEXT DEFAULT '[]',
  total REAL DEFAULT 0,
  paid REAL DEFAULT 0,
  status TEXT DEFAULT 'émise',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS mgmt_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  status TEXT DEFAULT 'en cours',
  deadline TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  done INTEGER DEFAULT 0,
  due TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS reservations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  service TEXT DEFAULT '',
  client_name TEXT DEFAULT '',
  date TEXT DEFAULT '',
  time TEXT DEFAULT '',
  status TEXT DEFAULT 'en attente',
  notes TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  price REAL DEFAULT 0,
  stock INTEGER DEFAULT 0,
  category TEXT DEFAULT '',
  description TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  product_id INTEGER,
  qty INTEGER DEFAULT 1,
  total REAL DEFAULT 0,
  status TEXT DEFAULT 'en attente',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS purchases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kind TEXT DEFAULT '',
  label TEXT DEFAULT '',
  amount REAL DEFAULT 0,
  status TEXT DEFAULT 'en attente',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT DEFAULT '',
  amount REAL DEFAULT 0,
  category TEXT DEFAULT 'autre',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT DEFAULT '',
  description TEXT DEFAULT '',
  price TEXT DEFAULT '',
  url TEXT DEFAULT '#',
  commission_rate REAL DEFAULT 0,
  commission_status TEXT DEFAULT 'non confirmé',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS support_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  category TEXT DEFAULT 'autre',
  subject TEXT DEFAULT '',
  message TEXT DEFAULT '',
  status TEXT DEFAULT 'ouvert',
  reply TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS ticket_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL,
  sender TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ticket_messages_ticket ON ticket_messages(ticket_id, id);
CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  name TEXT DEFAULT '',
  type TEXT DEFAULT 'note',
  content TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS text_generations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  type TEXT DEFAULT '',
  sujet TEXT DEFAULT '',
  benefice TEXT DEFAULT '',
  result TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS text_generations_user ON text_generations(user_id, id);
CREATE TABLE IF NOT EXISTS credit_tx (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  amount INTEGER DEFAULT 0,
  reason TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS referrals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  referred_email TEXT DEFAULT '',
  status TEXT DEFAULT 'en attente',
  reward INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT DEFAULT ''
);
`);

// Les comptes invités existent uniquement pour la démo éphémère, jamais administrateurs.
const userColumns = new Set(db.prepare('PRAGMA table_info(users)').all().map(c => c.name));
if (!userColumns.has('is_guest')) db.exec('ALTER TABLE users ADD COLUMN is_guest INTEGER NOT NULL DEFAULT 0');

// Migration additive : conserver les documents existants lors de la mise à jour.
for (const table of ['quotes', 'invoices']) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some(c => c.name === 'client_name')) db.exec(`ALTER TABLE ${table} ADD COLUMN client_name TEXT NOT NULL DEFAULT ''`);
}

// Les devis détaillés conservent un instantané ; les anciens restent inchangés.
const quoteColumns = new Set(db.prepare('PRAGMA table_info(quotes)').all().map(c => c.name));
if (!quoteColumns.has('details_json')) db.exec("ALTER TABLE quotes ADD COLUMN details_json TEXT NOT NULL DEFAULT ''");
// Projets de facture détaillés : les anciens documents restent inchangés.
const invoiceColumns = new Set(db.prepare('PRAGMA table_info(invoices)').all().map(c => c.name));
if (!invoiceColumns.has('details_json')) db.exec("ALTER TABLE invoices ADD COLUMN details_json TEXT NOT NULL DEFAULT ''");
// Valeurs par défaut privées ; les devis déjà enregistrés restent des instantanés.
db.exec(`CREATE TABLE IF NOT EXISTS quote_profiles (
  user_id INTEGER PRIMARY KEY,
  issuer_name TEXT NOT NULL DEFAULT '', issuer_address TEXT NOT NULL DEFAULT '',
  issuer_siren TEXT NOT NULL DEFAULT '', issuer_vat TEXT NOT NULL DEFAULT '',
  payment_terms TEXT NOT NULL DEFAULT '', tax_mode TEXT NOT NULL DEFAULT 'normal'
);`);
// Lien privé révocable : seul un condensat du secret est conservé, avec l'instantané partagé.
db.exec(`CREATE TABLE IF NOT EXISTS quote_shares (
  id INTEGER PRIMARY KEY AUTOINCREMENT, quote_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE, snapshot TEXT NOT NULL, created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL, revoked_at TEXT NOT NULL DEFAULT '',
  response_name TEXT NOT NULL DEFAULT '', responded_at TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX IF NOT EXISTS quote_one_unrevoked_share ON quote_shares(quote_id) WHERE revoked_at = '';
CREATE INDEX IF NOT EXISTS quote_shares_owner ON quote_shares(user_id, quote_id);`);

// Suivi commercial sans toucher aux fiches existantes ni envoyer de relance automatique.
const clientColumns = new Set(db.prepare('PRAGMA table_info(clients)').all().map(c => c.name));
for (const column of ['next_action', 'followup_date']) {
  if (!clientColumns.has(column)) db.exec(`ALTER TABLE clients ADD COLUMN ${column} TEXT NOT NULL DEFAULT ''`);
}

// Instantané des tarifs : ne pas modifier l'estimation d'une demande déjà transmise.
const projectColumns = new Set(db.prepare('PRAGMA table_info(projects)').all().map(c => c.name));
if (!projectColumns.has('price_snapshot')) db.exec("ALTER TABLE projects ADD COLUMN price_snapshot TEXT NOT NULL DEFAULT ''");
if (!projectColumns.has('wizard_step')) db.exec('ALTER TABLE projects ADD COLUMN wizard_step INTEGER NOT NULL DEFAULT 1');
for (const [column, definition] of Object.entries({
  workflow_stage: "TEXT NOT NULL DEFAULT 'Demande reçue'",
  contact_json: "TEXT NOT NULL DEFAULT '{}'",
  design_json: "TEXT NOT NULL DEFAULT '{}'",
  services_json: "TEXT NOT NULL DEFAULT '[]'",
  estimated_delay: "TEXT NOT NULL DEFAULT ''",
  creator_notes: "TEXT NOT NULL DEFAULT ''",
  preview_note: "TEXT NOT NULL DEFAULT ''"
})) {
  if (!projectColumns.has(column)) db.exec(`ALTER TABLE projects ADD COLUMN ${column} ${definition}`);
}

// Catalogue administrable création de sites, portfolio démo, devis/versions/contenus/messages projet.
db.exec(`CREATE TABLE IF NOT EXISTS site_packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  price_label TEXT NOT NULL DEFAULT '',
  base_price REAL NOT NULL DEFAULT 0,
  is_quote_only INTEGER NOT NULL DEFAULT 0,
  included_pages INTEGER NOT NULL DEFAULT 1,
  delay_label TEXT NOT NULL DEFAULT '5 à 10 jours ouvrés',
  highlights_json TEXT NOT NULL DEFAULT '[]',
  description TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  ord INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS site_options (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  opt_key TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'feature',
  description TEXT NOT NULL DEFAULT '',
  price REAL NOT NULL DEFAULT 0,
  delay_days INTEGER NOT NULL DEFAULT 1,
  compatible_types TEXT NOT NULL DEFAULT '[]',
  external_note TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  ord INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS site_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  bg_hex TEXT NOT NULL DEFAULT '#09090b',
  surface_hex TEXT NOT NULL DEFAULT '#141419',
  ink_hex TEXT NOT NULL DEFAULT '#f8fafc',
  accent_hex TEXT NOT NULL DEFAULT '#e4e4e7',
  font_style TEXT NOT NULL DEFAULT 'Moderne géométrique',
  layout_style TEXT NOT NULL DEFAULT 'Structurée',
  button_style TEXT NOT NULL DEFAULT 'Arrondis subtils',
  active INTEGER NOT NULL DEFAULT 1,
  ord INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS portfolio_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  sector TEXT NOT NULL DEFAULT '',
  style_name TEXT NOT NULL DEFAULT '',
  template_slug TEXT NOT NULL DEFAULT 'minimal',
  site_type TEXT NOT NULL DEFAULT 'Site vitrine',
  summary TEXT NOT NULL DEFAULT '',
  features_json TEXT NOT NULL DEFAULT '[]',
  pages_json TEXT NOT NULL DEFAULT '[]',
  demo_headline TEXT NOT NULL DEFAULT '',
  demo_subheadline TEXT NOT NULL DEFAULT '',
  demo_cta TEXT NOT NULL DEFAULT 'Prendre contact',
  demo_blocks_json TEXT NOT NULL DEFAULT '[]',
  bg_hex TEXT NOT NULL DEFAULT '#09090b',
  accent_hex TEXT NOT NULL DEFAULT '#d4d4d8',
  is_featured INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  ord INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS project_quotes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL DEFAULT 'Proposition de devis',
  reference TEXT NOT NULL DEFAULT '',
  items_json TEXT NOT NULL DEFAULT '[]',
  total REAL NOT NULL DEFAULT 0,
  delay_label TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'envoyé',
  client_comment TEXT NOT NULL DEFAULT '',
  responded_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS project_quotes_project ON project_quotes(project_id, id);
CREATE TABLE IF NOT EXISTS project_assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'texte',
  title TEXT NOT NULL DEFAULT '',
  page_target TEXT NOT NULL DEFAULT '',
  content_text TEXT NOT NULL DEFAULT '',
  file_path TEXT NOT NULL DEFAULT '',
  original_name TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT '',
  file_size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS project_assets_project ON project_assets(project_id, id);
CREATE TABLE IF NOT EXISTS project_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  page_target TEXT NOT NULL DEFAULT '',
  request_text TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normale',
  status TEXT NOT NULL DEFAULT 'en attente',
  admin_reply TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS project_revisions_project ON project_revisions(project_id, id);
CREATE TABLE IF NOT EXISTS project_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  version_label TEXT NOT NULL DEFAULT 'v1.0',
  title TEXT NOT NULL DEFAULT 'Aperçu de présentation',
  notes TEXT NOT NULL DEFAULT '',
  preview_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS project_versions_project ON project_versions(project_id, id);
CREATE TABLE IF NOT EXISTS project_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  sender_role TEXT NOT NULL DEFAULT 'client',
  sender_name TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS project_messages_project ON project_messages(project_id, id);`);

// Ajouts de l'éditeur : migration additive pour les sections existantes.
const sectionColumns = new Set(db.prepare('PRAGMA table_info(site_sections)').all().map(c => c.name));
for (const [column, definition] of Object.entries({ image_url: "TEXT NOT NULL DEFAULT ''", image_alt: "TEXT NOT NULL DEFAULT ''", button_text: "TEXT NOT NULL DEFAULT ''", button_url: "TEXT NOT NULL DEFAULT ''", font: "TEXT NOT NULL DEFAULT 'sans'", spacing: "INTEGER NOT NULL DEFAULT 24" })) {
  if (!sectionColumns.has(column)) db.exec(`ALTER TABLE site_sections ADD COLUMN ${column} ${definition}`);
}
db.exec(`CREATE TABLE IF NOT EXISTS editor_history (
  project_id INTEGER NOT NULL, version INTEGER NOT NULL, snapshot TEXT NOT NULL,
  PRIMARY KEY(project_id, version)
);
CREATE TABLE IF NOT EXISTS editor_state (project_id INTEGER PRIMARY KEY, version INTEGER NOT NULL);`);

// Réservations publiques, en créneaux UTC explicites.
db.exec(`CREATE TABLE IF NOT EXISTS booking_settings (user_id INTEGER PRIMARY KEY, token TEXT UNIQUE NOT NULL, enabled INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS booking_services (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT NOT NULL, duration INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS booking_hours (user_id INTEGER NOT NULL, weekday INTEGER NOT NULL, start_minute INTEGER NOT NULL, end_minute INTEGER NOT NULL, PRIMARY KEY(user_id, weekday));`);
const reservationColumns = new Set(db.prepare('PRAGMA table_info(reservations)').all().map(c => c.name));
for (const [column, definition] of Object.entries({ duration: 'INTEGER NOT NULL DEFAULT 0', email: "TEXT NOT NULL DEFAULT ''", phone: "TEXT NOT NULL DEFAULT ''", service_id: 'INTEGER' })) {
  if (!reservationColumns.has(column)) db.exec(`ALTER TABLE reservations ADD COLUMN ${column} ${definition}`);
}

// Journal minimal : pas de mot de passe, jeton, donnée bancaire ou clé.
db.exec('CREATE INDEX IF NOT EXISTS reservations_user_date ON reservations(user_id, date, time)');

db.exec(`CREATE TABLE IF NOT EXISTS audit_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, action TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
); CREATE INDEX IF NOT EXISTS audit_events_user ON audit_events(user_id, id);`);

// Paiement expérimental : données strictement séparées de la comptabilité réelle.
db.exec(`CREATE TABLE IF NOT EXISTS test_payment_offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
  amount_cents INTEGER NOT NULL, description TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'offerte',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS one_test_offer_per_project ON test_payment_offers(project_id);
CREATE TABLE IF NOT EXISTS test_payment_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, offer_id INTEGER UNIQUE NOT NULL, request_key TEXT UNIQUE NOT NULL,
  stripe_id TEXT UNIQUE, checkout_url TEXT, status TEXT NOT NULL DEFAULT 'création', created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS test_payment_events (event_id TEXT PRIMARY KEY, offer_id INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));`);

// Colonnes additionnelles projets pour promotions/packs & suivi financier
for (const [column, definition] of Object.entries({
  promo_code: "TEXT NOT NULL DEFAULT ''",
  pack_slug: "TEXT NOT NULL DEFAULT ''",
  discount_amount: 'REAL NOT NULL DEFAULT 0'
})) {
  if (!projectColumns.has(column)) db.exec(`ALTER TABLE projects ADD COLUMN ${column} ${definition}`);
}

// Stratégie commerciale, étude de marché, catalogue unifié, rentabilité, promotions, abonnements & analytique interne
db.exec(`CREATE TABLE IF NOT EXISTS commercial_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  target_audience TEXT NOT NULL DEFAULT '',
  pricing_model TEXT NOT NULL DEFAULT 'forfait',
  tax_mode TEXT NOT NULL DEFAULT 'franchise',
  vat_rate REAL NOT NULL DEFAULT 0,
  validation_status TEXT NOT NULL DEFAULT 'À VALIDER',
  is_public INTEGER NOT NULL DEFAULT 0,
  differentiation_note TEXT NOT NULL DEFAULT '',
  acquisition_note TEXT NOT NULL DEFAULT '',
  last_verified_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS catalog_offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  category_slug TEXT NOT NULL,
  name TEXT NOT NULL,
  tier TEXT NOT NULL DEFAULT 'professionnelle',
  description TEXT NOT NULL DEFAULT '',
  pricing_type TEXT NOT NULL DEFAULT 'fixe',
  price_ht REAL NOT NULL DEFAULT 0,
  vat_rate REAL NOT NULL DEFAULT 0,
  recurring_monthly_ht REAL NOT NULL DEFAULT 0,
  recurring_annual_ht REAL NOT NULL DEFAULT 0,
  external_costs_note TEXT NOT NULL DEFAULT '',
  estimated_hours REAL NOT NULL DEFAULT 0,
  hourly_cost REAL NOT NULL DEFAULT 35,
  direct_cost REAL NOT NULL DEFAULT 0,
  other_fixed_cost REAL NOT NULL DEFAULT 0,
  payment_fee_pct REAL NOT NULL DEFAULT 1.5,
  payment_fee_fixed REAL NOT NULL DEFAULT 0.25,
  usage_quota_label TEXT NOT NULL DEFAULT '',
  conditions TEXT NOT NULL DEFAULT '',
  cancellation_terms TEXT NOT NULL DEFAULT '',
  is_recommended INTEGER NOT NULL DEFAULT 0,
  validation_status TEXT NOT NULL DEFAULT 'À VALIDER',
  deficit_override INTEGER NOT NULL DEFAULT 0,
  last_verified_at TEXT NOT NULL DEFAULT (datetime('now')),
  active INTEGER NOT NULL DEFAULT 1,
  ord INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS market_benchmarks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_slug TEXT NOT NULL,
  competitor_name TEXT NOT NULL,
  competitor_type TEXT NOT NULL DEFAULT 'direct_saas',
  official_url TEXT NOT NULL DEFAULT '',
  service_name TEXT NOT NULL DEFAULT '',
  price_display TEXT NOT NULL DEFAULT 'Sur devis',
  tax_basis TEXT NOT NULL DEFAULT 'HT',
  setup_fees TEXT NOT NULL DEFAULT 'Aucun indiqué',
  monthly_price TEXT NOT NULL DEFAULT '—',
  annual_price TEXT NOT NULL DEFAULT '—',
  extra_fees TEXT NOT NULL DEFAULT '',
  included_features TEXT NOT NULL DEFAULT '',
  limitations TEXT NOT NULL DEFAULT '',
  cancellation_terms TEXT NOT NULL DEFAULT '',
  delivery_delay TEXT NOT NULL DEFAULT '',
  guarantees TEXT NOT NULL DEFAULT '',
  support_level TEXT NOT NULL DEFAULT '',
  strengths TEXT NOT NULL DEFAULT '',
  weaknesses TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  checked_date TEXT NOT NULL DEFAULT '2026-12-01',
  reliability TEXT NOT NULL DEFAULT 'haute',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS price_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,
  entity_key TEXT NOT NULL,
  entity_label TEXT NOT NULL DEFAULT '',
  old_price REAL NOT NULL DEFAULT 0,
  new_price REAL NOT NULL DEFAULT 0,
  admin_user_id INTEGER,
  admin_email TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  changed_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS price_history_key ON price_history(entity_type, entity_key, id);
CREATE TABLE IF NOT EXISTS service_packs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  included_items_json TEXT NOT NULL DEFAULT '[]',
  pack_price_ht REAL NOT NULL DEFAULT 0,
  estimated_cost REAL NOT NULL DEFAULT 0,
  limits_note TEXT NOT NULL DEFAULT '',
  validation_status TEXT NOT NULL DEFAULT 'À VALIDER',
  active INTEGER NOT NULL DEFAULT 1,
  ord INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS promotions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  label TEXT NOT NULL,
  discount_type TEXT NOT NULL DEFAULT 'percent',
  discount_value REAL NOT NULL DEFAULT 0,
  target_scope TEXT NOT NULL DEFAULT 'all',
  previous_lowest_price_30d REAL NOT NULL DEFAULT 0,
  min_order_amount REAL NOT NULL DEFAULT 0,
  valid_from TEXT NOT NULL DEFAULT '2026-12-01',
  valid_until TEXT NOT NULL DEFAULT '2027-03-31',
  max_uses INTEGER NOT NULL DEFAULT 100,
  uses_count INTEGER NOT NULL DEFAULT 0,
  stackable INTEGER NOT NULL DEFAULT 0,
  eligibility_note TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS client_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  offer_code TEXT NOT NULL,
  plan_name TEXT NOT NULL,
  billing_cycle TEXT NOT NULL DEFAULT 'mensuel',
  price_ht REAL NOT NULL DEFAULT 0,
  vat_rate REAL NOT NULL DEFAULT 0,
  price_ttc REAL NOT NULL DEFAULT 0,
  quota_limit INTEGER NOT NULL DEFAULT 0,
  quota_used INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'demande en attente',
  next_billing_date TEXT NOT NULL DEFAULT '',
  payment_status TEXT NOT NULL DEFAULT 'paiement hors ligne — non connecté',
  cancel_reason TEXT NOT NULL DEFAULT '',
  cancelled_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS client_subscriptions_user ON client_subscriptions(user_id, id);
CREATE TABLE IF NOT EXISTS project_expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  label TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'temps',
  amount REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS project_expenses_project ON project_expenses(project_id, id);
CREATE TABLE IF NOT EXISTS project_satisfaction (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  rating INTEGER NOT NULL,
  comment TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'satisfaction',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS project_satisfaction_project ON project_satisfaction(project_id, id);
CREATE TABLE IF NOT EXISTS analytics_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_type TEXT NOT NULL,
  page_path TEXT NOT NULL DEFAULT '',
  step INTEGER NOT NULL DEFAULT 0,
  meta_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS analytics_events_type ON analytics_events(event_type, created_at);
CREATE TABLE IF NOT EXISTS legal_checks (
  check_key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  source_label TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  requirement TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'À VÉRIFIER',
  notes TEXT NOT NULL DEFAULT '',
  checked_at TEXT NOT NULL DEFAULT ''
);`);
db.exec('COMMIT');
} catch (err) {
  try { db.exec('ROLLBACK'); } catch (_) {}
  throw err;
}

// Tarifs par défaut (administrables depuis /admin/tarifs)
const DEFAULT_PRICING = {
  site_essentiel: '499', site_pro: '899', site_premium: '1499', site_ecommerce: '1499',
  page_supplementaire: '59', redaction_page: '39', refonte: '149',
  service_domaine_accompagnement: '29', service_hebergement_installation: '49',
  service_logo_simple: '149', service_seo_base: '149', service_stats: '49',
  plan_starter: '9.90', plan_pro: '19.90', plan_business: '39.90',
  credits_100: '4.90', credits_300: '11.90', credits_1000: '29.90',
  maint_essentielle: '19', maint_pro: '39', maint_premium: '79',
  commission_marketplace: '15', commission_mise_en_relation: '10',
  referral_reward: '50', option_boutique: '300', option_paiement: '150', option_reservation: '120', option_espace_client: '180', option_multilingue: '120', option_chat: '90'
};
for (const [k, v] of Object.entries(DEFAULT_PRICING)) {
  db.prepare('INSERT OR IGNORE INTO pricing (key, value) VALUES (?, ?)').run(k, v);
}
function getPricing() {
  const rows = db.prepare('SELECT key, value FROM pricing').all();
  const p = {};
  for (const r of rows) p[r.key] = r.value;
  return p;
}
function setPricing(key, value) {
  db.prepare('INSERT INTO pricing (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}
function getSetting(key, def = '') {
  const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return r ? r.value : def;
}
function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}

// Compte administrateur initial via variables d'environnement (jamais en clair dans le code)
if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  const crypto = require('crypto');
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(process.env.ADMIN_PASSWORD, salt, 64).toString('hex');
  const adminEmail = process.env.ADMIN_EMAIL.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(adminEmail);
  if (!existing) {
    db.prepare("INSERT INTO users (email, password_hash, name, role, plan) VALUES (?, ?, 'Administrateur', 'admin', 'business')")
      .run(adminEmail, salt + ':' + hash);
    console.log('Compte administrateur créé : ' + process.env.ADMIN_EMAIL);
  }
}

module.exports = { db, runWithBusyRetry, getPricing, setPricing, getSetting, setSetting };
