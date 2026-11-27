/* ============================================================
   Azure Collage Studio — Lógica de la aplicación
   ============================================================ */
(function () {
  'use strict';

  const TEMPLATES = window.CollageTemplates || [];
  if (!TEMPLATES.length) return;

  /* ---------- Utilidades ---------- */
  const $ = (sel, scope = document) => scope.querySelector(sel);
  const $$ = (sel, scope = document) => Array.from(scope.querySelectorAll(sel));
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const tplById = new Map(TEMPLATES.map((t) => [t.id, t]));

  const supportsFilter = (() => {
    try {
      return 'filter' in CanvasRenderingContext2D.prototype;
    } catch (e) {
      return false;
    }
  })();

  const GRADIENTS = [
    { name: 'Océano', colors: ['#06152e', '#10427d'] },
    { name: 'Cobalto', colors: ['#071b3d', '#1d5fd1'] },
    { name: 'Hielo', colors: ['#0a1a2e', '#0e7490'] },
    { name: 'Noche', colors: ['#080d20', '#26205e'] },
    { name: 'Marea', colors: ['#041b26', '#0b5e77'] }
  ];

  const FILTERS = {
    original: { label: 'Original', css: 'none' },
    calido: { label: 'Cálido', css: 'saturate(1.08) contrast(1.04) sepia(0.16) brightness(1.04)' },
    frio: { label: 'Frío', css: 'saturate(1.05) contrast(1.06) hue-rotate(-10deg) brightness(1.02)' },
    cine: { label: 'Cine', css: 'contrast(1.16) saturate(0.94) sepia(0.1) brightness(0.98)' },
    bn: { label: 'B/N', css: 'grayscale(1) contrast(1.1)' },
    vintage: { label: 'Vintage', css: 'sepia(0.32) contrast(0.94) saturate(0.82) brightness(1.06)' },
    vivo: { label: 'Vívido', css: 'saturate(1.38) contrast(1.12)' },
    suave: { label: 'Suave', css: 'saturate(0.92) contrast(0.94) brightness(1.07)' }
  };

  const state = {
    templateId: TEMPLATES[0].id,
    ratio: TEMPLATES[0].ratio,
    cells: [],
    bank: [],
    selected: 0,
    mode: 'move',
    gap: 12,
    pad: 22,
    radius: 18,
    filter: 'original',
    bgMode: 'gradient',
    bgGrad: 0,
    bgColor: '#0a1730',
    exportWidth: 3000,
    dropCell: -1,
    swapCell: -1
  };

  const canvas = $('#canvas');
  const ctx = canvas.getContext('2d');
  const view = { w: 0, h: 0, dpr: 1 };
  let renderQueued = false;
  let drag = null;
  let pendingCell = null;
  let busyExport = false;
  let toastTimer = 0;

  /* ---------- Helpers de estado ---------- */
  const currentTpl = () => tplById.get(state.templateId) || TEMPLATES[0];
  const emptyCell = () => ({ photo: null, zoom: 1, ox: 0, oy: 0, rot: 0 });
  const firstPhoto = () => state.cells.find((c) => c.photo);
  const filledCount = () => state.cells.filter((c) => c.photo).length;

  function exportDims() {
    let w = state.exportWidth;
    let h = Math.max(1, Math.round(w / state.ratio));
    /* Límite defensivo para navegadores con canvas pequeños */
    const MAX_SIDE = 8192;
    const MAX_PIXELS = 24000000;
    if (h > MAX_SIDE) {
      h = MAX_SIDE;
      w = Math.round(h * state.ratio);
    }
    if (w * h > MAX_PIXELS) {
      const s = Math.sqrt(MAX_PIXELS / (w * h));
      w = Math.round(w * s);
      h = Math.round(h * s);
    }
    return { w, h };
  }

  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  /* ---------- Construcción de UI ---------- */
  function buildTemplateList() {
    const list = $('#templateList');
    const frag = document.createDocumentFragment();

    TEMPLATES.forEach((tpl) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'tpl-card';
      card.dataset.id = tpl.id;
      card.title = `${tpl.name} · ${tpl.count} fotos · ${tpl.tag}`;
      card.setAttribute('aria-label', `Plantilla ${tpl.name} para ${tpl.count} fotos`);

      const thumb = document.createElement('div');
      thumb.className = 'tpl-thumb';
      tpl.cells.forEach((c) => {
        const cell = document.createElement('span');
        cell.className = 'tc' + (c.shape === 'circle' ? ' tc-circle' : '');
        cell.style.left = c.x * 100 + '%';
        cell.style.top = c.y * 100 + '%';
        cell.style.width = c.w * 100 + '%';
        cell.style.height = c.h * 100 + '%';
        thumb.appendChild(cell);
      });

      const meta = document.createElement('div');
      meta.className = 'tpl-meta';
      const name = document.createElement('span');
      name.className = 'tpl-name';
      name.textContent = tpl.name;
      const count = document.createElement('span');
      count.className = 'tpl-count';
      count.textContent = tpl.count;
      meta.append(name, count);

      card.append(thumb, meta);
      card.addEventListener('click', () => applyTemplate(tpl.id));
      frag.appendChild(card);
    });

    list.appendChild(frag);
    $('#templateTotal').textContent = TEMPLATES.length;
  }

  function buildGradients() {
    const wrap = $('#gradSwatches');
    GRADIENTS.forEach((g, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.title = g.name;
      b.setAttribute('aria-label', `Fondo ${g.name}`);
      b.style.background = `linear-gradient(140deg, ${g.colors[0]}, ${g.colors[1]})`;
      b.addEventListener('click', () => {
        state.bgMode = 'gradient';
        state.bgGrad = i;
        syncUI();
        requestRender();
      });
      wrap.appendChild(b);
    });
  }

  function buildFilterChips() {
    const wrap = $('#filterChips');
    Object.entries(FILTERS).forEach(([key, f]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.filter = key;
      b.textContent = f.label;
      b.addEventListener('click', () => {
        state.filter = key;
        syncUI();
        requestRender();
      });
      wrap.appendChild(b);
    });
  }

  /* ---------- Sincronización de UI ---------- */
  function syncUI() {
    const tpl = currentTpl();
    const filled = filledCount();
    const sel = state.selected >= 0 ? state.cells[state.selected] : null;
    const hasPhoto = !!(sel && sel.photo);

    $('#activeTemplateName').textContent = tpl.name;
    $('#activeTemplateTag').textContent = tpl.tag;
    $('#photoCounter').textContent = `${filled} / ${tpl.count}`;
    $('#progressLabel').textContent = `${filled} / ${tpl.count}`;
    $('#photoProgress').style.width = `${(filled / tpl.count) * 100}%`;
    $('#selectionLabel').textContent = hasPhoto ? `Foto ${state.selected + 1}` : 'Sin foto';
    $('#selectionTools').classList.toggle('is-disabled', !hasPhoto);

    const zoom = hasPhoto ? clamp(sel.zoom, 1, 4) : 1;
    $('#zoomRange').value = String(zoom);
    $('#zoomValue').textContent = zoom.toFixed(1) + '×';

    $$('.tpl-card').forEach((el) => {
      el.classList.toggle('active', el.dataset.id === state.templateId);
    });

    $$('#ratioGroup button').forEach((b) => {
      b.classList.toggle('active', Math.abs(parseFloat(b.dataset.ratio) - state.ratio) < 0.02);
    });

    $$('#bgModes button').forEach((b) => {
      b.classList.toggle('active', b.dataset.bg === state.bgMode);
    });
    $('#colorRow').hidden = state.bgMode !== 'color';
    $('#photoBgNote').hidden = state.bgMode !== 'photo';
    $$('#gradSwatches .swatch').forEach((s, i) => {
      s.classList.toggle('active', state.bgMode === 'gradient' && i === state.bgGrad);
    });

    $$('#filterChips .chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.filter === state.filter);
    });

    $('#emptyHint').hidden = filled > 0;
    canvas.classList.toggle('is-swap-mode', state.mode === 'swap');

    const dims = exportDims();
    $('#exportSize').textContent = `${dims.w} × ${dims.h} px`;
  }

  /* ---------- Plantillas ---------- */
  function applyTemplate(id, opts = {}) {
    const tpl = tplById.get(id);
    if (!tpl) return;

    const carried = state.cells.map((c) => c.photo).filter(Boolean).concat(state.bank);
    state.templateId = id;
    if (!opts.keepRatio) state.ratio = tpl.ratio;
    state.bank = [];
    state.cells = tpl.cells.map(() => emptyCell());

    carried.slice(0, tpl.count).forEach((photo, i) => {
      state.cells[i].photo = photo;
    });
    state.bank = carried.slice(tpl.count);

    if (state.bank.length) {
      toast(`La plantilla admite ${tpl.count} fotos. Las demás quedan guardadas al cambiar a una mayor.`);
    }

    state.selected = clamp(state.selected, 0, tpl.count - 1);
    state.dropCell = -1;
    state.swapCell = -1;
    syncUI();
    resizeCanvas();
  }

  /* ---------- Rutas de dibujo ---------- */
  function cellPath(c, rect, radius, shape) {
    c.beginPath();
    if (shape === 'circle') {
      c.ellipse(rect.x + rect.w / 2, rect.y + rect.h / 2, Math.max(0.1, rect.w / 2), Math.max(0.1, rect.h / 2), 0, 0, Math.PI * 2);
      return;
    }
    const r = Math.max(0, Math.min(radius, rect.w / 2, rect.h / 2));
    c.moveTo(rect.x + r, rect.y);
    c.lineTo(rect.x + rect.w - r, rect.y);
    c.quadraticCurveTo(rect.x + rect.w, rect.y, rect.x + rect.w, rect.y + r);
    c.lineTo(rect.x + rect.w, rect.y + rect.h - r);
    c.quadraticCurveTo(rect.x + rect.w, rect.y + rect.h, rect.x + rect.w - r, rect.y + rect.h);
    c.lineTo(rect.x + r, rect.y + rect.h);
    c.quadraticCurveTo(rect.x, rect.y + rect.h, rect.x, rect.y + rect.h - r);
    c.lineTo(rect.x, rect.y + r);
    c.quadraticCurveTo(rect.x, rect.y, rect.x + r, rect.y);
    c.closePath();
  }

  function getCellRects(W, H) {
    const tpl = currentTpl();
    const k = W / 1000;
    const pad = state.pad * k;
    const gap = state.gap * k;
    const innerW = Math.max(1, W - pad * 2);
    const innerH = Math.max(1, H - pad * 2);

    return tpl.cells.map((t) => {
      const x0 = pad + t.x * innerW;
      const y0 = pad + t.y * innerH;
      const w0 = t.w * innerW;
      const h0 = t.h * innerH;
      const gxL = t.x > 0.0005 ? gap / 2 : 0;
      const gxR = t.x + t.w < 0.9995 ? gap / 2 : 0;
      const gyT = t.y > 0.0005 ? gap / 2 : 0;
      const gyB = t.y + t.h < 0.9995 ? gap / 2 : 0;
      return {
        x: x0 + gxL,
        y: y0 + gyT,
        w: Math.max(0, w0 - gxL - gxR),
        h: Math.max(0, h0 - gyT - gyB),
        shape: t.shape
      };
    });
  }

  /* ---------- Fondo ---------- */
  function paintGradient(c, W, H) {
    const g = GRADIENTS[clamp(state.bgGrad, 0, GRADIENTS.length - 1)];
    const lg = c.createLinearGradient(0, 0, W, H);
    lg.addColorStop(0, g.colors[0]);
    lg.addColorStop(1, g.colors[1]);
    c.fillStyle = lg;
    c.fillRect(0, 0, W, H);

    const rg = c.createRadialGradient(W * 0.22, H * 0.08, 0, W * 0.22, H * 0.08, Math.max(W, H) * 0.75);
    rg.addColorStop(0, 'rgba(120,190,255,0.18)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg;
    c.fillRect(0, 0, W, H);
  }

  function drawBackground(c, W, H, k) {
    if (state.bgMode === 'photo') {
      const p = firstPhoto();
      if (p) {
        const img = p.photo.img;
        const s = Math.max(W / img.width, H / img.height) * 1.18;
        const dw = img.width * s;
        const dh = img.height * s;
        c.save();
        if (supportsFilter) {
          c.filter = `blur(${Math.max(14, 58 * k)}px) saturate(1.12) brightness(0.6)`;
        }
        c.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
        c.restore();
        const og = c.createLinearGradient(0, 0, W, H);
        og.addColorStop(0, 'rgba(4,10,24,0.5)');
        og.addColorStop(1, 'rgba(6,18,44,0.66)');
        c.fillStyle = og;
        c.fillRect(0, 0, W, H);
      } else {
        paintGradient(c, W, H);
      }
    } else if (state.bgMode === 'color') {
      c.fillStyle = state.bgColor;
      c.fillRect(0, 0, W, H);
      const rg = c.createRadialGradient(W * 0.5, H * 0.08, 0, W * 0.5, H * 0.08, Math.max(W, H) * 0.85);
      rg.addColorStop(0, 'rgba(90,160,255,0.14)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = rg;
      c.fillRect(0, 0, W, H);
    } else {
      paintGradient(c, W, H);
    }

    const vg = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.3)');
    c.fillStyle = vg;
    c.fillRect(0, 0, W, H);
  }

  /* ---------- Celdas ---------- */
  function drawEmpty(c, rect, k, index) {
    const g = c.createLinearGradient(rect.x, rect.y, rect.x + rect.w, rect.y + rect.h);
    g.addColorStop(0, 'rgba(72,124,214,0.17)');
    g.addColorStop(1, 'rgba(28,58,118,0.06)');
    c.fillStyle = g;
    c.fillRect(rect.x, rect.y, rect.w, rect.h);

    const s = Math.min(rect.w, rect.h);
    const iconS = clamp(s * 0.22, 14, 46 * k + 16);
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2 - (s > 110 ? 6 * k + 4 : 0);

    c.strokeStyle = 'rgba(150,195,255,0.42)';
    c.lineWidth = Math.max(1.4, 1.7 * k);
    c.beginPath();
    c.arc(cx, cy, iconS / 2, 0, Math.PI * 2);
    c.stroke();
    const arm = iconS * 0.22;
    c.beginPath();
    c.moveTo(cx - arm, cy);
    c.lineTo(cx + arm, cy);
    c.moveTo(cx, cy - arm);
    c.lineTo(cx, cy + arm);
    c.stroke();

    if (rect.w > 68 && rect.h > 60) {
      c.fillStyle = 'rgba(158,200,255,0.52)';
      c.font = `600 ${clamp(11 * k + 5, 10, 15)}px ${getComputedStyle(document.body).fontFamily}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(`Foto ${index + 1}`, cx, cy + iconS * 0.82);
    }
  }

  function drawPhoto(c, cell, rect, k) {
    const img = cell.photo.img;
    const rot = ((cell.rot % 360) + 360) % 360;
    const rad = (rot * Math.PI) / 180;
    const sideways = rot === 90 || rot === 270;

    const base = Math.max(
      rect.w / (sideways ? img.height : img.width),
      rect.h / (sideways ? img.width : img.height)
    );
    const zoom = clamp(cell.zoom, 1, 4);
    const scale = base * zoom;
    const dw = img.width * scale;
    const dh = img.height * scale;
    const vw = sideways ? dh : dw;
    const vh = sideways ? dw : dh;

    const maxX = Math.max(0, (vw - rect.w) / 2) / rect.w;
    const maxY = Math.max(0, (vh - rect.h) / 2) / rect.h;
    cell.ox = clamp(cell.ox, -maxX, maxX);
    cell.oy = clamp(cell.oy, -maxY, maxY);

    const cx = rect.x + rect.w / 2 + cell.ox * rect.w;
    const cy = rect.y + rect.h / 2 + cell.oy * rect.h;

    c.save();
    c.translate(cx, cy);
    c.rotate(rad);
    if (supportsFilter) c.filter = (FILTERS[state.filter] || FILTERS.original).css;
    c.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    if (supportsFilter) c.filter = 'none';
    c.restore();
  }

  function drawCell(c, cell, tplCell, rect, k, index) {
    if (rect.w <= 0.5 || rect.h <= 0.5) return;
    const radius = state.radius * k;

    c.save();
    cellPath(c, rect, radius, tplCell.shape);
    c.clip();
    c.fillStyle = 'rgba(9,20,40,0.92)';
    c.fillRect(rect.x, rect.y, rect.w, rect.h);

    if (cell.photo) {
      drawPhoto(c, cell, rect, k);
    } else {
      drawEmpty(c, rect, k, index);
    }
    c.restore();

    c.save();
    cellPath(c, rect, radius, tplCell.shape);
    c.strokeStyle = 'rgba(255,255,255,0.1)';
    c.lineWidth = Math.max(1, 1.1 * k);
    c.stroke();
    c.restore();
  }

  function drawHighlight(c, rect, shape, k, color, fill, dashed) {
    if (!rect || rect.w <= 0) return;
    c.save();
    cellPath(c, rect, state.radius * k, shape);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    c.strokeStyle = color;
    c.lineWidth = Math.max(2, 2.2 * k);
    if (dashed) c.setLineDash([6 * k, 6 * k]);
    c.stroke();
    c.restore();
  }

  function drawSelection(c, rect, shape, k) {
    const pad = Math.max(2, 2 * k);
    const expanded = { x: rect.x - pad, y: rect.y - pad, w: rect.w + pad * 2, h: rect.h + pad * 2 };
    c.save();
    cellPath(c, expanded, state.radius * k + pad, shape);
    c.strokeStyle = '#64b5ff';
    c.lineWidth = Math.max(2, 2.2 * k);
    c.shadowColor = 'rgba(70,165,255,0.9)';
    c.shadowBlur = 14 * k;
    c.stroke();
    c.restore();
  }

  /* ---------- Escena ---------- */
  function drawScene(c, W, H, opts = {}) {
    const tpl = currentTpl();
    const k = W / 1000;
    c.save();
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';

    drawBackground(c, W, H, k);

    const rects = getCellRects(W, H);
    rects.forEach((rect, i) => {
      drawCell(c, state.cells[i], tpl.cells[i], rect, k, i);
    });

    if (opts.interactive) {
      if (state.dropCell >= 0 && rects[state.dropCell]) {
        drawHighlight(c, rects[state.dropCell], tpl.cells[state.dropCell].shape, k, 'rgba(130,205,255,0.85)', 'rgba(70,160,255,0.18)', true);
      }
      if (state.swapCell >= 0 && rects[state.swapCell]) {
        drawHighlight(c, rects[state.swapCell], tpl.cells[state.swapCell].shape, k, 'rgba(120,225,255,0.95)', 'rgba(34,211,238,0.16)', true);
      }
      if (state.selected >= 0 && rects[state.selected]) {
        drawSelection(c, rects[state.selected], tpl.cells[state.selected].shape, k);
      }
    }

    c.restore();
  }

  function render() {
    if (!view.w || !view.h) return;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);
    drawScene(ctx, view.w, view.h, { interactive: true });
  }

  function requestRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
      renderQueued = false;
      render();
    });
  }

  /* ---------- Dimensiones del lienzo ---------- */
  function resizeCanvas() {
    const fit = $('#canvasFit');
    const availW = Math.max(140, fit.clientWidth - 18);
    const availH = Math.max(140, fit.clientHeight - 18);

    let w = availW;
    let h = w / state.ratio;
    if (h > availH) {
      h = availH;
      w = h * state.ratio;
    }
    w = Math.max(120, Math.floor(w));
    h = Math.max(120, Math.round(w / state.ratio));
    if (h > availH) {
      h = Math.floor(availH);
      w = Math.round(h * state.ratio);
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    view.w = w;
    view.h = h;
    view.dpr = dpr;
    render();
  }

  /* ---------- Interacción con el lienzo ---------- */
  function pointFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function cellAtPoint(pt) {
    const rects = getCellRects(view.w, view.h);
    const tpl = currentTpl();
    for (let i = rects.length - 1; i >= 0; i--) {
      const r = rects[i];
      if (r.w <= 0 || r.h <= 0) continue;
      if (tpl.cells[i].shape === 'circle') {
        const nx = (pt.x - (r.x + r.w / 2)) / (r.w / 2);
        const ny = (pt.y - (r.y + r.h / 2)) / (r.h / 2);
        if (nx * nx + ny * ny <= 1) return i;
      } else if (pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h) {
        return i;
      }
    }
    return -1;
  }

  function setZoom(z) {
    if (state.selected < 0) return;
    const cell = state.cells[state.selected];
    if (!cell || !cell.photo) return;
    cell.zoom = clamp(z, 1, 4);
    $('#zoomRange').value = String(cell.zoom);
    $('#zoomValue').textContent = cell.zoom.toFixed(1) + '×';
    requestRender();
  }

  function rotateSelected() {
    const cell = state.cells[state.selected];
    if (!cell || !cell.photo) return;
    cell.rot = (cell.rot + 90) % 360;
    cell.ox = 0;
    cell.oy = 0;
    requestRender();
    toast('Foto rotada 90°');
  }

  function resetSelected() {
    const cell = state.cells[state.selected];
    if (!cell || !cell.photo) return;
    cell.zoom = 1;
    cell.ox = 0;
    cell.oy = 0;
    cell.rot = 0;
    syncUI();
    requestRender();
    toast('Encuadre restablecido');
  }

  function removeSelected() {
    const cell = state.cells[state.selected];
    if (!cell || !cell.photo) return;
    state.cells[state.selected] = emptyCell();
    syncUI();
    requestRender();
    toast('Foto quitada');
  }

  function swapCells(from, to) {
    if (from === to) return;
    const a = state.cells[from];
    const b = state.cells[to];
    const tmp = a.photo;
    a.photo = b.photo;
    b.photo = tmp;
    [a, b].forEach((c) => {
      c.zoom = 1;
      c.ox = 0;
      c.oy = 0;
      c.rot = 0;
    });
    state.selected = to;
    syncUI();
    requestRender();
    toast('Fotos intercambiadas');
  }

  function initCanvasEvents() {
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const pt = pointFromEvent(e);
      const idx = cellAtPoint(pt);
      if (idx < 0) {
        state.selected = -1;
        syncUI();
        requestRender();
        return;
      }

      state.selected = idx;
      const cell = state.cells[idx];

      if (!cell.photo) {
        drag = { mode: 'empty', idx, startX: pt.x, startY: pt.y, moved: false };
        syncUI();
        requestRender();
        return;
      }

      if (state.mode === 'swap') {
        drag = { mode: 'swap', from: idx, startX: pt.x, startY: pt.y };
        state.swapCell = idx;
        if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
        syncUI();
        requestRender();
        return;
      }

      const rect = getCellRects(view.w, view.h)[idx];
      drag = { mode: 'pan', idx, startX: pt.x, startY: pt.y, ox: cell.ox, oy: cell.oy, rect };
      canvas.classList.add('is-panning');
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
      syncUI();
      requestRender();
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const pt = pointFromEvent(e);

      if (drag.mode === 'pan') {
        const cell = state.cells[drag.idx];
        cell.ox = drag.ox + (pt.x - drag.startX) / drag.rect.w;
        cell.oy = drag.oy + (pt.y - drag.startY) / drag.rect.h;
        requestRender();
      } else if (drag.mode === 'empty') {
        if (Math.abs(pt.x - drag.startX) + Math.abs(pt.y - drag.startY) > 6) drag.moved = true;
      } else if (drag.mode === 'swap') {
        const over = cellAtPoint(pt);
        state.swapCell = over >= 0 ? over : drag.from;
        requestRender();
      }
    });

    canvas.addEventListener('pointerup', (e) => {
      if (!drag) return;
      const pt = pointFromEvent(e);
      const d = drag;
      drag = null;
      canvas.classList.remove('is-panning');

      if (d.mode === 'empty') {
        if (!d.moved) openPicker(d.idx);
        return;
      }

      if (d.mode === 'swap') {
        const target = cellAtPoint(pt);
        state.swapCell = -1;
        if (target >= 0 && target !== d.from) {
          swapCells(d.from, target);
        } else {
          syncUI();
          requestRender();
        }
      }
    });

    canvas.addEventListener('pointercancel', () => {
      drag = null;
      state.swapCell = -1;
      canvas.classList.remove('is-panning');
      syncUI();
      requestRender();
    });

    canvas.addEventListener('wheel', (e) => {
      if (state.selected < 0) return;
      const cell = state.cells[state.selected];
      if (!cell || !cell.photo) return;
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0015);
      setZoom(cell.zoom * factor);
    }, { passive: false });

    canvas.addEventListener('dblclick', (e) => {
      const idx = cellAtPoint(pointFromEvent(e));
      if (idx >= 0) openPicker(idx);
    });

    document.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'select' || tag === 'textarea') return;

      if (e.key === 'Escape') {
        state.selected = -1;
        syncUI();
        requestRender();
        return;
      }
      if (state.selected < 0) return;
      const cell = state.cells[state.selected];
      if (!cell || !cell.photo) return;

      const step = e.shiftKey ? 0.04 : 0.012;
      if (e.key === 'ArrowLeft') {
        cell.ox -= step;
        e.preventDefault();
        requestRender();
      } else if (e.key === 'ArrowRight') {
        cell.ox += step;
        e.preventDefault();
        requestRender();
      } else if (e.key === 'ArrowUp') {
        cell.oy -= step;
        e.preventDefault();
        requestRender();
      } else if (e.key === 'ArrowDown') {
        cell.oy += step;
        e.preventDefault();
        requestRender();
      } else if (e.key === '+' || e.key === '=') {
        setZoom(cell.zoom + 0.1);
      } else if (e.key === '-' || e.key === '_') {
        setZoom(cell.zoom - 0.1);
      } else if (e.key === 'r' || e.key === 'R') {
        rotateSelected();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        removeSelected();
      }
    });
  }

  /* ---------- Carga de archivos ---------- */
  function openPicker(cellIndex = null) {
    pendingCell = cellIndex;
    $('#fileInput').click();
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('No se pudo cargar la imagen'));
      img.src = src;
    });
  }

  function assignPhotos(items, startIdx = null) {
    const n = state.cells.length;
    const order = [];

    if (startIdx != null && startIdx >= 0 && startIdx < n) {
      for (let s = 0; s < n; s++) order.push((startIdx + s) % n);
    } else {
      const start = state.selected >= 0 ? state.selected : 0;
      for (let s = 0; s < n; s++) {
        const i = (start + s) % n;
        if (!state.cells[i].photo) order.push(i);
      }
      for (let s = 0; s < n; s++) {
        const i = (start + s) % n;
        if (state.cells[i].photo && !order.includes(i)) order.push(i);
      }
    }

    let first = -1;
    items.forEach((item, k) => {
      const idx = order[k];
      if (idx == null) return;
      if (first < 0) first = idx;
      state.cells[idx] = { photo: item, zoom: 1, ox: 0, oy: 0, rot: 0 };
    });

    if (first >= 0) state.selected = first;
    syncUI();
    requestRender();
  }

  async function loadFiles(fileList, startIdx = null) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) {
      toast('Solo se admiten archivos de imagen.');
      return;
    }

    const limit = state.cells.length;
    const items = [];
    for (const file of files.slice(0, limit)) {
      try {
        const url = URL.createObjectURL(file);
        const img = await loadImage(url);
        items.push({ img, name: file.name, src: url });
      } catch (err) {
        /* archivo no válido: se ignora */
      }
    }

    if (!items.length) {
      toast('No se pudieron cargar las fotos.');
      return;
    }

    assignPhotos(items, startIdx);
    let msg = `${items.length} foto${items.length === 1 ? '' : 's'} añadida${items.length === 1 ? '' : 's'}`;
    if (files.length > limit) msg += ` · límite de ${limit} en esta plantilla`;
    toast(msg);
  }

  /* ---------- Imágenes de demostración ---------- */
  function hexToRgba(hex, alpha) {
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    const num = parseInt(h, 16);
    return `rgba(${(num >> 16) & 255},${(num >> 8) & 255},${num & 255},${alpha})`;
  }

  function makeDemoArt(i) {
    const W = 900;
    const H = 675;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');

    const palettes = [
      ['#071a3a', '#0f4c8a', '#67d6ff'],
      ['#0b1030', '#3b2f8f', '#a5b4fc'],
      ['#052430', '#0e6f8a', '#7ff0e2'],
      ['#170f33', '#5b21b6', '#e9d5ff'],
      ['#08203d', '#1d4ed8', '#93c5fd'],
      ['#0a1f24', '#0f766e', '#99f6e4'],
      ['#2a1206', '#b45309', '#fde68a'],
      ['#2a0a1a', '#be185d', '#fbcfe8'],
      ['#0b2416', '#15803d', '#bbf7d0'],
      ['#1f1405', '#a16207', '#fef3c7'],
      ['#081b33', '#0369a1', '#bae6fd'],
      ['#1a1030', '#9d174d', '#fbcfe8']
    ];
    const p = palettes[i % palettes.length];

    const lg = g.createLinearGradient(0, 0, W, H);
    lg.addColorStop(0, p[0]);
    lg.addColorStop(0.55, p[1]);
    lg.addColorStop(1, p[0]);
    g.fillStyle = lg;
    g.fillRect(0, 0, W, H);

    const gx = W * (0.2 + ((i * 37) % 60) / 100);
    const gy = H * (0.15 + ((i * 53) % 50) / 100);
    const rg = g.createRadialGradient(gx, gy, 0, gx, gy, W * 0.55);
    rg.addColorStop(0, hexToRgba(p[2], 0.55));
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, W, H);

    g.beginPath();
    g.arc(gx, gy, W * 0.075, 0, Math.PI * 2);
    g.fillStyle = hexToRgba(p[2], 0.45);
    g.fill();

    g.save();
    for (let n = 0; n < 4; n++) {
      const r = W * (0.12 + n * 0.09);
      const ox = W * (0.5 + Math.sin(i * 1.7 + n) * 0.28);
      const oy = H * (0.5 + Math.cos(i * 1.3 + n) * 0.28);
      g.beginPath();
      g.arc(ox, oy, r, 0, Math.PI * 2);
      g.strokeStyle = hexToRgba(p[2], 0.16 + n * 0.05);
      g.lineWidth = 2 + n;
      g.stroke();
    }
    for (let w = 0; w < 5; w++) {
      g.beginPath();
      const y0 = H * (0.55 + w * 0.08);
      g.moveTo(0, y0);
      for (let x = 0; x <= W; x += 30) {
        g.lineTo(x, y0 + Math.sin((x / W) * 6 + i + w) * 16);
      }
      g.strokeStyle = hexToRgba(p[2], 0.3);
      g.lineWidth = 1.6;
      g.stroke();
    }

    g.fillStyle = 'rgba(2,8,20,0.35)';
    g.beginPath();
    g.moveTo(0, H * 0.82);
    for (let x = 0; x <= W; x += 20) {
      g.lineTo(x, H * 0.82 + Math.sin(x / 90 + i) * 22 + Math.sin(x / 37 + i * 2) * 9);
    }
    g.lineTo(W, H);
    g.lineTo(0, H);
    g.closePath();
    g.fill();
    g.restore();

    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.85);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);

    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.font = '700 38px "Segoe UI", system-ui, sans-serif';
    g.fillText(`FOTO ${String(i + 1).padStart(2, '0')}`, 42, H - 46);
    g.fillStyle = 'rgba(255,255,255,0.48)';
    g.font = '600 16px "Segoe UI", system-ui, sans-serif';
    g.fillText('AZURE COLLAGE · DEMO', 42, H - 20);

    return c.toDataURL('image/png');
  }

  async function loadDemo() {
    const buttons = [$('#demoBtn'), $('#emptyDemo')].filter(Boolean);
    buttons.forEach((b) => b.classList.add('is-busy'));
    try {
      const count = state.cells.length;
      const items = [];
      for (let i = 0; i < count; i++) {
        const dataUrl = makeDemoArt(i);
        const img = await loadImage(dataUrl);
        items.push({ img, name: `demo-${i + 1}.png`, src: dataUrl, demo: true });
      }
      state.cells = state.cells.map((_, i) => ({
        photo: items[i] || null,
        zoom: 1,
        ox: 0,
        oy: 0,
        rot: 0
      }));
      state.bank = [];
      state.selected = 0;
      syncUI();
      requestRender();
      toast('Demo lista. Sube tus fotos para reemplazar cada celda.');
    } catch (err) {
      toast('No se pudo generar la demo.');
    } finally {
      buttons.forEach((b) => b.classList.remove('is-busy'));
    }
  }

  function clearAll() {
    if (!filledCount()) {
      toast('No hay fotos que quitar.');
      return;
    }
    if (!window.confirm('¿Quitar todas las fotos del collage?')) return;
    state.cells = state.cells.map(() => emptyCell());
    state.bank = [];
    state.selected = 0;
    syncUI();
    requestRender();
    toast('Lienzo vacío');
  }

  /* ---------- Exportar PNG ---------- */
  async function downloadPNG() {
    if (busyExport) return;
    busyExport = true;
    const buttons = [$('#downloadTop'), $('#downloadSide')];
    buttons.forEach((b) => {
      b.disabled = true;
      b.classList.add('is-busy');
    });

    try {
      const dims = exportDims();
      const out = document.createElement('canvas');
      out.width = dims.w;
      out.height = dims.h;
      const octx = out.getContext('2d');
      drawScene(octx, dims.w, dims.h, { interactive: false });

      const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Sin blob');

      const tpl = currentTpl();
      const slug = tpl.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-');
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `azure-collage-${slug}-${dims.w}px-${stamp}.png`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);

      toast(`PNG descargado · ${dims.w} × ${dims.h} px`);
    } catch (err) {
      toast('No se pudo exportar el collage. Inténtalo de nuevo.');
    } finally {
      busyExport = false;
      buttons.forEach((b) => {
        b.disabled = false;
        b.classList.remove('is-busy');
      });
    }
  }

  /* ---------- Arrastrar y soltar archivos ---------- */
  function initDropZone() {
    const area = $('#canvasArea');
    let depth = 0;

    area.addEventListener('dragenter', (e) => {
      if (!e.dataTransfer) return;
      e.preventDefault();
      depth++;
      area.classList.add('is-dragging');
    });

    area.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      const idx = cellAtPoint(pointFromEvent(e));
      if (idx !== state.dropCell) {
        state.dropCell = idx;
        requestRender();
      }
    });

    area.addEventListener('dragleave', () => {
      depth = Math.max(0, depth - 1);
      if (depth === 0) {
        area.classList.remove('is-dragging');
        state.dropCell = -1;
        requestRender();
      }
    });

    area.addEventListener('drop', (e) => {
      e.preventDefault();
      depth = 0;
      area.classList.remove('is-dragging');
      const idx = cellAtPoint(pointFromEvent(e));
      state.dropCell = -1;
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        loadFiles(e.dataTransfer.files, idx >= 0 ? idx : null);
      }
      requestRender();
    });

    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => e.preventDefault());
  }

  /* ---------- Inicialización ---------- */
  function init() {
    buildTemplateList();
    buildGradients();
    buildFilterChips();
    state.cells = currentTpl().cells.map(() => emptyCell());
    syncUI();

    $('#addPhotosTop').addEventListener('click', () => openPicker(null));
    $('#addPhotosSide').addEventListener('click', () => openPicker(null));
    $('#emptyUpload').addEventListener('click', () => openPicker(null));
    $('#emptyDemo').addEventListener('click', loadDemo);
    $('#demoBtn').addEventListener('click', loadDemo);
    $('#clearBtn').addEventListener('click', clearAll);
    $('#downloadTop').addEventListener('click', downloadPNG);
    $('#downloadSide').addEventListener('click', downloadPNG);

    $('#fileInput').addEventListener('change', (e) => {
      const files = e.target.files;
      const start = pendingCell;
      pendingCell = null;
      if (files && files.length) loadFiles(files, start);
      e.target.value = '';
    });

    $$('#ratioGroup button').forEach((b) => {
      b.addEventListener('click', () => {
        state.ratio = parseFloat(b.dataset.ratio);
        syncUI();
        resizeCanvas();
      });
    });

    $$('#bgModes button').forEach((b) => {
      b.addEventListener('click', () => {
        state.bgMode = b.dataset.bg;
        syncUI();
        requestRender();
      });
    });

    $('#bgColorInput').addEventListener('input', (e) => {
      state.bgColor = e.target.value;
      state.bgMode = 'color';
      syncUI();
      requestRender();
    });

    const bindRange = (id, key) => {
      const el = $(id);
      const label = $('#' + id.replace('#', '').replace('Range', 'Val'));
      el.addEventListener('input', () => {
        state[key] = parseFloat(el.value);
        if (label) label.textContent = `${state[key]} px`;
        requestRender();
      });
    };
    bindRange('#gapRange', 'gap');
    bindRange('#padRange', 'pad');
    bindRange('#radiusRange', 'radius');

    $('#zoomRange').addEventListener('input', (e) => setZoom(parseFloat(e.target.value)));
    $('#zoomInBtn').addEventListener('click', () => {
      const cell = state.cells[state.selected];
      setZoom((cell ? cell.zoom : 1) + 0.1);
    });
    $('#zoomOutBtn').addEventListener('click', () => {
      const cell = state.cells[state.selected];
      setZoom((cell ? cell.zoom : 1) - 0.1);
    });
    $('#rotateBtn').addEventListener('click', rotateSelected);
    $('#resetPhotoBtn').addEventListener('click', resetSelected);
    $('#removePhotoBtn').addEventListener('click', removeSelected);

    $$('#modeSwitch button').forEach((b) => {
      b.addEventListener('click', () => {
        state.mode = b.dataset.mode;
        $$('#modeSwitch button').forEach((x) => x.classList.toggle('active', x === b));
        canvas.classList.toggle('is-swap-mode', state.mode === 'swap');
        if (state.mode === 'move') state.swapCell = -1;
        requestRender();
      });
    });

    $('#resSelect').addEventListener('change', (e) => {
      state.exportWidth = parseInt(e.target.value, 10) || 3000;
      syncUI();
    });

    document.addEventListener('paste', (e) => {
      if (!e.clipboardData || !e.clipboardData.items) return;
      const files = [];
      for (const item of e.clipboardData.items) {
        if (item.type && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) files.push(file);
        }
      }
      if (files.length) {
        e.preventDefault();
        loadFiles(files, state.selected >= 0 ? state.selected : null);
      }
    });

    initCanvasEvents();
    initDropZone();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => resizeCanvas());
      ro.observe($('#canvasFit'));
    }
    window.addEventListener('resize', () => resizeCanvas());

    resizeCanvas();
    setTimeout(resizeCanvas, 120);
  }

  init();

})();
