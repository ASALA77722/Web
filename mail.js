// SMTP est désactivé par défaut. Aucun message n'est envoyé tant que l'opérateur ne l'a pas configuré.
const nodemailer = require('nodemailer');
function config(env = process.env) {
  if (env.EMAIL_ENABLED !== 'true') return null;
  const port = Number(env.SMTP_PORT || 587);
  let base;
  try {
    base = new URL(env.BASE_URL);
    if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.pathname !== '/' || base.search || base.hash || (env.NODE_ENV === 'production' && base.protocol !== 'https:')) return null;
  } catch { return null; }
  if (!env.SMTP_HOST || /[\s\r\n]/.test(env.SMTP_HOST) || !Number.isInteger(port) || port < 1 || port > 65535 || !env.SMTP_FROM || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(env.SMTP_FROM)) return null;
  if (!!env.SMTP_USER !== !!env.SMTP_PASS) return null;
  const secure = env.SMTP_SECURE === 'true';
  // Mode non chiffré réservé au serveur SMTP factice local des tests, jamais à la production.
  const localTest = env.NODE_ENV === 'test' && env.SMTP_TEST_INSECURE_LOCAL === 'true' && ['127.0.0.1','localhost','::1'].includes(env.SMTP_HOST);
  return { host:env.SMTP_HOST, port, from:env.SMTP_FROM, base:base.origin, secure, localTest, user:env.SMTP_USER, pass:env.SMTP_PASS };
}
function isConfigured() { return !!config(); }
async function sendReset(email, token) {
  const c = config();
  if (!c) throw new Error('Messagerie non configurée');
  const transport = nodemailer.createTransport({
    host:c.host, port:c.port, secure:c.secure, requireTLS:!c.secure && !c.localTest,
    ignoreTLS:c.localTest, connectionTimeout:8000, greetingTimeout:8000, socketTimeout:10000,
    ...(c.user ? {auth:{user:c.user,pass:c.pass}} : {})
  });
  // Fragment : le navigateur ne transmet pas le jeton dans l'URL au serveur ou au proxy.
  const link = `${c.base}/reinitialiser#${token}`;
  try {
    await transport.sendMail({from:c.from, to:email, subject:'Réinitialisation de votre mot de passe', text:`Une demande de réinitialisation de mot de passe a été faite pour votre compte.\n\nOuvrez ce lien dans votre navigateur :\n${link}\n\nCe lien est valable 30 minutes et utilisable une seule fois. Si vous n'avez pas fait cette demande, ignorez ce message.`});
  } finally { transport.close(); }
}
module.exports = {isConfigured, sendReset};
