// Thème jour/nuit, taille de lecture, langue et menu mobile + aperçu éditeur
const isEn = () => document.documentElement.lang === 'en';
const writeCookie = (name, val) => {
  try { document.cookie = `${name}=${encodeURIComponent(val)}; Path=/; SameSite=Lax; Max-Age=31536000`; } catch (e) {}
};

const themeButton = document.getElementById('themeBtn');
function syncThemeButton() {
  if (!themeButton) return;
  const dark = !document.documentElement.classList.contains('light');
  themeButton.setAttribute('aria-pressed', String(dark));
  themeButton.textContent = isEn() ? (dark ? 'Day mode' : 'Night mode') : (dark ? 'Mode jour' : 'Mode nuit');
}
syncThemeButton();
themeButton?.addEventListener('click', () => {
  const toLight = !document.documentElement.classList.contains('light');
  document.documentElement.classList.toggle('light', toLight);
  document.documentElement.classList.toggle('dark', !toLight);
  const val = toLight ? 'light' : 'dark';
  try { localStorage.setItem('theme', val); } catch (e) {}
  writeCookie('theme', val);
  syncThemeButton();
});

const textSizeButton = document.getElementById('textSizeBtn');
function syncTextSizeButton() {
  if (!textSizeButton) return;
  const large = document.documentElement.classList.contains('large-text');
  textSizeButton.setAttribute('aria-pressed', String(large));
  textSizeButton.textContent = isEn() ? (large ? 'Normal text' : 'A+ Large text') : (large ? 'Texte normal' : 'A+ Texte agrandi');
}
syncTextSizeButton();
textSizeButton?.addEventListener('click', () => {
  const large = document.documentElement.classList.toggle('large-text');
  const val = large ? 'large' : 'normal';
  try { localStorage.setItem('reading', val); } catch (e) {}
  writeCookie('read', val);
  syncTextSizeButton();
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
  const delayEl = document.getElementById('estimateDelay');
  const items = document.getElementById('estimateItems');
  const status = document.getElementById('estimateStatus');
  let sequence = 0, timer;
  async function updateEstimate() {
    const requestId = ++sequence;
    const data = new URLSearchParams();
    data.set('project', estimatePanel.dataset.project || 'draft');
    data.set('step', estimatePanel.dataset.step);
    const step = Number(estimatePanel.dataset.step);
    const form = new FormData(wizardForm);
    if (step === 1 && form.has('site_type')) data.set('site_type', form.get('site_type'));
    if (step === 4) { form.getAll('pages').forEach(v => data.append('pages', v)); data.set('custom_page', form.get('custom_page') || ''); }
    if (step === 5) form.getAll('features').forEach(v => data.append('features', v));
    if (step === 6) form.getAll('services').forEach(v => data.append('services', v));
    status.textContent = 'Actualisation de l’estimation…';
    try {
      const response = await fetch('/configurateur/estimation', {method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:data});
      if (!response.ok) throw new Error('Estimation indisponible');
      const result = await response.json();
      if (requestId !== sequence) return;
      const nextTotal = result.ready ? (result.quoteOnly ? `${result.total} (base sur devis)` : result.total) : 'Choisissez un type de site';
      if (total.textContent !== nextTotal && document.documentElement.dataset.motion !== 'off' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        total.classList.remove('estimate-updated'); void total.offsetWidth; total.classList.add('estimate-updated');
        const token = estimatePanel.querySelector('.budget-token');
        if (token) { token.classList.remove('coin-burst'); void token.offsetWidth; token.classList.add('coin-burst'); }
      }
      total.textContent = nextTotal;
      if (delayEl && result.delayLabel) delayEl.textContent = result.ready ? `Délai estimatif : ${result.delayLabel}` : 'Délai estimatif : précisé dès l’étape 1';
      count.textContent = result.ready ? `${result.count} option(s) / service(s) sélectionné(s)` : 'Aucune estimation pour le moment';
      items.replaceChildren(...(result.ready ? result.items : ['Sélectionnez un type de site.']).map(text => { const li=document.createElement('li'); li.textContent=text; return li; }));
      let pricesChanged = false;
      if (result.ready) {
        document.querySelectorAll('[data-feature-price]').forEach(el => { const next=result.featurePrices?.[el.dataset.featurePrice]; if (next && el.textContent !== next) { el.textContent=next; pricesChanged=true; } });
        document.querySelectorAll('[data-type-price]').forEach(el => { const next=result.typePrices?.[el.dataset.typePrice]; if (next && el.textContent !== next) { el.textContent=next; pricesChanged=true; } });
        document.querySelectorAll('[data-page-price]').forEach(el => { if(result.pagePrice && el.textContent !== result.pagePrice) { el.textContent=result.pagePrice; pricesChanged=true; } });
      }
      status.textContent = pricesChanged ? 'Tarifs actualisés : vérifiez les montants avant de continuer.' : 'Calcul indicatif actualisé · cliquez Continuer pour enregistrer.';
    } catch {
      if (requestId === sequence) status.textContent = 'Estimation non actualisée. Vérifiez vos choix ou réessayez.';
    }
  }
  estimatePanel.querySelector('.budget-token')?.addEventListener('animationend', event => {
    if (event.animationName === 'coin-burst') event.currentTarget.classList.remove('coin-burst');
  });
  if ([1,4,5,6].includes(Number(estimatePanel.dataset.step))) {
    wizardForm.addEventListener('input', () => { ++sequence; clearTimeout(timer); timer=setTimeout(updateEstimate, 180); });
    wizardForm.addEventListener('change', () => { ++sequence; clearTimeout(timer); timer=setTimeout(updateEstimate, 80); });
  }
}

// Le mouvement continu peut être arrêté sur toutes les pages ; la préférence système prime.
const motionButton = document.getElementById('motionBtn');
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
function syncMotionButton() {
  if (!motionButton) return;
  const systemReduced = !!reducedMotion?.matches;
  const paused = systemReduced || document.documentElement.dataset.motion === 'off';
  const label = isEn()
    ? (systemReduced ? 'Animations reduced by your device settings' : paused ? 'Resume animations' : 'Pause animations')
    : (systemReduced ? 'Animations réduites par les préférences de votre appareil' : paused ? 'Activer les animations' : 'Mettre les animations en pause');
  motionButton.disabled = systemReduced;
  motionButton.textContent = paused ? (isEn() ? '▶ Resume' : '▶') : (isEn() ? 'Ⅱ Pause' : 'Ⅱ Pause');
  motionButton.setAttribute('aria-pressed', String(paused));
  motionButton.setAttribute('aria-label', label);
  motionButton.title = label;
}
syncMotionButton();
motionButton?.addEventListener('click', () => {
  const off = document.documentElement.dataset.motion !== 'off';
  const val = off ? 'off' : 'on';
  document.documentElement.dataset.motion = val;
  try { localStorage.setItem('motion', val); } catch (e) {}
  writeCookie('motion', val);
  syncMotionButton();
});
reducedMotion?.addEventListener?.('change', syncMotionButton);

// Les scènes hors écran sont mises en pause, sans masquer leur contenu si JS est absent.
if ('IntersectionObserver' in window) {
  const scenes = document.querySelectorAll('[data-motion-scene]');
  const observer = new IntersectionObserver(entries => entries.forEach(entry => entry.target.classList.toggle('is-visible', entry.isIntersecting)), {rootMargin:'100px'});
  scenes.forEach(scene => { scene.classList.add('motion-observed'); observer.observe(scene); });
}
// Les objets suivent les choix du formulaire, sans modifier ni enregistrer ses réponses.
const wizardMotion = document.querySelector('.wizard-motion');
const sceneMaps = {
  sector: {'Restaurant':'food','Artisan':'tool','Coiffeur':'scissors','Garage':'tool','Entreprise de services':'briefcase','Boutique':'bag','Immobilier':'home','Santé et bien-être':'heart','Association':'users','Consultant':'briefcase','Photographe':'camera','Autre':'building'},
  objective: {'Présenter mon entreprise':'building','Obtenir des demandes de devis':'document','Vendre des produits':'bag','Prendre des réservations':'calendar','Présenter mes réalisations':'camera','Développer ma visibilité':'search','Créer une plateforme particulière':'nodes'},
  site_type: {'Site vitrine':'browser','Site professionnel':'briefcase','Site e-commerce':'bag','Portfolio':'camera','Site de réservation':'calendar','Landing page':'browser','Site sur mesure':'layers'},
  pages: {'Galerie':'camera','Réservation':'calendar','Produits':'bag','Blog':'document','Contact':'users'},
  features: {'Réservation':'calendar','Boutique':'bag','Galerie':'camera','Blog':'document','Paiement en ligne':'credit','Espace client':'users','Carte géographique':'globe','Chat':'message','Multilingue':'globe','Newsletter':'send'},
  template: {'moderne':'browser','classique':'pages','minimal':'layers','commercial':'bag','elegant':'palette','pratique':'checklist'}
};
function updateWizardObject(input) {
  if (!wizardMotion || !input) return;
  const mapped = sceneMaps[input.name];
  if (mapped) {
    const value = input.type === 'checkbox' && !input.checked ? wizardForm.querySelector(`input[name="${input.name}"]:checked`)?.value : input.value;
    const icon = mapped[value] || (input.name === 'pages' ? 'pages' : input.name === 'features' ? 'nodes' : null);
    const template = icon && wizardMotion.querySelector(`template[data-motion-icon="${icon}"]`);
    if (template) wizardMotion.querySelector('.motion-object-main').replaceChildren(template.content.cloneNode(true));
  }
  if (input.name === 'color_main' && /^#[0-9a-f]{6}$/i.test(input.value)) wizardMotion.style.setProperty('--scene-color',input.value);
}
if (wizardForm && wizardMotion) {
  const existing = wizardForm.querySelector('input[name="sector"]:checked, input[name="objective"]:checked, input[name="site_type"]:checked, input[name="pages"]:checked, input[name="features"]:checked, input[name="template"]:checked');
  updateWizardObject(existing || wizardForm.querySelector('input[name="color_main"]'));
  wizardForm.addEventListener('input', event => { if(event.target.name === 'color_main') updateWizardObject(event.target); });
  wizardForm.addEventListener('change', event => {
    updateWizardObject(event.target);
    if (document.documentElement.dataset.motion === 'off' || reducedMotion?.matches) return;
    wizardMotion.classList.remove('motion-react'); void wizardMotion.offsetWidth;
    wizardMotion.classList.add('motion-react');
  });
  wizardMotion.addEventListener('animationend', event => {
    if (event.animationName === 'scene-react' && event.target.classList.contains('motion-object-main')) wizardMotion.classList.remove('motion-react');
  });
}

// Les fonds décoratifs ne travaillent pas lorsque l'onglet n'est pas visible.
function syncPageVisibility() { document.documentElement.dataset.pageHidden = String(document.hidden); }
syncPageVisibility();
document.addEventListener('visibilitychange', syncPageVisibility);
// Dévoiler les sections sans jamais masquer le contenu si JavaScript est absent.
if ('IntersectionObserver' in window && !reducedMotion?.matches && document.documentElement.dataset.motion !== 'off') {
  const revealObserver = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) { entry.target.classList.add('ambient-reveal'); revealObserver.unobserve(entry.target); }
  }), {threshold:.08});
  document.querySelectorAll('.home-intro,.feature-editorial,.tools-grid,.management,.home-final,.pricing-section').forEach(el => revealObserver.observe(el));
}

// Copie locale et exemples préremplis sans script inline (outils de texte et partage).
document.addEventListener('click', event => {
  const fillBtn = event.target.closest('[data-fill-tool]');
  if (fillBtn) {
    const form = fillBtn.closest('form');
    if (form) {
      const s = form.querySelector('input[name="sujet"]');
      const b = form.querySelector('input[name="benefice"]');
      if (s) s.value = isEn() ? (fillBtn.dataset.enSubject || fillBtn.dataset.frSubject || '') : (fillBtn.dataset.frSubject || '');
      if (b) b.value = isEn() ? (fillBtn.dataset.enBenefit || fillBtn.dataset.frBenefit || '') : (fillBtn.dataset.frBenefit || '');
      s?.focus();
    }
    return;
  }
  const btn = event.target.closest('[data-copy-btn]');
  if (!btn) return;
  const box = btn.closest('.card') || btn.parentElement;
  const pre = box?.querySelector('pre');
  if (!pre) return;
  const text = pre.innerText;
  const confirm = () => {
    const prev = btn.dataset.prevLabel || btn.textContent;
    btn.dataset.prevLabel = prev;
    btn.textContent = isEn() ? 'Copied!' : 'Copié !';
    setTimeout(() => { btn.textContent = prev; }, 1800);
  };
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(confirm).catch(() => {});
  }
});

// Mouvement direct synchronisé au swipe vers le bas et au défilement (léger, sans étoiles ni canvas).
const rootEl = document.documentElement;
const canMoveSwipe = () => !document.hidden && rootEl.dataset.motion !== 'off' && !reducedMotion?.matches;

let scrollRaf = 0;
let lastScrollY = window.scrollY || 0;
let shiftTimer = 0;
let pullTimer = 0;
let wheelPull = 0;

function applyScrollParallax() {
  scrollRaf = 0;
  if (!canMoveSwipe()) return;
  const y = window.scrollY || 0;
  const maxScroll = Math.max(1, rootEl.scrollHeight - window.innerHeight);
  const pct = Math.min(1, Math.max(0, y / maxScroll));
  const delta = y - lastScrollY;
  lastScrollY = y;
  const shift = Math.max(-16, Math.min(16, delta * 0.45));
  rootEl.style.setProperty('--scroll-y', `${y.toFixed(1)}px`);
  rootEl.style.setProperty('--scroll-pct', pct.toFixed(4));
  rootEl.style.setProperty('--swipe-shift', `${shift.toFixed(1)}px`);
  clearTimeout(shiftTimer);
  shiftTimer = setTimeout(() => {
    if (!rootEl.classList.contains('swiping-active')) rootEl.style.setProperty('--swipe-shift', '0px');
  }, 110);
}

function resetSwipeMotion() {
  rootEl.classList.remove('swiping-active');
  rootEl.style.setProperty('--swipe-pull', '0px');
  rootEl.style.setProperty('--swipe-shift', '0px');
  if (!canMoveSwipe()) {
    rootEl.style.setProperty('--scroll-y', '0px');
    rootEl.style.setProperty('--scroll-pct', '0');
  }
}

window.addEventListener('scroll', () => {
  if (!canMoveSwipe()) return;
  if (!scrollRaf) scrollRaf = requestAnimationFrame(applyScrollParallax);
}, { passive: true });

// Swipe tactile (doigt) + glisser souris : fait bouger les blocs en même temps que le geste.
let dragActive = false;
let dragStartY = 0;
let dragLastY = 0;
let dragStartScrollY = 0;

function beginDrag(y, target) {
  if (!canMoveSwipe()) return;
  if (target?.closest?.('input, select, textarea, option')) return;
  dragActive = true;
  dragStartY = y;
  dragLastY = y;
  dragStartScrollY = window.scrollY || 0;
  clearTimeout(pullTimer);
  clearTimeout(shiftTimer);
}

function moveDrag(y, isMouse) {
  if (!dragActive || !canMoveSwipe()) return;
  const dyTotal = y - dragStartY;
  const dyStep = y - dragLastY;
  dragLastY = y;
  if (isMouse && Math.abs(dyTotal) > 6) window.getSelection?.()?.removeAllRanges?.();
  rootEl.classList.add('swiping-active');
  if (window.scrollY <= 2 && dragStartScrollY <= 2 && dyTotal > 0) {
    const pull = Math.min(92, dyTotal * 0.42);
    const shift = Math.min(22, dyTotal * 0.14);
    rootEl.style.setProperty('--swipe-pull', `${pull.toFixed(1)}px`);
    rootEl.style.setProperty('--swipe-shift', `${shift.toFixed(1)}px`);
  } else {
    const shift = Math.max(-18, Math.min(18, dyStep * 0.55));
    rootEl.style.setProperty('--swipe-shift', `${shift.toFixed(1)}px`);
  }
}

function endDrag() {
  if (!dragActive) return;
  dragActive = false;
  resetSwipeMotion();
}

document.addEventListener('touchstart', event => {
  if (event.touches.length === 1) beginDrag(event.touches[0].clientY, event.target);
}, { passive: true });
document.addEventListener('touchmove', event => {
  if (dragActive && event.touches.length === 1) moveDrag(event.touches[0].clientY, false);
}, { passive: true });
document.addEventListener('touchend', endDrag, { passive: true });
document.addEventListener('touchcancel', endDrag, { passive: true });

// Glisser à la souris sur le fond / zones non interactives
document.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse' || event.button !== 0) return;
  if (event.target?.closest?.('a, button, input, select, textarea, label, summary, p, h1, h2, h3, li, td, th')) return;
  beginDrag(event.clientY, event.target);
}, { passive: true });
document.addEventListener('pointermove', event => {
  if (event.pointerType === 'mouse' && dragActive && event.buttons === 1) moveDrag(event.clientY, true);
}, { passive: true });
document.addEventListener('pointerup', endDrag, { passive: true });
document.addEventListener('pointercancel', endDrag, { passive: true });

// Molette / trackpad vers le bas quand on est tout en haut : léger suivi élastique
window.addEventListener('wheel', event => {
  if (!canMoveSwipe()) return;
  if (window.scrollY <= 1 && event.deltaY < 0) {
    wheelPull = Math.min(54, wheelPull + Math.min(18, Math.abs(event.deltaY) * 0.2));
    rootEl.classList.add('swiping-active');
    rootEl.style.setProperty('--swipe-pull', `${wheelPull.toFixed(1)}px`);
    rootEl.style.setProperty('--swipe-shift', `${(wheelPull * 0.25).toFixed(1)}px`);
    clearTimeout(pullTimer);
    pullTimer = setTimeout(() => {
      wheelPull = 0;
      resetSwipeMotion();
    }, 160);
  }
}, { passive: true });

const syncSwipeMotion = () => {
  if (!canMoveSwipe()) resetSwipeMotion();
  else applyScrollParallax();
};
motionButton?.addEventListener('click', syncSwipeMotion);
reducedMotion?.addEventListener?.('change', syncSwipeMotion);
document.addEventListener('visibilitychange', syncSwipeMotion);



