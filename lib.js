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
  const u = db.prepare('SELECT credits FROM users WHERE id = ?').get(userId);
  if (!u || u.credits < amount) return false;
  addCredits(userId, -amount, reason);
  return true;
}
// Calcul du prix d'un projet configuré à partir des tarifs administrables
function calcProjectPrice(cfg, pricing) {
  const baseMap = { 'Site vitrine': 'site_essentiel', 'Site professionnel': 'site_pro', 'Site e-commerce': 'site_ecommerce', 'Portfolio': 'site_pro', 'Site de réservation': 'site_pro', 'Landing page': 'site_essentiel', 'Site sur mesure': 'site_premium' };
  let total = Number(pricing[baseMap[cfg.site_type] || 'site_pro'] ?? 690);
  const pages = JSON.parse(cfg.pages || '[]');
  const basePages = ['Landing page', 'Site vitrine'].includes(cfg.site_type) ? 1 : cfg.site_type === 'Site sur mesure' ? 10 : 5;
  if (pages.length > basePages) total += (pages.length - basePages) * Number(pricing.page_supplementaire ?? 59);
  const feats = JSON.parse(cfg.features || '[]');
  if (feats.includes('Boutique')) total += Number(pricing.option_boutique ?? 300);
  if (feats.includes('Paiement en ligne')) total += Number(pricing.option_paiement ?? 150);
  if (feats.includes('Réservation')) total += Number(pricing.option_reservation ?? 120);
  if (feats.includes('Espace client')) total += Number(pricing.option_espace_client ?? 180);
  if (feats.includes('Multilingue')) total += Number(pricing.option_multilingue ?? 120);
  if (feats.includes('Chat')) total += Number(pricing.option_chat ?? 90);
  return Math.round(total * 100) / 100;
}
const SECTORS = ['Restaurant', 'Artisan', 'Coiffeur', 'Garage', 'Entreprise de services', 'Boutique', 'Immobilier', 'Santé et bien-être', 'Association', 'Consultant', 'Photographe', 'Autre'];
const OBJECTIVES = ['Présenter mon entreprise', 'Obtenir des demandes de devis', 'Vendre des produits', 'Prendre des réservations', 'Présenter mes réalisations', 'Développer ma visibilité', 'Créer une plateforme particulière'];
const SITE_TYPES = ['Site vitrine', 'Site professionnel', 'Site e-commerce', 'Portfolio', 'Site de réservation', 'Landing page', 'Site sur mesure'];
const PAGE_CHOICES = ['Accueil', 'À propos', 'Services', 'Produits', 'Tarifs', 'Galerie', 'Réalisations', 'Avis', 'Contact', 'FAQ', 'Blog', 'Réservation', 'Mentions légales'];
const FEATURE_CHOICES = ['Formulaire de contact', 'Réservation', 'Galerie', 'Blog', 'Boutique', 'Paiement en ligne', 'Espace client', 'Newsletter', 'Carte géographique', 'Avis clients', 'Multilingue', 'Chat', 'Demande de devis'];
const TEMPLATES = [
  { id: 'moderne', name: 'Moderne', desc: 'Design épuré, grandes typographies, idéal pour entreprises de services et consultants.' },
  { id: 'classique', name: 'Classique', desc: 'Mise en page traditionnelle et rassurante, adaptée aux artisans et commerces locaux.' },
  { id: 'minimal', name: 'Minimal', desc: 'Très épuré, beaucoup d’espace blanc, parfait pour portfolios et photographes.' },
  { id: 'commercial', name: 'Commercial', desc: 'Orienté conversion : appels à l’action visibles, cartes produits et avis clients.' },
  { id: 'elegant', name: 'Élégant', desc: 'Esthétique soignée et haut de gamme, pour restaurants, salons et marques premium.' },
  { id: 'pratique', name: 'Pratique', desc: 'Fonctionnel et rapide à prendre en main, pour associations et petites structures.' }
];
module.exports = { esc, money, hashPassword, verifyPassword, createSession, destroySession, getUserFromCookie, parseCookies, addCredits, spendCredits, calcProjectPrice, SECTORS, OBJECTIVES, SITE_TYPES, PAGE_CHOICES, FEATURE_CHOICES, TEMPLATES };
