// Interactions légères sans script inline : aperçu styles accueil, démo responsive et étape design/pages du configurateur
(() => {
  // 1. Sélecteur de styles interactif sur la page d'accueil
  const showcase = document.getElementById('stylesShowcase');
  if (showcase) {
    const pills = showcase.querySelectorAll('[data-style-switch]');
    const panels = showcase.querySelectorAll('[data-style-panel]');
    pills.forEach(pill => {
      pill.addEventListener('click', () => {
        const slug = pill.dataset.styleSwitch;
        pills.forEach(p => {
          const active = p === pill;
          p.classList.toggle('is-active', active);
          p.setAttribute('aria-selected', String(active));
        });
        panels.forEach(panel => {
          const active = panel.dataset.stylePanel === slug;
          panel.classList.toggle('is-active', active);
          panel.hidden = !active;
        });
      });
    });
  }

  // 2. Bascule d'appareil (Ordinateur / Tablette / Mobile) sur la page démo portfolio
  const viewport = document.getElementById('demoViewport');
  if (viewport) {
    document.querySelectorAll('[data-device-btn]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.deviceBtn;
        viewport.dataset.device = mode;
        document.querySelectorAll('[data-device-btn]').forEach(b => b.classList.toggle('is-active', b === btn));
      });
    });
  }

  // 3. Configurateur étape 3 : aperçu en direct du style, palette, typographie, mise en page et boutons
  const livePreview = document.getElementById('designLivePreview');
  const wizardForm = document.getElementById('wizardForm');
  if (livePreview && wizardForm) {
    const mockup = livePreview.querySelector('.style-mockup');
    const titleEl = livePreview.querySelector('.mk-nav strong');
    const kickerEl = livePreview.querySelector('.mk-kicker');
    const subEl = livePreview.querySelector('.mk-h');

    function syncDesignPreview() {
      if (!mockup) return;
      const tpl = wizardForm.querySelector('input[name="template"]:checked');
      const pal = wizardForm.querySelector('input[name="palette"]:checked');
      const font = wizardForm.querySelector('select[name="font"]')?.value || '';
      const layout = wizardForm.querySelector('select[name="layout"]')?.value || '';
      const btnShape = wizardForm.querySelector('select[name="btn_shape"]')?.value || '';
      const colorMain = wizardForm.querySelector('input[name="color_main"]');
      const colorAccent = wizardForm.querySelector('input[name="color_accent"]');

      if (pal && pal.dataset.bg) {
        if (colorMain && pal.dataset.fromClick === '1') colorMain.value = pal.dataset.bg;
        if (colorAccent && pal.dataset.fromClick === '1') colorAccent.value = pal.dataset.accent;
      }

      const bg = colorMain?.value || tpl?.dataset.bg || '#09090b';
      const accent = colorAccent?.value || tpl?.dataset.accent || '#e4e4e7';
      const isLight = /^#[def]/i.test(bg);
      mockup.style.setProperty('--mk-bg', bg);
      mockup.style.setProperty('--mk-surface', isLight ? '#ffffff' : '#15151a');
      mockup.style.setProperty('--mk-ink', isLight ? '#09090b' : '#f8fafc');
      mockup.style.setProperty('--mk-accent', accent);
      mockup.style.setProperty('--mk-btn-ink', /^#[def]/i.test(accent) ? '#09090b' : '#ffffff');

      const radius = btnShape.includes('Pilule') ? '999px' : btnShape.includes('Rectangulaires') ? '4px' : '9px';
      mockup.style.setProperty('--mk-radius', radius);
      const fontFamily = font.includes('Éditoriale')
        ? "Georgia, 'Times New Roman', serif"
        : font.includes('Technique') ? "'Space Grotesk', ui-monospace, monospace" : "'Space Grotesk', system-ui, sans-serif";
      mockup.style.setProperty('--mk-font', fontFamily);

      if (tpl && titleEl) titleEl.textContent = tpl.dataset.name || 'Votre site';
      if (kickerEl) kickerEl.textContent = layout || 'Structure sur mesure';
      if (tpl && subEl) subEl.textContent = tpl.dataset.tagline || 'Aperçu en direct de votre identité';
    }

    wizardForm.addEventListener('change', event => {
      const target = event.target;
      if (target.name === 'palette') {
        wizardForm.querySelectorAll('input[name="palette"]').forEach(p => { p.dataset.fromClick = p === target ? '1' : '0'; });
      }
      if (target.name === 'template' && target.dataset.bg) {
        const cm = wizardForm.querySelector('input[name="color_main"]');
        const ca = wizardForm.querySelector('input[name="color_accent"]');
        if (cm) cm.value = target.dataset.bg;
        if (ca) ca.value = target.dataset.accent || '#e4e4e7';
      }
      syncDesignPreview();
    });
    wizardForm.addEventListener('input', event => {
      if (['color_main', 'color_accent'].includes(event.target.name)) syncDesignPreview();
    });
    syncDesignPreview();
  }

  // 4. Configurateur étape 4 : ajout dynamique de pages personnalisées synchronisé avec textarea[name="custom_page"]
  const customInput = document.getElementById('customPageInput');
  const addCustomBtn = document.getElementById('addCustomPageBtn');
  const customTags = document.getElementById('customPagesTags');
  const customTextarea = document.querySelector('textarea[name="custom_page"]');
  if (customInput && addCustomBtn && customTags && customTextarea) {
    function readLines() {
      return customTextarea.value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 10);
    }
    function writeLines(lines) {
      customTextarea.value = lines.join('\n');
      renderTags();
      customTextarea.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function renderTags() {
      const lines = readLines();
      customTags.replaceChildren(...lines.map((line, idx) => {
        const span = document.createElement('span');
        span.className = 'custom-page-tag';
        span.textContent = line + ' ';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('aria-label', 'Retirer ' + line);
        btn.textContent = '×';
        btn.addEventListener('click', () => {
          const next = readLines().filter((_, i) => i !== idx);
          writeLines(next);
        });
        span.appendChild(btn);
        return span;
      }));
    }
    addCustomBtn.addEventListener('click', () => {
      const val = customInput.value.trim().slice(0, 80);
      if (!val) return;
      const lines = readLines();
      if (!lines.includes(val) && lines.length < 10) {
        lines.push(val);
        writeLines(lines);
      }
      customInput.value = '';
      customInput.focus();
    });
    customInput.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        addCustomBtn.click();
      }
    });
    renderTags();
  }
})();
