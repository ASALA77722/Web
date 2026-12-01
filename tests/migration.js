const { DatabaseSync } = require('node:sqlite');
const { mkdtempSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');
const dir = mkdtempSync(join(tmpdir(),'platform-migration-'));
try {
  process.env.DB_PATH = join(dir,'old.db');
  const old = new DatabaseSync(process.env.DB_PATH);
  old.exec(`CREATE TABLE quotes (id INTEGER PRIMARY KEY, user_id INTEGER, title TEXT);
  CREATE TABLE projects (id INTEGER PRIMARY KEY, user_id INTEGER, name TEXT, status TEXT, price REAL);
  INSERT INTO projects VALUES (17, 42, 'Ancien projet', 'devis demandé', 123);
  CREATE TABLE invoices (id INTEGER PRIMARY KEY, user_id INTEGER, title TEXT);
  CREATE TABLE site_sections (id INTEGER PRIMARY KEY, project_id INTEGER, type TEXT, title TEXT, text TEXT, color TEXT, ord INTEGER);
  INSERT INTO quotes VALUES (1, 42, 'Ancien devis');
  INSERT INTO site_sections VALUES (1, 3, 'texte', 'Ancienne section', 'Texte', '#123456', 1);`);
  old.close();
  const { db } = require('../db');
  assert.equal(db.prepare('SELECT title FROM quotes WHERE id = 1').get().title, 'Ancien devis');
  assert.ok(db.prepare('PRAGMA table_info(quotes)').all().some(c=>c.name==='client_name'));
  const oldProject=db.prepare('SELECT * FROM projects WHERE id = 17').get();
  assert.equal(oldProject.name,'Ancien projet');assert.equal(oldProject.price,123);assert.equal(oldProject.price_snapshot,'');
  const section=db.prepare('SELECT * FROM site_sections WHERE id = 1').get();
  assert.equal(section.title,'Ancienne section');assert.equal(section.font,'sans');assert.equal(section.spacing,24);
  assert.ok(db.prepare('PRAGMA table_info(reservations)').all().some(c=>c.name==='duration'));
  const editor=require('../editor'); editor.mutate(3,()=>{db.prepare('UPDATE site_sections SET title = ? WHERE id = 1').run('Modifiée');return true});
  assert.ok(editor.history(3,-1));assert.equal(db.prepare('SELECT title FROM site_sections WHERE id = 1').get().title,'Ancienne section');
  db.close(); console.log('OK : migration additive et historique sur une ancienne base.');
} finally {rmSync(dir,{recursive:true,force:true});}
