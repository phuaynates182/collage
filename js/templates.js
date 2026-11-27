/* ============================================================
   Azure Collage Studio — Definiciones de plantillas
   Cada plantilla usa coordenadas normalizadas (0..1).
   ============================================================ */
(function () {
  'use strict';

  const r4 = (n) => Math.round(n * 10000) / 10000;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* PRNG determinista para que cada mosaico sea siempre igual */
  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function grid(cols, rows, shape) {
    const cells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = {
          x: r4(c / cols),
          y: r4(r / rows),
          w: r4(1 / cols),
          h: r4(1 / rows)
        };
        if (shape) cell.shape = shape;
        cells.push(cell);
      }
    }
    return cells;
  }

  /* Mosaico tipo "guillotina": divide siempre el bloque más grande.
     Produce collages variados pero siempre con el número exacto de fotos. */
  function mosaic(count, seed) {
    const rng = mulberry32(seed);
    let rects = [{ x: 0, y: 0, w: 1, h: 1 }];
    let guard = 0;

    while (rects.length < count && guard++ < 2000) {
      rects.sort((a, b) => b.w * b.h - a.w * a.h);
      const pool = Math.min(3, rects.length);
      const pick = Math.floor(rng() * pool);
      const r = rects.splice(pick, 1)[0];
      const horizontal = Math.abs(r.w - r.h) < 0.015 ? rng() > 0.5 : r.w > r.h;
      const ratio = 0.36 + rng() * 0.28;

      if (horizontal) {
        const w1 = r.w * ratio;
        rects.push({ x: r.x, y: r.y, w: w1, h: r.h });
        rects.push({ x: r.x + w1, y: r.y, w: r.w - w1, h: r.h });
      } else {
        const h1 = r.h * ratio;
        rects.push({ x: r.x, y: r.y, w: r.w, h: h1 });
        rects.push({ x: r.x, y: r.y + h1, w: r.w, h: r.h - h1 });
      }
    }

    rects.sort((a, b) => {
      if (Math.abs(a.y - b.y) > 0.02) return a.y - b.y;
      return a.x - b.x;
    });

    return rects.map((r) => ({ x: r4(r.x), y: r4(r.y), w: r4(r.w), h: r4(r.h) }));
  }

  /* 1 foto grande a la izquierda + 4 apiladas a la derecha */
  function cine5() {
    const cells = [{ x: 0, y: 0, w: 0.62, h: 1 }];
    for (let i = 0; i < 4; i++) {
      cells.push({ x: 0.62, y: r4(i * 0.25), w: 0.38, h: 0.25 });
    }
    return cells;
  }

  /* Una foto central rodeada de 8 fotos circulares */
  function orbit9() {
    const cells = [{ x: 0.28, y: 0.28, w: 0.44, h: 0.44, shape: 'circle' }];
    const size = 0.2;
    const radius = 0.37;
    for (let i = 0; i < 8; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 4;
      const cx = 0.5 + Math.cos(angle) * radius;
      const cy = 0.5 + Math.sin(angle) * radius;
      cells.push({
        x: r4(clamp(cx - size / 2, 0, 1 - size)),
        y: r4(clamp(cy - size / 2, 0, 1 - size)),
        w: size,
        h: size,
        shape: 'circle'
      });
    }
    return cells;
  }

  /* --- Estilos diagonales inspirados en collages de equipo --- */
  function equipo6() {
    return [
      { x: 0,    y: 0,    w: 0.40, h: 0.42, poly: [[0, 0], [1, 0], [0.88, 1], [0, 1]] },
      { x: 0.41, y: 0.03, w: 0.30, h: 0.52, poly: [[0.10, 0], [1, 0], [0.90, 1], [0, 1]] },
      { x: 0.72, y: 0,    w: 0.28, h: 0.46, poly: [[0.12, 0], [1, 0], [1, 1], [0, 1]] },
      { x: 0,    y: 0.72, w: 0.40, h: 0.28, poly: [[0, 0], [0.88, 0], [1, 1], [0, 1]] },
      { x: 0.41, y: 0.55, w: 0.30, h: 0.45, poly: [[0, 0], [0.90, 0], [1, 1], [0.10, 1]] },
      { x: 0.72, y: 0.48, w: 0.28, h: 0.52, poly: [[0, 0], [1, 0], [1, 1], [0.10, 1]] }
    ];
  }

  function diagonal7() {
    return [
      { x: 0,    y: 0,    w: 0.31, h: 0.38, poly: [[0, 0], [1, 0], [0.85, 1], [0, 1]] },
      { x: 0,    y: 0.40, w: 0.31, h: 0.38, poly: [[0, 0], [0.85, 0], [1, 1], [0, 1]] },
      { x: 0.33, y: 0.02, w: 0.32, h: 0.50, poly: [[0.08, 0], [1, 0], [0.92, 1], [0, 1]] },
      { x: 0.33, y: 0.54, w: 0.32, h: 0.24, poly: [[0, 0], [0.92, 0], [1, 1], [0.08, 1]] },
      { x: 0.67, y: 0,    w: 0.33, h: 0.24, poly: [[0.12, 0], [1, 0], [1, 1], [0, 1]] },
      { x: 0.67, y: 0.26, w: 0.33, h: 0.24, poly: [[0, 0], [1, 0], [0.88, 1], [0, 1]] },
      { x: 0.67, y: 0.52, w: 0.33, h: 0.26, poly: [[0, 0], [0.88, 0], [1, 1], [0, 1]] }
    ];
  }

  function dinamico8() {
    return [
      { x: 0,     y: 0.17, w: 0.235, h: 0.38, poly: [[0, 0], [1, 0], [0.90, 1], [0, 1]] },
      { x: 0.245, y: 0.17, w: 0.235, h: 0.38, poly: [[0.10, 0], [1, 0], [1, 1], [0, 1]] },
      { x: 0.49,  y: 0.17, w: 0.235, h: 0.38, poly: [[0, 0], [0.90, 0], [1, 1], [0, 1]] },
      { x: 0.735, y: 0.17, w: 0.265, h: 0.38, poly: [[0.10, 0], [1, 0], [0.90, 1], [0, 1]] },
      { x: 0,     y: 0.57, w: 0.235, h: 0.40, poly: [[0, 0], [0.90, 0], [1, 1], [0, 1]] },
      { x: 0.245, y: 0.57, w: 0.235, h: 0.40, poly: [[0, 0], [1, 0], [0.90, 1], [0, 1]] },
      { x: 0.49,  y: 0.57, w: 0.235, h: 0.40, poly: [[0.10, 0], [1, 0], [1, 1], [0, 1]] },
      { x: 0.735, y: 0.57, w: 0.265, h: 0.40, poly: [[0, 0], [0.90, 0], [1, 1], [0.10, 1]] }
    ];
  }

  function poster5() {
    return [
      { x: 0,    y: 0,    w: 0.52, h: 0.62, poly: [[0, 0], [1, 0], [0.90, 1], [0, 1]] },
      { x: 0.54, y: 0,    w: 0.21, h: 0.30, poly: [[0.12, 0], [1, 0], [1, 1], [0, 1]] },
      { x: 0.77, y: 0,    w: 0.23, h: 0.30, poly: [[0.10, 0], [1, 0], [0.90, 1], [0, 1]] },
      { x: 0.54, y: 0.32, w: 0.21, h: 0.30, poly: [[0, 0], [1, 0], [1, 1], [0.10, 1]] },
      { x: 0.77, y: 0.32, w: 0.23, h: 0.30, poly: [[0, 0], [0.90, 0], [1, 1], [0, 1]] }
    ];
  }

  function diagonal9() {
    return [
      { x: 0,    y: 0,    w: 0.31, h: 0.24, poly: [[0, 0], [1, 0], [0.85, 1], [0, 1]] },
      { x: 0.33, y: 0,    w: 0.32, h: 0.24, poly: [[0.10, 0], [1, 0], [1, 1], [0, 1]] },
      { x: 0.67, y: 0,    w: 0.33, h: 0.24, poly: [[0, 0], [0.90, 0], [1, 1], [0, 1]] },
      { x: 0,    y: 0.26, w: 0.31, h: 0.24, poly: [[0, 0], [0.85, 0], [1, 1], [0, 1]] },
      { x: 0.33, y: 0.26, w: 0.32, h: 0.24, poly: [[0, 0], [1, 0], [0.90, 1], [0, 1]] },
      { x: 0.67, y: 0.26, w: 0.33, h: 0.24, poly: [[0.10, 0], [1, 0], [1, 1], [0, 1]] },
      { x: 0,    y: 0.52, w: 0.31, h: 0.24, poly: [[0, 0], [1, 0], [0.85, 1], [0, 1]] },
      { x: 0.33, y: 0.52, w: 0.32, h: 0.24, poly: [[0.10, 0], [1, 0], [0.90, 1], [0, 1]] },
      { x: 0.67, y: 0.52, w: 0.33, h: 0.24, poly: [[0, 0], [1, 0], [1, 1], [0.10, 1]] }
    ];
  }

  const TEMPLATES = [
    { id: 'equipo',      name: 'Equipo',      count: 6,  ratio: 16 / 9, tag: 'Cortes diagonales', cells: equipo6(),   gold: true, isNew: true, titleZone: { x: 0.015, y: 0.44, w: 0.375, h: 0.25 } },
    { id: 'diagonal-7',  name: 'Diagonal',    count: 7,  ratio: 16 / 9, tag: 'Editorial',         cells: diagonal7(), gold: true, isNew: true, titleZone: { x: 0.02, y: 0.82, w: 0.70, h: 0.15 } },
    { id: 'dinamico-8',  name: 'Dinámico',    count: 8,  ratio: 16 / 9, tag: '4 × 2',             cells: dinamico8(), gold: true, isNew: true, titleZone: { x: 0.02, y: 0.02, w: 0.66, h: 0.13 } },
    { id: 'poster-5',    name: 'Póster',      count: 5,  ratio: 16 / 9, tag: 'Hero + 4',          cells: poster5(),   gold: true, isNew: true, titleZone: { x: 0.02, y: 0.66, w: 0.72, h: 0.30 } },
    { id: 'diagonal-9',  name: 'Diagonal 9',  count: 9,  ratio: 1,      tag: '3 × 3',             cells: diagonal9(), gold: true, isNew: true, titleZone: { x: 0.02, y: 0.80, w: 0.70, h: 0.17 } },
    { id: 'cine',        name: 'Cine',        count: 5,  ratio: 0.8,    tag: '1 grande + 4', cells: cine5() },
    { id: 'reticula',    name: 'Retícula',    count: 6,  ratio: 1.5,    tag: '3 × 2',        cells: grid(3, 2) },
    { id: 'mosaico-7',   name: 'Mosaico',     count: 7,  ratio: 1,      tag: 'Asimétrico',   cells: mosaic(7, 701) },
    { id: 'panorama',    name: 'Panorama',    count: 8,  ratio: 16 / 9, tag: '4 × 2',        cells: grid(4, 2) },
    { id: 'clasico',     name: 'Clásico',     count: 9,  ratio: 1,      tag: '3 × 3',        cells: grid(3, 3) },
    { id: 'luna',        name: 'Luna',        count: 9,  ratio: 1,      tag: 'Círculos',     cells: grid(3, 3, 'circle') },
    { id: 'orbita',      name: 'Órbita',      count: 9,  ratio: 1,      tag: 'Radial',       cells: orbit9() },
    { id: 'mosaico-10',  name: 'Mosaico',     count: 10, ratio: 0.8,    tag: 'Asimétrico',   cells: mosaic(10, 1013) },
    { id: 'revista',     name: 'Revista',     count: 11, ratio: 1,      tag: 'Asimétrico',   cells: mosaic(11, 1121) },
    { id: 'galeria',     name: 'Galería',     count: 12, ratio: 1.5,    tag: '4 × 3',        cells: grid(4, 3) },
    { id: 'triptico',    name: 'Tríptico',    count: 12, ratio: 0.8,    tag: '3 × 4',        cells: grid(3, 4) },
    { id: 'mosaico-13',  name: 'Mosaico',     count: 13, ratio: 1,      tag: 'Asimétrico',   cells: mosaic(13, 1307) },
    { id: 'editorial',   name: 'Editorial',   count: 14, ratio: 0.8,    tag: 'Asimétrico',   cells: mosaic(14, 1409) },
    { id: 'parrilla',    name: 'Parrilla',    count: 15, ratio: 1.5,    tag: '5 × 3',        cells: grid(5, 3) },
    { id: 'cuadricula',  name: 'Cuadrícula',  count: 16, ratio: 1,      tag: '4 × 4',        cells: grid(4, 4) },
    { id: 'mosaico-17',  name: 'Mosaico',     count: 17, ratio: 0.8,    tag: 'Asimétrico',   cells: mosaic(17, 1711) },
    { id: 'vitrina',     name: 'Vitrina',     count: 18, ratio: 1.5,    tag: '6 × 3',        cells: grid(6, 3) },
    { id: 'mosaico-19',  name: 'Mosaico',     count: 19, ratio: 1,      tag: 'Asimétrico',   cells: mosaic(19, 1913) },
    { id: 'pared',       name: 'Pared',       count: 20, ratio: 0.8,    tag: '5 × 4',        cells: grid(5, 4) }
  ];

  window.CollageTemplates = TEMPLATES;
})();
