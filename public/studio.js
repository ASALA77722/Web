// Studio graphique local sur Canvas, export PNG sans service externe.
(function () {
  const canvas = document.getElementById('stCanvas');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const titleInput = document.getElementById('stTitle');
  const subInput = document.getElementById('stSub');
  const bgInput = document.getElementById('stBg');
  const fgInput = document.getElementById('stFg');
  const sizeSelect = document.getElementById('stSize');
  const drawBtn = document.getElementById('stDraw');
  const downloadBtn = document.getElementById('stDownload');

  function breakWord(word, maxW) {
    const parts = [];
    let current = '';
    for (const ch of word) {
      const next = current + ch;
      if (ctx.measureText(next).width > maxW && current) {
        parts.push(current);
        current = ch;
      } else {
        current = next;
      }
    }
    if (current) parts.push(current);
    return parts;
  }

  function wrapLines(text, maxW) {
    const paragraphs = String(text || '').split(/\r?\n/);
    const lines = [];
    for (const para of paragraphs) {
      const words = para.trim().split(/\s+/).filter(Boolean);
      if (!words.length) continue;
      let line = '';
      for (const word of words) {
        const test = line ? line + ' ' + word : word;
        if (ctx.measureText(test).width > maxW) {
          if (line) {
            lines.push(line);
            line = '';
          }
          if (ctx.measureText(word).width > maxW) {
            const chunks = breakWord(word, maxW);
            lines.push(...chunks.slice(0, -1));
            line = chunks[chunks.length - 1];
          } else {
            line = word;
          }
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
    }
    return lines;
  }

  function draw() {
    const dims = (sizeSelect?.value || '1200x628').split('x').map(Number);
    const w = dims[0] > 0 ? dims[0] : 1200;
    const h = dims[1] > 0 ? dims[1] : 628;
    canvas.width = w;
    canvas.height = h;

    ctx.fillStyle = bgInput?.value || '#2563eb';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = fgInput?.value || '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const maxW = w * 0.86;
    const titleSize = Math.round(w * 0.056);
    const titleLh = Math.round(titleSize * 1.2);
    const subSize = Math.round(w * 0.028);
    const subLh = Math.round(subSize * 1.3);
    const gap = Math.round(w * 0.032);

    ctx.font = 'bold ' + titleSize + 'px sans-serif';
    const titleLines = wrapLines(titleInput?.value, maxW);
    ctx.font = subSize + 'px sans-serif';
    const subLines = wrapLines(subInput?.value, maxW);

    const titleHeight = titleLines.length * titleLh;
    const subHeight = subLines.length * subLh;
    const totalHeight = titleHeight + (titleLines.length && subLines.length ? gap : 0) + subHeight;
    let y = (h - totalHeight) / 2;

    if (titleLines.length) {
      ctx.font = 'bold ' + titleSize + 'px sans-serif';
      y += titleLh / 2;
      for (const line of titleLines) {
        ctx.fillText(line, w / 2, y);
        y += titleLh;
      }
      y -= titleLh / 2;
    }

    if (titleLines.length && subLines.length) y += gap;

    if (subLines.length) {
      ctx.font = subSize + 'px sans-serif';
      y += subLh / 2;
      for (const line of subLines) {
        ctx.fillText(line, w / 2, y);
        y += subLh;
      }
    }
  }

  [titleInput, subInput, bgInput, fgInput, sizeSelect].forEach(el => {
    el?.addEventListener('input', draw);
    el?.addEventListener('change', draw);
  });
  drawBtn?.addEventListener('click', draw);
  downloadBtn?.addEventListener('click', () => {
    const a = document.createElement('a');
    a.download = 'visuel.png';
    a.href = canvas.toDataURL('image/png');
    a.click();
  });
  draw();
})();
