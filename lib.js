// Utilitaires partagés : sécurité, sessions, calculs
const crypto = require('crypto');
const { db } = require('./db');

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function money(n) {
  return Number(n || 0).toFixed(2).replace('.', ',') + ' €';
}
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex');
}
function verifyPassword(pw, stored) {
  try {
    const [salt, hash] = stored.split(':');
    const h = crypto.scryptSync(pw, salt, 64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(h));
  } catch { return false; }
}
function signSession(id) {
  const secret = process.env.SESSION_SECRET || 'dev-only-change-me';
  return id + '.' + crypto.createHmac('sha256', secret).update(id).digest('hex').slice(0, 32);
}
function verifySessionCookie(v) {
  if (!v || !v.includes('.')) return null;
  const [id, sig] = v.split('.');
  const secret = process.env.SESSION_SECRET || 'dev-only-change-me';
  const expect = crypto.createHmac('sha256', secret).update(id).digest('hex').slice(0, 32);
  return sig === expect ? id : null;
}
function createSession(userId) {
  const id = crypto.randomBytes(24).toString('hex');
  const exp = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (id, user_id, expires) VALUES (?, ?, ?)').run(id, userId, exp);
  return signSession(id);
}
function destroySession(cookieVal) {
  const id = verifySessionCookie(cookieVal);
  if (id) db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
}
function getUserFromCookie(cookieVal) {
  const id = verifySessionCookie(cookieVal);
  if (!id) return null;
  const s = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
  if (!s || new Date(s.expires) < new Date()) return null;
  return db.prepare('SELECT * FROM users WHERE id = ?').get(s.user_id) || null;
}
function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(c => {
    const [k, ...v] = c.trim().split('=');
    if (k) { try { out[k] = decodeURIComponent(v.join('=')); } catch { /* cookie mal formé ignoré */ } }
  });
  return out;
}
function addCredits(userId, amount, reason) {
  db.prepare('UPDATE users SET credits = credits + ? WHERE id = ?').run(amount, userId);
  db.prepare('INSERT INTO credit_tx (user_id, amount, reason) VALUES (?, ?, ?)').run(userId, amount, reason);
}
function spendCredits(userId, amount, reason) {
  if (!Number.isSafeInteger(amount) || amount <= 0) return false;
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = db.prepare('UPDATE users SET credits = credits - ? WHERE id = ? AND credits >= ?').run(amount, userId, amount);
    if (!result.changes) { db.exec('ROLLBACK'); return false; }
    db.prepare('INSERT INTO credit_tx (user_id, amount, reason) VALUES (?, ?, ?)').run(userId, -amount, reason);
    db.exec('COMMIT'); return true;
  } catch (err) { db.exec('ROLLBACK'); throw err; }
}
// Le détail et le total utilisent une seule source de calcul.
function calcProjectPrice(cfg, pricing) {
  return require('./project-passport').estimate(cfg, pricing).total;
}
const SECTORS = ['Restaurant', 'Artisan', 'Coiffeur', 'Garage', 'Entreprise de services', 'Boutique', 'Immobilier', 'Santé et bien-être', 'Association', 'Consultant', 'Photographe', 'Autre'];
const OBJECTIVES = ['Présenter mon entreprise', 'Obtenir des demandes de devis', 'Vendre des produits', 'Prendre des réservations', 'Présenter mes réalisations', 'Développer ma visibilité', 'Créer une plateforme particulière'];
const SITE_TYPES = [
  'Site vitrine',
  'Site professionnel',
  'Site e-commerce',
  'Portfolio',
  'Site de réservation',
  'Landing page',
  'Blog / média',
  'Refonte d’un site existant',
  'Site sur mesure',
  'Autre besoin spécifique'
];
const PAGE_CHOICES = ['Accueil', 'À propos', 'Services', 'Produits', 'Tarifs', 'Galerie', 'Réalisations', 'Avis', 'Contact', 'FAQ', 'Blog', 'Réservation', 'Mentions légales'];
const FEATURE_CHOICES = ['Formulaire de contact', 'Demande de devis', 'Galerie', 'Carte géographique', 'Avis clients', 'Newsletter', 'Blog', 'Réservation', 'Boutique', 'Paiement en ligne', 'Espace client', 'Multilingue', 'Chat'];
const TEMPLATES = [
  { id: 'minimal', name: 'Minimaliste', desc: 'Grands espaces ouverts, contrastes nets et hiérarchie précise pour aller droit à l’essentiel.' },
  { id: 'luxe', name: 'Luxe / Haut de gamme', desc: 'Noir profond, détails fins et prestance éditoriale avec touches titane champagne.' },
  { id: 'moderne', name: 'Moderne / Tech', desc: 'Design géométrique, grilles précises et fluidité contemporaine.' },
  { id: 'elegant', name: 'Épuré / Élégant', desc: 'Sobriété raffinée et équilibre visuel soigné pour marques exigeantes.' },
  { id: 'commercial', name: 'Dynamique / Commercial', desc: 'Orienté conversion : offres claires, preuves de confiance et appels à l’action nets.' },
  { id: 'artisanal', name: 'Chaleureux / Artisanal', desc: 'Authenticité, matière et proximité locale pour savoir-faire concrets.' },
  { id: 'classique', name: 'Classique / Professionnel', desc: 'Sobre, structuré et immédiatement crédible pour entreprises et cabinets.' }
];
module.exports = { esc, money, hashPassword, verifyPassword, createSession, destroySession, getUserFromCookie, parseCookies, addCredits, spendCredits, calcProjectPrice, SECTORS, OBJECTIVES, SITE_TYPES, PAGE_CHOICES, FEATURE_CHOICES, TEMPLATES };
