import { fmtFecha, fmtNum, diffDays, esc } from './util.js';

const W = 320, H = 130, PL = 34, PR = 10, PT = 12, PB = 22;

/**
 * Gráfica de línea con eje temporal.
 * series: [{ pts: [{x: 'YYYY-MM-DD', y, et?}], tipo: 'linea' | 'puntos', tono: 'acc' | 'mut' }]
 */
export function lineChart(series, { dec = 1, sufijo = '', invertir = false } = {}) {
  const todos = series.flatMap((s) => s.pts);
  if (!todos.length) return '<div class="vacio">Sin datos</div>';
  const xs = todos.map((p) => p.x).sort();
  const x0 = xs[0], x1 = xs[xs.length - 1];
  const span = Math.max(diffDays(x0, x1), 1);
  let y0 = Math.min(...todos.map((p) => p.y)), y1 = Math.max(...todos.map((p) => p.y));
  if (y0 === y1) { y0 -= 1; y1 += 1; }
  const pad = (y1 - y0) * 0.12; y0 -= pad; y1 += pad;
  const sx = (x) => (x0 === x1 ? (PL + W - PR) / 2 : PL + (diffDays(x0, x) / span) * (W - PL - PR));
  const sy = (y) => { const t = (y - y0) / (y1 - y0); return PT + (invertir ? t : 1 - t) * (H - PT - PB); };

  const ticks = [y0 + pad, (y0 + y1) / 2, y1 - pad];
  let g = '';
  for (const t of ticks) {
    const y = sy(t).toFixed(1);
    g += `<line x1="${PL}" x2="${W - PR}" y1="${y}" y2="${y}" class="grid"/><text x="${PL - 6}" y="${y}" class="ax" text-anchor="end" dominant-baseline="middle">${fmtNum(Math.round(t * 10 ** dec) / 10 ** dec)}</text>`;
  }
  g += `<text x="${PL}" y="${H - 6}" class="ax">${fmtFecha(x0)}</text>`;
  if (x1 !== x0) g += `<text x="${W - PR}" y="${H - 6}" class="ax" text-anchor="end">${fmtFecha(x1)}</text>`;

  const hits = [];
  for (const s of series) {
    const pts = [...s.pts].sort((a, b) => (a.x < b.x ? -1 : 1));
    if (s.tipo !== 'puntos' && pts.length > 1) {
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('');
      g += `<path d="${d}" class="ln ${s.tono || 'acc'}"/>`;
    }
    for (const p of pts) {
      const cx = sx(p.x).toFixed(1), cy = sy(p.y).toFixed(1);
      g += `<circle cx="${cx}" cy="${cy}" r="${s.tipo === 'puntos' ? 3 : 4}" class="pt ${s.tono || 'acc'}"/>`;
      hits.push({ x: +cx, y: +cy, t: `${fmtNum(p.y, dec)}${sufijo}`, f: p.et || fmtFecha(p.x) });
    }
  }
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" data-hits='${esc(JSON.stringify(hits))}'>
    <defs><filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
    ${g}<line class="cross" y1="${PT}" y2="${H - PB}" x1="-10" x2="-10"/></svg><div class="tip"></div></div>`;
}

/** Tooltip: el punto más cercano en horizontal al dedo o al ratón. */
export function activarTooltips(root) {
  const mover = (ev) => {
    const svg = ev.target.closest?.('.chart svg');
    if (!svg) return;
    const hits = JSON.parse(svg.dataset.hits || '[]');
    if (!hits.length) return;
    const r = svg.getBoundingClientRect();
    const x = ((ev.clientX - r.left) / r.width) * W;
    let best = hits[0];
    for (const h of hits) if (Math.abs(h.x - x) < Math.abs(best.x - x)) best = h;
    const tip = svg.parentElement.querySelector('.tip');
    const cross = svg.querySelector('.cross');
    cross.setAttribute('x1', best.x); cross.setAttribute('x2', best.x);
    tip.innerHTML = `<b>${esc(best.t)}</b> ${esc(best.f)}`;
    tip.style.display = 'block';
    svg.parentElement.classList.add('act');
    const px = (best.x / W) * r.width, py = (best.y / H) * r.height;
    tip.style.left = `${Math.min(Math.max(px, 40), r.width - 40)}px`;
    tip.style.top = `${py}px`;
  };
  const salir = (ev) => {
    const c = ev.target.closest?.('.chart');
    if (!c) return;
    c.querySelector('.tip').style.display = 'none';
    c.classList.remove('act');
    const cross = c.querySelector('.cross');
    cross.setAttribute('x1', -10); cross.setAttribute('x2', -10);
  };
  root.addEventListener('pointermove', mover);
  root.addEventListener('pointerdown', mover);
  root.addEventListener('pointerleave', salir, true);
  root.addEventListener('pointerout', (ev) => { if (!ev.relatedTarget || !ev.relatedTarget.closest?.('.chart')) salir(ev); });
}
