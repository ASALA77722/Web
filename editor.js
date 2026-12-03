// Éditeur de sections : validation, rendu HTML et historique transactionnel.
const { db } = require('./db');
const { esc } = require('./lib');
const FONTS = { sans: 'system-ui, sans-serif', serif: 'Georgia, serif', mono: 'monospace' };
const LIMIT = 30;
function sections(id) {
  return db.prepare('SELECT * FROM site_sections WHERE project_id = ? ORDER BY ord, id').all(id);
}
function color(value) { return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '#2563eb'; }
function safeUrl(value, image = false) {
  if (!value) return '';
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u001f\u007f\\]/.test(value)) return null;
  if (!image && (/^#[a-zA-Z0-9_-]+$/.test(value) || /^\/(?!\/)/.test(value))) return value;
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : null; } catch { return null; }
}
function validate(body) {
  const {title = '', text = '', color: c = '#2563eb', image_url = '', image_alt = '', button_text = '', button_url = '', font = 'sans', spacing = '24'} = body;
  if ([title, text, c, image_url, image_alt, button_text, button_url, font, spacing].some(v => typeof v !== 'string')) return null;
  if (!title.trim() || title.length > 200 || text.length > 3000 || image_alt.length > 200 || button_text.length > 100 || !/^#[0-9a-f]{6}$/i.test(c) || !Object.hasOwn(FONTS, font) || !/^\d+$/.test(spacing) || Number(spacing) > 100) return null;
  const image = safeUrl(image_url, true), link = safeUrl(button_url);
  if (image === null || link === null || (!!button_text.trim() !== !!link)) return null;
  return {title: title.trim(), text, color: c, image_url: image, image_alt: image_alt.trim(), button_text: button_text.trim(), button_url: link, font, spacing: Number(spacing)};
}
function renderSection(s) {
  // Les anciennes données sont elles aussi assainies lors du rendu.
  const img = safeUrl(s.image_url, true), link = safeUrl(s.button_url), font = FONTS[s.font] || FONTS.sans;
  const spacing = Number.isInteger(s.spacing) && s.spacing >= 0 && s.spacing <= 100 ? s.spacing : 24;
  return `<section class="site-section" style="font-family:${font};padding:${spacing}px;border-left:4px solid ${color(s.color)}"><h2 style="color:${color(s.color)}">${esc(s.title)}</h2><p>${esc(s.text).replace(/\n/g, '<br>')}</p>${img ? `<img src="${esc(img)}" alt="${esc(s.image_alt)}" loading="lazy">` : ''}${link && s.button_text ? `<p><a class="site-button" href="${esc(link)}">${esc(s.button_text)}</a></p>` : ''}</section>`;
}
function snapshot(id) { return JSON.stringify(sections(id)); }
function transaction(fn) { db.exec('BEGIN IMMEDIATE'); try { const r=fn(); db.exec('COMMIT'); return r; } catch(e) { db.exec('ROLLBACK'); throw e; } }
function mutate(id, action) {
  return transaction(() => {
    let state = db.prepare('SELECT version FROM editor_state WHERE project_id = ?').get(id);
    if (!state) {
      db.prepare('INSERT INTO editor_history (project_id,version,snapshot) VALUES (?,0,?)').run(id,snapshot(id));
      db.prepare('INSERT INTO editor_state (project_id,version) VALUES (?,0)').run(id);
      state = {version: 0};
    }
    const changed = action();
    if (!changed) return false;
    db.prepare('DELETE FROM editor_history WHERE project_id = ? AND version > ?').run(id, state.version);
    const next = state.version + 1;
    db.prepare('INSERT INTO editor_history (project_id,version,snapshot) VALUES (?,?,?)').run(id,next,snapshot(id));
    db.prepare('UPDATE editor_state SET version = ? WHERE project_id = ?').run(next,id);
    db.prepare('DELETE FROM editor_history WHERE project_id = ? AND version < ?').run(id,next-LIMIT);
    return true;
  });
}
function history(id, direction) {
  return transaction(() => {
    const state = db.prepare('SELECT version FROM editor_state WHERE project_id = ?').get(id);
    if (!state) return false;
    const next = state.version + direction;
    const revision = db.prepare('SELECT snapshot FROM editor_history WHERE project_id = ? AND version = ?').get(id,next);
    if (!revision) return false;
    const rows = JSON.parse(revision.snapshot);
    db.prepare('DELETE FROM site_sections WHERE project_id = ?').run(id);
    const insert = db.prepare('INSERT INTO site_sections (id, project_id, type, title, text, color, ord, image_url, image_alt, button_text, button_url, font, spacing) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const r of rows) insert.run(r.id,id,r.type,r.title,r.text,r.color,r.ord,r.image_url,r.image_alt,r.button_text,r.button_url,r.font,r.spacing);
    db.prepare('UPDATE editor_state SET version = ? WHERE project_id = ?').run(next,id);
    return true;
  });
}
function standalone(project, secs) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(project.name)}</title><style>body{font:16px/1.6 system-ui,sans-serif;color:#172033;margin:0}main{max-width:1000px;margin:auto;padding:24px}.site-section{margin:20px 0;background:#f8fafc;border-radius:8px}.site-section img{max-width:100%;height:auto}.site-button{display:inline-block;padding:10px 16px;background:#2458db;color:white;border-radius:8px;text-decoration:none}</style></head><body><main>${secs.map(renderSection).join('')}</main></body></html>`;
}
module.exports = {sections, validate, renderSection, mutate, history, standalone};
