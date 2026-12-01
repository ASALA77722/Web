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
