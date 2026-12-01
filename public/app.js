// Thème clair/sombre + menu mobile + aperçu éditeur
document.getElementById('themeBtn')?.addEventListener('click', () => {
  const d = document.documentElement.classList.toggle('dark');
  try { localStorage.setItem('theme', d ? 'dark' : 'light'); } catch (e) {}
});
document.getElementById('burger')?.addEventListener('click', () => {
  const open = document.getElementById('mainNav')?.classList.toggle('open');
  document.getElementById('burger').setAttribute('aria-expanded', String(!!open));
});
document.getElementById('prevMobile')?.addEventListener('click', () => {
  document.getElementById('preview')?.classList.add('mobile');
});
document.getElementById('prevDesktop')?.addEventListener('click', () => {
  document.getElementById('preview')?.classList.remove('mobile');
});
// Le jeton de récupération n'est présent que dans le fragment, jamais dans la requête GET.
const resetToken = document.getElementById('resetToken');
if (resetToken) {
  const token = window.location.hash.slice(1);
  if (/^[a-f0-9]{64}$/.test(token)) resetToken.value = token;
  if (window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search);
  document.getElementById('resetForm').addEventListener('submit', event => {
    if (!resetToken.value) { event.preventDefault(); alert('Ouvrez le lien complet reçu par email ou demandez un nouveau lien.'); }
  });
}
