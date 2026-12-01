// Créneaux UTC explicites, sans service externe. Les demandes non refusées bloquent le créneau.
const { db } = require('./db');
const STEP = 15;
function minutes(s) {
  if (typeof s !== 'string' || !/^\d{2}:\d{2}$/.test(s)) return null;
  const [h,m]=s.split(':').map(Number); return h < 24 && m < 60 ? h*60+m : null;
}
function time(n) { return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0'); }
function validDate(value, now = new Date()) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value+'T00:00:00.000Z');
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0,10) !== value) return false;
  const today = new Date(now.toISOString().slice(0,10)+'T00:00:00.000Z');
  return d >= today && d.getTime() <= today.getTime() + 90*86400000;
}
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
function reserve(userId, token, service, date, start, name, email) {
  db.exec('BEGIN IMMEDIATE');
  try {
    // Relecture dans la transaction : la réservation peut avoir été désactivée entre affichage et envoi.
    const setting = db.prepare('SELECT enabled FROM booking_settings WHERE user_id = ? AND token = ?').get(userId,token);
    if (!setting || setting.enabled !== 1) { db.exec('ROLLBACK'); return false; }
    const fresh = db.prepare('SELECT * FROM booking_services WHERE id = ? AND user_id = ?').get(service.id,userId);
    if (!available(userId,fresh,date,start)) { db.exec('ROLLBACK'); return false; }
    db.prepare("INSERT INTO reservations (user_id,service,client_name,date,time,status,duration,email,service_id) VALUES (?,?,?,?,?,'en attente',?,?,?)").run(userId,fresh.name,name,date,time(start),fresh.duration,email,fresh.id);
    db.exec('COMMIT'); return true;
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
module.exports = { STEP, minutes, time, validDate, overlapping, available, slots, reserve };
