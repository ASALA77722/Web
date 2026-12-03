// Créneaux UTC explicites, sans service externe. Les demandes non refusées bloquent le créneau.
const { db } = require('./db');
const STEP = 15;
const STATUSES = ['en attente', 'confirmée', 'refusée', 'annulée'];
const TRANSITIONS = {
  'en attente': ['en attente', 'confirmée', 'refusée', 'annulée'],
  'confirmée': ['confirmée', 'annulée'],
  'refusée': ['refusée'],
  'annulée': ['annulée']
};
function minutes(s) {
  if (typeof s !== 'string' || !/^\d{2}:\d{2}$/.test(s)) return null;
  const [h,m]=s.split(':').map(Number); return h < 24 && m < 60 ? h*60+m : null;
}
function time(n) { return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0'); }
function isRealDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value+'T00:00:00.000Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0,10) === value;
}
function validDate(value, now = new Date()) {
  if (!isRealDate(value)) return false;
  const d = new Date(value+'T00:00:00.000Z');
  const today = new Date(now.toISOString().slice(0,10)+'T00:00:00.000Z');
  return d >= today && d.getTime() <= today.getTime() + 90*86400000;
}
function validPrivateDate(value, now = new Date()) {
  if (!isRealDate(value)) return false;
  const d = new Date(value+'T00:00:00.000Z');
  const today = new Date(now.toISOString().slice(0,10)+'T00:00:00.000Z');
  return d >= today && d.getTime() <= today.getTime() + 365*86400000;
}
function canTransition(from, to) { return (TRANSITIONS[from] || []).includes(to); }
function overlapping(userId, date, start, duration, exceptId = 0) {
  const rows = db.prepare("SELECT id,time,duration FROM reservations WHERE user_id = ? AND date = ? AND status NOT IN ('refusée','annulée') AND id != ?").all(userId,date,exceptId);
  // Anciennes réservations sans durée : bloquent 15 minutes pour éviter les doublons.
  return rows.some(r => { const m = minutes(r.time); const d = Number(r.duration) > 0 ? Number(r.duration) : STEP; return m !== null && start < m+d && m < start+duration; });
}
function available(userId, service, date, start, now = new Date(), exceptId = 0) {
  if (!validDate(date, now) || !Number.isInteger(start) || start % STEP !== 0 || !service || service.user_id !== userId || !service.active) return false;
  const day = new Date(date+'T00:00:00.000Z').getUTCDay();
  const hours = db.prepare('SELECT * FROM booking_hours WHERE user_id = ? AND weekday = ?').get(userId,day);
  return !!hours && start >= hours.start_minute && start + service.duration <= hours.end_minute && new Date(`${date}T${time(start)}:00.000Z`) > now && !overlapping(userId,date,start,service.duration,exceptId);
}
function slots(userId, service, date, now = new Date()) {
  if (!validDate(date,now)) return [];
  const day = new Date(date+'T00:00:00.000Z').getUTCDay();
  const hours = db.prepare('SELECT * FROM booking_hours WHERE user_id = ? AND weekday = ?').get(userId,day);
  if (!hours) return [];
  const list=[]; for(let start=hours.start_minute; start+service.duration<=hours.end_minute; start+=STEP) if(available(userId,service,date,start,now)) list.push(time(start));
  return list;
}
function reserve(userId, token, service, date, start, name, email, phone = '', message = '') {
  db.exec('BEGIN IMMEDIATE');
  try {
    // Relecture dans la transaction : la réservation peut avoir été désactivée entre affichage et envoi.
    const setting = db.prepare('SELECT enabled FROM booking_settings WHERE user_id = ? AND token = ?').get(userId,token);
    if (!setting || setting.enabled !== 1) { db.exec('ROLLBACK'); return false; }
    const fresh = db.prepare('SELECT * FROM booking_services WHERE id = ? AND user_id = ?').get(service.id,userId);
    if (!available(userId,fresh,date,start)) { db.exec('ROLLBACK'); return false; }
    db.prepare("INSERT INTO reservations (user_id,service,client_name,date,time,status,duration,email,phone,notes,service_id) VALUES (?,?,?,?,?,'en attente',?,?,?,?,?)").run(userId,fresh.name,name,date,time(start),fresh.duration,email,phone,message,fresh.id);
    db.exec('COMMIT'); return true;
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
// Création privée structurée : service configuré, date future (jusqu’à 365 jours), contrôle de chevauchement transactionnel.
function createPrivate(userId, service, date, start, name, email, phone, message) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const fresh = db.prepare('SELECT * FROM booking_services WHERE id = ? AND user_id = ?').get(service.id,userId);
    if (!fresh || !validPrivateDate(date) || !Number.isInteger(start) || start % STEP !== 0 || start < 0 || start >= 1440) { db.exec('ROLLBACK'); return { ok:false, reason:'invalid' }; }
    if (overlapping(userId,date,start,fresh.duration)) { db.exec('ROLLBACK'); return { ok:false, reason:'overlap' }; }
    const info = db.prepare("INSERT INTO reservations (user_id,service,client_name,date,time,status,duration,email,phone,notes,service_id) VALUES (?,?,?,?,?,'en attente',?,?,?,?,?)").run(userId,fresh.name,name,date,time(start),fresh.duration,email,phone,message,fresh.id);
    db.exec('COMMIT'); return { ok:true, id:info.lastInsertRowid };
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
// Modification privée : toute date réelle est acceptée pour corriger l’historique ; chevauchement vérifié hors soi-même.
function updateReservation(userId, id, service, date, start, name, email, phone, message) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const current = db.prepare('SELECT * FROM reservations WHERE id = ? AND user_id = ?').get(id,userId);
    if (!current) { db.exec('ROLLBACK'); return { ok:false, reason:'notfound' }; }
    const fresh = db.prepare('SELECT * FROM booking_services WHERE id = ? AND user_id = ?').get(service.id,userId);
    if (!fresh || !isRealDate(date) || !Number.isInteger(start) || start % STEP !== 0 || start < 0 || start >= 1440) { db.exec('ROLLBACK'); return { ok:false, reason:'invalid' }; }
    if (!['refusée','annulée'].includes(current.status) && overlapping(userId,date,start,fresh.duration,id)) { db.exec('ROLLBACK'); return { ok:false, reason:'overlap' }; }
    db.prepare('UPDATE reservations SET service=?,client_name=?,date=?,time=?,duration=?,email=?,phone=?,notes=?,service_id=? WHERE id=? AND user_id=?').run(fresh.name,name,date,time(start),fresh.duration,email,phone,message,fresh.id,id,userId);
    db.exec('COMMIT'); return { ok:true };
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
// Changement de statut avec transitions autorisées ; la confirmation revérifie le chevauchement.
function setStatus(userId, id, status) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const current = db.prepare('SELECT * FROM reservations WHERE id = ? AND user_id = ?').get(id,userId);
    if (!current) { db.exec('ROLLBACK'); return { ok:false, reason:'notfound' }; }
    if (!STATUSES.includes(status) || !canTransition(current.status,status)) { db.exec('ROLLBACK'); return { ok:false, reason:'transition' }; }
    if (status === 'confirmée' && current.date && minutes(current.time) !== null && overlapping(userId,current.date,minutes(current.time),current.duration || STEP,id)) { db.exec('ROLLBACK'); return { ok:false, reason:'overlap' }; }
    db.prepare('UPDATE reservations SET status = ? WHERE id = ? AND user_id = ?').run(status,id,userId);
    db.exec('COMMIT'); return { ok:true };
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
module.exports = { STEP, STATUSES, TRANSITIONS, minutes, time, isRealDate, validDate, validPrivateDate, canTransition, overlapping, available, slots, reserve, createPrivate, updateReservation, setStatus };
