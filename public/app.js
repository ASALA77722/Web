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
      const nextTotal = result.ready ? result.total : 'Choisissez un type de site';
      if (total.textContent !== nextTotal && document.documentElement.dataset.motion !== 'off' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        total.classList.remove('estimate-updated'); void total.offsetWidth; total.classList.add('estimate-updated');
        const token = estimatePanel.querySelector('.budget-token');
        if (token) { token.classList.remove('coin-burst'); void token.offsetWidth; token.classList.add('coin-burst'); }

      }
      total.textContent = nextTotal;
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
  estimatePanel.querySelector('.budget-token')?.addEventListener('animationend', event => {
    if (event.animationName === 'coin-burst') event.currentTarget.classList.remove('coin-burst');
  });
  if ([3,4,7].includes(Number(estimatePanel.dataset.step))) {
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

// Réaction visuelle immédiate & ciel en vague d’étoiles fondue avec éclats.
const TOUCH_TARGET_SELECTOR = '.btn, .service-link, .choice-card, .a11y-pill, .icon-btn, .lang-group a, .quick-guide-card, .overview-stat, .pricing-nav a, .steps-nav a, .main-nav a, .hero-visual-compact, .card';
const canAnimate = () => !document.hidden && document.documentElement.dataset.motion !== 'off' && !reducedMotion?.matches;
const isLightTheme = () => document.documentElement.classList.contains('light');

function drawSoftStar(ctx, x, y, radius, alpha, tone, withCross) {
  if (alpha <= 0.005 || radius <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius * 3.6);
  g.addColorStop(0, `rgba(${tone}, ${alpha.toFixed(3)})`);
  g.addColorStop(0.28, `rgba(${tone}, ${(alpha * 0.48).toFixed(3)})`);
  g.addColorStop(0.65, `rgba(${tone}, ${(alpha * 0.12).toFixed(3)})`);
  g.addColorStop(1, `rgba(${tone}, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius * 3.6, 0, Math.PI * 2);
  ctx.fill();

  if (withCross && radius > 1.2) {
    const arm = radius * 4.4;
    const hGrad = ctx.createLinearGradient(x - arm, y, x + arm, y);
    hGrad.addColorStop(0, `rgba(${tone}, 0)`);
    hGrad.addColorStop(0.5, `rgba(${tone}, ${(alpha * 0.72).toFixed(3)})`);
    hGrad.addColorStop(1, `rgba(${tone}, 0)`);
    ctx.strokeStyle = hGrad;
    ctx.lineWidth = Math.max(0.8, radius * 0.45);
    ctx.beginPath();
    ctx.moveTo(x - arm, y);
    ctx.lineTo(x + arm, y);
    ctx.stroke();

    const vGrad = ctx.createLinearGradient(x, y - arm, x, y + arm);
    vGrad.addColorStop(0, `rgba(${tone}, 0)`);
    vGrad.addColorStop(0.5, `rgba(${tone}, ${(alpha * 0.72).toFixed(3)})`);
    vGrad.addColorStop(1, `rgba(${tone}, 0)`);
    ctx.strokeStyle = vGrad;
    ctx.beginPath();
    ctx.moveTo(x, y - arm);
    ctx.lineTo(x, y + arm);
    ctx.stroke();
  }
}

const STAR_TONES_DARK = ['255,255,255', '244,244,245', '212,212,216', '180,180,192'];
const STAR_TONES_LIGHT = ['24,24,27', '63,63,70', '82,82,91', '113,113,122'];

// 1) Champ stellaire de fond ondulant en vague douce & éclats d’étoiles fondus.
const ambientHost = document.querySelector('.ambient-background');
let syncStarWaveLoop = () => {};
if (ambientHost) {
  const bgCanvas = document.createElement('canvas');
  bgCanvas.className = 'star-wave-canvas';
  bgCanvas.setAttribute('aria-hidden', 'true');
  ambientHost.appendChild(bgCanvas);
  const bgCtx = bgCanvas.getContext?.('2d');
  if (bgCtx) {
    let bw = 0, bh = 0, bdpr = 1, bgRaf = 0, bgTime = 0, bgLast = 0, nextBurstAt = 0.8;
    const stars = Array.from({ length: 112 }, (_, i) => ({
      u: Math.random(),
      v: Math.random(),
      speed: 0.004 + Math.random() * 0.008,
      amp: 10 + Math.random() * 24,
      phase: Math.random() * Math.PI * 2,
      twinkle: 0.9 + Math.random() * 1.8,
      radius: 0.9 + Math.pow(Math.random(), 2) * 2.2,
      toneIdx: i % 4,
      baseAlpha: 0.25 + Math.random() * 0.55
    }));
    const skyBursts = [];

    function resizeBg() {
      bdpr = Math.min(window.devicePixelRatio || 1, 2);
      bw = window.innerWidth || 1;
      bh = window.innerHeight || 1;
      bgCanvas.width = Math.round(bw * bdpr);
      bgCanvas.height = Math.round(bh * bdpr);
      bgCtx.setTransform(bdpr, 0, 0, bdpr, 0, 0);
    }
    resizeBg();
    window.addEventListener('resize', () => { resizeBg(); if (!canAnimate()) drawBgFrame(0); }, { passive: true });

    function spawnSkyBurst() {
      if (skyBursts.length >= 6) skyBursts.shift();
      const cx = (0.12 + Math.random() * 0.76) * bw;
      const cy = (0.12 + Math.random() * 0.72) * bh;
      const count = 9;
      const sparks = Array.from({ length: count }, (_, idx) => {
        const ang = (Math.PI * 2 * idx) / count + (Math.random() - 0.5) * 0.45;
        const spd = 16 + Math.random() * 32;
        return {
          x: cx, y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          phase: Math.random() * Math.PI * 2,
          radius: 1.0 + Math.random() * 1.4,
          toneIdx: idx % 4
        };
      });
      skyBursts.push({ x: cx, y: cy, age: 0, life: 2.1, sparks });
    }

    function drawWaveBand(t, yRatio, amp, freq, alpha, tone) {
      const baseY = bh * yRatio;
      const bandGrad = bgCtx.createLinearGradient(0, baseY - 170, 0, baseY + 170);
      bandGrad.addColorStop(0, `rgba(${tone}, 0)`);
      bandGrad.addColorStop(0.45, `rgba(${tone}, ${alpha.toFixed(3)})`);
      bandGrad.addColorStop(0.65, `rgba(${tone}, ${(alpha * 0.55).toFixed(3)})`);
      bandGrad.addColorStop(1, `rgba(${tone}, 0)`);
      bgCtx.fillStyle = bandGrad;
      bgCtx.beginPath();
      bgCtx.moveTo(0, baseY + 210);
      for (let x = 0; x <= bw + 60; x += 60) {
        const y = baseY + Math.sin(x * freq + t * 0.55) * amp + Math.cos(x * freq * 0.52 - t * 0.32) * (amp * 0.55);
        bgCtx.lineTo(x, y);
      }
      bgCtx.lineTo(bw + 60, baseY + 240);
      bgCtx.closePath();
      bgCtx.fill();
    }

    function drawBgFrame(dt) {
      bgTime += dt;
      bgCtx.clearRect(0, 0, bw, bh);
      const light = isLightTheme();
      const tones = light ? STAR_TONES_LIGHT : STAR_TONES_DARK;
      const bandAlpha = light ? 0.036 : 0.062;

      // Vagues nébuleuses douces et fondues qui ondulent lentement
      drawWaveBand(bgTime, 0.30, 38, 0.0030, bandAlpha, tones[0]);
      drawWaveBand(bgTime + 1.8, 0.56, 46, 0.0023, bandAlpha * 0.85, tones[2]);
      drawWaveBand(bgTime + 3.5, 0.78, 32, 0.0036, bandAlpha * 0.65, tones[3]);

      // Étoiles en dégradé qui ondulent comme une vague
      for (const s of stars) {
        s.u = (s.u + s.speed * dt) % 1;
        const x = s.u * bw;
        const waveOffset = Math.sin(s.u * 6.2 + bgTime * 0.9 + s.phase) * s.amp + Math.cos(s.u * 3.1 - bgTime * 0.5) * (s.amp * 0.5);
        const y = ((s.v * bh + waveOffset) % bh + bh) % bh;
        const pulse = 0.55 + 0.45 * Math.sin(bgTime * s.twinkle + s.phase);
        const alpha = (light ? 0.36 : 1) * s.baseAlpha * pulse;
        drawSoftStar(bgCtx, x, y, s.radius, alpha, tones[s.toneIdx], s.radius > 2.0);
      }

      // Éclats d'étoiles spontanés fondus dans le courant de la vague
      if (dt > 0 && bgTime >= nextBurstAt) {
        spawnSkyBurst();
        nextBurstAt = bgTime + 1.3 + Math.random() * 1.2;
      }
      for (let i = skyBursts.length - 1; i >= 0; i--) {
        const b = skyBursts[i];
        b.age += dt;
        const p = b.age / b.life;
        if (p >= 1) { skyBursts.splice(i, 1); continue; }
        const fade = Math.sin(p * Math.PI);
        const waveGlow = bgCtx.createRadialGradient(b.x, b.y, 0, b.x, b.y, 24 + p * 78);
        waveGlow.addColorStop(0, `rgba(${tones[0]}, ${(fade * 0.16).toFixed(3)})`);
        waveGlow.addColorStop(0.5, `rgba(${tones[2]}, ${(fade * 0.05).toFixed(3)})`);
        waveGlow.addColorStop(1, `rgba(${tones[2]}, 0)`);
        bgCtx.fillStyle = waveGlow;
        bgCtx.beginPath();
        bgCtx.arc(b.x, b.y, 24 + p * 78, 0, Math.PI * 2);
        bgCtx.fill();
        drawSoftStar(bgCtx, b.x, b.y, 2.0 + fade * 1.3, fade * (light ? 0.40 : 0.80), tones[0], true);
        for (const sp of b.sparks) {
          sp.vx *= Math.pow(0.24, dt);
          sp.vy *= Math.pow(0.24, dt);
          sp.x += (sp.vx + Math.sin(b.age * 3.8 + sp.phase) * 14) * dt;
          sp.y += (sp.vy + Math.cos(b.age * 3.2 + sp.phase) * 9) * dt;
          drawSoftStar(bgCtx, sp.x, sp.y, sp.radius * (1 - p * 0.35), (1 - p) * (light ? 0.34 : 0.72), tones[sp.toneIdx], false);
        }
      }
    }

    function stepBg(now) {
      if (!canAnimate()) { bgRaf = 0; return; }
      const dt = bgLast ? Math.min(0.05, (now - bgLast) / 1000) : 0.016;
      bgLast = now;
      drawBgFrame(dt);
      bgRaf = requestAnimationFrame(stepBg);
    }

    syncStarWaveLoop = () => {
      if (canAnimate()) {
        if (!bgRaf) { bgLast = 0; bgRaf = requestAnimationFrame(stepBg); }
      } else {
        if (bgRaf) { cancelAnimationFrame(bgRaf); bgRaf = 0; }
        drawBgFrame(0);
      }
    };
    syncStarWaveLoop();
  }
}

// 2) Overlay dédié aux éclats d’étoiles fondus et ondes en vague à chaque toucher de l’écran.
let spawnTouchStarBurst = () => {};
let clearTouchStarCanvas = () => {};
if (document.body) {
  const touchCanvas = document.createElement('canvas');
  touchCanvas.className = 'touch-star-canvas';
  touchCanvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(touchCanvas);
  const tCtx = touchCanvas.getContext?.('2d');
  if (tCtx) {
    let tw = 0, th = 0, tdpr = 1, tRaf = 0, tLast = 0;
    const bursts = [];

    function resizeTouch() {
      tdpr = Math.min(window.devicePixelRatio || 1, 2);
      tw = window.innerWidth || 1;
      th = window.innerHeight || 1;
      touchCanvas.width = Math.round(tw * tdpr);
      touchCanvas.height = Math.round(th * tdpr);
      tCtx.setTransform(tdpr, 0, 0, tdpr, 0, 0);
    }
    resizeTouch();
    window.addEventListener('resize', resizeTouch, { passive: true });

    function stepTouch(now) {
      if (!canAnimate() || bursts.length === 0) {
        tRaf = 0;
        tLast = 0;
        tCtx.clearRect(0, 0, tw, th);
        return;
      }
      const dt = tLast ? Math.min(0.05, (now - tLast) / 1000) : 0.016;
      tLast = now;
      tCtx.clearRect(0, 0, tw, th);
      const light = isLightTheme();
      const tones = light ? STAR_TONES_LIGHT : STAR_TONES_DARK;

      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.age += dt;
        const p = b.age / b.life;
        if (p >= 1) { bursts.splice(i, 1); continue; }

        // Voile d’onde ultra fondu sans rebord circulaire dur
        const ease = 1 - Math.pow(1 - p, 3);
        const waveR = 26 + ease * b.maxRadius;
        const waveAlpha = (1 - p) * (light ? 0.16 : 0.28);
        const softWave = tCtx.createRadialGradient(b.x, b.y, 0, b.x, b.y, waveR);
        softWave.addColorStop(0, `rgba(${tones[0]}, ${(waveAlpha * 0.85).toFixed(3)})`);
        softWave.addColorStop(0.32, `rgba(${tones[1]}, ${(waveAlpha * 0.42).toFixed(3)})`);
        softWave.addColorStop(0.68, `rgba(${tones[2]}, ${(waveAlpha * 0.12).toFixed(3)})`);
        softWave.addColorStop(1, `rgba(${tones[3]}, 0)`);
        tCtx.fillStyle = softWave;
        tCtx.beginPath();
        tCtx.arc(b.x, b.y, waveR, 0, Math.PI * 2);
        tCtx.fill();

        // Éclat d’étoile central fondu
        const coreFade = Math.max(0, 1 - p * 1.35);
        if (coreFade > 0) {
          drawSoftStar(tCtx, b.x, b.y, 2.2 + coreFade * 2.0, coreFade * (light ? 0.50 : 0.88), tones[0], true);
        }

        // Dégradé d’étoiles qui éclate en éventail souple et ondule comme une vague
        for (const sp of b.sparks) {
          sp.vx *= Math.pow(0.16, dt);
          sp.vy *= Math.pow(0.16, dt);
          const waveDriftX = Math.sin(b.age * 4.4 + sp.x * 0.025 + sp.phase) * 24;
          const waveDriftY = Math.cos(b.age * 3.8 + sp.x * 0.02 + sp.phase) * 16 - 5;
          sp.x += (sp.vx + waveDriftX) * dt;
          sp.y += (sp.vy + waveDriftY) * dt;
          const sAlpha = Math.pow(1 - p, 1.2) * sp.alpha * (light ? 0.65 : 0.96);
          drawSoftStar(tCtx, sp.x, sp.y, sp.radius * (1 - p * 0.4), sAlpha, tones[sp.toneIdx], sp.cross && p < 0.72);
        }
      }

      if (bursts.length > 0 && canAnimate()) {
        tRaf = requestAnimationFrame(stepTouch);
      } else {
        tRaf = 0;
        tLast = 0;
        tCtx.clearRect(0, 0, tw, th);
      }
    }

    clearTouchStarCanvas = () => {
      if (tRaf) { cancelAnimationFrame(tRaf); tRaf = 0; }
      tLast = 0;
      bursts.length = 0;
      tCtx.clearRect(0, 0, tw, th);
    };

    spawnTouchStarBurst = (x, y, subtle) => {
      if (!canAnimate() || !Number.isFinite(x) || !Number.isFinite(y)) return;
      if (bursts.length >= 12) bursts.shift();
      const count = subtle ? 9 : 24;
      const sparks = Array.from({ length: count }, (_, idx) => {
        const ang = (Math.PI * 2 * idx) / count + (Math.random() - 0.5) * 0.65;
        const speed = (subtle ? 26 : 38) + Math.pow(Math.random(), 0.85) * (subtle ? 72 : 145);
        return {
          x, y,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          phase: Math.random() * Math.PI * 2,
          radius: (subtle ? 0.85 : 0.95) + Math.random() * 2.1,
          alpha: 0.48 + Math.random() * 0.52,
          toneIdx: idx % 4,
          cross: idx % 4 === 0
        };
      });
      bursts.push({
        x, y,
        age: 0,
        life: subtle ? 0.82 : 1.12,
        maxRadius: subtle ? 52 : 96,
        sparks
      });
      if (!tRaf) {
        tLast = 0;
        tRaf = requestAnimationFrame(stepTouch);
      }
    };
  }
}

function triggerScreenReaction(x, y, target, subtle) {
  if (!canAnimate()) return;
  spawnTouchStarBurst(x, y, subtle);
  if (subtle) return;
  const el = target?.closest?.(TOUCH_TARGET_SELECTOR);
  if (el) {
    el.classList.remove('touch-flash');
    void el.offsetWidth;
    el.classList.add('touch-flash');
    clearTimeout(el._touchFlashTimer);
    el._touchFlashTimer = setTimeout(() => el.classList.remove('touch-flash'), 440);
  }
}

document.addEventListener('pointerdown', event => {
  if (event.button && event.button !== 0) return;
  triggerScreenReaction(event.clientX, event.clientY, event.target, false);
}, { passive: true });

let lastMoveBurst = 0;
document.addEventListener('pointermove', event => {
  if (!event.buttons && event.pointerType !== 'touch') return;
  const now = performance.now();
  if (now - lastMoveBurst < 55) return;
  lastMoveBurst = now;
  triggerScreenReaction(event.clientX, event.clientY, null, true);
}, { passive: true });

document.addEventListener('click', event => {
  if (event.detail !== 0) return;
  const el = event.target?.closest?.(TOUCH_TARGET_SELECTOR);
  if (!el) return;
  const rect = el.getBoundingClientRect();
  triggerScreenReaction(rect.left + rect.width / 2, rect.top + rect.height / 2, el, false);
}, { passive: true });

// Synchronise aussi la vague d'étoiles et les éclats quand l'utilisateur met en pause ou change d'onglet.
const syncAllStarMotion = () => {
  syncStarWaveLoop();
  if (!canAnimate()) clearTouchStarCanvas();
};
motionButton?.addEventListener('click', syncAllStarMotion);
reducedMotion?.addEventListener?.('change', syncAllStarMotion);
document.addEventListener('visibilitychange', syncAllStarMotion);


