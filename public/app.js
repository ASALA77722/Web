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

// Navigation compacte sur petit écran ; reste accessible sans JavaScript (ouverte par défaut).
const appMenu = document.getElementById('appMenu');
if (appMenu && window.matchMedia) {
  const compact = window.matchMedia('(max-width: 900px)');
  const syncAppMenu = () => { appMenu.open = !compact.matches; };
  syncAppMenu();
  if (compact.addEventListener) compact.addEventListener('change', syncAppMenu);
}

// L'estimation est calculée par le serveur, sans enregistrer le formulaire ni recharger la page.
const estimatePanel = document.getElementById('estimatePanel');
const wizardForm = document.getElementById('wizardForm');
if (estimatePanel && wizardForm) {
  const total = document.getElementById('estimateTotal');
  const count = document.getElementById('estimateCount');
  const items = document.getElementById('estimateItems');
  const status = document.getElementById('estimateStatus');
  let sequence = 0, timer;
  async function updateEstimate() {
    const requestId = ++sequence;
    const data = new URLSearchParams();
    data.set('project', estimatePanel.dataset.project);
    data.set('step', estimatePanel.dataset.step);
    const step = Number(estimatePanel.dataset.step);
    const form = new FormData(wizardForm);
    if (step === 3 && form.has('site_type')) data.set('site_type', form.get('site_type'));
    if (step === 4) { form.getAll('pages').forEach(v => data.append('pages', v)); data.set('custom_page', form.get('custom_page') || ''); }
    if (step === 7) form.getAll('features').forEach(v => data.append('features', v));
    status.textContent = 'Actualisation de l’estimation…';
    try {
      const response = await fetch('/configurateur/estimation', {method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:data});
      if (!response.ok) throw new Error('Estimation indisponible');
      const result = await response.json();
      if (requestId !== sequence) return;
      total.textContent = result.ready ? result.total : 'Choisissez un type de site';
      count.textContent = result.ready ? `${result.count} fonctionnalité(s) sélectionnée(s)` : 'Aucune estimation pour le moment';
      items.replaceChildren(...(result.ready ? result.items : ['Sélectionnez un type de site.']).map(text => { const li=document.createElement('li'); li.textContent=text; return li; }));
      let pricesChanged = false;
      if (result.ready) {
        document.querySelectorAll('[data-feature-price]').forEach(el => { const next=result.featurePrices[el.dataset.featurePrice]; if (next && el.textContent !== next) { el.textContent=next; pricesChanged=true; } });
        document.querySelectorAll('[data-type-price]').forEach(el => { const next=result.typePrices[el.dataset.typePrice]; if (next && el.textContent !== next) { el.textContent=next; pricesChanged=true; } });
        document.querySelectorAll('[data-page-price]').forEach(el => { if(el.textContent !== result.pagePrice) { el.textContent=result.pagePrice; pricesChanged=true; } });
      }
      status.textContent = pricesChanged ? 'Tarifs actualisés : vérifiez les montants avant de continuer.' : 'Aperçu aux tarifs actuels · enregistrez avec Continuer.';
    } catch {
      if (requestId === sequence) status.textContent = 'Estimation non actualisée. Vérifiez vos choix ou réessayez.';
    }
  }
  if ([3,4,7].includes(Number(estimatePanel.dataset.step))) {
    wizardForm.addEventListener('input', () => { ++sequence; clearTimeout(timer); timer=setTimeout(updateEstimate, 180); });
    wizardForm.addEventListener('change', () => { ++sequence; clearTimeout(timer); timer=setTimeout(updateEstimate, 80); });
  }
}
